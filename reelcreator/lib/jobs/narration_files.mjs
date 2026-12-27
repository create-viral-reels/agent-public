// The voice files of a campaign reel (SaaS docs/CAMPAIGNS-CONTRACT.md section 7): the pauses of the persona, and the use
// of a voice that the user heard before. narration.mjs makes the voice, studio_render.mjs uses it in the draft and in the
// final reel. This file starts no voice provider.
//
// speech = [{text, pauseMs}]: the words of the script in order, and the silence after each part. The engine speaks long
// connected parts (a voice that says each sentence alone sounds cut). pace() then sets each silence in vo_raw/raw.mp3 and
// moves the word and letter times with it, so the captions stay correct and never show a pause mark.
import fs from 'node:fs';
import path from 'node:path';
import { runProcess, wrapperEnv } from '../env.mjs';
import { JobError } from '../claude.mjs';
import { fetchCapped } from './reel_edit.mjs';
import { sha256File } from './quality.mjs';

export const RAW_FILES = ['raw.mp3', 'words_raw.json', 'alignment_raw.json', 'meta.json'];   // vo_raw/ of the engine
export const FILES = ['vo.mp3', ...RAW_FILES];
export const MAX_PAUSE_MS = 5000;
export const NATURAL_S = 0.42;   // the longest silence without a mark (the engine's own limit, tools/voice.mjs maxGap)
const MAX_BYTES = 60 * 1024 * 1024;
const SHA = /^[0-9a-f]{64}$/, KEY = /^[0-9a-f]{32}$/;
const LIMITS = { speed: [0.5, 2], stability: [0, 1], similarity: [0, 1], style: [0, 1], maxGap: [0.05, 12], keepGap: [0.05, 12] };
const readJSON = (f) => JSON.parse(fs.readFileSync(f, 'utf8'));
const r3 = (x) => +x.toFixed(3);

/** voiceSettings → only the known numbers inside their limits. */
export function cleanSettings(v) {
  const out = {};
  for (const [k, [lo, hi]] of Object.entries(LIMITS)) if (v && Number.isFinite(v[k]) && v[k] >= lo && v[k] <= hi) out[k] = v[k];
  return out;
}

export function cleanSpeech(v) {
  if (!Array.isArray(v)) return [];
  return v.slice(0, 400).filter((x) => x && typeof x.text === 'string' && x.text.trim())
    .map((x) => ({ text: x.text.trim(), pauseMs: Number.isInteger(x.pauseMs) ? Math.min(MAX_PAUSE_MS, Math.max(0, x.pauseMs)) : 0 }));
}

/** Lease data.narration → {key, sha256, wordsSha256, files}, or null. A bad one stops the job: no voice is made in its place. */
export function cleanNarration(n) {
  if (n == null) return null;
  const files = n && Array.isArray(n.files) ? n.files.filter((f) => f && FILES.includes(f.name) && /^https?:\/\//.test(f.url) && SHA.test(f.sha256)) : [];
  if (!n || !KEY.test(n.key) || !SHA.test(n.sha256) || !SHA.test(n.wordsSha256) || new Set(files.map((f) => f.name)).size !== FILES.length) {
    throw new JobError('invalid_request', 'The voice of this reel is not complete. Make the voice again.', { retryable: false });
  }
  return { key: n.key, sha256: n.sha256, wordsSha256: n.wordsSha256, files: files.map((f) => ({ name: f.name, url: f.url, sha256: f.sha256, size: Number.isInteger(f.size) ? f.size : null })) };
}

/** Are the 4 files of vo_raw/ there and readable? */
export function rawComplete(dir) {
  try { return fs.statSync(path.join(dir, 'raw.mp3')).size > 512 && RAW_FILES.slice(1).every((f) => readJSON(path.join(dir, f))) && readJSON(path.join(dir, 'words_raw.json')).length > 0; } catch { return false; }
}

/** reel.json "voice" of the project: the values of `v` over what is there. */
export function setVoice(proj, v) {
  const rf = path.join(proj, 'reel.json'), reel = readJSON(rf);
  reel.voice = { ...(reel.voice || {}), ...v };
  fs.writeFileSync(rf, JSON.stringify(reel, null, 2) + '\n');
}

// ── the pauses ──────────────────────────────────────────────────────────────────────────────────────────────
const norm = (s) => String(s).toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/[^\p{L}\p{M}\p{N}]+/gu, '');

/** For each part with a pause: the index of the first timed word AFTER it. The timed words can be written in another way
 *  than the script ("5" → "five"), so this is an alignment of the two lists, not a count. → [{at, ms}] */
export function pauseWords(speech, words) {
  const toks = [], ends = [];
  for (const p of speech) {
    for (const t of p.text.replace(/\[[^\]]*\]/g, ' ').split(/\s+/)) { const n = norm(t); if (n) toks.push(n); }
    if (p.pauseMs > 0 && toks.length) ends.push({ tok: toks.length, ms: p.pauseMs });
  }
  const W = words.map((w) => norm(w.w)), n = toks.length, m = W.length;
  if (!n || !m || !ends.length) return [];
  const cost = Array.from({ length: n + 1 }, (_, i) => { const row = new Uint32Array(m + 1); row[0] = i * 2; return row; });
  for (let j = 0; j <= m; j++) cost[0][j] = j * 2;
  for (let i = 1; i <= n; i++) for (let j = 1; j <= m; j++) cost[i][j] = Math.min(cost[i - 1][j - 1] + (toks[i - 1] === W[j - 1] ? 0 : 3), cost[i - 1][j] + 2, cost[i][j - 1] + 2);
  const at = new Array(n + 1).fill(0);   // at[i] = words used by the first i tokens
  for (let i = n, j = m; i > 0;) {
    at[i] = j;
    if (j > 0 && cost[i][j] === cost[i - 1][j - 1] + (toks[i - 1] === W[j - 1] ? 0 : 3)) { i--; j--; }
    else if (j > 0 && cost[i][j] === cost[i][j - 1] + 2) j--;
    else i--;
  }
  const by = new Map();
  for (const e of ends) { const k = at[e.tok]; if (k > 0 && k < m) by.set(k, Math.max(by.get(k) || 0, e.ms)); }
  return [...by].map(([k, ms]) => ({ at: k, ms })).sort((x, y) => x.at - y.at);
}

/** The silences to change: [{a, b, T, at?}] in seconds of the raw file. T = the new length. */
export function plan(words, pauses, silences, dur, { speed = 1, natural = NATURAL_S } = {}) {
  const free = silences.filter((s) => s.a > words[0].s && s.b < Math.min(dur - 0.02, words.at(-1).e)), ops = [];
  for (const p of pauses) {
    const L = words[p.at - 1], R = words[p.at], g = (L.e + R.s) / 2;
    // the silence that belongs to this place: the nearest one between the two words (word times are not exact)
    let best = null;
    for (const s of free) {
      const mid = (s.a + s.b) / 2, d = s.a <= g && s.b >= g ? 0 : Math.min(Math.abs(s.a - g), Math.abs(s.b - g));
      if (mid < L.s || mid > R.e || d > 0.6) continue;
      const score = d - Math.min(0.3, s.b - s.a);   // a long silence is more probably the end of the part
      if (!best || score < best.score) best = { s, score };
    }
    const T = p.ms / 1000 * speed;   // the engine changes the speed after this step
    if (best) { free.splice(free.indexOf(best.s), 1); ops.push({ a: best.s.a, b: best.s.b, T, at: p.at }); }
    else ops.push({ a: g, b: g, T, at: p.at });
  }
  const cap = natural * speed;
  for (const s of free) if (s.b - s.a > cap + 0.02) ops.push({ a: s.a, b: s.b, T: cap });
  ops.sort((x, y) => x.a - y.a || x.b - y.b);
  return ops.filter((o, i) => !i || o.a >= ops[i - 1].b);
}

/** ops → {pieces: [{p, q, pad}], start(t), end(t)}: the parts of the raw file that stay, the silence after each of them,
 *  and the new time of the start or the end of a word. */
export function timeline(ops, dur) {
  const pieces = []; let from = 0;
  for (const o of ops) {
    const L = o.b - o.a, c = (o.a + o.b) / 2, half = Math.min(L, o.T) / 2;
    const q = o.T < L ? o.a + half : c, next = o.T < L ? o.b - half : c;
    pieces.push({ p: from, q, pad: Math.max(0, o.T - L), cut: L < 0.02 }); from = next;
  }
  pieces.push({ p: from, q: dur, pad: 0 });
  let t = 0; for (const x of pieces) { x.t = t; t += x.q - x.p + x.pad; }
  const end = (s) => { const x = pieces.find((y) => s <= y.q + 1e-9) || pieces.at(-1); return x.t + Math.max(0, Math.min(s, x.q) - x.p); };
  const start = (s) => { let x = pieces[0]; for (const y of pieces) if (s >= y.p - 1e-9) x = y; return x.t + (s >= x.q - 1e-9 && x !== pieces.at(-1) ? x.q - x.p + x.pad : s - x.p); };
  return { pieces, start, end, dur: t };
}

/** The new word times. At each changed silence the word before ends and the word after starts at the edge of the sound. */
export function moveWords(words, ops, tl) {
  const W = words.map((w) => ({ ...w }));
  for (const o of ops) {
    const mid = (o.a + o.b) / 2, k = o.at ?? W.findIndex((w) => (w.s + w.e) / 2 > mid);
    if (!(k > 0)) continue;
    if (o.a > W[k - 1].s + 0.04) W[k - 1].e = Math.min(W[k - 1].e, o.a);
    if (o.b < W[k].e - 0.04) W[k].s = Math.max(W[k].s, o.b);
  }
  const out = W.map((w) => ({ ...w, s: r3(tl.start(w.s)), e: r3(tl.end(w.e)) }));
  out.forEach((w, i) => { if (i) w.s = Math.max(w.s, out[i - 1].s); w.e = Math.max(w.e, r3(w.s + 0.02)); if (i && out[i - 1].e > w.s) out[i - 1].e = Math.max(r3(out[i - 1].s + 0.01), w.s); });
  return out;
}

const spread = (words) => {   // the letters of each word over its time (engine tools/lib/alignment.mjs lettersFromWords)
  const c = [], s = [], e = [];
  words.forEach((w, i) => {
    const L = [...String(w.w)], dt = (w.e - w.s) / Math.max(1, L.length);
    L.forEach((x, k) => { c.push(x); s.push(r3(w.s + k * dt)); e.push(r3(w.s + (k + 1) * dt)); });
    if (i + 1 < words.length) { c.push(' '); s.push(r3(w.e)); e.push(r3(Math.max(w.e, words[i + 1].s))); }
  });
  return { characters: c, character_start_times_seconds: s, character_end_times_seconds: e };
};

const ff = async (ctx, args) => {
  const r = await runProcess(ctx.P.ffmpeg, ['-hide_banner', '-nostdin', '-nostats', ...args], { env: wrapperEnv(), timeoutMs: 5 * 60_000, signal: ctx.signal, onSpawn: ctx.onSpawn });
  if (r.aborted) throw new JobError('canceled', 'Canceled.');
  if (r.code !== 0) throw new JobError('internal', `ffmpeg could not set the pauses: ${String(r.stderr || '').trim().split('\n').pop().slice(0, 200)}`);
  return r.stderr || '';
};

/** [{a, b}] of the silences of an audio file. */
export async function silencesOf(ctx, file, { db = -38, min = 0.08 } = {}) {
  const t = await ff(ctx, ['-i', file, '-af', `silencedetect=noise=${db}dB:d=${min}`, '-f', 'null', '-']);
  const out = []; let a = null;
  for (const m of t.matchAll(/silence_(start|end): (-?[\d.]+)/g)) { if (m[1] === 'start') a = Math.max(0, +m[2]); else if (a != null) { out.push({ a, b: +m[2] }); a = null; } }
  return out;
}

async function duration(ctx, file) {
  const r = await runProcess(ctx.P.ffprobe, ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', file], { env: wrapperEnv(), timeoutMs: 20_000, signal: ctx.signal });
  return parseFloat(r.stdout) || 0;
}

/**
 * vo_raw/ of `src` with the pauses of the persona into `dst`. Returns the reel.json "voice" values that keep these pauses
 * in the engine's own step: they also go in meta.json, so each later render uses the same ones.
 */
export async function pace(ctx, src, dst, speech, settings) {
  const F = (d, f) => path.join(d, f), speed = settings.speed || 1;
  fs.mkdirSync(dst, { recursive: true, mode: 0o700 });
  let words = readJSON(F(src, 'words_raw.json')), align = readJSON(F(src, 'alignment_raw.json')), changed = 0;
  const meta = readJSON(F(src, 'meta.json')), voice = { ...settings, speed };
  if (speech.length) {
    const raw = F(src, 'raw.mp3'), dur = await duration(ctx, raw), marks = speech.map((x) => x.pauseMs).filter((x) => x > 0);
    // a silence without a mark is not longer than the shortest pause of the persona
    const natural = marks.length ? Math.min(0.6, Math.max(0.3, Math.min(...marks) / 1000)) : NATURAL_S;
    const ops = plan(words, pauseWords(speech, words), await silencesOf(ctx, raw), dur, { speed, natural }), tl = timeline(ops, dur);
    const n = tl.pieces.length, fc = tl.pieces.map((x, i) => `[0:a]atrim=${x.p.toFixed(4)}:${x.q.toFixed(4)},asetpts=PTS-STARTPTS`
      + (x.cut ? `,afade=t=out:st=${Math.max(0, x.q - x.p - 0.012).toFixed(4)}:d=0.012` : '') + (i && tl.pieces[i - 1].cut ? ',afade=t=in:d=0.012' : '')
      + (x.pad > 0.0005 ? `,apad=pad_dur=${x.pad.toFixed(4)}` : '') + `[s${i}];`).join('') + tl.pieces.map((_, i) => `[s${i}]`).join('') + `concat=n=${n}:v=0:a=1[o]`;
    await ff(ctx, ['-loglevel', 'error', '-y', '-i', raw, '-filter_complex', fc, '-map', '[o]', '-ac', '1', '-ar', '44100', '-c:a', 'libmp3lame', '-b:a', '320k', F(dst, 'raw.mp3')]);
    const measured = meta.source === 'elevenlabs', before = align;
    words = moveWords(words, ops, tl); changed = ops.length;
    align = measured ? { ...before, character_start_times_seconds: before.character_start_times_seconds.map((x) => r3(tl.start(x))), character_end_times_seconds: before.character_end_times_seconds.map((x, i) => r3(Math.max(tl.end(x), tl.start(before.character_start_times_seconds[i])))) } : spread(words);
    // the engine shortens each gap over maxGap: the pauses are ready now, so it must change none of them
    const gap = Math.max(0, ...words.slice(1).map((w, i) => w.s - words[i].e));
    voice.maxGap = voice.keepGap = Math.min(12, Math.ceil((gap + 0.1) * 100) / 100);
  } else fs.copyFileSync(F(src, 'raw.mp3'), F(dst, 'raw.mp3'));
  meta.cvr = { v: 1, voice };
  for (const [f, j] of [['words_raw.json', words], ['alignment_raw.json', align], ['meta.json', meta]]) fs.writeFileSync(F(dst, f), JSON.stringify(j));
  return { voice, changed };
}

/**
 * The voice files of vo_raw/ → audio/vo.mp3 and build/words.json, by the engine's --reuse step. The step gets no key, and
 * the files are there, so it cannot start a voice provider. studio(args) runs the engine. Returns the two hashes.
 */
export async function reuse(proj, studio) {
  const raw = path.join(proj, 'vo_raw');
  if (!rawComplete(raw)) throw new JobError('internal', 'The files of the voice are not complete.');
  const meta = readJSON(path.join(raw, 'meta.json'));
  if (!['elevenlabs', 'voicebox'].includes(meta.provider) || meta.draft) throw new JobError('invalid_request', 'The Mac voice is only for private drafts.', { retryable: false });
  setVoice(proj, { provider: meta.provider, ...cleanSettings(meta.cvr && meta.cvr.voice) });
  await studio(['voice', path.basename(proj), '--reuse']);
  return hashes(proj);
}

export const hashes = (proj) => ({ sha256: sha256File(path.join(proj, 'audio', 'vo.mp3')), wordsSha256: sha256File(path.join(proj, 'build', 'words.json')) });

/** The voice that the user heard, in this project (the draft and the final reel). It makes no voice: a file that does not
 *  load, or other word times, stop the job. */
export async function useNarration(ctx, proj, n, studio) {
  for (const f of n.files) {
    const to = f.name === 'vo.mp3' ? path.join(ctx.dir, 'narration', 'vo.mp3') : path.join(proj, 'vo_raw', f.name);
    try { await fetchCapped(f.url, to, { cap: MAX_BYTES, size: f.size, sha256: f.sha256, label: 'voice of this reel', signal: ctx.signal }); }
    catch (e) {
      if (e.type === 'canceled') throw e;
      throw new JobError(e.type || 'internal', `The voice that you heard did not load, so the reel was not made. ${e.message}`, { retryable: e.retryable });
    }
  }
  const got = await reuse(proj, studio);
  if (got.wordsSha256 !== n.wordsSha256) throw new JobError('bad_output', 'The word times of the voice changed, so the reel was not made. Make the voice again.', { retryable: false });
  // another ffmpeg build writes other bytes for the same sound: the approved file itself goes in the reel
  if (got.sha256 !== n.sha256) fs.copyFileSync(path.join(ctx.dir, 'narration', 'vo.mp3'), path.join(proj, 'audio', 'vo.mp3'));
  return checkNarration(proj, n);
}

/** {key, sha256, wordsSha256} of the voice in this project. Another voice than the one of the user stops the job. */
export function checkNarration(proj, n) {
  const h = hashes(proj);
  if (h.sha256 !== n.sha256 || h.wordsSha256 !== n.wordsSha256) throw new JobError('bad_output', 'The voice in this reel is not the voice that you heard. Try again.', { retryable: false });
  return { key: n.key, ...h };
}
