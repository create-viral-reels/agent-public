// narration (SaaS jobs/handlers/narration.py, migration 0028): the full voice of one campaign reel, before its render.
// data = {scriptText, lang, lenSec, voiceId | voiceProvider: voicebox + voiceboxVoice, dialogue?, voiceSettings, speech,
// title, key}. The same voice step as a render (voicePlan, runVoice), then the pauses of the persona (narration_files.mjs).
// No Claude, no picture: the light slot. Uploads vo.mp3 and the 4 files of vo_raw/ (kind narration).
//
// A paid voice is paid one time: the voice of the provider stays in <state>/narration/<key>/ (a week). A second attempt, a
// restart or an update of the app finds it there and does not call the provider again. After the result is sent, only the
// same job can use it: the server can put a job back in the queue also after it answered. Another job with the same key
// is "Make the voice again", so it makes a new voice.
import fs from 'node:fs';
import path from 'node:path';
import { JobError } from '../claude.mjs';
import { runProcess, wrapperEnv, isExecutable } from '../env.mjs';
import { cleanScript } from './render.mjs';
import { lenTimeoutMs } from './common.mjs';
import { parseSpeakers } from './modules.mjs';
import { studioArgs, studioDir, studioEnv, voicePlan, runVoice } from './studio_render.mjs';
import { mask } from '../mask.mjs';
import { RAW_FILES, cleanSettings, cleanSpeech, pace, rawComplete, reuse, setVoice } from './narration_files.mjs';

const NAME = 'reel';
export const KEEP_MS = 7 * 24 * 3600_000;
export const cacheRoot = (P) => path.join(P.stateDir, 'narration');
const readJSON = (f, d = null) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return d; } };

/** A 2D template for the small project: the voice step does not use its look. */
function anyStyle(P) {
  const d = path.join(studioDir(P), 'styles');
  const id = fs.readdirSync(d).sort().find((x) => { const s = readJSON(path.join(d, x, 'style.json')); return s && !(s.requires && s.requires.blender); });
  if (!id) throw new JobError('unavailable', 'The CVR Studio engine is not installed on this Mac. Run the agent setup again.');
  return id;
}

/** The characters and credits that the provider counted (build/credits.jsonl of the engine), or nulls. */
export function charged(file) {
  try {
    const L = fs.readFileSync(file, 'utf8').split('\n').filter(Boolean).map((x) => JSON.parse(x)).filter((x) => x.kind === 'tts');
    const sum = (k) => L.reduce((a, x) => a + (Number.isFinite(x[k]) ? x[k] : 0), 0);
    return L.length ? { chars: sum('chars'), credits: Math.round(sum('credits')) } : { chars: null, credits: null };
  } catch { return { chars: null, credits: null }; }
}

/** Delete the voices of jobs that never finished, after a week. */
export function sweepNarrations(P, now = Date.now(), keep = KEEP_MS) {
  let L = []; try { L = fs.readdirSync(cacheRoot(P)); } catch { return; }
  for (const x of L) { const d = path.join(cacheRoot(P), x); try { if (fs.statSync(d).mtimeMs < now - keep) fs.rmSync(d, { recursive: true, force: true }); } catch { /* the next sweep */ } }
}

async function newProject(ctx, ws, a, script) {
  const { P } = ctx;
  fs.rmSync(ws, { recursive: true, force: true });
  fs.mkdirSync(path.join(ws, '.studio'), { recursive: true, mode: 0o700 });
  fs.symlinkSync(studioDir(P), path.join(ws, 'studio'));
  await engine(ctx, ws, ['new', NAME, '--style', anyStyle(P), '--lang', a.lang]);
  const proj = path.join(ws, 'videos', NAME);
  fs.writeFileSync(path.join(proj, 'script.txt'), script, { mode: 0o600 });
  return proj;
}

async function engine(ctx, ws, args) {   // never with a key
  const { P } = ctx;
  const r = await runProcess(path.join(P.nodeDir, 'node'), [path.join(ws, 'studio', 'tools', 'studio.mjs'), ...args],
    { cwd: ws, env: studioEnv(P, ws), timeoutMs: 10 * 60_000, signal: ctx.signal, onSpawn: ctx.onSpawn });
  if (r.aborted) throw new JobError('canceled', 'Canceled.');
  if (r.timedOut) throw new JobError('timeout', 'The voice step timed out.');
  if (r.code !== 0) throw new JobError('internal', mask(`voice failed: ${(r.stderr || r.stdout || '').trim().split('\n').slice(-2).join(' | ')}`).split(ws).join('<ws>').slice(0, 500));
}

/** The voice of the provider in <cache>/take/ (vo_raw/ before the pauses). Returns false when it was there already. */
async function makeTake(ctx, dir, a, script, settings, speakers) {
  const take = path.join(dir, 'take'), ws = path.join(dir, 'ws'), raw = path.join(ws, 'videos', NAME, 'vo_raw');
  const save = () => {   // rename at the end: a take that exists is complete
    if (!rawComplete(raw)) return false;
    const part = `${take}.part`; fs.rmSync(part, { recursive: true, force: true }); fs.mkdirSync(part, { recursive: true, mode: 0o700 });
    for (const f of RAW_FILES) fs.copyFileSync(path.join(raw, f), path.join(part, f));
    const c = path.join(ws, 'videos', NAME, 'build', 'credits.jsonl'); if (fs.existsSync(c)) fs.copyFileSync(c, path.join(part, 'credits.jsonl'));
    fs.rmSync(take, { recursive: true, force: true }); fs.renameSync(part, take); return true;
  };
  if (rawComplete(take) || save()) return false;   // save(): the app stopped after the provider answered
  const plan = voicePlan(a, { key: ctx.secrets && ctx.secrets.elevenKey || '' });
  if (!plan) throw new JobError('unavailable', 'This voice needs ElevenLabs, and its key did not arrive. Make the voice again.', { retryable: true });
  const proj = await newProject(ctx, ws, a, script);
  setVoice(proj, { ...settings, ...(plan.voicebox ? { provider: 'voicebox' } : { voice_id: a.voiceId }), ...(speakers ? { speakers } : {}) });
  try { await runVoice(ctx, ws, plan, { timeoutMs: lenTimeoutMs(plan.voicebox ? 20 * 60_000 : 10 * 60_000, a.lenSec) }); }
  catch (e) { if (!save() || e.type === 'canceled') throw e; return true; }   // the voice is there: only a later step failed
  if (!save()) throw new JobError('internal', 'The voice step made no voice.');
  return true;
}

export async function run(ctx) {
  const { P } = ctx, d = ctx.data || {};
  const log = (kind, text) => { if (typeof ctx.log === 'function') ctx.log(kind, text); };
  const bad = (m) => new JobError('invalid_request', m, { retryable: false });
  if (!/^[0-9a-f]{32}$/.test(String(d.key || ''))) throw bad('The voice job is not valid.');
  if (d.voiceProvider === 'system' || (!d.voiceId && d.voiceProvider !== 'voicebox')) throw bad('The Mac voice is only for private drafts. Select a free Voicebox voice or an ElevenLabs voice.');
  if (!isExecutable(path.join(P.nodeDir, 'node')) || !fs.existsSync(path.join(studioDir(P), 'tools', 'studio.mjs'))) throw new JobError('unavailable', 'The CVR Studio engine is not installed on this Mac. Run the agent setup again.');
  const a = studioArgs({ style: 'narration', lang: d.lang, lenSec: d.lenSec, voiceId: d.voiceId, voiceProvider: d.voiceProvider, voiceboxVoice: d.voiceboxVoice });
  const script = cleanScript(d.scriptText), settings = cleanSettings(d.voiceSettings), speech = cleanSpeech(d.speech);
  // without a speed the engine takes 1.08 for ElevenLabs and 1 for Voicebox: write it down, so that each render has the same
  settings.speed ??= d.voiceProvider === 'voicebox' ? 1 : 1.08;
  const said = parseSpeakers(d.dialogue), speakers = Object.keys(said).length ? said : null;
  const dir = path.join(cacheRoot(P), d.key);
  const sent = path.join(dir, 'sent');
  if (fs.existsSync(sent) && fs.readFileSync(sent, 'utf8') !== String(ctx.id)) fs.rmSync(dir, { recursive: true, force: true });
  fs.mkdirSync(dir, { recursive: true, mode: 0o700 }); fs.utimesSync(dir, new Date(), new Date());

  ctx.progress('voice', 'Recording the voice on your Mac', 10);
  const made = await makeTake(ctx, dir, a, script, settings, speakers);
  if (!made) log('info', 'The voice of this text is on this Mac already. It is used again: no new voice.');
  ctx.progress('pauses', 'Setting the pauses', 75);
  const ws = path.join(ctx.dir, 'ws'), proj = await newProject(ctx, ws, a, script);
  const p = await pace(ctx, path.join(dir, 'take'), path.join(proj, 'vo_raw'), speech, settings);
  const h = await reuse(proj, (args) => engine(ctx, ws, args));
  const v = readJSON(path.join(proj, 'build', 'voice.json'), {}), meta = readJSON(path.join(proj, 'vo_raw', 'meta.json'), {}), cost = charged(path.join(dir, 'take', 'credits.jsonl'));
  log('info', `Voice: ${v.seconds} s, ${v.words} words, speed ${settings.speed}, ${p.changed} pauses set${cost.chars != null ? `, ${cost.chars} characters` : ''}`);

  ctx.setStatus('uploading');
  ctx.progress('uploading', 'Uploading the voice', 92);
  await ctx.upload([{ name: 'vo.mp3', kind: 'narration', path: path.join(proj, 'audio', 'vo.mp3'), contentType: 'audio/mpeg' },
    ...RAW_FILES.map((f) => ({ name: f, kind: 'narration', path: path.join(proj, 'vo_raw', f), contentType: f.endsWith('.mp3') ? 'audio/mpeg' : 'application/json' }))]);
  fs.writeFileSync(sent, String(ctx.id), { mode: 0o600 });
  await ctx.complete({ key: d.key, seconds: v.seconds, words: v.words, ...h, voice: { provider: v.provider, draft: !!v.draft, name: meta.voice || a.voiceId || null }, chars: cost.chars, credits: cost.credits });
  fs.rmSync(path.join(dir, 'ws'), { recursive: true, force: true });
  ctx.removeWorkDir();
}

// After a restart in `uploading`: the voice is in the cache, so the job does the free steps again and uploads.
export const resume = run;
