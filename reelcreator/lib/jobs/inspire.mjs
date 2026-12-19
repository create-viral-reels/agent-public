// inspire (contract §7): download → ffprobe check → ffmpeg audio/frames/scenes (same commands as
// bridge/inspire.py extract) → ElevenLabs STT (key from the lease, memory only) → upload frames → step prepared →
// run the returned spec (preset inspire, cwd = job dir) → step claude_result.
import fs from 'node:fs';
import path from 'node:path';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { runProcess, wrapperEnv, isExecutable } from '../env.mjs';
import { JobError } from '../claude.mjs';
import { fetchRetry } from '../retry.mjs';
import { claudeLoop, stepUntil, DONE } from './common.mjs';
import { specWithModules } from './modules.mjs';
import * as L from '../log.mjs';

export const MAX_DURATION = 180;
const log = (ctx, kind, text) => { if (typeof ctx.log === 'function') ctx.log(kind, text); };
export const MAX_FRAMES = 60;
export const MAX_INPUT = 300 * 1024 * 1024;
export const STT_MODELS = ['scribe_v2', 'scribe_v1'];
const EXTS = { mp4: 'mp4', m4v: 'mp4', mov: 'mov', qt: 'mov', webm: 'webm' };

export async function download(input, dir, { signal }) {
  if (!input || typeof input.url !== 'string' || !/^https?:\/\//.test(input.url)) throw new JobError('invalid_request', 'The video download link is missing.');
  if (input.size != null && +input.size > MAX_INPUT) throw new JobError('too_large', 'The video is larger than 300 MB.');
  const ext = EXTS[path.extname(String(input.name || '')).slice(1).toLowerCase()] || 'mp4';
  const dest = path.join(dir, `input.${ext}`);
  let res;
  try {
    res = await fetchRetry(input.url, {}, { signal, timeoutMs: 15 * 60_000 });
  } catch (e) {
    if (signal.aborted) throw new JobError('canceled', 'Canceled.');
    throw new JobError('internal', `Could not download the video: ${e.message}`);
  }
  if (res.status === 404 || res.status === 403) throw new JobError('not_found', 'The uploaded video is no longer available.');
  if (!res.ok || !res.body) throw new JobError('internal', `Could not download the video (HTTP ${res.status}).`);
  let n = 0;
  const limit = new TransformStream({
    transform(chunk, ctl) {
      n += chunk.byteLength;
      if (n > MAX_INPUT) ctl.error(new JobError('too_large', 'The video is larger than 300 MB.'));
      else ctl.enqueue(chunk);
    },
  });
  try {
    await pipeline(Readable.fromWeb(res.body.pipeThrough(limit)), fs.createWriteStream(dest, { mode: 0o600 }));
  } catch (e) {
    fs.rmSync(dest, { force: true });
    if (e instanceof JobError) throw e;
    if (signal.aborted) throw new JobError('canceled', 'Canceled.');
    throw new JobError('internal', `Could not download the video: ${e.message}`);
  }
  return dest;
}

/** Port of inspire.probe: {durationSec, hasVideo, hasAudio, width, height} or JobError invalid_request. */
export async function probe(P, file, { signal } = {}) {
  let data = {}; let r;
  try {
    r = await runProcess(P.ffprobe, ['-v', 'error', '-print_format', 'json', '-show_format', '-show_streams', file],
      { env: wrapperEnv(), timeoutMs: 60_000, signal });
    data = JSON.parse(r.stdout || '{}');
  } catch {
    throw new JobError('invalid_request', 'Could not read this video file.');
  }
  if (r.aborted) throw new JobError('canceled', 'Canceled.');
  const streams = Array.isArray(data.streams) ? data.streams : [];
  const v = streams.find((s) => s.codec_type === 'video' && !(s.disposition || {}).attached_pic);
  if (r.code !== 0 || !v) throw new JobError('invalid_request', 'This file has no video stream (send an mp4, mov or webm video).');
  let dur = null;
  for (const src of [data.format || {}, v]) {
    const x = parseFloat(src.duration);
    if (Number.isFinite(x)) { dur = x; break; }
  }
  if (dur == null || dur <= 0) throw new JobError('invalid_request', 'Could not read the length of this video.');
  if (dur > MAX_DURATION + 0.5) throw new JobError('invalid_request', `The video is ${Math.round(dur)} s long; the limit is ${MAX_DURATION} s.`);
  return {
    durationSec: Math.round(dur * 100) / 100, hasVideo: true,
    hasAudio: streams.some((s) => s.codec_type === 'audio'), width: v.width ?? null, height: v.height ?? null,
  };
}

/** Port of inspire.extract: audio.mp3, frames/N.jpg and the scene count. */
export async function extract(ctx, src, info) {
  const { P, dir } = ctx;
  const framesDir = path.join(dir, 'frames');
  fs.mkdirSync(framesDir, { recursive: true, mode: 0o700 });
  const ff = ['-nostdin', '-hide_banner', '-y'];
  const opt = { env: wrapperEnv(), timeoutMs: ctx.t.ffTimeoutMs, signal: ctx.signal, onSpawn: ctx.onSpawn, cwd: dir };
  const check = (r) => { if (r.aborted) throw new JobError('canceled', 'Canceled.'); return r; };
  if (info.hasAudio) {
    const r = check(await runProcess(P.ffmpeg, [...ff, '-v', 'error', '-i', src, '-vn', '-ac', '1', '-ar', '16000', '-b:a', '64k',
      path.join(dir, 'audio.mp3')], opt));
    if (r.code !== 0) { L.warn('audio extract failed', { jobId: ctx.id, code: r.code }); log(ctx, 'warn', 'ffmpeg could not extract the audio track'); }
  }
  ctx.progress('extracting', 'Reading the video (frames, audio, cuts)', 12);
  const fps = info.durationSec <= MAX_FRAMES ? 1.0 : MAX_FRAMES / info.durationSec;
  let r = check(await runProcess(P.ffmpeg, [...ff, '-v', 'error', '-i', src, '-vf', `fps=${fps.toFixed(5)},scale=540:-2`,
    '-q:v', '4', '-frames:v', String(MAX_FRAMES), '-start_number', '1', path.join(framesDir, '%d.jpg')], opt));
  if (r.code !== 0) throw new JobError('invalid_request', 'Could not read frames from this video.');
  ctx.progress('extracting', 'Reading the video (frames, audio, cuts)', 20);
  r = check(await runProcess(P.ffmpeg, [...ff, '-v', 'info', '-i', src, '-an', '-vf',
    "scale=320:-2,select='gt(scene,0.2)',showinfo", '-f', 'null', '-'], opt));
  const scenes = r.code === 0 ? 1 + (r.stderr.match(/Parsed_showinfo.*pts_time:/g) || []).length : null;
  const frames = fs.readdirSync(framesDir).filter((f) => /^[0-9]+\.jpg$/.test(f)).sort((a, b) => parseInt(a, 10) - parseInt(b, 10));
  log(ctx, 'info', `ffmpeg: ${frames.length} frame${frames.length === 1 ? '' : 's'} at 540 px`
    + (scenes != null ? `, ${scenes} scene${scenes === 1 ? '' : 's'}` : ', scene count unavailable'));
  const cuts = r.code === 0 ? [...r.stderr.matchAll(/Parsed_showinfo.*?pts_time:\s*([0-9.]+)/g)].map((m) => +m[1]).filter((t) => t >= 0) : [];
  return { frames: frames.map((f) => `frames/${f}`), scenes, cuts };
}

/* ── Enhance: motion bursts (HyperFrames style study) ────────────────────────────────────────────────────────
   Around the hook and up to MAX_BURSTS-1 cuts (spread over the reel; evenly spaced moments when there are few cuts), 9 consecutive frames at BURST_FPS from
   0.4 s before the moment, tiled into ONE 3×3 grid per moment (bursts/N.jpg, 3 × 240 px wide), so Claude sees how
   things move without reading 9 files per cut. Best effort: a failed burst is skipped. */
export const MAX_BURSTS = 6;
export const BURST_FPS = 9;
export function burstTimes(cuts, durationSec, max = MAX_BURSTS) {
  const dur = +durationSec || 0;
  const ok = [...new Set((cuts || []).map((t) => Math.round(t * 10) / 10))].filter((t) => t > 0.6 && t < dur - 0.3).sort((a, b) => a - b);
  const pick = [];
  const want = Math.max(0, max - 1);
  if (ok.length <= want) pick.push(...ok);
  else for (let i = 0; i < want; i++) pick.push(ok[Math.round((i * (ok.length - 1)) / Math.max(1, want - 1))]);
  const out = [0, ...new Set(pick)];
  // few or no cuts (one continuous shot): fill with evenly spaced moments ≥ 1.5 s from the others
  for (let i = 1; out.length < max && dur > 2 && i < max; i++) {
    const t = Math.round(((i * dur) / max) * 10) / 10;
    if (out.every((x) => Math.abs(x - t) >= 1.5)) out.push(t);
  }
  return out.filter((t) => dur === 0 || t < dur).sort((a, b) => a - b);
}

export async function extractBursts(ctx, src, info, cuts) {
  const dir = path.join(ctx.dir, 'bursts');
  fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
  const opt = { env: wrapperEnv(), timeoutMs: ctx.t.ffTimeoutMs, signal: ctx.signal, onSpawn: ctx.onSpawn, cwd: ctx.dir };
  const out = [];
  for (const t of burstTimes(cuts, info.durationSec)) {
    const start = Math.max(0, t - 0.4);
    const name = `bursts/${out.length + 1}.jpg`;
    const r = await runProcess(ctx.P.ffmpeg, ['-nostdin', '-hide_banner', '-y', '-v', 'error', '-ss', start.toFixed(3), '-i', src,
      '-vf', `fps=${BURST_FPS},scale=240:-2,tile=3x3:padding=4:color=white`, '-frames:v', '1', '-q:v', '4',
      path.join(ctx.dir, name)], opt);
    if (r.aborted) throw new JobError('canceled', 'Canceled.');
    if (r.code === 0 && fs.existsSync(path.join(ctx.dir, name))) out.push({ file: name, t: Math.round(t * 100) / 100, fps: BURST_FPS, n: 9 });
  }
  return out;
}

/** Port of inspire.transcribe: (text, language) or nulls; the key only goes in the request header. */
export async function transcribe(ctx, audioPath, key) {
  if (!key) return { text: null, lang: null };
  const audio = fs.readFileSync(audioPath);
  for (const model of STT_MODELS) {
    if (ctx.signal.aborted) throw new JobError('canceled', 'Canceled.');
    const form = new FormData();
    form.append('model_id', model);
    form.append('tag_audio_events', 'false');
    form.append('file', new Blob([audio], { type: 'audio/mpeg' }), 'audio.mp3');
    try {
      const res = await fetch(`${ctx.t.elevenApi}/v1/speech-to-text`, {
        method: 'POST', body: form,
        headers: { 'xi-api-key': key, Accept: 'application/json', 'User-Agent': 'reelcreator' },
        signal: AbortSignal.any([ctx.signal, AbortSignal.timeout(ctx.t.sttTimeoutMs)]),
      });
      if (!res.ok) {
        const det = (await res.text().catch(() => '')).slice(0, 2048).toLowerCase();
        if ([400, 404, 422].includes(res.status) && det.includes('model')) {
          L.info('stt model refused; trying next', { jobId: ctx.id, model, status: res.status });
          log(ctx, 'info', `ElevenLabs refused ${model}; trying the next model`);
          continue;
        }
        L.warn('stt failed', { jobId: ctx.id, status: res.status });
        log(ctx, 'warn', `Transcription failed (ElevenLabs HTTP ${res.status}); continuing without a transcript`);
        return { text: null, lang: null };
      }
      const data = await res.json().catch(() => ({}));
      const text = data && typeof data.text === 'string' ? data.text.trim() : '';
      L.info('stt ok', { jobId: ctx.id, model, chars: text.length });
      log(ctx, 'info', text ? `Transcribed ${text.length} characters (${model}${data.language_code ? `, ${data.language_code}` : ''})`
        : `No speech found (${model})`);
      return { text: text || null, lang: text ? (data.language_code ?? null) : null };
    } catch (e) {
      if (ctx.signal.aborted) throw new JobError('canceled', 'Canceled.');
      L.warn('stt failed', { jobId: ctx.id, error: e.name });
      log(ctx, 'warn', `Transcription failed (${e.name}); continuing without a transcript`);
      return { text: null, lang: null };
    }
  }
  return { text: null, lang: null };
}

/* ── Enhance (payload mode "enhance"): the reel's real colours, sampled with ffmpeg over the extracted frames ── */
const hex2 = (n) => Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, '0');
const toHex = (c) => `#${hex2(c[0])}${hex2(c[1])}${hex2(c[2])}`;
function lum(c) {
  const f = (v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
  return 0.2126 * f(c[0]) + 0.7152 * f(c[1]) + 0.0722 * f(c[2]);
}
export function contrastRatio(a, b) { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); }
function hsl(c) {
  const r = c[0] / 255, g = c[1] / 255, b = c[2] / 255, mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2;
  if (mx === mn) return { h: 0, s: 0, l };
  const d = mx - mn, s = l > 0.5 ? d / (2 - mx - mn) : d / (mx + mn);
  const h = mx === r ? ((g - b) / d + (g < b ? 6 : 0)) : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return { h: h * 60, s, l };
}
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
/**
 * Dominant colours of raw rgb24 pixels: 4-bit bins → greedy merge of close bins → roles.
 * bg = the most common colour; text = the most common colour that reads on it (contrast ≥ 4.5, else the highest);
 * accent / accent2 = the most common saturated colours (accent2 at least 35° of hue away). Pure, for tests.
 */
export function dominantColors(buf) {
  const bins = new Map();
  const n = Math.floor(buf.length / 3);
  if (!n) return null;
  for (let i = 0; i < n * 3; i += 3) {
    const k = ((buf[i] >> 4) << 8) | ((buf[i + 1] >> 4) << 4) | (buf[i + 2] >> 4);
    let b = bins.get(k);
    if (!b) { b = [0, 0, 0, 0]; bins.set(k, b); }
    b[0]++; b[1] += buf[i]; b[2] += buf[i + 1]; b[3] += buf[i + 2];
  }
  const top = [...bins.values()].sort((a, b) => b[0] - a[0]).slice(0, 64)
    .map((b) => ({ c: [b[1] / b[0], b[2] / b[0], b[3] / b[0]], w: b[0] }));
  const cl = [];
  for (const t of top) {
    const m = cl.find((x) => dist(x.c, t.c) < 34);
    if (m) { const w = m.w + t.w; m.c = m.c.map((v, i) => (v * m.w + t.c[i] * t.w) / w); m.w = w; } else cl.push({ ...t });
  }
  cl.sort((a, b) => b.w - a.w);
  const share = (x) => x.w / n;
  const bg = cl[0];
  const rest = cl.slice(1).filter((x) => share(x) >= 0.001);   // thin text and line art cover little of the frame
  const readable = rest.filter((x) => contrastRatio(x.c, bg.c) >= 4.5);
  const text = readable[0] || rest.slice().sort((a, b) => contrastRatio(b.c, bg.c) - contrastRatio(a.c, bg.c))[0] || null;
  const sat = rest.filter((x) => x !== text).map((x) => ({ x, hs: hsl(x.c) }))
    .filter(({ hs }) => hs.s >= 0.35 && hs.l >= 0.18 && hs.l <= 0.86)
    .sort((a, b) => share(b.x) * (0.5 + b.hs.s) - share(a.x) * (0.5 + a.hs.s));
  const acc = sat[0] || null;
  const hueGap = (a, b) => { const d = Math.abs(a - b) % 360; return d > 180 ? 360 - d : d; };
  const acc2 = acc ? (sat.slice(1).find(({ hs }) => hueGap(hs.h, acc.hs.h) >= 35) || null) : null;
  return {
    bg: toHex(bg.c), text: text ? toHex(text.c) : null, accent: acc ? toHex(acc.x.c) : null, accent2: acc2 ? toHex(acc2.x.c) : null,
    palette: cl.slice(0, 8).map((x) => ({ hex: toHex(x.c), share: Math.round(share(x) * 1000) / 1000 })),
  };
}

/** ffmpeg decodes every extracted frame at 90×160 (nearest neighbour: text pixels keep their real colour) into raw rgb24; dominantColors does the rest. Null on failure. */
export async function sampleColors(ctx, frames) {
  if (!frames.length) return null;
  const out = path.join(ctx.dir, 'colors.rgb');
  const r = await runProcess(ctx.P.ffmpeg, ['-nostdin', '-hide_banner', '-y', '-v', 'error', '-start_number', '1',
    '-i', path.join(ctx.dir, 'frames', '%d.jpg'), '-vf', 'scale=90:160:flags=neighbor,format=rgb24', '-f', 'rawvideo', out],
  { env: wrapperEnv(), timeoutMs: 60_000, signal: ctx.signal, onSpawn: ctx.onSpawn, cwd: ctx.dir });
  if (r.aborted) throw new JobError('canceled', 'Canceled.');
  try {
    if (r.code !== 0 || !fs.existsSync(out)) return null;
    return dominantColors(fs.readFileSync(out));
  } finally { fs.rmSync(out, { force: true }); }
}

export async function run(ctx) {
  const d = ctx.data || {};
  const key = ctx.secrets.elevenKey || null;
  let info = null, frames = [], scenes = null, cuts = [], bursts = [], transcript = null, tlang = null, colors = null;
  if (d.input) {
    if (!isExecutable(ctx.P.ffmpeg) || !isExecutable(ctx.P.ffprobe)) throw new JobError('unavailable', 'ffmpeg is not installed on this Mac.');
    ctx.progress('downloading', 'Downloading the video', 2);
    const src = await download(d.input, ctx.dir, { signal: ctx.signal });
    log(ctx, 'info', `Downloaded ${(fs.statSync(src).size / 1048576).toFixed(1)} MB`);
    info = await probe(ctx.P, src, { signal: ctx.signal });
    log(ctx, 'info', `Video: ${info.durationSec} s${info.width ? `, ${info.width}×${info.height}` : ''}, ${info.hasAudio ? 'with audio' : 'no audio'}`);
    ctx.progress('extracting', 'Reading the video (frames, audio, cuts)', 5);
    ({ frames, scenes, cuts } = await extract(ctx, src, info));
    if (d.mode === 'enhance') {   // Enhance: 9 fps bursts around the hook and the cuts (motion vocabulary)
      bursts = await extractBursts(ctx, src, info, cuts).catch((e) => { if (e instanceof JobError) throw e; return []; });
      log(ctx, 'info', `Motion bursts: ${bursts.length} (${BURST_FPS} fps grids around ${bursts.map((b) => `${b.t}s`).join(', ') || 'none'})`);
    }
    fs.rmSync(src, { force: true });   // the source video is not needed any more
    if (d.mode === 'enhance' && frames.length) {   // Enhance: the reel's real colours for the style study
      colors = await sampleColors(ctx, frames).catch((e) => { if (e instanceof JobError) throw e; return null; });
      log(ctx, 'info', colors ? `Colours: bg ${colors.bg}, text ${colors.text || '?'}, accent ${colors.accent || '?'}, accent2 ${colors.accent2 || '?'}`
        : 'Could not sample the colours; Claude reads them off the frames');
    }
    const audio = path.join(ctx.dir, 'audio.mp3');
    if (fs.existsSync(audio) && fs.statSync(audio).size > 0) {
      if (key) {
        ctx.progress('transcribing', 'Transcribing the voice (ElevenLabs)', 30);
        ({ text: transcript, lang: tlang } = await transcribe(ctx, audio, key));
        if (!transcript) tlang = null;
      } else {
        L.info('stt skipped (no ElevenLabs key)', { jobId: ctx.id });
        log(ctx, 'info', 'No ElevenLabs key connected: skipping the transcript');
      }
    }
    if (frames.length) {
      ctx.progress('extracting', 'Uploading frames', 40);
      await ctx.upload(frames.map((f) => ({ name: path.basename(f), kind: 'frame', path: path.join(ctx.dir, f), contentType: 'image/jpeg' })));
      log(ctx, 'info', `Uploaded ${frames.length} frame${frames.length === 1 ? '' : 's'}`);
    }
  }
  ctx.progress('analyzing', d.mode === 'enhance' ? 'Claude is studying their style' : 'Claude is studying the reel', 50);
  const prepared = {
    durationSec: info ? info.durationSec : null, hasAudio: info ? info.hasAudio : false,
    width: info ? info.width : null, height: info ? info.height : null, sceneCount: scenes, frames,
    transcript, transcriptLang: tlang,
  };
  if (colors) prepared.colors = colors;
  if (bursts.length) prepared.bursts = bursts;
  const spec = await stepUntil(ctx, 'prepared', prepared);
  if (spec === DONE) return;
  await claudeLoop(ctx, specWithModules(ctx, spec), {   // modules mode: MODULES.md text in the prompt
    preset: 'inspire',
    onRetry: () => ctx.progress('tidying', 'Claude is tidying up the answer', 80),
  });
}
