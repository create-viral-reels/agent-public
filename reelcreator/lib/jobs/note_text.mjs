// note_text (REVIEW.md "Text on the Mac"): a short voice note -> its text, on this Mac, offline.
// data = {audio:{url, ext}, maxSeconds, langs}. The audio comes from the server (a presigned GET); the words come from
// whisper-cli (the offline speech program of this Mac). No Claude, no engine: the light slot (JOB_SLOT login).
// The text never goes into a log: only the seconds, the language and the number of characters do.
// The files of the note (the audio, the wav, the words) are always deleted, also after an error or a cancel.
import fs from 'node:fs';
import path from 'node:path';
import { JobError } from '../claude.mjs';
import { runProcess, wrapperEnv, isExecutable } from '../env.mjs';
import { fetchCapped } from './reel_edit.mjs';
import { getSpeechModel } from './speech_models.mjs';

export const MAX_AUDIO = 6 * 1024 * 1024;   // the size of a voice note
export const MAX_SECONDS = 60;             // the longest note
export const MAX_TEXT = 2000;              // the longest text
export const MIN_SECONDS = 0.4;             // shorter: no speech
export const SILENCE_DB = -50;              // quieter: no speech
export const NO_PROGRAM = 'This Mac needs the speech program. Run the setup again.';
const EXTS = new Set(['mp3', 'm4a', 'wav', 'webm']);
const LANGS = ['hi', 'gu', 'en'];
const WHISPER_MODEL = 'turbo';
const log = (ctx, kind, text) => { if (typeof ctx.log === 'function') ctx.log(kind, text); };
const canceled = () => new JobError('canceled', 'Canceled.');
const check = (ctx) => { if (ctx.signal && ctx.signal.aborted) throw canceled(); };

/** The checked lease data. Throws JobError invalid_request. */
export function cleanNote(d) {
  const a = d && typeof d === 'object' ? d : {};
  const audio = a.audio && typeof a.audio === 'object' ? a.audio : {};
  const url = typeof audio.url === 'string' ? audio.url.trim() : '';
  const ext = String(audio.ext || '').toLowerCase().replace(/^\./, '');
  if (!/^https?:\/\//i.test(url)) throw new JobError('invalid_request', 'The link of the voice note is missing.', { retryable: false });
  if (!EXTS.has(ext)) throw new JobError('invalid_request', 'The voice note is not an audio file this Mac can read.', { retryable: false });
  const maxSeconds = Number.isInteger(a.maxSeconds) && a.maxSeconds > 0 ? Math.min(a.maxSeconds, MAX_SECONDS) : MAX_SECONDS;
  const langs = Array.isArray(a.langs) ? a.langs.filter((x) => typeof x === 'string' && /^[a-z]{2,3}$/.test(x)).slice(0, 12) : [];
  return { url, ext, maxSeconds, langs: langs.length ? langs : [...LANGS] };
}

// ── the words of the program ─────────────────────────────────────────────────────────────────────────────────
// The known marks of whisper (and of the other programs): they are not words of the note.
const MARKS = new Set(['music', 'applause', 'laughter', 'inaudible', 'silence', 'noise', 'background noise', 'blank audio',
  'crosstalk', 'singing', 'wind noise', 'static', 'beeps', 'bell', 'no speech', 'unintelligible', 'muffled', 'speech',
  'inaudible speech', 'laughter and music', 'whispering', 'clapping']);
const MARK_RE = /[\[(]([^\][()\n]{0,40})[\])]/g;
const normMark = (s) => String(s || '').toLowerCase().replace(/_/g, ' ').replace(/\s+/g, ' ').trim();

/** The same words again and again (whisper loops): one time is enough. */
function withoutLoops(words) {
  const same = (a, b) => a.length === b.length && a.every((w, i) => w === b[i]);
  const out = [];
  let i = 0;
  while (i < words.length) {
    let best = null;
    for (let len = 1; len <= 6 && i + len <= words.length; len++) {
      const phrase = words.slice(i, i + len);
      let n = 0;   // the repeats after the first time
      while (i + (n + 1) * len <= words.length && same(words.slice(i + n * len, i + (n + 1) * len), phrase)) n++;
      if (n >= 3 && (!best || len * (n + 1) > best.len * (best.n + 1))) best = { len, n };
    }
    if (best) { out.push(...words.slice(i, i + best.len)); i += best.len * (best.n + 1); }
    else { out.push(words[i]); i++; }
  }
  return out;
}

/** The text of the program: the marks are gone, the loops are one time, the rest is clean. */
export function cleanText(s) {
  let t = String(s ?? '');
  t = t.replace(/[\u0000-\u001F\u007F]/g, ' ');                       // the control characters
  t = t.replace(MARK_RE, (m, inner) => (MARKS.has(normMark(inner)) ? ' ' : m));   // [music], (music), [BLANK_AUDIO]
  t = t.replace(/\s+/g, ' ').trim();                                   // the spaces joined
  if (!t || !/[\p{L}\p{N}]/u.test(t)) return '';                       // only marks: no words
  t = withoutLoops(t.split(' ')).join(' ');
  if (t.length > MAX_TEXT) t = t.slice(0, t.lastIndexOf(' ', MAX_TEXT) > 0 ? t.lastIndexOf(' ', MAX_TEXT) : MAX_TEXT).trim();
  return t;
}

/**
 * The program that writes down the words. Another program (or a test) can take its place: ctx.noteEngine.
 * transcribe(ctx, wav, {lang}) gives {text, language}.
 */
export const ENGINES = {
  whisper: {
    name: 'whisper',
    model: WHISPER_MODEL,
    ready: (ctx) => isExecutable(ctx.P.whisperBin),
    async transcribe(ctx, wav, { lang = 'auto' } = {}) {
      const P = ctx.P;
      if (!isExecutable(P.whisperBin)) throw new JobError('unavailable', NO_PROGRAM, { retryable: false });
      const model = await getSpeechModel(ctx, WHISPER_MODEL, { onProgress: (done, total) => {
        const pct = Math.floor(100 * done / total);
        ctx.progress('model', `Downloading the speech model (${pct}%, about ${Math.round(total / 1e6)} MB, one time)`, 30 + Math.floor(pct * 0.2));
      } });
      const out = path.join(ctx.dir, 'out');
      const r = await runProcess(P.whisperBin, ['-m', model.file, '-f', wav, '-l', lang, '-oj', '-of', out, '-np', '-nt'],
        { env: wrapperEnv(), timeoutMs: 5 * 60_000, signal: ctx.signal, onSpawn: ctx.onSpawn });
      if (r.aborted) throw canceled();
      if (r.timedOut) throw new JobError('timeout', 'The speech program did not answer in time.');
      if (r.code !== 0) throw new JobError('internal', 'The speech program could not write down the words.');
      let j = null;   // no file or no list of words = a fault, not an empty note
      try { j = JSON.parse(fs.readFileSync(`${out}.json`, 'utf8')); } catch { j = null; }
      if (!j || !Array.isArray(j.transcription)) throw new JobError('internal', 'The speech program gave no words file.');
      const result = j && typeof j === 'object' && j.result && typeof j.result === 'object' ? j.result : {};
      const parts = j && Array.isArray(j.transcription) ? j.transcription : [];   // whisper.cpp: next to `result`, not in it
      const texts = parts.map((x) => (x && typeof x.text === 'string' ? x.text : ''));
      return { text: texts.join(''), language: String(result.language || '').toLowerCase() };
    },
  },
};

/** The program of this job: the one of the lease (a test) or whisper-cli. */
export function engineOf(ctx) {
  const e = ctx && ctx.noteEngine;
  return e && typeof e.transcribe === 'function' ? e : ENGINES.whisper;
}

// ── the sound ───────────────────────────────────────────────────────────────────────────────────────────────
async function toWav(ctx, src, wav, maxSeconds) {
  const tmp = path.join(ctx.dir, 'note16.wav');
  const r = await runProcess(ctx.P.ffmpeg, ['-hide_banner', '-loglevel', 'error', '-nostdin', '-y', '-i', src,
    '-t', String(maxSeconds + 3), '-ar', '16000', '-ac', '1', '-c:a', 'pcm_s16le', tmp],
    { env: wrapperEnv(), timeoutMs: ctx.t.ffTimeoutMs || 120_000, signal: ctx.signal, onSpawn: ctx.onSpawn });
  if (r.aborted) throw canceled();
  if (r.timedOut) throw new JobError('timeout', 'The sound took too long.');
  if (r.code !== 0 || !fs.existsSync(tmp)) throw new JobError('internal', 'The sound could not be made ready.', { retryable: false });
  fs.rmSync(wav, { force: true });          // the download had the same name (a wav note)
  fs.renameSync(tmp, wav);
}

/** The length of the wav in seconds (0 when it cannot be read). */
async function length(ctx, wav) {
  const r = await runProcess(ctx.P.ffprobe, ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', wav],
    { env: wrapperEnv(), timeoutMs: 30_000, signal: ctx.signal });
  if (r.aborted) throw canceled();
  const d = parseFloat(r.stdout);
  return Number.isFinite(d) && d > 0 ? Math.round(d * 10) / 10 : 0;
}

/** True when the note is quiet: no words in it. */
async function isSilent(ctx, wav) {
  const r = await runProcess(ctx.P.ffmpeg, ['-hide_banner', '-nostdin', '-i', wav, '-af', 'volumedetect', '-f', 'null', '-'],
    { env: wrapperEnv(), timeoutMs: 60_000, signal: ctx.signal, onSpawn: ctx.onSpawn });
  if (r.aborted) throw canceled();
  const m = /max_volume:\s*(-?[\d.]+|-?[a-z]+) dB/i.exec(r.stderr || '');
  if (!m) return false;
  const v = String(m[1]).toLowerCase();
  if (v.startsWith('-inf')) return true;
  const db = parseFloat(v);
  return Number.isFinite(db) && db < SILENCE_DB;
}

/** The files of the note: they never stay on this Mac. */
function cleanup(dir) {
  try {
    for (const f of fs.readdirSync(dir)) if (/^note\./.test(f) || /^out\./.test(f)) fs.rmSync(path.join(dir, f), { force: true, recursive: true });
  } catch { /* the folder is gone */ }
}

export async function run(ctx) {
  const { dir } = ctx;
  const a = cleanNote(ctx.data);
  const engine = engineOf(ctx);
  let done = false;
  try {
    if (typeof engine.ready === 'function' && !engine.ready(ctx)) throw new JobError('unavailable', NO_PROGRAM, { retryable: false });
    check(ctx);
    ctx.progress('download', 'Getting the voice note', 5);
    await fetchCapped(a.url, path.join(dir, `note.${a.ext}`), { cap: MAX_AUDIO, label: 'voice note', signal: ctx.signal });
    check(ctx);
    ctx.progress('sound', 'Making the sound ready', 20);
    const wav = path.join(dir, 'note.wav');
    await toWav(ctx, path.join(dir, `note.${a.ext}`), wav, a.maxSeconds);
    const seconds = await length(ctx, wav);
    if (!(seconds > 0)) throw new JobError('internal', 'The voice note could not be read.', { retryable: false });
    let text = '', language = '';
    if (seconds >= MIN_SECONDS && !(await isSilent(ctx, wav))) {
      ctx.progress('words', 'Writing down the words', 50);
      const first = await engine.transcribe(ctx, wav, { lang: 'auto' });
      check(ctx);
      text = first && typeof first.text === 'string' ? first.text : '';
      language = first && typeof first.language === 'string' ? first.language.toLowerCase() : '';
      if (language && !a.langs.includes(language)) {
        // a language we do not expect (ur, mr, pa, ne, sd): try again in Hindi
        ctx.progress('words', 'Writing down the words again', 75);
        const second = await engine.transcribe(ctx, wav, { lang: 'hi' });
        check(ctx);
        if (second && typeof second.text === 'string' && second.text.trim()) {
          text = second.text;
          language = (second.language || 'hi').toLowerCase();
        }
      }
    }
    const out = cleanText(text);
    log(ctx, 'result', `Voice note: ${seconds} s, language ${language || 'none'}, ${out.length} characters`);
    await ctx.complete({ text: out, language, seconds, model: engine.model });
    done = true;
  } finally {
    cleanup(dir);
    if (done) ctx.removeWorkDir();
  }
}

export const resume = run;
