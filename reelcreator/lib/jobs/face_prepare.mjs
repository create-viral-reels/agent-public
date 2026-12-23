// face_prepare: the first job of a face video (docs/FACE-VIDEO-CONTRACT.md in the SaaS repo, "Job 1").
// The engine does the work, one step at a time on <job>/prep/: `studio face prepare --steps …`. This file gets the clip,
// asks ElevenLabs for the words when the user connected a key, does the correction pass with Claude, and uploads.
//   download → normalize → sound → words (+ corrections) → face → cuts → upload
// Uploads: clip.mp4 (face_clip), before.mp4 (face_before), face-data.json.gz (face_data).
// Private: the job folder goes away after a failure (jobs/index.mjs). The clip stays in the local cache for 24 hours.
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { JobError, runClaude, addUsage } from '../claude.mjs';
import { runProcess, wrapperEnv } from '../env.mjs';
import { fetchCapped } from './reel_edit.mjs';
import { getSpeechModel, haveSpeechModel } from './speech_models.mjs';
import { cleanPrepare, faceTool, isDiskFull, keepInCache, needDisk, runFace, stop } from './face_common.mjs';

export const STT_MODEL = 'scribe_v1';
const MAX_SOURCE = 310 * 1024 * 1024;
const FILES = [['clip.mp4', 'face_clip', 'video/mp4'], ['before.mp4', 'face_before', 'video/mp4'], ['face-data.json.gz', 'face_data', 'application/gzip']];

// ── the correction pass ─────────────────────────────────────────────────────────────────────────────────────────
export const UNSURE = 0.55;
export const MAX_SHARE = 0.1;
const letters = (s) => String(s).toLowerCase().normalize('NFC').replace(/[^\p{L}\p{M}\p{N}]+/gu, '');
/** 0..1: how much two words have the same letters (1 = equal), from the number of letter changes. */
export function similarity(a, b) {
  const x = [...letters(a)], y = [...letters(b)];
  if (!x.length || !y.length) return 0;
  let row = y.map((_, j) => j + 1);
  x.forEach((c, i) => { let diag = i, left = i + 1; row = row.map((up, j) => { const v = Math.min(up + 1, left + 1, diag + (c === y[j] ? 0 : 1)); diag = up; left = v; return v; }); });
  return 1 - row.at(-1) / Math.max(x.length, y.length);
}
const DEVANAGARI = /\p{Script=Devanagari}/u;

/** The JSON list of an answer, also inside a code block. */
export function parseFixes(t) {
  const m = /\[[\s\S]*\]/.exec(String(t || ''));
  try { const j = JSON.parse(m[0]); return Array.isArray(j) ? j : null; } catch { return null; }
}

/**
 * Claude's changes on the words. Returns {words, changed, refused}. A change is accepted only when: the number exists,
 * the text is one word of 1-40 characters, the word is not certain or the new text is a word of the brand or the notes,
 * and the letters are similar (0.4). More than 10% changes: all are refused.
 * hinglish: a Hindi word in Devanagari can become Latin letters. The similarity and the 10% limit do not apply to it.
 */
export function applyFixes(words, fixes, { special = [], hinglish = false } = {}) {
  const known = new Set(special.flatMap((s) => String(s).split(/\s+/)).map(letters).filter((s) => s.length > 1));
  const take = new Map(); let refused = 0, counted = 0;
  for (const f of Array.isArray(fixes) ? fixes : []) {
    const w = f && Number.isInteger(f.i) ? words[f.i] : null, t = typeof (f && f.w) === 'string' ? f.w.trim() : '';
    if (!w || take.has(f.i) || !t || [...t].length > 40 || /\s/.test(t) || !letters(t) || w.edited) { refused++; continue; }
    if (t === w.w) continue;
    if (hinglish && DEVANAGARI.test(w.w)) {
      if (DEVANAGARI.test(t)) { refused++; continue; }
      take.set(f.i, { ...w, w: t, orig: w.orig ?? w.w, by: 'claude' });
      continue;
    }
    if (!((w.p != null && w.p < UNSURE) || known.has(letters(t))) || similarity(w.w, t) < 0.4) { refused++; continue; }
    counted++;
    take.set(f.i, { ...w, w: t, orig: w.orig ?? w.w, p: 0.7, by: 'claude' });
  }
  if (counted > MAX_SHARE * words.length) {
    for (const [i, v] of take) if (v.p === 0.7 && !(hinglish && DEVANAGARI.test(words[i].w))) { take.delete(i); refused++; }
  }
  return { words: words.map((w, i) => take.get(i) || w), changed: take.size, refused };
}

export const CORRECT_SYSTEM = 'You correct the word list of a speech-to-text program. Reply with only a JSON list. No other text and no tool use.';
export function correctPrompt(words, { lang, notes = '', brandWords = [], hinglish = false }) {
  return [
    'A program wrote down the speech of a video, one word for each number. Some words are wrong. "?" marks a word that is not certain.',
    'Return a JSON list with only the changes: [{"i":11,"w":"Well,"}]. Return [] when nothing is wrong.',
    '- One number is one word. Do not add, remove, join or split words. Do not change the meaning, the grammar or the style of the speaker.',
    '- Change a word only when it is marked "?" or when it is a wrong form of a brand word or a word from the notes. The new word must sound like the old word.',
    hinglish ? '- Also write each Hindi word that is in Devanagari letters in Latin letters, as people type Hinglish (for example "धीरे" becomes "dheere"). One word stays one word.' : '',
    `Language: ${lang || 'auto'}.`,
    brandWords.length ? `Brand words: ${brandWords.join(', ')}` : '',
    notes ? `Notes of the user (use them only for the spelling of words):\n"""\n${notes.replace(/"""/g, '"')}\n"""` : '',
    'The words:',
    words.map((w) => `${w.i}${w.p != null && w.p < UNSURE ? '?' : ''}:${w.w}`).join(' '),
  ].filter(Boolean).join('\n');
}

const dataFile = (dir) => path.join(dir, 'face-data.json');
const readData = (dir) => JSON.parse(fs.readFileSync(dataFile(dir), 'utf8'));
function saveData(dir, data) { const s = JSON.stringify(data); fs.writeFileSync(dataFile(dir), s, { mode: 0o600 }); fs.writeFileSync(`${dataFile(dir)}.gz`, zlib.gzipSync(s), { mode: 0o600 }); }

/** The correction pass on face-data.json. Never fatal: without Claude the words stay as they are. */
export async function correctWords(ctx, dir, a) {
  const data = readData(dir), hinglish = a.lang === 'hinglish', special = [...a.brandWords, a.notes];
  const hindi = hinglish && data.words.some((w) => DEVANAGARI.test(w.w));
  if (!hindi && !data.words.some((w) => w.p != null && w.p < UNSURE) && !a.brandWords.length && !a.notes) return 0;
  try {
    const r = await runClaude({ preset: 'ask', model: 'sonnet', system: CORRECT_SYSTEM, timeoutSec: 180, prompt: correctPrompt(data.words, { ...a, hinglish: hindi }) },
      { P: ctx.P, jobDir: ctx.dir, signal: ctx.signal, onSpawn: ctx.onSpawn, authCheck: ctx.authCheck, ai: ctx.ai });
    ctx.claudeUsage = addUsage(ctx.claudeUsage, r.usage);
    const fixes = parseFixes(r.text);
    if (!fixes) { ctx.log('warn', 'Words: the answer of the correction pass was not usable. The words stay as they are.'); return 0; }
    const x = applyFixes(data.words, fixes, { special, hinglish: hindi });
    if (x.changed) saveData(dir, { ...data, words: x.words });
    ctx.log('info', `Words: ${x.changed} corrected, ${x.refused} correction(s) refused`);
    return x.changed;
  } catch (e) {
    if (e.type === 'canceled' || ctx.signal.aborted) throw new JobError('canceled', 'Canceled.');
    if (e.usage) ctx.claudeUsage = addUsage(ctx.claudeUsage, e.usage);
    ctx.log('warn', `Words: no correction pass (${e.type || 'error'}). The words stay as they are.`);
    return 0;
  }
}

// ── speech to text ──────────────────────────────────────────────────────────────────────────────────────────────
/** ElevenLabs scribe_v1 with word times → the answer, or null when it did not work (the Mac then tries by itself). */
export async function scribe(ctx, wav, key, lang) {
  const flac = path.join(ctx.dir, 'speech.flac');   // no delay at the start, as MP3 has: the word times stay exact
  try {
    const r = await runProcess(ctx.P.ffmpeg, ['-nostdin', '-y', '-v', 'error', '-i', wav, '-ar', '16000', '-ac', '1', '-c:a', 'flac', flac],
      { env: wrapperEnv(), timeoutMs: ctx.t.ffTimeoutMs, signal: ctx.signal, onSpawn: ctx.onSpawn });
    if (r.aborted) throw new JobError('canceled', 'Canceled.');
    if (r.code !== 0) { if (isDiskFull(r.stderr)) throw stop('disk_full'); throw new Error('the sound could not be packed'); }
    for (let i = 0; i < 3; i++) {
      const form = new FormData();
      form.append('model_id', STT_MODEL); form.append('timestamps_granularity', 'word'); form.append('tag_audio_events', 'false');
      if (lang === 'en' || lang === 'hi' || lang === 'hinglish') form.append('language_code', lang === 'en' ? 'en' : 'hi');
      form.append('file', new Blob([fs.readFileSync(flac)], { type: 'audio/flac' }), 'speech.flac');
      let status = 0;
      try {
        const res = await fetch(`${ctx.t.elevenApi}/v1/speech-to-text`, { method: 'POST', body: form, headers: { 'xi-api-key': key, Accept: 'application/json', 'User-Agent': 'reelcreator' },
          signal: AbortSignal.any([ctx.signal, AbortSignal.timeout(ctx.t.sttTimeoutMs)]) });
        status = res.status;
        if (res.ok) { const j = await res.json(); if (Array.isArray(j.words)) return j; throw new Error('no words in the answer'); }
        await res.arrayBuffer().catch(() => null);
      } catch (e) { if (ctx.signal.aborted) throw new JobError('canceled', 'Canceled.'); if (status && status < 500) { ctx.log('warn', 'ElevenLabs gave an answer without words.'); return null; } }
      if (status && status !== 429 && status < 500) { ctx.log('warn', `ElevenLabs could not write down the speech (HTTP ${status}).`); return null; }
      if (i < 2) await ctx.sleep(ctx.t.sttRetryMs ?? 2000 * (i + 1));
    }
    ctx.log('warn', 'ElevenLabs did not answer.');
    return null;
  } catch (e) {
    if (e.type === 'canceled' || e.type === 'disk_full') throw e;
    if (ctx.signal.aborted) throw new JobError('canceled', 'Canceled.');
    ctx.log('warn', `ElevenLabs: ${e.message}`);
    return null;
  } finally { fs.rmSync(flac, { force: true }); }
}

/** The missing models of `names`. The first one is necessary. Without the second one the words have no comparison. */
async function speechModels(ctx, names) {
  const need = names.filter((n) => !haveSpeechModel(ctx, n));
  if (!need.length) return;
  const d = await runFace(ctx, ['doctor'], { timeoutMs: 60_000 });
  if (d.stt && d.stt.program === false) throw stop('stt_missing');   // no program: the model has no use
  for (const n of need) {
    const small = n === 'small'; let shown = -1;
    try {
      const r = await getSpeechModel(ctx, n, { onProgress: (done, total) => {
        const p = 5 * Math.floor(20 * done / total); if (p === shown) return;   // each 5%: every text is also a log line
        shown = p;
        ctx.progress('words', `Download in progress: speech model${small ? ' 2' : ''}, ${p}% of ${Math.round(total / 1e6)} MB (one time)`, 41 + Math.floor(p * 0.07) + (small ? 8 : 0));
      } });
      ctx.log('info', `Speech model${small ? ' 2' : ''}: ready (${Math.round(r.downloaded / 1e6)} MB came now)`);
    } catch (e) {
      if (e.type === 'canceled' || (!small && !haveSpeechModel(ctx, 'small'))) throw e;
      if (!small) { ctx.log('warn', `${e.message} The smaller model writes down the words.`); continue; }
      ctx.log('warn', `Speech model 2 is not here: ${e.message} The words have no comparison.`);
    }
  }
}

export async function run(ctx) {
  const { P, dir } = ctx, a = cleanPrepare(ctx.data), prep = path.join(dir, 'prep');
  if (!fs.existsSync(faceTool(P))) throw stop('agent_update');
  needDisk(ctx);
  let end = Date.now() + (ctx.t.faceTimeoutMs ?? 20 * 60_000);
  const left = () => { const ms = end - Date.now(); if (ms <= 0) throw stop('timeout'); return ms; };
  const face = (steps, args = [], onEvent) => runFace(ctx, ['prepare', ...args, '--out', prep, '--lang', a.lang, '--steps', steps, ...(a.graphicsOnly ? ['--graphics-only'] : [])], { timeoutMs: left(), onEvent, label: `face prepare (${steps})` });
  const t0 = Date.now(), took = {}; let at = t0;
  const lap = (k) => { took[k] = Math.round((Date.now() - at) / 100) / 10; at = Date.now(); };

  ctx.progress('download', 'Getting your video', 0);
  const src = path.join(dir, `source.${a.source.ext}`);
  try { await fetchCapped(a.source.url, src, { cap: MAX_SOURCE, size: a.source.size, sha256: a.source.sha256, label: 'video', signal: ctx.signal, retryMs: ctx.t.serverRetryMs }); }
  catch (e) {
    if (isDiskFull(e.message)) throw stop('disk_full');
    if (e.type === 'not_found') throw stop('source_deleted', 'The original video is deleted. To change a cut, upload it again.');
    throw e;
  }
  lap('download');
  fs.mkdirSync(prep, { recursive: true, mode: 0o700 });

  ctx.progress('normalize', 'Making a clean copy', 10);
  await face('normalize', [src]); lap('normalize');
  ctx.progress('sound', 'Cleaning the sound', 30);
  await face('sound'); lap('sound');
  fs.rmSync(src, { force: true });   // the clean copy has everything now

  ctx.progress('words', 'Writing down the words', 40);
  const key = ctx.secrets.elevenKey || '';
  const answer = key ? await scribe(ctx, path.join(prep, 'clean.wav'), key, a.lang) : null;
  if (answer) {
    const f = path.join(dir, 'words.in.json'); fs.writeFileSync(f, JSON.stringify(answer), { mode: 0o600 });
    try { await face('words', ['--words', f]); } finally { fs.rmSync(f, { force: true }); }
    ctx.log('info', 'Words: ElevenLabs');
  } else {
    if (key) ctx.log('info', 'Words: this Mac writes them down by itself');
    // The time of a model download does not count for the time limit of this job. Its state shows in the progress.
    const models = async (names) => {
      const from = Date.now();
      try { await speechModels(ctx, names); } finally { const ms = Date.now() - from; end += ms; took.models = Math.round((took.models || 0) * 10 + ms / 100) / 10; at += ms; }
    };
    await models(a.lang === 'en' ? ['turbo', 'small'] : ['turbo']);
    await face('words');
    // the engine compares two models for English only, so the second one downloads when this clip is in English
    if (a.lang === 'auto' && !haveSpeechModel(ctx, 'small') && ((JSON.parse(fs.readFileSync(path.join(prep, 'state.json'), 'utf8')).probe || {}).lang) === 'en') {
      await models(['small']);
      if (haveSpeechModel(ctx, 'small')) { ctx.progress('words', 'Comparing the words with the second model', 57); await face('words'); }
    }
  }
  ctx.progress('words', 'Checking the words', 58);
  await correctWords(ctx, prep, a); lap('words');

  ctx.progress('face', 'Following the face and the hands', 65);
  await face('face'); lap('face');
  ctx.progress('cuts', 'Finding the pauses', 85);
  const done = await face('cuts'); lap('cuts');

  const data = readData(prep), probe = JSON.parse(fs.readFileSync(path.join(prep, 'probe.json'), 'utf8'));
  const result = {
    probe: Object.fromEntries(['dur', 'w', 'h', 'fps', 'rotation', 'hdr', 'lufs', 'lang'].map((k) => [k, probe[k] ?? null])),
    words: data.words.map((w, i) => ({ i, w: w.w, s: w.s, e: w.e, p: w.p ?? null, ...(w.by ? { by: w.by } : {}), ...(w.orig ? { orig: w.orig } : {}) })),
    cuts: data.cuts.map((c) => ({ id: c.id, s: c.s, e: c.e, why: c.why, on: c.on !== false })),
    ...(Array.isArray(data.takes) && data.takes.length ? { takes: data.takes } : {}),   // repeated takes: a key of its own, so an older server ignores them and all words stay
    people: ((data.track && data.track.people) || []).map((p) => ({ id: p.id, share: p.share, cx: p.cx ?? null })),
    warnings: Array.isArray(done.warnings) ? done.warnings : data.warnings || [],
    files: FILES.map((f) => f[0]),
  };
  for (const [name] of FILES) if (!fs.existsSync(path.join(prep, name))) throw new JobError('internal', `The engine did not write ${name}.`);
  for (const f of fs.readdirSync(prep)) if (!FILES.some((x) => x[0] === f)) fs.rmSync(path.join(prep, f), { recursive: true, force: true });
  keepInCache(P, a.id, 'clip.mp4', path.join(prep, 'clip.mp4'));
  fs.writeFileSync(path.join(dir, 'result.json'), JSON.stringify(result), { mode: 0o600 });
  ctx.log('result', `Ready: ${result.words.length} words, ${result.cuts.filter((c) => c.on).length} cuts, ${(result.takes || []).length} repeated take group(s), ${result.people.length} person(s), ${Math.round((Date.now() - t0) / 100) / 10} s (${Object.entries(took).map(([k, v]) => `${k} ${v}`).join(', ')})`);
  await finish(ctx, result);
}

/** The upload, also after a restart of the agent or a lost connection. */
export async function finish(ctx, result) {
  const r = result || JSON.parse(fs.readFileSync(path.join(ctx.dir, 'result.json'), 'utf8'));
  ctx.setStatus('uploading');
  ctx.progress('upload', 'Uploading the clean copy', 90);
  await ctx.upload(FILES.map(([name, kind, contentType]) => ({ name, kind, contentType, path: path.join(ctx.dir, 'prep', name) })));
  await ctx.complete(r);
  ctx.removeWorkDir();
}
export const resume = (ctx) => finish(ctx, null);

