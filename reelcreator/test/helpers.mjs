// Test environment: a temp ROOT with fake cvr-claude / claude / cvr-reel / ffmpeg / ffprobe, a temp state dir,
// file keystore and log dir. Nothing touches the real ~/Library or Keychain.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { paths, tunables } from '../lib/config.mjs';

export const HERE = path.dirname(fileURLToPath(import.meta.url));
export const FIX = path.join(HERE, 'fixtures');
export const NODE = process.execPath;

// The library folder of lib/library.mjs is read from process.env first: a shell value of RC_LIBRARY_DIR must never
// send test reels to the real ~/Movies. Each test env writes its own <stateDir>/library-dir in the temp dir.
delete process.env.RC_LIBRARY_DIR;

function wrapper(file, fakeDir, script, pre = '') {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, `#!/bin/sh\n${pre}FAKE_DIR='${fakeDir}' exec '${NODE}' '${script}' "$@"\n`, { mode: 0o755 });
}

/**
 * opts: {browserPassthrough: true, ffmpeg: 'fake'|'real'|'none', engine: true, claude: true}
 * Returns {root, env, P, t, fakeDir, config(obj), calls(), cleanup()}
 */
export function makeEnv(opts = {}) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'rc-test-'));
  const fakeDir = path.join(root, 'fake');
  fs.mkdirSync(fakeDir, { recursive: true });
  const env = {
    ...process.env,
    CVR_ROOT: path.join(root, 'CVR'),
    RC_STATE_DIR: path.join(root, 'state'),
    RC_LOG_DIR: path.join(root, 'logs'),
    RC_KEYSTORE_DIR: path.join(root, 'keys'),
    RC_BACKOFF_BASE_MS: '50', RC_BACKOFF_MAX_MS: '300', RC_POLL_TIMEOUT_MS: '5000',
    RC_PROGRESS_MIN_MS: '50', RC_LOGIN_SETTLE_MS: '50', RC_STATUS_EVERY_MS: '600000',
    RC_NO_OPEN: '1',
    STUDIO_MODELS_DIR: path.join(root, 'models'), RC_SPEECH_MODELS: '{}',   // no speech model download in a test
    ...(opts.env || {}),
  };
  const P = paths(env);
  for (const d of [P.bin, P.workspace, P.claudeHome]) fs.mkdirSync(d, { recursive: true });
  // the reel library (lib/library.mjs) goes to the temp dir, never to ~/Movies
  fs.mkdirSync(P.stateDir, { recursive: true });
  if (!fs.existsSync(path.join(P.stateDir, 'library-dir'))) fs.writeFileSync(path.join(P.stateDir, 'library-dir'), path.join(root, 'library'));
  if (opts.claude !== false) {
    const pre = opts.browserPassthrough === false ? '' : '# passes BROWSER through (W6)\n';
    wrapper(P.cvrClaude, fakeDir, path.join(FIX, 'fake-claude.mjs'), pre);
    wrapper(P.claudeBin, fakeDir, path.join(FIX, 'fake-claude.mjs'));
  }
  if (opts.engine !== false) {
    wrapper(P.cvrReel, fakeDir, path.join(FIX, 'fake-cvr-reel.mjs'));
    fs.mkdirSync(path.join(P.engineDir, 'styles', 'headline-slam'), { recursive: true });
    fs.writeFileSync(path.join(P.engineDir, 'styles', 'headline-slam', 'style.json'), '{}');
    fs.writeFileSync(path.join(P.engineDir, 'cli.mjs'), '');
    fs.writeFileSync(path.join(P.engineDir, 'package.json'), '{"version":"0.1.0"}');
  }
  const ff = opts.ffmpeg || 'fake';
  if (ff === 'fake') {
    fs.mkdirSync(path.dirname(P.ffmpeg), { recursive: true });
    fs.writeFileSync(P.ffmpeg, `#!/bin/sh\nFAKE_DIR='${fakeDir}' exec '${NODE}' '${path.join(FIX, 'fake-ffmpeg.mjs')}' ffmpeg "$@"\n`, { mode: 0o755 });
    fs.writeFileSync(P.ffprobe, `#!/bin/sh\nFAKE_DIR='${fakeDir}' exec '${NODE}' '${path.join(FIX, 'fake-ffmpeg.mjs')}' ffprobe "$@"\n`, { mode: 0o755 });
  } else if (ff === 'real') {
    const real = path.join(os.homedir(), 'Library', 'Application Support', 'CreateViralReels', 'runtime', 'ffmpeg');
    fs.mkdirSync(path.dirname(P.ffmpeg), { recursive: true });
    fs.symlinkSync(path.join(real, 'ffmpeg'), P.ffmpeg);
    fs.symlinkSync(path.join(real, 'ffprobe'), P.ffprobe);
  }
  const config = (obj) => fs.writeFileSync(path.join(fakeDir, 'config.json'), JSON.stringify(obj));
  const readLines = (f) => { try { return fs.readFileSync(path.join(fakeDir, f), 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l)); } catch { return []; } };
  config({});
  return {
    root, env, P, t: tunables(env), fakeDir, config,
    calls: () => readLines('calls.jsonl'),
    reelCalls: () => readLines('reel-calls.jsonl'),
    ffCalls: () => readLines('ff-calls.jsonl'),
    setAuth: (a) => fs.writeFileSync(path.join(fakeDir, 'auth.json'), JSON.stringify(a)),
    logText: () => { try { return fs.readdirSync(P.logDir).map((f) => fs.readFileSync(path.join(P.logDir, f), 'utf8')).join('\n'); } catch { return ''; } },
    cleanup: () => fs.rmSync(root, { recursive: true, force: true }),
  };
}

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export function pidAlive(pid) { try { process.kill(pid, 0); return true; } catch (e) { return e.code === 'EPERM'; } }

/** A fake CVR Studio engine in this environment (test/fixtures/fake-studio.mjs). `styles` = {id: style.json}. */
export function addStudio(E, styles = { 'aurora-glass': { name: 'Aurora Glass' }, 'comic-pop': { name: 'Comic Pop' } }) {
  const dir = path.join(E.P.engineDir, 'studio'), tools = path.join(dir, 'tools');
  for (const d of [tools, path.join(dir, 'engine'), path.join(dir, 'node_modules', 'playwright'), E.P.nodeDir]) fs.mkdirSync(d, { recursive: true });
  fs.symlinkSync(NODE, path.join(E.P.nodeDir, 'node'));
  fs.copyFileSync(path.join(FIX, 'fake-studio.mjs'), path.join(tools, 'studio.mjs'));
  fs.copyFileSync(path.join(FIX, 'face-time.js'), path.join(dir, 'engine', 'face-time.js'));
  fs.writeFileSync(path.join(dir, 'package.json'), '{"type":"module"}');
  fs.writeFileSync(path.join(tools, 'fake-dir'), E.fakeDir);
  for (const f of ['face.mjs', 'scenes.mjs']) fs.writeFileSync(path.join(tools, f), '');
  fs.writeFileSync(path.join(dir, 'node_modules', 'playwright', 'package.json'), '{}');
  for (const [id, st] of Object.entries(styles)) { fs.mkdirSync(path.join(dir, 'styles', id), { recursive: true }); fs.writeFileSync(path.join(dir, 'styles', id, 'style.json'), JSON.stringify(st)); }
  const set = (o) => fs.writeFileSync(path.join(E.fakeDir, 'studio.json'), JSON.stringify(o));
  set({});
  return { set, calls: () => { try { return fs.readFileSync(path.join(E.fakeDir, 'studio-calls.jsonl'), 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l)); } catch { return []; } } };
}
