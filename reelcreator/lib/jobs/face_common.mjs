// Shared parts of the face video jobs (face_prepare.mjs, face_render.mjs, restyle.mjs): the engine commands
// `studio face …`, the free disk rule, the local cache and the logs without private text.
// The contract is docs/FACE-VIDEO-CONTRACT.md in the SaaS repo.
import fs from 'node:fs';
import path from 'node:path';
import { JobError } from '../claude.mjs';
import { runProcess, wrapperEnv } from '../env.mjs';
import { mask } from '../mask.mjs';
import { cloneFile, cloneTree, sha256File } from './quality.mjs';

export const FACE_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const LAYOUTS = ['auto', 'full', 'split', 'window'];
const PERSON = /^(auto|p\d{1,2})$/;
const SHA = /^[0-9a-f]{64}$/;
const GB = 2 ** 30;

// The server has the texts for the user (reels_api/face_video.py TEXTS). These are the same texts for the job log.
export const STOP_TEXT = {
  too_short: 'This video is shorter than 3 seconds.',
  too_long: 'This video is too long. Use one up to 3:00 minutes.',
  bad_video: 'We could not read this video. Export it as MP4 and upload it again.',
  no_sound: 'This video has no sound that we can use.',
  no_speech: 'No speech in this video. Check that the microphone was on.',
  no_face: 'We could not find a face. You can make the reel with graphics only.',
  stt_missing: 'This Mac cannot write down speech yet. Connect ElevenLabs, or update the Mac agent.',
  disk_full: 'Your Mac needs 5 GB of free space.',
  agent_update: 'Your Mac needs an update for face videos.',
  timeout: 'The Mac took too long. Try again.',
};
const RETRY = new Set(['stt_missing', 'disk_full', 'agent_update', 'timeout', 'no_face']);
export const stop = (type, message) => new JobError(type, message || STOP_TEXT[type] || type, { retryable: RETRY.has(type) });

export const freeBytes = (dir) => { try { const s = fs.statfsSync(dir); return s.bavail * s.bsize; } catch { return null; } };
/** A face job needs 5 GB of free disk. */
export function needDisk(ctx) {
  const free = freeBytes(ctx.dir);
  if (free != null && free < (ctx.t.faceMinDiskGb ?? 5) * GB) throw stop('disk_full');
}
export const isDiskFull = (s) => /ENOSPC|no space left on device/i.test(String(s || ''));

export const faceTool = (P) => path.join(P.engineDir, 'studio', 'tools', 'face.mjs');

/** The environment of an engine command: our Node, ffmpeg and whisper-cli, and nothing of the user's shell. */
export function engineEnv(P, extra = {}) {
  return wrapperEnv({
    PATH: [P.nodeDir, path.dirname(P.ffmpeg), '/usr/bin', '/bin', '/usr/sbin', '/sbin'].join(':'),
    STUDIO_FFMPEG: P.ffmpeg, STUDIO_FFPROBE: P.ffprobe, ...whisperEnv(P), ...extra,
  });
}
/** STUDIO_WHISPER_BIN when setup.sh installed whisper-cli; the engine looks in its usual places when it did not. */
export function whisperEnv(P) {
  return { ...(P.whisperBin && fs.existsSync(P.whisperBin) ? { STUDIO_WHISPER_BIN: P.whisperBin } : {}), ...(P.modelsDir ? { STUDIO_MODELS_DIR: P.modelsDir } : {}) };
}

/**
 * `studio face <args> --json` → the last event {event: "done", …}. Never puts a word of the clip in the log.
 * okCodes: exit codes that are an answer (4 = the check is done, but the reel did not pass).
 */
export async function runFace(ctx, args, { cwd, env = {}, timeoutMs, onEvent, label, fullEnv = null } = {}) {
  const { P } = ctx, name = label || `face ${args[0]}`;
  let last = null, error = null;
  const r = await runProcess(path.join(P.nodeDir, 'node'), [path.join(P.engineDir, 'studio', 'tools', 'studio.mjs'), 'face', ...args, '--json'], {
    cwd: cwd || ctx.dir, env: fullEnv || engineEnv(P, env), timeoutMs, signal: ctx.signal, onSpawn: ctx.onSpawn,
    onLine: (l) => {
      if (!l.startsWith('{')) { if (onEvent) onEvent({ event: 'text', text: l }); return; }
      let e; try { e = JSON.parse(l); } catch { return; }
      if (e.event === 'done') last = e; else if (e.event === 'error') error = e; else if (onEvent) onEvent(e);
    },
  });
  if (r.aborted) throw new JobError('canceled', 'Canceled.');
  if (r.timedOut) throw stop('timeout');
  if (r.code === 0 && last) return last;
  const tech = mask(String((error && error.message) || r.stderr || r.stdout || `exit ${r.code}`)).split(ctx.dir).join('<job>').trim().split('\n').slice(-3).join(' | ').slice(0, 400);
  if (isDiskFull(tech) || isDiskFull(r.stderr)) throw stop('disk_full');
  if (r.code === 3 && error && STOP_TEXT[error.type]) throw stop(error.type, error.type === 'too_long' && /\d:\d\d/.test(tech) ? tech : undefined);
  throw new JobError('internal', `${name} failed: ${tech}`);
}

// ── lease data ──────────────────────────────────────────────────────────────────────────────────────────────────
const bad = (m) => new JobError('invalid_request', `face: ${m}`, { retryable: false });
const text = (v, n) => (typeof v === 'string' ? v.replace(/\r\n?/g, '\n').trim().slice(0, n) : '');
export const cleanFile = (f, what, { need = true } = {}) => {
  if (f == null && !need) return null;
  if (!f || typeof f.url !== 'string' || !/^https?:\/\//.test(f.url) || !Number.isInteger(f.size) || f.size <= 0) throw bad(`${what} is missing`);
  return { url: f.url, size: f.size, sha256: typeof f.sha256 === 'string' && SHA.test(f.sha256) ? f.sha256 : null };
};
const LANGS = ['auto', 'en', 'hi', 'hinglish'];

/** face_prepare lease data → checked values. */
export function cleanPrepare(d) {
  if (!d || typeof d !== 'object' || !FACE_ID.test(String(d.faceVideoId || ''))) throw bad('faceVideoId is missing');
  const o = d.options && typeof d.options === 'object' ? d.options : {};
  const ext = String((d.source && d.source.ext) || 'mp4').toLowerCase();
  return {
    id: d.faceVideoId.toLowerCase(), source: { ...cleanFile(d.source, 'the video'), ext: ['mov', 'mp4', 'webm', 'm4v'].includes(ext) ? ext : 'mp4' },
    lang: LANGS.includes(o.lang) ? o.lang : 'auto', notes: text(o.notes, 2000), graphicsOnly: o.graphicsOnly === true,
    brandWords: (Array.isArray(d.brandWords) ? d.brandWords : []).map((w) => text(w, 60)).filter(Boolean).slice(0, 40),
  };
}

/** Lease data.face of a render → checked values, or null when the reel has no face. */
export function cleanFace(f) {
  if (f == null) return null;
  if (typeof f !== 'object' || Array.isArray(f) || !FACE_ID.test(String(f.faceVideoId || ''))) throw bad('faceVideoId is missing');
  if (!Array.isArray(f.words) || f.words.length < 1 || !f.words.every((w) => w && typeof w.w === 'string' && Number.isFinite(w.s) && Number.isFinite(w.e))) throw bad('the words are missing');
  const cuts = (Array.isArray(f.cuts) ? f.cuts : []).filter((c) => c && Number.isFinite(c.s) && Number.isFinite(c.e) && c.e > c.s);
  const out = {
    id: f.faceVideoId.toLowerCase(), layout: LAYOUTS.includes(f.layout) ? f.layout : 'auto', person: PERSON.test(String(f.person)) ? f.person : 'auto',
    words: f.words, cuts, lang: LANGS.includes(f.lang) ? f.lang : null, notes: text(f.notes, 2000), graphicsOnly: f.graphicsOnly === true,
    clip: cleanFile(f.clip, 'the clip', { need: false }), cut: cleanFile(f.cut, 'the cut clip', { need: false }), data: cleanFile(f.data, 'the face data'),
  };
  if (!out.clip && !out.cut) throw stop('source_deleted', 'The original video is deleted. To change a cut, upload it again.');
  return out;
}

// ── the local cache: <state>/face-cache/<faceVideoId>/, 24 hours ────────────────────────────────────────────────
export const cacheDir = (P, id) => { if (!P.faceCache || !FACE_ID.test(String(id || ''))) return null; return path.join(P.faceCache, String(id).toLowerCase()); };
export function dropCache(P, id) { const d = cacheDir(P, id); if (d) { try { fs.rmSync(d, { recursive: true, force: true }); } catch { /* the next pass */ } } }

/** Delete the caches that nobody used for ttlMs. `busy` = ids of jobs that run now. */
export function sweepCache(P, ttlMs, busy = new Set(), now = Date.now()) {
  let names = []; try { names = fs.readdirSync(P.faceCache); } catch { return 0; }
  let n = 0;
  for (const id of names) {
    const d = path.join(P.faceCache, id);
    try { if (!busy.has(id) && now - fs.statSync(d).mtimeMs >= ttlMs) { fs.rmSync(d, { recursive: true, force: true }); n++; } } catch { /* gone */ }
  }
  return n;
}
/** Keep a file in the cache. Never fatal: the cache only saves a download. */
export function keepInCache(P, id, name, src) {
  const d = cacheDir(P, id); if (!d) return;
  try {
    fs.mkdirSync(d, { recursive: true, mode: 0o700 });
    if (fs.statSync(src).isDirectory()) cloneTree(src, path.join(d, name)); else cloneFile(src, path.join(d, name));
    fs.utimesSync(d, new Date(), new Date());
  } catch { try { fs.rmSync(path.join(d, name), { recursive: true, force: true }); } catch { /* next pass */ } }
}
/** Copy a cached file to dest when its sha256 is the wanted one. */
export function fromCache(P, id, name, want, dest) {
  const d = cacheDir(P, id), f = d && path.join(d, name);
  if (!f || !want || !fs.existsSync(f) || sha256File(f) !== want) return false;
  cloneFile(f, dest);
  return true;
}

/** The job log of a face reel must not hold the transcript: Claude's texts and the text of its edits stay out. */
export function quietLog(log, ws) {
  return (kind, t) => {
    const s = String(t ?? '').split(ws).join('<ws>');
    if (kind === 'claude') return;
    if (kind === 'tool' || kind === 'warn') {
      const file = /"(?:file_path|path)":"([^"]{1,300})"/.exec(s), m = /^(\w+)(?:[ :]|$)/.exec(s), name = m ? m[1] : 'tool';
      if (/^(Edit|Write|MultiEdit)\b/.test(s)) { log(kind, file ? `${name} ${file[1]}` : name); return; }
      if (/^(Grep|Glob)\b/.test(s)) { log(kind, name); return; }
      if (kind === 'warn') { log(kind, /failed/.test(s) ? `${name} failed` : /^Blocked/.test(s) ? 'A command of Claude was blocked' : 'Claude: a warning'); return; }
      const cmd = /"command":"([^"]{1,200})"/.exec(s);
      log(kind, name === 'Bash' ? `Bash ${cmd ? cmd[1] : ''}`.trim() : /^Read /.test(s) ? s : name);
      return;
    }
    log(kind, kind === 'error' ? s.replace(/:.*$/s, '') : s);
  };
}
