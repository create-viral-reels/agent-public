// voice_preview (SaaS jobs/handlers/voice_preview.py, reels_api/voicebox_preview.py, migration 0023): Voicebox voice
// samples for the voice list of Project settings → Voice.
// data = {items: [{voice, lang, text, name, engine}], batch, version}. For each item the job speaks the fixed sentence
// with the voice (the local Voicebox server, started when it is not open and stopped after the last user), makes a
// small MP3 with ffmpeg and uploads it (kind voice_preview, file name = the server's cache name). It completes with
// {samples: [{name, voice, lang, seconds}], failed: [{name, message}], stopped?, version}.
// A batch ("Make all samples") stops when a render starts on this Mac (stopped: 'render'): renders come first.
// No Claude, no engine: the light slot (JOB_SLOT login).
import fs from 'node:fs';
import path from 'node:path';
import { JobError } from '../claude.mjs';
import { runProcess, wrapperEnv } from '../env.mjs';
import * as VB from '../voicebox.mjs';

const NAME_RE = /^vb-[0-9a-f]{24}\.mp3$/;
const VOICE_RE = /^[A-Za-z0-9][A-Za-z0-9 _.:'-]{0,79}$/;   // the server's voicebox.VOICE_RE
const LANG_RE = /^[a-z]{2}$/;
export const MAX_ITEMS = 160;
export const MAX_TEXT = 300;
export const UPLOAD_EVERY = 8;   // a batch uploads its samples in groups (a stop keeps what is done)
export const PAUSE_MS = 400;     // between the samples of a batch: Voicebox stays free for other work
const log = (ctx, kind, text) => { if (typeof ctx.log === 'function') ctx.log(kind, text); };

/** The checked items of the lease (bad ones are dropped). */
export function cleanItems(items) {
  const out = [];
  for (const i of Array.isArray(items) ? items.slice(0, MAX_ITEMS) : []) {
    if (!i || typeof i !== 'object') continue;
    if (!NAME_RE.test(String(i.name || '')) || !VOICE_RE.test(String(i.voice || '')) || !LANG_RE.test(String(i.lang || ''))) continue;
    const text = typeof i.text === 'string' ? i.text.trim().slice(0, MAX_TEXT) : '';
    if (!text) continue;
    out.push({ name: i.name, voice: i.voice, lang: i.lang, text, engine: typeof i.engine === 'string' && /^[a-z0-9_]{1,30}$/.test(i.engine) ? i.engine : null });
  }
  return out;
}

async function toMp3(ctx, wav, mp3) {
  const P = ctx.P;
  const r = await runProcess(P.ffmpeg, ['-hide_banner', '-loglevel', 'error', '-nostdin', '-y', '-i', wav, '-ac', '1', '-ar', '44100', '-codec:a', 'libmp3lame', '-b:a', '96k', mp3],
    { env: wrapperEnv(), timeoutMs: 60_000, signal: ctx.signal, onSpawn: ctx.onSpawn });
  if (r.aborted) throw new JobError('canceled', 'Canceled.');
  if (r.code !== 0 || !fs.existsSync(mp3) || fs.statSync(mp3).size < 512) throw new Error(`ffmpeg could not make the MP3${r.stderr ? ': ' + String(r.stderr).slice(-200) : ''}`);
}

async function duration(ctx, f) {
  try {
    const r = await runProcess(ctx.P.ffprobe, ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', f], { env: wrapperEnv(), timeoutMs: 20_000, signal: ctx.signal });
    const d = parseFloat(r.stdout); return d > 0 ? Math.round(d * 10) / 10 : null;
  } catch { return null; }
}

export async function run(ctx) {
  const d = ctx.data || {};
  const items = cleanItems(d.items);
  const batch = d.batch === true;
  if (!items.length) throw new JobError('invalid_request', 'No voice to make a sample for.', { retryable: false });
  const env = ctx.voiceboxEnv || process.env;
  const vbOpts = ctx.voiceboxOpts || {};
  const renderBusy = typeof ctx.renderBusy === 'function' ? ctx.renderBusy : () => false;
  if (batch && renderBusy()) { await ctx.complete({ samples: [], failed: [], stopped: 'render', version: null }); ctx.removeWorkDir(); return; }
  ctx.progress('start', 'Starting Voicebox on your Mac', 5);
  let h;
  try { h = await VB.hold(ctx.P, { tag: 'preview', log: (k, t) => log(ctx, k, t), ...(vbOpts.ensure ? { ensure: vbOpts.ensure } : {}), env }); }
  catch (e) { throw new JobError('unavailable', String(e.message || e).slice(0, 400), { retryable: false }); }
  const samples = [], failed = [], pending = [];
  let stopped = null;
  const flush = async () => {
    if (!pending.length) return;
    const files = pending.splice(0).map((s) => ({ name: s.name, kind: 'voice_preview', path: s.path, contentType: 'audio/mpeg' }));
    ctx.setStatus('uploading');
    await ctx.upload(files);
  };
  try {
    const models = new Set();
    for (let k = 0; k < items.length; k++) {
      const it = items[k];
      if (ctx.signal && ctx.signal.aborted) throw new JobError('canceled', 'Canceled.');
      if (batch && renderBusy()) { stopped = 'render'; log(ctx, 'info', 'A render started on this Mac: the samples stop here.'); break; }
      const pct = 10 + Math.round((k / items.length) * 80);
      ctx.progress('sample', items.length > 1 ? `Making sample ${k + 1} of ${items.length}` : 'Making a sample on your Mac', pct);
      try {
        // Hindi Natural: its model downloads on first use (about 3.1 GB), then its profile speaks the sample
        let voice = it.voice;
        if (VB.isHindiNatural(voice)) {
          const ensureHN = vbOpts.ensureHindiNatural || VB.ensureHindiNatural;
          voice = (await ensureHN(ctx.P, { env, fetchImpl: vbOpts.fetchImpl, sleep: ctx.sleep, log: (k, t) => log(ctx, k, t), onDownload: (name, mb) => {
            ctx.progress('model', `Downloading the Hindi voice model once (about ${(mb / 1024).toFixed(1)} GB)`, pct);
            log(ctx, 'info', `Voicebox: downloading ${name} for Hindi Natural once`);
          } })).voice;
        }
        const engine = VB.isHindiNatural(it.voice) ? null : it.engine || (/^([a-z0-9_]+):/.exec(it.voice) || [])[1] || null;
        if (engine && !models.has(engine)) {
          await VB.ensureModel(engine, { env, fetchImpl: vbOpts.fetchImpl, sleep: ctx.sleep, onDownload: (name, mb) => {
            ctx.progress('model', `Downloading the voice model ${name}${mb ? ` (about ${mb} MB)` : ''} once`, pct);
            log(ctx, 'info', `Voicebox: downloading ${name} once`);
          } });
          models.add(engine);
        }
        const wav = await VB.speak(it.text, voice, { env, fetchImpl: vbOpts.fetchImpl });
        const wf = path.join(ctx.dir, `s${k}.wav`), mf = path.join(ctx.dir, it.name);
        fs.writeFileSync(wf, wav);
        await toMp3(ctx, wf, mf);
        fs.rmSync(wf, { force: true });
        samples.push({ name: it.name, voice: it.voice, lang: it.lang, seconds: await duration(ctx, mf) });
        pending.push({ name: it.name, path: mf });
      } catch (e) {
        if (e instanceof JobError && e.type === 'canceled') throw e;
        failed.push({ name: it.name, message: String((e && e.message) || e).slice(0, 300) });
        log(ctx, 'warn', `Sample of ${it.voice} (${it.lang}) failed: ${String((e && e.message) || e).slice(0, 200)}`);
        if (!batch) break;
      }
      if (pending.length >= UPLOAD_EVERY) await flush();
      if (batch && k + 1 < items.length && PAUSE_MS > 0 && ctx.sleep) await ctx.sleep(ctx.pauseMs ?? PAUSE_MS);
    }
  } finally { await h.release(); }
  ctx.progress('uploading', 'Uploading the samples', 92);
  await flush();
  if (!samples.length && !batch) throw new JobError('internal', failed[0] ? failed[0].message : 'Voicebox made no sample.', { retryable: false });
  log(ctx, 'result', `Voice samples: ${samples.length} made, ${failed.length} failed${stopped ? ', stopped for a render' : ''}`);
  await ctx.complete({ samples, failed: failed.slice(0, 20), stopped, version: VB.appVersion(VB.appPath(ctx.P, env)) });
  ctx.removeWorkDir();
}
