// reel_strip (SaaS jobs/handlers/reel_strip.py, migration 0021): the frame strip of an old reel.
// A reel made before the reel edit has no strip. This job downloads its video (data.input: a presigned GET), finds
// the cuts with ffmpeg (scene change), else takes one part each 3 s, keeps at most data.maxFrames parts, grabs one
// 540 px wide frame from the middle of each part (strip-NN.jpg, kind strip) and completes with {strip: {duration,
// scenes: [{n, id, t0, t1, t, still}]}}. The server moves the stills to the source reel.
// No Claude, no engine: the light slot (JOB_SLOT login), ffmpeg only.
import fs from 'node:fs';
import path from 'node:path';
import { JobError } from '../claude.mjs';
import { runProcess, wrapperEnv } from '../env.mjs';
import { fetchCapped } from './reel_edit.mjs';

const ID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const MAX_VIDEO = 2 * 1024 * 1024 * 1024;
export const STEP_SEC = 3;
export const SCENE_LEVEL = 0.3;
const MIN_PART = 0.8;
const log = (ctx, kind, text) => { if (typeof ctx.log === 'function') ctx.log(kind, text); };
const r2 = (x) => Math.round(x * 100) / 100;

/** The cut times in ffmpeg showinfo output (select=gt(scene,x),showinfo → "pts_time:12.3"). */
export function parseCuts(stderr) {
  const out = [];
  for (const m of String(stderr || '').matchAll(/pts_time:\s*([0-9.]+)/g)) { const t = +m[1]; if (Number.isFinite(t)) out.push(t); }
  return out;
}

/** Cuts + duration → at most `max` parts [{n, id, t0, t1, t}]. Few cuts: one part each STEP_SEC seconds. */
export function partsFrom(cuts, duration, max = 24) {
  const d = +duration;
  if (!(d > 0)) return [];
  let b = [...new Set(cuts.filter((t) => t > MIN_PART && t < d - MIN_PART).map(r2))].sort((x, y) => x - y);
  b = b.filter((t, i) => i === 0 || t - b[i - 1] >= MIN_PART);
  if (b.length < 2) {   // a reel with soft transitions: even parts
    const n = Math.max(1, Math.min(max, Math.round(d / STEP_SEC)));
    b = Array.from({ length: n - 1 }, (_, i) => r2((i + 1) * d / n));
  }
  let parts = [0, ...b, r2(d)].slice(0, -1).map((t0, i, arr) => ({ t0, t1: i + 1 < arr.length ? arr[i + 1] : r2(d) }));
  while (parts.length > Math.max(1, max)) {   // too many: join the shortest part with its shorter neighbour
    let k = 0;
    parts.forEach((p, i) => { if (p.t1 - p.t0 < parts[k].t1 - parts[k].t0) k = i; });
    const j = k === 0 ? 1 : k === parts.length - 1 ? k - 1 : (parts[k - 1].t1 - parts[k - 1].t0 <= parts[k + 1].t1 - parts[k + 1].t0 ? k - 1 : k + 1);
    const a = Math.min(j, k);
    parts.splice(a, 2, { t0: parts[a].t0, t1: parts[a + 1].t1 });
  }
  return parts.map((p, i) => ({ n: i + 1, id: `part-${i + 1}`, t0: p.t0, t1: p.t1, t: r2((p.t0 + p.t1) / 2) }));
}

/** The server's scene times (a HyperFrames reel: the composition's scenes) → parts, or null when unusable. */
export function partsGiven(scenes, duration, max = 40) {
  if (!Array.isArray(scenes) || !scenes.length) return null;
  const d = +duration;
  const out = [];
  for (const s of scenes.slice(0, max)) {
    const t0 = +(s && s.t0), t1 = Math.min(+(s && s.t1), d > 0 ? d : Infinity);
    if (!Number.isFinite(t0) || !Number.isFinite(t1) || t1 - t0 < 0.05) continue;
    const id = String((s && s.id) || '').replace(/[^\p{L}\p{N} ._:-]/gu, '').slice(0, 60);
    out.push({ n: out.length + 1, id: id || `scene-${out.length + 1}`, t0: r2(t0), t1: r2(t1), t: r2(t0 + Math.min(1.2, (t1 - t0) * 0.6)) });
  }
  return out.length ? out : null;
}

async function ff(ctx, bin, args, label, timeoutMs = 10 * 60_000) {
  const r = await runProcess(bin, args, { env: wrapperEnv(), timeoutMs, signal: ctx.signal, onSpawn: ctx.onSpawn });
  if (r.aborted) throw new JobError('canceled', 'Canceled.');
  if (r.timedOut) throw new JobError('timeout', `${label} timed out.`);
  return r;
}

export async function run(ctx) {
  const d = ctx.data || {};
  const { P, dir } = ctx;
  if (!ID_RE.test(String(d.sourceJobId || ''))) throw new JobError('invalid_request', 'The reel of this frame strip is missing.');
  const inp = d.input || {};
  if (typeof inp.url !== 'string' || !/^https?:\/\//.test(inp.url)) throw new JobError('invalid_request', 'The video download link is missing.');
  const max = Number.isInteger(d.maxFrames) && d.maxFrames > 0 ? Math.min(d.maxFrames, 40) : 24;
  ctx.progress('download', 'Downloading the reel', 5);
  const src = await fetchCapped(inp.url, path.join(dir, 'input.mp4'), { cap: MAX_VIDEO, size: Number.isInteger(inp.size) ? inp.size : null, label: 'reel video', signal: ctx.signal });
  const pr = await ff(ctx, P.ffprobe, ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', src], 'ffprobe', 60_000);
  const duration = parseFloat(pr.stdout);
  if (!(duration > 0)) throw new JobError('internal', 'The reel video could not be read.', { retryable: false });
  let parts = partsGiven(d.scenes, duration);   // the composition's scenes: one frame each (late enough to show its text)
  if (!parts) {
    ctx.progress('strip', 'Finding the scenes', 30);
    const sc = await ff(ctx, P.ffmpeg, ['-hide_banner', '-nostdin', '-i', src, '-an', '-vf', `scale=270:-2,select='gt(scene,${SCENE_LEVEL})',showinfo`, '-f', 'null', '-'], 'scene detection');
    parts = partsFrom(sc.code === 0 ? parseCuts(sc.stderr) : [], duration, max);
  }
  ctx.progress('strip', 'Taking the frames', 60);
  const files = [], scenes = [];
  for (const p of parts) {
    const name = `strip-${String(p.n).padStart(2, '0')}.jpg`, out = path.join(dir, name);
    const r = await ff(ctx, P.ffmpeg, ['-hide_banner', '-loglevel', 'error', '-nostdin', '-y', '-ss', String(p.t), '-i', src, '-frames:v', '1', '-vf', 'scale=540:-2', '-q:v', '4', out], 'frame', 60_000);
    if (r.code !== 0 || !fs.existsSync(out)) continue;
    files.push({ name, kind: 'strip', path: out, contentType: 'image/jpeg' });
    scenes.push({ ...p, still: name });
  }
  fs.rmSync(src, { force: true });
  if (!files.length) throw new JobError('internal', 'ffmpeg could not take frames from the reel.');
  fs.writeFileSync(path.join(dir, 'strip.json'), JSON.stringify({ duration: r2(duration), scenes }), { mode: 0o600 });
  log(ctx, 'result', `Frame strip: ${scenes.length} part(s) of ${r2(duration)} s`);
  await finish(ctx);
}

/** Upload and complete (also after a restart in `uploading`: strip.json and the stills are in the job folder). */
export async function finish(ctx) {
  const { dir } = ctx;
  const strip = JSON.parse(fs.readFileSync(path.join(dir, 'strip.json'), 'utf8'));
  const files = strip.scenes.map((s) => ({ name: s.still, kind: 'strip', path: path.join(dir, s.still), contentType: 'image/jpeg' }))
    .filter((f) => /^strip-\d{2}\.jpg$/.test(f.name) && fs.existsSync(f.path));
  ctx.setStatus('uploading');
  ctx.progress('uploading', 'Uploading the frame strip', 90);
  await ctx.upload(files);
  await ctx.complete({ strip });
  ctx.removeWorkDir();
}

export const resume = (ctx) => (fs.existsSync(path.join(ctx.dir, 'strip.json')) ? finish(ctx) : run(ctx));
