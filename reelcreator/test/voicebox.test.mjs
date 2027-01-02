// Voicebox on this Mac (lib/voicebox.mjs, setup.sh install_voicebox): detect, caps, start/stop for a voice job,
// the voice plan. Everything is fake: a temp Voicebox.app, a local HTTP server as its API, a fake tarball for setup.sh.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import crypto from 'node:crypto';
import { EventEmitter } from 'node:events';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { makeEnv } from './helpers.mjs';
import * as VB from '../lib/voicebox.mjs';
import { collectCaps } from '../lib/caps.mjs';
import { voicePlan, studioArgs, voiceSummary } from '../lib/jobs/studio_render.mjs';

const SETUP = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..', 'setup.sh');

function fakeApp(root, version = '0.7.3') {
  const app = path.join(root, 'Voicebox.app'), macos = path.join(app, 'Contents', 'MacOS');
  fs.mkdirSync(macos, { recursive: true });
  fs.writeFileSync(path.join(macos, 'voicebox-server'), '#!/bin/sh\nexit 0\n', { mode: 0o755 });
  fs.writeFileSync(path.join(app, 'Contents', 'Info.plist'), `<?xml version="1.0"?><plist><dict><key>CFBundleShortVersionString</key>\n<string>${version}</string></dict></plist>`);
  return app;
}
function fakeApi() {
  const calls = [];
  const server = http.createServer((req, res) => {
    calls.push(req.url);
    res.writeHead(200, { 'content-type': 'application/json' });
    if (req.url === '/health') return res.end('{"status":"healthy"}');
    if (req.url === '/v1/audio/voices') return res.end(JSON.stringify({ data: [{ id: 'kokoro:hf_alpha', name: 'Alpha', language: 'hi', engine: 'kokoro', kind: 'preset' }, { id: 'p-1', name: 'My clone', language: 'en', engine: 'chatterbox', kind: 'cloned' }, { name: 'no id' }] }));
    if (req.url === '/shutdown') return res.end('{}');
    res.end('{}');
  });
  return new Promise(r => server.listen(0, '127.0.0.1', () => r({ server, calls, url: `http://127.0.0.1:${server.address().port}` })));
}
const DOWN = 'http://127.0.0.1:9';

test('voicebox detect: missing, install state from setup.sh, installed + running with voices (kept for later)', async () => {
  const E = makeEnv(); const env = { CVR_VOICEBOX_APP: path.join(E.root, 'none.app'), CVR_VOICEBOX_BASE: DOWN };
  try {
    assert.deepEqual(await VB.voiceboxInfo(E.P, env), { installed: false, running: false, version: null, state: 'missing', reason: null, voices: [], preview: false });
    fs.mkdirSync(path.join(E.P.root, 'state'), { recursive: true });
    fs.writeFileSync(path.join(E.P.root, 'state', 'voicebox.json'), JSON.stringify({ state: 'failed', reason: 'checksum mismatch', version: '0.7.3' }));
    const f = await VB.voiceboxInfo(E.P, env); assert.equal(f.state, 'failed'); assert.equal(f.reason, 'checksum mismatch');
    const app = fakeApp(E.root), api = await fakeApi();
    try {
      const on = await VB.voiceboxInfo(E.P, { CVR_VOICEBOX_APP: app, CVR_VOICEBOX_BASE: api.url });
      assert.equal(on.installed, true); assert.equal(on.preview, true); assert.equal(on.running, true); assert.equal(on.version, '0.7.3'); assert.equal(on.state, 'ready'); assert.equal(on.reason, null);
      assert.deepEqual(on.voices.map(v => v.id), ['cvr:hindi-natural', 'kokoro:hf_alpha', 'p-1']);
      // not running: the voices seen last time stay in the caps
      const off = await VB.voiceboxInfo(E.P, { CVR_VOICEBOX_APP: app, CVR_VOICEBOX_BASE: DOWN });
      assert.equal(off.running, false); assert.equal(off.voices.length, 3);
    } finally { api.server.close(); }
  } finally { E.cleanup(); }
});

test('voicebox caps: collectCaps reports caps.voice.voicebox', async () => {
  const E = makeEnv();
  const old = { a: process.env.CVR_VOICEBOX_APP, b: process.env.CVR_VOICEBOX_BASE };
  process.env.CVR_VOICEBOX_APP = path.join(E.root, 'none.app'); process.env.CVR_VOICEBOX_BASE = DOWN;
  try {
    const caps = await collectCaps(E.P);
    assert.deepEqual(caps.voice, { narration: false, voicebox: { installed: false, running: false, version: null, state: 'missing', reason: null, voices: [], preview: false }, noteText: { installed: false, v: 1, model: 'whisper large-v3-turbo-q5_0' } });
  } finally {
    for (const [k, v] of [['CVR_VOICEBOX_APP', old.a], ['CVR_VOICEBOX_BASE', old.b]]) { if (v == null) delete process.env[k]; else process.env[k] = v; }
    E.cleanup();
  }
});

test('voicebox start: already running is used as it is; else the headless server starts and stops after the job', async () => {
  const E = makeEnv(), app = fakeApp(E.root), api = await fakeApi();
  try {
    const a = await VB.ensureRunning(E.P, { env: { CVR_VOICEBOX_APP: app, CVR_VOICEBOX_BASE: api.url } });
    assert.equal(a.started, false);
    // not running yet: the fake spawn "starts" the server by pointing the health check at the fake API
    let up = false, spawned = null; const child = new EventEmitter(); child.exitCode = null; child.signalCode = null; child.kill = () => { child.signalCode = 'SIGTERM'; };
    const fetchImpl = (u, o) => fetch(up ? u : u.replace(api.url, DOWN), o);
    const r = await VB.ensureRunning(E.P, { env: { CVR_VOICEBOX_APP: app, CVR_VOICEBOX_BASE: api.url, CVR_VOICEBOX_DATA: path.join(E.root, 'vbdata') }, fetchImpl, sleep: async () => {},
      spawnImpl: (bin, args, o) => { spawned = { bin, args, o }; up = true; return child; } });
    assert.equal(r.started, true);
    assert.equal(spawned.bin, path.join(app, 'Contents', 'MacOS', 'voicebox-server'));
    assert.deepEqual(spawned.args.slice(0, 4), ['--data-dir', path.join(E.root, 'vbdata'), '--port', '17493']);
    assert.equal(spawned.args[5], String(process.pid)); assert.equal(spawned.o.env.VOICEBOX_FFMPEG_DIR, path.dirname(spawned.bin));
    await r.stop();
    assert.ok(api.calls.includes('/shutdown')); assert.equal(child.signalCode, 'SIGTERM');
  } finally { api.server.close(); E.cleanup(); }
});

test('voicebox start: clear messages when missing, still installing, failed, stopped or too slow', async () => {
  const E = makeEnv(), env = { CVR_VOICEBOX_APP: path.join(E.root, 'none.app'), CVR_VOICEBOX_BASE: DOWN };
  try {
    await assert.rejects(VB.ensureRunning(E.P, { env }), /not installed on this Mac/);
    fs.mkdirSync(path.join(E.P.root, 'state'), { recursive: true });
    fs.writeFileSync(path.join(E.P.root, 'state', 'voicebox.json'), '{"state":"installing"}');
    await assert.rejects(VB.ensureRunning(E.P, { env }), /still installing/);
    fs.writeFileSync(path.join(E.P.root, 'state', 'voicebox.json'), '{"state":"failed","reason":"the download failed"}');
    await assert.rejects(VB.ensureRunning(E.P, { env }), /the install failed: the download failed/);
    const app = fakeApp(E.root), env2 = { CVR_VOICEBOX_APP: app, CVR_VOICEBOX_BASE: DOWN, CVR_VOICEBOX_DATA: path.join(E.root, 'd') };
    const dies = () => { const c = new EventEmitter(); c.kill = () => {}; setImmediate(() => c.emit('exit', 3)); return c; };
    await assert.rejects(VB.ensureRunning(E.P, { env: env2, spawnImpl: dies, sleep: (ms) => new Promise(r => setTimeout(r, Math.min(ms, 20))) }), /stopped while it started \(3\)/);
    const hangs = () => { const c = new EventEmitter(); c.kill = () => {}; return c; };
    await assert.rejects(VB.ensureRunning(E.P, { env: env2, spawnImpl: hangs, timeoutMs: 50, sleep: (ms) => new Promise(r => setTimeout(r, 10)) }), /did not start in/);
  } finally { E.cleanup(); }
});

test('voicebox plan: project provider voicebox / system -> studio voice args; checked lease fields; summary', () => {
  const base = { style: 'signature-glass', lang: 'hi', lenSec: 30 };
  const a = studioArgs({ ...base, voiceProvider: 'voicebox', voiceboxVoice: 'kokoro:hf_alpha' });
  assert.equal(a.voiceProvider, 'voicebox'); assert.equal(a.voiceboxVoice, 'kokoro:hf_alpha');
  const p = voicePlan(a, { key: '' });
  assert.equal(p.kind, 'voicebox'); assert.equal(p.voicebox, true); assert.equal(p.draft, false); assert.deepEqual(p.env, {});
  assert.deepEqual(p.args.slice(2), ['--provider', 'voicebox', '--voice', 'kokoro:hf_alpha', '--lang', 'hi']);
  assert.deepEqual(voicePlan(studioArgs({ ...base, lang: 'en', voiceProvider: 'voicebox' })).args.slice(2), ['--provider', 'voicebox', '--lang', 'en']);
  const s = voicePlan(studioArgs({ ...base, voiceProvider: 'system' }), { key: 'k' }); assert.equal(s.kind, 'system'); assert.equal(s.draft, true);
  // ElevenLabs stays as it was
  assert.equal(voicePlan(studioArgs({ ...base, voiceId: 'abc123' }), { key: 'k' }).kind, 'elevenlabs');
  assert.throws(() => studioArgs({ ...base, voiceProvider: 'cloud' }), /voiceProvider/);
  assert.throws(() => studioArgs({ ...base, voiceboxVoice: '$(rm -rf)' }), /voiceboxVoice/);
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'vbsum-')); fs.mkdirSync(path.join(dir, 'build'));
  fs.writeFileSync(path.join(dir, 'build', 'voice.json'), '{"provider":"voicebox","draft":false}');
  assert.deepEqual(voiceSummary(dir, p), { credits: null, creditsLeft: null, draft: false, provider: 'voicebox' });
  fs.rmSync(dir, { recursive: true, force: true });
});

test('setup.sh voicebox-install: sha256 checked, app unpacked, state ready / failed; skip switch', { skip: process.platform !== 'darwin' }, () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'vbsetup-')), root = path.join(tmp, 'CreateViralReels');
  fakeApp(path.join(tmp, 'pkg'));
  const tarball = path.join(tmp, 'vb.tar.gz');
  assert.equal(spawnSync('tar', ['-czf', tarball, '-C', path.join(tmp, 'pkg'), 'Voicebox.app']).status, 0);
  const sha = crypto.createHash('sha256').update(fs.readFileSync(tarball)).digest('hex');
  const run = (env) => spawnSync('bash', [SETUP, 'voicebox-install'], { encoding: 'utf8', env: { PATH: process.env.PATH, HOME: tmp, CVR_ROOT: root, CVR_VOICEBOX_TARBALL: tarball, ...env } });
  const state = () => JSON.parse(fs.readFileSync(path.join(root, 'state', 'voicebox.json'), 'utf8'));
  try {
    let r = run({ CVR_VOICEBOX_SHA256: '0'.repeat(64) });
    assert.equal(r.status, 0, r.stderr); assert.equal(state().state, 'failed'); assert.match(state().reason, /checksum mismatch/);
    assert.ok(!fs.existsSync(path.join(root, 'runtime', 'voicebox', 'Voicebox.app')));
    r = run({ CVR_VOICEBOX_SHA256: sha });
    assert.equal(r.status, 0, r.stderr); assert.equal(state().state, 'ready'); assert.equal(state().version, '0.7.3');
    assert.ok(fs.existsSync(path.join(root, 'runtime', 'voicebox', 'Voicebox.app', 'Contents', 'MacOS', 'voicebox-server')));
    r = run({ CVR_VOICEBOX_SHA256: sha }); assert.match(r.stdout, /already installed/);
    r = run({ CVR_SKIP_VOICEBOX: '1' }); assert.equal(state().state, 'skipped');
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
});

test('setup.sh voicebox-install: a cut download continues from its part file; else the text says that it starts again', { skip: process.platform !== 'darwin' }, async () => {
  const { spawn } = await import('node:child_process');
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'vbcut-')), root = path.join(tmp, 'CreateViralReels');
  fs.writeFileSync(path.join(fakeApp(path.join(tmp, 'pkg')), 'Contents', 'padding.bin'), crypto.randomBytes(6_000_000));
  const tarball = path.join(tmp, 'vb.tar.gz');
  assert.equal(spawnSync('tar', ['-czf', tarball, '-C', path.join(tmp, 'pkg'), 'Voicebox.app']).status, 0);
  const data = fs.readFileSync(tarball), sha = crypto.createHash('sha256').update(data).digest('hex');
  let cuts = 0, cutAt = 0, ranges = true, reqs = [];
  const server = http.createServer((req, res) => {
    const m = /bytes=(\d+)-/.exec(req.headers.range || ''), from = m && ranges ? +m[1] : 0;
    reqs.push(m ? +m[1] : 0);
    if (from >= data.length) { res.writeHead(416); return res.end(); }
    res.writeHead(from ? 206 : 200, { 'content-length': data.length - from, ...(from ? { 'content-range': `bytes ${from}-${data.length - 1}/${data.length}` } : {}) });
    if (cuts > 0) { cuts--; return res.write(data.subarray(from, from + cutAt), () => setTimeout(() => res.destroy(), 50)); }
    res.end(data.subarray(from));
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const run = () => new Promise((done) => {
    let out = ''; const c = spawn('bash', [SETUP, 'voicebox-install'], { env: { PATH: process.env.PATH, HOME: tmp, CVR_ROOT: root, CVR_VOICEBOX_SHA256: sha, CVR_VOICEBOX_TEST_URL: `http://127.0.0.1:${server.address().port}/v.tar.gz` } });
    c.stdout.on('data', (d) => { out += d; }); c.stderr.on('data', (d) => { out += d; }); c.on('close', (code) => done({ code, out }));
  });
  const state = () => JSON.parse(fs.readFileSync(path.join(root, 'state', 'voicebox.json'), 'utf8'));
  const part = path.join(root, 'tmp', `voicebox-${sha.slice(0, 12)}.tar.gz.part`), app = path.join(root, 'runtime', 'voicebox');
  try {
    // the connection stays bad: three tries, each continues, then a clear message and the part stays
    cuts = 3; cutAt = 1_000_000;
    let r = await run();
    assert.equal(r.code, 0, r.out); assert.equal(state().state, 'failed');
    assert.deepEqual(reqs, [0, 1_000_000, 2_000_000]);
    assert.match(state().reason, /the download stopped at 3 MB\. The next try continues from there/);
    assert.equal(fs.statSync(part).size, 3_000_000);
    // "Try again": only the rest comes, and the checksum of the whole file is right
    reqs = []; r = await run();
    assert.match(r.out, /continues at 3 MB/); assert.deepEqual(reqs, [3_000_000]); assert.equal(state().state, 'ready'); assert.ok(!fs.existsSync(part));
    // one cut in the middle: the same run continues by itself
    fs.rmSync(app, { recursive: true }); reqs = []; cuts = 1; r = await run();
    assert.deepEqual(reqs, [0, 1_000_000]); assert.equal(state().state, 'ready');
    // a source that cannot continue: the text says that it starts again
    fs.rmSync(app, { recursive: true }); fs.writeFileSync(part, data.subarray(0, 2_000_000)); ranges = false; reqs = []; r = await run();
    assert.match(r.out, /again from the start \(the source cannot continue/); assert.deepEqual(reqs, [2_000_000, 0]); assert.equal(state().state, 'ready');
    // a damaged part: the checksum finds it, one new download from the start
    ranges = true; fs.rmSync(app, { recursive: true }); fs.writeFileSync(part, Buffer.alloc(2_000_000)); reqs = []; r = await run();
    assert.match(r.out, /again from the start \(the part on this Mac was damaged/); assert.deepEqual(reqs, [2_000_000, 0]); assert.equal(state().state, 'ready');
    // the whole file is there already: no download
    fs.rmSync(app, { recursive: true }); fs.writeFileSync(part, data); reqs = []; r = await run();
    assert.deepEqual(reqs, []); assert.equal(state().state, 'ready');
    // a wrong file from the source: no install and no part stays
    fs.rmSync(app, { recursive: true }); fs.writeFileSync(part.replace(sha.slice(0, 12), 'oldversion00'), 'x'); data[data.length - 1] ^= 1; r = await run();
    assert.equal(state().state, 'failed'); assert.match(state().reason, /checksum mismatch/); assert.deepEqual(fs.readdirSync(path.join(root, 'tmp')).filter((f) => f.endsWith('.part')), []);
  } finally { server.close(); fs.rmSync(tmp, { recursive: true, force: true }); }
});
