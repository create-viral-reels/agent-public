// reel_transcode (lib/jobs/reel_transcode.mjs): "Make small copy" of an old reel with the fake ffmpeg.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import crypto from 'node:crypto';
import { makeEnv } from './helpers.mjs';
import { run } from '../lib/jobs/reel_transcode.mjs';
import { HANDLERS } from '../lib/jobs/index.mjs';
import { JOB_SLOT } from '../lib/config.mjs';
import { collectCaps } from '../lib/caps.mjs';

const SRC = '0d5e7c1a-2b3c-4d5e-8f90-a1b2c3d4e5f6';

/** A local server that answers GET /video.mp4 with `bytes` (the presigned link of the reel). */
async function serve(bytes) {
  const srv = http.createServer((req, res) => {
    if (req.url !== '/video.mp4') { res.writeHead(404); res.end(); return; }
    res.writeHead(200, { 'Content-Type': 'video/mp4', 'Content-Length': bytes.length });
    res.end(bytes);
  });
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  return { url: `http://127.0.0.1:${srv.address().port}/video.mp4`, close: () => new Promise((r) => srv.close(r)) };
}

function fakeCtx(E, data) {
  const dir = path.join(E.P.jobsDir, crypto.randomUUID());
  fs.mkdirSync(dir, { recursive: true });
  const seen = { uploads: [], complete: null, logs: [], stages: [], status: [] };
  return {
    seen, dir, ctx: {
      id: 'j', P: E.P, t: E.t, dir, data, secrets: {}, signal: new AbortController().signal,
      progress: (s, t) => seen.stages.push(s), log: (k, t) => seen.logs.push([k, t]), setStatus: (s) => seen.status.push(s),
      onSpawn() {}, sleep: async () => {},
      upload: async (files) => { for (const f of files) seen.uploads.push({ ...f, bytes: fs.statSync(f.path).size }); },
      complete: async (r) => { seen.complete = r; },
      removeWorkDir: () => fs.rmSync(dir, { recursive: true, force: true }),
    },
  };
}

test('reel_transcode: registered on the light slot; caps report transcode with ffmpeg', async (t) => {
  assert.equal(typeof HANDLERS.reel_transcode.run, 'function');
  assert.equal(typeof HANDLERS.reel_transcode.resume, 'function');
  assert.equal(JOB_SLOT.reel_transcode, 'login');
  const E = makeEnv();
  t.after(() => E.cleanup());
  const caps = await collectCaps(E.P);
  assert.deepEqual(caps.transcode, { installed: true });
  assert.ok(caps.ffmpeg);
});

test('reel_transcode: download → master + preview (lib/encode.mjs) → upload both → complete {sizes}', async (t) => {
  const E = makeEnv();
  const bytes = crypto.randomBytes(20_000);
  const s = await serve(bytes);
  t.after(async () => { await s.close(); E.cleanup(); });
  const { ctx, seen, dir } = fakeCtx(E, { sourceJobId: SRC, title: 'हनुमान', input: { url: s.url, size: bytes.length, name: 'input.mp4' } });
  await run(ctx);
  // the fake ffmpeg: the master is half the source, the preview a tenth (the same encode as a new reel)
  assert.deepEqual(seen.uploads.map((u) => [u.name, u.kind, u.contentType, u.bytes]),
    [['video.mp4', 'video', 'video/mp4', 10_000], ['preview.mp4', 'preview', 'video/mp4', 2000]]);
  assert.deepEqual(seen.complete, { sizes: { preview: 2000, video: 10_000, original: 20_000 } });
  assert.deepEqual(seen.status, ['uploading']);
  assert.deepEqual([...new Set(seen.stages)], ['download', 'encode', 'uploading']);
  const enc = E.ffCalls ? E.ffCalls() : fs.readFileSync(path.join(E.root, 'fake', 'ff-calls.jsonl'), 'utf8').trim().split('\n').map((l) => JSON.parse(l));
  const encodes = enc.filter((c) => c.tool === 'ffmpeg' && c.args.includes('-c:v'));
  assert.equal(encodes.length, 2, 'one master, one preview');
  assert.ok(encodes[0].args.includes('-b:v') && encodes[1].args.includes('-crf'));
  assert.ok(!fs.existsSync(dir), 'the work dir is removed');
});

test('reel_transcode: a master that is not smaller stays out; a failed preview fails the job; bad input', async (t) => {
  const E = makeEnv();
  const bytes = crypto.randomBytes(5000);
  const s = await serve(bytes);
  t.after(async () => { await s.close(); E.cleanup(); });
  // the master encode fails (falls back to the original): only the preview would be new, but the preview fails too
  E.config({ encodeFail: true });
  const a = fakeCtx(E, { sourceJobId: SRC, input: { url: s.url } });
  await assert.rejects(run(a.ctx), (e) => e.type === 'internal' && /small copy/.test(e.message));
  assert.equal(a.seen.uploads.length, 0);
  assert.equal(a.seen.complete, null);
  // a missing source id, a missing link, a link that answers 404
  await assert.rejects(run(fakeCtx(E, { input: { url: s.url } }).ctx), (e) => e.type === 'invalid_request');
  await assert.rejects(run(fakeCtx(E, { sourceJobId: SRC }).ctx), (e) => e.type === 'invalid_request');
  await assert.rejects(run(fakeCtx(E, { sourceJobId: SRC, input: { url: s.url.replace('video.mp4', 'gone.mp4') } }).ctx), (e) => e.type === 'not_found');
});

test('reel_transcode: only the preview is uploaded when the master would not be smaller', async (t) => {
  const E = makeEnv();
  const bytes = crypto.randomBytes(8000);
  const s = await serve(bytes);
  t.after(async () => { await s.close(); E.cleanup(); });
  // a fake ffmpeg whose master is as big as the source (a small, well-encoded old reel)
  const ff = fs.readFileSync(E.P.ffmpeg, 'utf8');
  const shim = path.join(E.root, 'fake', 'big-master.mjs');
  fs.writeFileSync(shim, `import fs from 'node:fs';
const a = process.argv.slice(2); const out = a[a.length - 1];
if (a.includes('-c:v')) { const n = fs.statSync(a[a.indexOf('-i') + 1]).size; fs.writeFileSync(out, Buffer.alloc(a.includes('-crf') ? 900 : n + 10, 1)); }
`);
  fs.writeFileSync(E.P.ffmpeg, `#!/bin/sh\nexec '${process.execPath}' '${shim}' "$@"\n`, { mode: 0o755 });
  const { ctx, seen } = fakeCtx(E, { sourceJobId: SRC, input: { url: s.url } });
  await run(ctx);
  assert.deepEqual(seen.uploads.map((u) => u.name), ['preview.mp4']);
  assert.deepEqual(seen.complete, { sizes: { preview: 900, original: 8000 } });
  assert.ok(seen.logs.some(([k, x]) => k === 'info' && /not smaller than the original/.test(x)));
  fs.writeFileSync(E.P.ffmpeg, ff, { mode: 0o755 });
});
