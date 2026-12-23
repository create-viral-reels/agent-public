// "Hindi Natural" (lib/voicebox.mjs HINDI_NATURAL): the recommended Hindi voice of Voicebox. On first use: the free
// disk is checked, the model downloads through Voicebox, the pinned revisions and SHA-256 are checked, the Kokoro clip
// and the profile are made. Automatic picks it for Hindi and Hinglish; a failure falls back to Kokoro. All fake.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import { makeEnv } from './helpers.mjs';
import * as VB from '../lib/voicebox.mjs';
import { voicePlan, studioArgs, hindiNaturalArgs } from '../lib/jobs/studio_render.mjs';

const H = VB.HINDI_NATURAL;
const okHash = async (f) => H.files.find(x => f.includes(x.repo.replace('/', '--')))?.sha256;

/** A fake Hugging Face cache with the pinned snapshot files (sparse, the right size). */
function fakeCache(root, { rev = null } = {}) {
  const cache = path.join(root, 'hf');
  for (const f of H.files) {
    const d = path.join(cache, 'models--' + f.repo.replace('/', '--'));
    fs.mkdirSync(path.join(d, 'blobs'), { recursive: true });
    const blob = path.join(d, 'blobs', f.sha256);
    const fd = fs.openSync(blob, 'w'); fs.ftruncateSync(fd, f.size); fs.closeSync(fd);
    const snap = path.join(d, 'snapshots', rev || f.rev); fs.mkdirSync(snap, { recursive: true });
    fs.symlinkSync(path.relative(snap, blob), path.join(snap, f.file));
  }
  return cache;
}

function fakeApi(cache, { downloaded = false, profiles = [] } = {}) {
  const calls = []; const st = { downloaded, profiles: [...profiles] };
  const server = http.createServer((req, res) => {
    let body = ''; req.on('data', (c) => { body += c; }); req.on('end', () => {
      calls.push(`${req.method} ${req.url}`);
      const j = (o, code = 200) => { res.writeHead(code, { 'content-type': 'application/json' }); res.end(JSON.stringify(o)); };
      if (req.url === '/models/cache-dir') return j({ path: cache });
      if (req.url === '/models/status') return j({ models: [{ model_name: 'chatterbox-tts', engine: 'chatterbox', downloaded: st.downloaded, downloading: false, available: true, size_mb: 2589 }, { model_name: 'kokoro', engine: 'kokoro', downloaded: true }] });
      if (req.url === '/models/download') { st.downloaded = true; return j({ message: 'started' }); }
      if (req.url === '/profiles' && req.method === 'GET') return j(st.profiles);
      if (req.url === '/profiles' && req.method === 'POST') { const p = { id: 'prof-1', name: JSON.parse(body).name, sample_count: 0 }; st.profiles.push(p); return j(p); }
      if (/^\/profiles\/prof-1\/samples$/.test(req.url)) { st.profiles[0].sample_count = 1; st.sample = body; return j({ id: 's1' }); }
      if (req.url === '/v1/audio/speech') { st.speech = JSON.parse(body); res.writeHead(200, { 'content-type': 'audio/wav' }); return res.end(Buffer.alloc(2000, 1)); }
      j({});
    });
  });
  return new Promise(r => server.listen(0, '127.0.0.1', () => r({ server, calls, st, env: { CVR_VOICEBOX_BASE: `http://127.0.0.1:${server.address().port}` } })));
}
const bigDisk = () => ({ bavail: 100 * 1024, bsize: 1024 * 1024 });   // 100 GB free

test('hindi natural: first use downloads, checks the pinned weights, makes the profile from the Kokoro clip; then reuses it', async () => {
  const E = makeEnv(), cache = fakeCache(E.root), api = await fakeApi(cache);
  try {
    assert.equal(VB.hindiNaturalReady(E.P), false);
    let told = null;
    const r = await VB.ensureHindiNatural(E.P, { env: api.env, statfs: bigDisk, hash: okHash, sleep: async () => {}, onDownload: (n, mb) => { told = [n, mb]; } });
    assert.deepEqual(r, { voice: 'prof-1', downloaded: true });
    assert.deepEqual(told, ['Chatterbox Multilingual', H.mb]);
    assert.ok(api.calls.includes('POST /models/download'));
    assert.equal(api.st.speech.voice, 'kokoro:hf_alpha'); assert.equal(api.st.speech.input, H.refText);
    assert.match(api.st.sample, /name="reference_text"/); assert.ok(api.st.sample.includes(H.refText));
    assert.equal(VB.hindiNaturalReady(E.P), true);
    // second use: no download, no new profile, no hashing (the checked files are remembered)
    api.calls.length = 0;
    const r2 = await VB.ensureHindiNatural(E.P, { env: api.env, statfs: bigDisk, hash: async () => { throw new Error('hashed again'); } });
    assert.deepEqual(r2, { voice: 'prof-1', downloaded: false });
    assert.ok(!api.calls.some(c => /download|POST \/profiles/.test(c)), api.calls.join(','));
  } finally { api.server.close(); E.cleanup(); }
});

test('hindi natural: low disk, another revision and a checksum mismatch stop with a plain message', async () => {
  const E = makeEnv();
  try {
    const api = await fakeApi(fakeCache(E.root));
    try {
      await assert.rejects(VB.ensureHindiNatural(E.P, { env: api.env, statfs: () => ({ bavail: 2 * 1024, bsize: 1024 * 1024 }), hash: okHash }), /not enough free disk.*needs about 6\.0 GB free, this Mac has 2\.0 GB/);
      assert.ok(!api.calls.includes('POST /models/download'));
      await assert.rejects(VB.ensureHindiNatural(E.P, { env: api.env, statfs: bigDisk, hash: async () => 'f'.repeat(64), sleep: async () => {} }), /checksum mismatch/);
      assert.equal(VB.hindiNaturalReady(E.P), false);
    } finally { api.server.close(); }
    const E2 = makeEnv();
    try {
      const api2 = await fakeApi(fakeCache(E2.root, { rev: 'abcdef1234567890' }), { downloaded: true });
      try { await assert.rejects(VB.ensureHindiNatural(E2.P, { env: api2.env, statfs: bigDisk, hash: okHash }), /not at the pinned revision 0356577 \(this Mac has abcdef1\)/); }
      finally { api2.server.close(); }
    } finally { E2.cleanup(); }
  } finally { E.cleanup(); }
});

test('hindi natural: caps list it first (download size until ready) and hide its own profile', async () => {
  const E = makeEnv(), app = path.join(E.root, 'Voicebox.app'), macos = path.join(app, 'Contents', 'MacOS');
  fs.mkdirSync(macos, { recursive: true }); fs.writeFileSync(path.join(macos, 'voicebox-server'), '#!/bin/sh\n', { mode: 0o755 });
  fs.writeFileSync(path.join(app, 'Contents', 'Info.plist'), '<plist><dict><key>CFBundleShortVersionString</key><string>0.7.3</string></dict></plist>');
  const server = http.createServer((req, res) => {
    res.writeHead(200, { 'content-type': 'application/json' });
    if (req.url === '/v1/audio/voices') return res.end(JSON.stringify({ data: [{ id: 'kokoro:hf_alpha', name: 'Alpha', language: 'hi', engine: 'kokoro', kind: 'preset' }, { id: 'prof-1', name: H.profile, language: 'hi', engine: 'chatterbox', kind: 'cloned' }] }));
    res.end('{"status":"healthy"}');
  });
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  try {
    const env = { CVR_VOICEBOX_APP: app, CVR_VOICEBOX_BASE: `http://127.0.0.1:${server.address().port}` };
    const info = await VB.voiceboxInfo(E.P, env);
    assert.deepEqual(info.voices.map(v => v.id), ['cvr:hindi-natural', 'kokoro:hf_alpha']);
    assert.deepEqual(info.voices[0], { id: 'cvr:hindi-natural', name: 'Hindi Natural', language: 'hi', engine: 'chatterbox', kind: 'preset', recommended: 'hi', downloadMb: H.mb });
    // once it is ready, nothing to download
    fs.writeFileSync(path.join(E.P.root, 'state', 'hindi-natural.json'), JSON.stringify({ files: H.files.map(f => ({ rev: f.rev, sha256: f.sha256 })) }));
    assert.equal((await VB.voiceboxInfo(E.P, env)).voices[0].downloadMb, 0);
  } finally { server.close(); E.cleanup(); }
});

test('hindi natural: Automatic picks it for Hindi and Hinglish, a chosen voice stays, a failure falls back to Kokoro', async () => {
  const base = { style: 'signature-glass', lenSec: 30, voiceProvider: 'voicebox' };
  const ok = { ensureHindiNatural: async () => ({ voice: 'prof-1', downloaded: false }) };
  const logs = []; const ctx = (vb) => ({ P: {}, log: (k, t) => logs.push([k, t]), voicebox: vb });
  for (const lang of ['hi', 'hinglish']) {
    const p = voicePlan(studioArgs({ ...base, lang }));
    assert.equal(p.vbVoice, 'cvr:hindi-natural'); assert.equal(p.vbAuto, true);
    assert.deepEqual((await hindiNaturalArgs(ctx(ok), p)).slice(2), ['--provider', 'voicebox', '--voice', 'prof-1', '--lang', 'hi']);
  }
  const en = voicePlan(studioArgs({ ...base, lang: 'en' }));
  assert.equal(en.vbVoice, null); assert.deepEqual(await hindiNaturalArgs(ctx(ok), en), en.args);
  const chosen = voicePlan(studioArgs({ ...base, lang: 'hi', voiceboxVoice: 'kokoro:hm_omega' }));
  assert.deepEqual(await hindiNaturalArgs(ctx(ok), chosen), chosen.args);
  const picked = voicePlan(studioArgs({ ...base, lang: 'hi', voiceboxVoice: 'cvr:hindi-natural' }));
  assert.equal(picked.vbAuto, false);
  assert.deepEqual((await hindiNaturalArgs(ctx(ok), picked)).slice(2), ['--provider', 'voicebox', '--voice', 'prof-1', '--lang', 'hi']);
  const bad = { ensureHindiNatural: async () => { throw new Error('not enough free disk'); } };
  assert.deepEqual((await hindiNaturalArgs(ctx(bad), picked)).slice(2), ['--provider', 'voicebox', '--lang', 'hi']);
  assert.ok(logs.some(([k, t]) => k === 'warn' && /Kokoro Hindi voice/.test(t) && /not enough free disk/.test(t)));
});
