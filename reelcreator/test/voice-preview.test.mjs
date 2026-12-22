// Voicebox voice samples (lib/jobs/voice_preview.mjs, SaaS job voice_preview, migration 0023): a fake Voicebox server
// (health, models, speech as WAV), the real ffmpeg of this Mac when it is there (MP3), the shared use of the server
// with a render (lib/voicebox.mjs hold), a batch that stops for a render, and the wiring (slot, handler).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import { makeEnv } from './helpers.mjs';
import * as VB from '../lib/voicebox.mjs';
import * as VP from '../lib/jobs/voice_preview.mjs';
import { HANDLERS } from '../lib/jobs/index.mjs';
import { JOB_SLOT } from '../lib/config.mjs';

const REAL_FF = path.join(os.homedir(), 'Library', 'Application Support', 'CreateViralReels', 'runtime', 'ffmpeg', 'ffmpeg');
const HAVE_FF = fs.existsSync(REAL_FF);
const N1 = 'vb-' + 'a'.repeat(24) + '.mp3', N2 = 'vb-' + 'b'.repeat(24) + '.mp3', N3 = 'vb-' + 'c'.repeat(24) + '.mp3';

function wav(sec = 0.6, rate = 24000) {   // a 16-bit mono sine tone
  const n = Math.round(sec * rate), b = Buffer.alloc(44 + n * 2);
  b.write('RIFF', 0); b.writeUInt32LE(36 + n * 2, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20);
  b.writeUInt16LE(1, 22); b.writeUInt32LE(rate, 24); b.writeUInt32LE(rate * 2, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34);
  b.write('data', 36); b.writeUInt32LE(n * 2, 40);
  for (let i = 0; i < n; i++) b.writeInt16LE(Math.round(8000 * Math.sin(i / rate * 2 * Math.PI * 440)), 44 + i * 2);
  return b;
}
function fakeVoicebox({ downloaded = true, failVoice = null } = {}) {
  const calls = [];
  let dl = downloaded, polls = 0;
  const server = http.createServer((req, res) => {
    let body = ''; req.on('data', (c) => { body += c; });
    req.on('end', () => {
      const j = body ? JSON.parse(body) : null;
      calls.push({ url: req.url, method: req.method, body: j });
      const json = (o, st = 200) => { res.writeHead(st, { 'content-type': 'application/json' }); res.end(JSON.stringify(o)); };
      if (req.url === '/health') return json({ status: 'healthy' });
      if (req.url === '/models/status') { if (!dl && ++polls > 1) dl = true; return json({ models: [{ model_name: 'kokoro-82m', display_name: 'Kokoro 82M', engine: 'kokoro', downloaded: dl, downloading: false, size_mb: 350 }, { model_name: 'whisper-base', engine: 'kokoro', downloaded: false }] }); }
      if (req.url === '/models/download') return json({ ok: true });
      if (req.url === '/v1/audio/speech') {
        if (j.voice === failVoice) return json({ detail: 'Voice not found' }, 404);
        res.writeHead(200, { 'content-type': 'audio/wav' }); return res.end(wav());
      }
      json({});
    });
  });
  return new Promise((r) => server.listen(0, '127.0.0.1', () => r({ server, calls, url: `http://127.0.0.1:${server.address().port}` })));
}
function fakeApp(root) {
  const app = path.join(root, 'Voicebox.app'), macos = path.join(app, 'Contents', 'MacOS');
  fs.mkdirSync(macos, { recursive: true });
  fs.writeFileSync(path.join(macos, 'voicebox-server'), '#!/bin/sh\nexit 0\n', { mode: 0o755 });
  fs.writeFileSync(path.join(app, 'Contents', 'Info.plist'), '<plist><dict><key>CFBundleShortVersionString</key><string>0.7.3</string></dict></plist>');
  return app;
}
function fakeCtx(E, data, extra = {}) {
  const dir = fs.mkdtempSync(path.join(E.root, 'job-'));
  const c = { uploads: [], progress: [], logs: [], result: null, removed: false };
  const ctx = {
    id: 'j1', type: 'voice_preview', data, dir, P: E.P, signal: new AbortController().signal,
    sleep: async () => {}, pauseMs: 0,
    progress: (stage, text, pct) => c.progress.push({ stage, text, pct }),
    log: (kind, text) => c.logs.push({ kind, text }),
    setStatus: () => {},
    upload: async (files) => { for (const f of files) c.uploads.push({ ...f, bytes: fs.readFileSync(f.path) }); },
    complete: async (r) => { c.result = r; },
    removeWorkDir: () => { c.removed = true; },
    ...extra,
  };
  return { ctx, c };
}
const item = (name, voice, lang = 'en', text = 'Hello! This is my voice.') => ({ name, voice, lang, text, engine: voice.split(':')[0] });

test('voice samples: wiring, caps and the checked lease items', () => {
  assert.equal(JOB_SLOT.voice_preview, 'login');
  assert.equal(typeof HANDLERS.voice_preview.run, 'function');
  const ok = VP.cleanItems([item(N1, 'kokoro:af_heart'), { ...item(N2, '$(rm -rf /)') }, { ...item('../x.mp3', 'kokoro:af_x') },
    { ...item(N3, 'kokoro:hf_alpha', 'hindi') }, { ...item(N3, 'kokoro:hf_alpha', 'hi', '   ') }, 'x', null]);
  assert.deepEqual(ok.map((i) => i.name), [N1]);
  assert.equal(VP.cleanItems(Array.from({ length: 999 }, () => item(N1, 'kokoro:af_heart'))).length, VP.MAX_ITEMS);
});

test('voice samples: one sample through a fake Voicebox, MP3 made by ffmpeg, the model downloaded once', { skip: !HAVE_FF && 'no ffmpeg on this Mac' }, async () => {
  const E = makeEnv({ ffmpeg: 'real' }), api = await fakeVoicebox({ downloaded: false }), app = fakeApp(E.root);
  VB.resetShared();
  try {
    const env = { CVR_VOICEBOX_APP: app, CVR_VOICEBOX_BASE: api.url };
    const { ctx, c } = fakeCtx(E, { items: [item(N1, 'kokoro:hf_alpha', 'hi', 'नमस्ते! यह मेरी आवाज़ है।')], batch: false }, { voiceboxEnv: env });
    await VP.run(ctx);
    assert.equal(c.uploads.length, 1);
    assert.equal(c.uploads[0].name, N1); assert.equal(c.uploads[0].kind, 'voice_preview'); assert.equal(c.uploads[0].contentType, 'audio/mpeg');
    const b = c.uploads[0].bytes; assert.ok(b.length > 512 && (b.subarray(0, 3).toString() === 'ID3' || (b[0] === 0xff && (b[1] & 0xe0) === 0xe0)), 'an MP3');
    assert.equal(c.result.samples.length, 1); assert.equal(c.result.samples[0].lang, 'hi'); assert.ok(c.result.samples[0].seconds > 0.3);
    assert.deepEqual(c.result.failed, []); assert.equal(c.result.stopped, null); assert.equal(c.result.version, '0.7.3');
    const speech = api.calls.filter((x) => x.url === '/v1/audio/speech');
    assert.equal(speech.length, 1); assert.deepEqual(speech[0].body, { model: 'tts-1', input: 'नमस्ते! यह मेरी आवाज़ है।', voice: 'kokoro:hf_alpha', response_format: 'wav', speed: 1 });
    assert.equal(api.calls.filter((x) => x.url === '/models/download').length, 1);
    assert.ok(c.progress.some((p) => /Downloading the voice model Kokoro 82M \(about 350 MB\) once/.test(p.text)));
    assert.ok(c.progress.some((p) => p.text === 'Making a sample on your Mac'));
    assert.ok(c.removed);
    assert.deepEqual(VB.users(), { preview: 0 });
  } finally { api.server.close(); E.cleanup(); VB.resetShared(); }
});

test('voice samples: a failed voice fails the single job with the Voicebox message; a batch keeps going', { skip: !HAVE_FF && 'no ffmpeg on this Mac' }, async () => {
  const E = makeEnv({ ffmpeg: 'real' }), api = await fakeVoicebox({ failVoice: 'kokoro:af_gone' }), app = fakeApp(E.root);
  VB.resetShared();
  try {
    const env = { CVR_VOICEBOX_APP: app, CVR_VOICEBOX_BASE: api.url };
    const one = fakeCtx(E, { items: [item(N1, 'kokoro:af_gone')], batch: false }, { voiceboxEnv: env });
    await assert.rejects(VP.run(one.ctx), /Voicebox answered 404: Voice not found/);
    assert.equal(one.c.uploads.length, 0);
    const all = fakeCtx(E, { items: [item(N1, 'kokoro:af_gone'), item(N2, 'kokoro:af_heart'), item(N3, 'kokoro:am_adam')], batch: true }, { voiceboxEnv: env });
    await VP.run(all.ctx);
    assert.deepEqual(all.c.uploads.map((u) => u.name), [N2, N3]);
    assert.deepEqual(all.c.result.failed.map((f) => f.name), [N1]);
    assert.ok(all.c.progress.some((p) => p.text === 'Making sample 3 of 3'));
  } finally { api.server.close(); E.cleanup(); VB.resetShared(); }
});

test('voice samples: a batch stops when a render runs on this Mac (and does not start next to one)', { skip: !HAVE_FF && 'no ffmpeg on this Mac' }, async () => {
  const E = makeEnv({ ffmpeg: 'real' }), api = await fakeVoicebox(), app = fakeApp(E.root);
  VB.resetShared();
  try {
    const env = { CVR_VOICEBOX_APP: app, CVR_VOICEBOX_BASE: api.url };
    let busy = true;
    const a = fakeCtx(E, { items: [item(N1, 'kokoro:af_heart')], batch: true }, { voiceboxEnv: env, renderBusy: () => busy });
    await VP.run(a.ctx);
    assert.equal(a.c.result.stopped, 'render'); assert.equal(a.c.uploads.length, 0);
    assert.equal(api.calls.filter((x) => x.url === '/v1/audio/speech').length, 0);
    busy = false; let n = 0;
    const b = fakeCtx(E, { items: [item(N1, 'kokoro:af_heart'), item(N2, 'kokoro:af_bella'), item(N3, 'kokoro:am_adam')], batch: true },
      { voiceboxEnv: env, renderBusy: () => ++n > 2 });   // a render starts after the first sample
    await VP.run(b.ctx);
    assert.equal(b.c.result.stopped, 'render'); assert.deepEqual(b.c.uploads.map((u) => u.name), [N1]);
    // a single sample (play pressed) is made next to a render
    const s = fakeCtx(E, { items: [item(N2, 'kokoro:af_bella')], batch: false }, { voiceboxEnv: env, renderBusy: () => true });
    await VP.run(s.ctx);
    assert.equal(s.c.uploads.length, 1);
  } finally { api.server.close(); E.cleanup(); VB.resetShared(); }
});

test('voicebox hold: a render and a sample share one server; it stops after the last user, only when started', async () => {
  VB.resetShared();
  let starts = 0, stops = 0;
  const ensure = async () => { starts++; return { started: true, stop: async () => { stops++; } }; };
  const a = await VB.hold({}, { tag: 'render', ensure });
  const b = await VB.hold({}, { tag: 'preview', ensure });
  assert.equal(starts, 1); assert.deepEqual(VB.users(), { render: 1, preview: 1 });
  await a.release(); assert.equal(stops, 0);
  await a.release(); assert.equal(stops, 0);   // a second release does nothing
  await b.release(); assert.equal(stops, 1); assert.deepEqual(VB.users(), { render: 0, preview: 0 });
  // the app was already open: never stopped
  const c = await VB.hold({}, { ensure: async () => ({ started: false, stop: async () => { stops++; } }) });
  await c.release(); assert.equal(stops, 1);
  // a start that fails: the next user tries again
  await assert.rejects(VB.hold({}, { ensure: async () => { throw new Error('Voicebox did not start'); } }), /did not start/);
  const d = await VB.hold({}, { ensure }); assert.equal(starts, 2); await d.release();
  VB.resetShared();
});
