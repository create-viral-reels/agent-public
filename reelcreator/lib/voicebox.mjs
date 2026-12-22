// Voicebox (https://voicebox.sh, github.com/jamiepine/voicebox): the free, open-source voice studio that the agent
// installs next to itself (setup.sh install_voicebox) for the "Voicebox (on your Mac)" voice. Personal use.
//   app      ROOT/runtime/voicebox/Voicebox.app (setup.sh), else a copy the owner installed in /Applications
//   server   Voicebox.app/Contents/MacOS/voicebox-server: started headless for a voice job (no window), stopped after it
//   state    ROOT/state/voicebox.json {state: installing|ready|failed|skipped, reason, version, at} (written by setup.sh)
//   voices   GET /v1/audio/voices of the running server, kept in ROOT/state/voicebox-voices.json for the caps
// Models download inside Voicebox on first use (Kokoro about 350 MB); nothing is downloaded at install.
// CVR_VOICEBOX_APP, CVR_VOICEBOX_BASE and CVR_VOICEBOX_DATA exist for tests.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn, execFileSync } from 'node:child_process';

export const VOICEBOX_VERSION = '0.7.3';   // the pinned release (setup.sh VOICEBOX_VERSION)
export const PORT = 17493;
export const base = (env = process.env) => (env.CVR_VOICEBOX_BASE || `http://127.0.0.1:${PORT}`).replace(/\/+$/, '');
const STATES = ['installing', 'ready', 'failed', 'skipped'];

/** The Voicebox.app to use, or null: the agent's own copy first, then /Applications or ~/Applications. */
export function appPath(P, env = process.env) {
  if (env.CVR_VOICEBOX_APP) return fs.existsSync(env.CVR_VOICEBOX_APP) ? env.CVR_VOICEBOX_APP : null;
  for (const p of [path.join(P.root, 'runtime', 'voicebox', 'Voicebox.app'), '/Applications/Voicebox.app', path.join(os.homedir(), 'Applications', 'Voicebox.app')]) {
    if (fs.existsSync(path.join(p, 'Contents', 'MacOS', 'voicebox-server'))) return p;
  }
  return null;
}
export const serverBin = (app) => path.join(app, 'Contents', 'MacOS', 'voicebox-server');

/** CFBundleShortVersionString of the app, or null. */
export function appVersion(app) {
  if (!app) return null;
  try {
    const t = fs.readFileSync(path.join(app, 'Contents', 'Info.plist'), 'utf8');
    const m = /<key>CFBundleShortVersionString<\/key>\s*<string>([^<]{1,40})<\/string>/.exec(t);
    if (m) return m[1];
  } catch { /* binary plist or missing */ }
  try { return execFileSync('/usr/bin/plutil', ['-extract', 'CFBundleShortVersionString', 'raw', path.join(app, 'Contents', 'Info.plist')], { encoding: 'utf8', timeout: 5000 }).trim().slice(0, 40) || null; } catch { return null; }
}

const stateFile = (P) => path.join(P.root, 'state', 'voicebox.json');
const voicesFile = (P) => path.join(P.root, 'state', 'voicebox-voices.json');
const readJ = (f) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return null; } };

/** The install state that setup.sh wrote: {state, reason, version} or null. */
export function installState(P) {
  const j = readJ(stateFile(P));
  if (!j || !STATES.includes(j.state)) return null;
  return { state: j.state, reason: typeof j.reason === 'string' ? j.reason.slice(0, 300) : null, version: typeof j.version === 'string' ? j.version.slice(0, 40) : null };
}

/** Does the local server answer /health? */
export async function healthy(env = process.env, { timeoutMs = 2500, fetchImpl = fetch } = {}) {
  try { const r = await fetchImpl(base(env) + '/health', { signal: AbortSignal.timeout(timeoutMs) }); return r.ok; } catch { return false; }
}

/** Voices of the running server [{id, name, language, engine, kind}] (at most 80), kept on disk for the next caps. */
export async function fetchVoices(P, env = process.env, { fetchImpl = fetch } = {}) {
  const r = await fetchImpl(base(env) + '/v1/audio/voices', { signal: AbortSignal.timeout(10_000) });
  if (!r.ok) throw new Error(`Voicebox voices: HTTP ${r.status}`);
  const j = await r.json();
  const s = (x, n) => (typeof x === 'string' && x ? x.slice(0, n) : null);
  const list = (Array.isArray(j.data) ? j.data : []).map(v => ({ id: s(v.id, 80), name: s(v.name, 80), language: s(v.language, 12), engine: s(v.engine, 30), kind: s(v.kind, 20) })).filter(v => v.id).slice(0, 80);
  try { fs.mkdirSync(path.dirname(voicesFile(P)), { recursive: true }); fs.writeFileSync(voicesFile(P), JSON.stringify(list)); } catch { /* read-only: fine */ }
  return list;
}
const savedVoices = (P) => { const j = readJ(voicesFile(P)); return Array.isArray(j) ? j.slice(0, 80) : []; };

/**
 * caps.voice.voicebox for /hello: {installed, running, version, state, reason, voices}.
 * state: ready (installed), installing, failed (reason), skipped (reason), missing (nothing yet).
 */
export async function voiceboxInfo(P, env = process.env, opts = {}) {
  const app = appPath(P, env), st = installState(P), running = app ? await healthy(env, opts) : false;
  let voices = savedVoices(P);
  if (running) { try { voices = await fetchVoices(P, env, opts); } catch { /* keep the saved list */ } }
  const state = app ? 'ready' : st && st.state !== 'ready' ? st.state : 'missing';
  // preview: this agent makes voice samples (job voice_preview, lib/jobs/voice_preview.mjs)
  return { installed: !!app, running, version: app ? appVersion(app) : null, state, reason: !app && st ? st.reason : null, voices, preview: !!app };
}

/**
 * Make sure the server runs for a voice job. Already running (the app is open): used as it is, {started: false}.
 * Else the headless server of the app is started (no window), with the agent as its parent (it exits with the agent):
 * {started: true, stop()}. Throws a plain message when Voicebox is missing or does not start in time.
 */
export async function ensureRunning(P, { env = process.env, log = () => {}, timeoutMs = 180_000, spawnImpl = spawn, fetchImpl = fetch, sleep = (ms) => new Promise(r => setTimeout(r, ms)) } = {}) {
  if (await healthy(env, { fetchImpl, timeoutMs: 10_000 })) return { started: false, stop: async () => {} };
  const app = appPath(P, env);
  if (!app) {
    const st = installState(P);
    throw new Error(st && st.state === 'failed' ? `Voicebox is not installed on this Mac (the install failed: ${st.reason || 'unknown reason'}). Run the connect script again, or pick ElevenLabs.`
      : st && st.state === 'installing' ? 'Voicebox is still installing on this Mac. Try again in a few minutes.'
      : st && st.state === 'skipped' ? `Voicebox is not available on this Mac: ${st.reason || 'skipped'}.`
      : 'Voicebox is not installed on this Mac. Run the connect script again (it installs Voicebox), or pick ElevenLabs.');
  }
  const dataDir = env.CVR_VOICEBOX_DATA || path.join(os.homedir(), 'Library', 'Application Support', 'sh.voicebox.app');
  fs.mkdirSync(dataDir, { recursive: true });
  const bin = serverBin(app), macos = path.dirname(bin);
  log('info', 'Starting Voicebox on this Mac (no window)');
  // its output goes to ROOT/state/voicebox-server.log (new for each start), for a failure report
  let out = 'ignore';
  try { fs.mkdirSync(path.join(P.root, 'state'), { recursive: true }); out = fs.openSync(path.join(P.root, 'state', 'voicebox-server.log'), 'w'); } catch { /* no log */ }
  const child = spawnImpl(bin, ['--data-dir', dataDir, '--port', String(PORT), '--parent-pid', String(process.pid)], {
    cwd: macos, stdio: ['ignore', out, out], detached: false,
    env: { ...env, VOICEBOX_FFMPEG_DIR: macos, VOICEBOX_BACKEND_VARIANT: env.VOICEBOX_BACKEND_VARIANT || 'cpu' },
  });
  if (typeof out === 'number') { try { fs.closeSync(out); } catch { /* closed */ } }
  let exited = null; child.on?.('exit', (code) => { exited = code ?? -1; }); child.on?.('error', (e) => { exited = e.message || 'spawn error'; });
  const t0 = Date.now();
  while (Date.now() - t0 < timeoutMs) {
    if (exited != null) throw new Error(`Voicebox stopped while it started (${exited}). Open the Voicebox app once to check it, or pick ElevenLabs.`);
    if (await healthy(env, { fetchImpl, timeoutMs: 2000 })) {
      log('info', `Voicebox ready in ${((Date.now() - t0) / 1000).toFixed(0)} s`);
      return { started: true, stop: async () => stopServer(child, env, { fetchImpl, sleep }) };
    }
    await sleep(1000);
  }
  try { child.kill('SIGTERM'); } catch { /* gone */ }
  throw new Error(`Voicebox did not start in ${Math.round(timeoutMs / 1000)} s on this Mac. Try again, or pick ElevenLabs.`);
}

async function stopServer(child, env, { fetchImpl, sleep }) {
  try { await fetchImpl(base(env) + '/shutdown', { method: 'POST', signal: AbortSignal.timeout(3000) }); } catch { /* use the signal */ }
  for (let i = 0; i < 10 && child.exitCode == null && child.signalCode == null; i++) await sleep(300);
  if (child.exitCode == null && child.signalCode == null) { try { child.kill('SIGTERM'); } catch { /* gone */ } }
}

// ── shared use of the server: a render's voice step and voice samples can use it at the same time ──────────────────
// The first user starts the server (when it is not open); the last one stops it, only when the agent started it.
const shared = { users: 0, up: null, vb: null, tags: new Map() };

/** Use the Voicebox server: {release()}. tag: 'render' or 'preview' (see users()). opts as ensureRunning. */
export async function hold(P, { tag = 'job', ensure = ensureRunning, ...opts } = {}) {
  shared.users++;
  shared.tags.set(tag, (shared.tags.get(tag) || 0) + 1);
  let done = false;
  const release = async () => {
    if (done) return; done = true;
    shared.users--; shared.tags.set(tag, Math.max(0, (shared.tags.get(tag) || 1) - 1));
    if (shared.users === 0) {
      const vb = shared.vb; shared.vb = null; shared.up = null;
      if (vb && vb.started) await vb.stop().catch(() => {});
    }
  };
  try {
    if (!shared.up) shared.up = ensure(P, opts).then((vb) => { shared.vb = vb; return vb; });
    await shared.up;
  } catch (e) {
    shared.up = null;
    await release();
    throw e;
  }
  return { release };
}
/** How many jobs use the server now, by tag ({render: 1, preview: 0, ...}). */
export const users = () => Object.fromEntries(shared.tags);
export function resetShared() { shared.users = 0; shared.up = null; shared.vb = null; shared.tags.clear(); }

// ── voice samples (lib/jobs/voice_preview.mjs) ─────────────────────────────────────────────────────────────────────
async function vcall(env, p, { method = 'GET', body, raw = false, timeoutMs = 120_000, fetchImpl = fetch } = {}) {
  let r;
  try {
    r = await fetchImpl(base(env) + p, { method, headers: body ? { 'Content-Type': 'application/json' } : undefined, body: body ? JSON.stringify(body) : undefined, signal: AbortSignal.timeout(timeoutMs) });
  } catch (e) { throw new Error(e && e.name === 'TimeoutError' ? `Voicebox did not answer in ${Math.round(timeoutMs / 1000)} s` : 'Voicebox is not running on this Mac.'); }
  if (!r.ok) {
    const t = (await r.text().catch(() => '')).slice(0, 600); let m = t;
    try { const j = JSON.parse(t); m = (j.error && j.error.message) || (typeof j.detail === 'string' ? j.detail : JSON.stringify(j.detail || j)); } catch { /* text */ }
    const e = new Error(`Voicebox answered ${r.status}: ${String(m).slice(0, 300)}`); e.status = r.status; throw e;
  }
  return raw ? Buffer.from(await r.arrayBuffer()) : r.json();
}

/** Make sure the voice model of an engine is downloaded (Voicebox fetches it once). onDownload(name, mb) is told. */
export async function ensureModel(engine, { env = process.env, fetchImpl = fetch, onDownload = () => {}, timeoutMs = 45 * 60_000, every = 3000, sleep = (ms) => new Promise(r => setTimeout(r, ms)) } = {}) {
  if (!engine) return null;
  const list = async () => {
    let r; try { r = await vcall(env, '/models/status', { timeoutMs: 30_000, fetchImpl }); } catch (e) { if (e.status === 404) return []; throw e; }
    return (Array.isArray(r.models) ? r.models : []).filter(m => m && m.engine === engine && !/^whisper/.test(String(m.model_name)));
  };
  let ms = await list();
  if (!ms.length) return null;
  const have = ms.find(m => m.downloaded); if (have) return { model: have.model_name, downloaded: false };
  const pick = ms.find(m => m.available !== false) || ms[0];
  if (pick.available === false) throw new Error(`Voicebox cannot use ${pick.display_name || pick.model_name} on this Mac: ${pick.unavailable_reason || 'not available'}`);
  onDownload(pick.display_name || pick.model_name, pick.size_mb ? Math.round(pick.size_mb) : null);
  if (!pick.downloading) await vcall(env, '/models/download', { method: 'POST', body: { model_name: pick.model_name }, timeoutMs: 30_000, fetchImpl });
  const t0 = Date.now(); let idle = 0, retried = false;
  while (Date.now() - t0 < timeoutMs) {
    await sleep(every);
    ms = await list(); const m = ms.find(x => x.model_name === pick.model_name);
    if (m && m.downloaded) return { model: pick.model_name, downloaded: true };
    idle = m && !m.downloading ? idle + 1 : 0;
    if (idle >= 5) {
      if (retried) throw new Error(`Voicebox could not download ${pick.display_name || pick.model_name}. Check the internet connection of this Mac.`);
      retried = true; idle = 0; await vcall(env, '/models/download', { method: 'POST', body: { model_name: pick.model_name }, timeoutMs: 30_000, fetchImpl });
    }
  }
  throw new Error(`The Voicebox voice model did not finish downloading in ${Math.round(timeoutMs / 60000)} minutes.`);
}

/** Speak text with a voice: WAV bytes (OpenAI-compatible POST /v1/audio/speech of the local server). */
export async function speak(text, voice, { env = process.env, fetchImpl = fetch, timeoutMs = 5 * 60_000 } = {}) {
  const buf = await vcall(env, '/v1/audio/speech', { method: 'POST', body: { model: 'tts-1', input: text, voice, response_format: 'wav', speed: 1 }, raw: true, timeoutMs, fetchImpl });
  if (buf.length < 100) throw new Error('Voicebox gave back no audio.');
  return buf;
}
