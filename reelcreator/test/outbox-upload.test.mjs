// Outbox survives kill -9 and keeps per-job order; uploads resume from SQLite; restart recovery.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { startFakeServer } from './fake-server.mjs';
import { makeEnv, sleep, FIX } from './helpers.mjs';
import { Store } from '../lib/db.mjs';
import { pair } from '../lib/pair.mjs';
import { Api } from '../lib/http.mjs';
import { Outbox } from '../lib/outbox.mjs';
import { openKeystore, ACCOUNTS } from '../lib/keystore.mjs';
import { identityFromSeed } from '../lib/sign.mjs';
import { uploadFiles } from '../lib/upload.mjs';
import { JobError } from '../lib/claude.mjs';
import { Agent } from '../lib/agent.mjs';

async function paired(t, so = {}) {
  const S = await startFakeServer(so);
  const E = makeEnv();
  const db = new Store(E.P.dbFile);
  await pair({ server: S.url }, { db, env: E.env, openUrl: false, print: () => {}, sleep: () => sleep(5) });
  const ks = openKeystore(E.env);
  const s = db.settings();
  const api = new Api({ serverUrl: s.server_url, agentId: s.agent_id, token: await ks.get(ACCOUNTS.token),
    priv: identityFromSeed(await ks.get(ACCOUNTS.identity)).priv, serverPublicKey: s.server_public_key,
    seen: (j, e) => db.rememberJti(j, e) });
  t.after(async () => { db.close(); await S.close(); E.cleanup(); });
  return { S, E, db, api, agentId: s.agent_id };
}

test('outbox: rows written before a kill -9 are delivered after restart, in order, progress collapsed', async (t) => {
  const { S, E, db, api, agentId } = await paired(t, { stepHandler: () => ({ wait: true }) });
  const jobId = crypto.randomUUID();
  S.st.jobs.set(jobId, { id: jobId, agentId, type: 'render', status: 'running', progress: [], steps: [] });
  db.close();
  const r = spawnSync(process.execPath, ['--disable-warning=ExperimentalWarning', path.join(FIX, 'outbox-child.mjs'), E.P.dbFile, jobId], { encoding: 'utf8' });
  assert.equal(r.signal, 'SIGKILL');
  assert.equal(r.stdout, 'queued\n');
  const db2 = new Store(E.P.dbFile);
  t.after(() => db2.close());
  assert.deepEqual(db2.pendingOutbox().map((x) => x.kind), ['step', 'progress', 'complete'], 'only the newest unsent progress row is kept');
  // the server fails the first complete twice: retried with backoff, still in order
  S.failNext((req, p) => p.endsWith('/complete'), 500, null, 2);
  const ob = new Outbox({ db: db2, api, t: E.t });
  ob.start();
  await S.waitFor(() => S.job(jobId).status === 'succeeded', 10_000, 'complete delivered');
  // The fake server marks the job succeeded when it gets the request, before the agent reads the reply and marks the
  // row sent: wait for the outbox itself, not for the server.
  await S.waitFor(() => db2.pendingOutbox().length === 0, 5_000, 'outbox rows marked sent');
  ob.stop();
  const paths = S.st.requests.filter((x) => x.path.includes(jobId)).map((x) => x.path.split('/').pop());
  assert.deepEqual(paths, ['step', 'progress', 'complete']);
  assert.deepEqual(S.job(jobId).progress.map((p) => p.pct), [90]);
  assert.equal(db2.pendingOutbox().length, 0);
});

test('outbox: lease_lost drops the job rows and calls back', async (t) => {
  const { S, E, db, api, agentId } = await paired(t);
  const jobId = crypto.randomUUID();
  S.st.jobs.set(jobId, { id: jobId, agentId, type: 'render', status: 'running', progress: [], steps: [], lost: true });
  let lost = null;
  const ob = new Outbox({ db, api, t: E.t, onLeaseLost: (id) => { lost = id; } });
  ob.add('progress', `/jobs/${jobId}/progress`, { stage: 'x', stageText: '', pct: 1 }, jobId);
  const step = ob.send('step', `/jobs/${jobId}/step`, { step: 'a', data: {} }, jobId);
  ob.start();
  await assert.rejects(step, (e) => e.type === 'lease_lost');
  assert.equal(lost, jobId);
  assert.equal(db.pendingOutbox().length, 0);
  ob.stop();
});

test('upload: multipart resumes after a failure without re-sending finished parts', async (t) => {
  const { S, E, db, api, agentId } = await paired(t, { partSize: 64 * 1024, singleMax: 64 * 1024 });
  const jobId = crypto.randomUUID();
  S.st.jobs.set(jobId, { id: jobId, agentId, type: 'render', status: 'running', progress: [], steps: [] });
  const file = path.join(E.root, 'big.bin');
  const data = crypto.randomBytes(200 * 1024);   // 4 parts of 64 KiB
  fs.writeFileSync(file, data);
  const small = path.join(E.root, 'c.jpg');
  fs.writeFileSync(small, 'cover');
  const prev = path.join(E.root, 'preview.mp4');
  const pdata = crypto.randomBytes(100 * 1024);   // 2 parts: the preview is multipart too and resumes the same way
  fs.writeFileSync(prev, pdata);
  const files = [{ name: 'video.mp4', kind: 'video', path: file, contentType: 'video/mp4' },
    { name: 'preview.mp4', kind: 'preview', path: prev, contentType: 'video/mp4' },
    { name: 'cover.jpg', kind: 'cover', path: small, contentType: 'image/jpeg' }];
  // part 3 fails 3 times in a row: the first run gives up after parts 1-2
  S.failNext((req, p) => req.method === 'PUT' && req.url.includes('part=3'), 500, null, 3);
  const deps = { db, api, sleep: () => Promise.resolve() };
  await assert.rejects(uploadFiles(jobId, files, deps), (e) => e instanceof JobError && e.type === 'upload_failed');
  const rows = db.uploadsFor(jobId);
  assert.deepEqual(Object.keys(rows.find((r) => r.name === 'video.mp4').etags).map(Number), [1, 2]);
  assert.equal(rows.find((r) => r.name === 'preview.mp4').status, 'pending', 'the preview waits behind the master');
  // "restart": a fresh call reads SQLite and continues with part 3
  const out = await uploadFiles(jobId, files, deps);
  assert.deepEqual(out.map((f) => [f.name, f.size]), [['video.mp4', data.length], ['preview.mp4', pdata.length], ['cover.jpg', 5]]);
  assert.equal(S.job(jobId).uploadsRequested, 1, 'no new upload URLs were needed');
  const puts = S.st.s3Puts.filter((p) => p.key.endsWith('video.mp4'));
  assert.deepEqual(puts.map((p) => p.part).filter((n) => n === 1 || n === 2), [1, 2], 'parts 1 and 2 sent once');
  const key = `org/x/jobs/${jobId}/video.mp4`;
  assert.ok(Buffer.compare(S.st.s3.get(key), data) === 0, 'assembled object equals the file');
  assert.ok(Buffer.compare(S.st.s3.get(`org/x/jobs/${jobId}/preview.mp4`), pdata) === 0, 'the preview arrives whole');
  assert.deepEqual([...S.st.files.values()].filter((f) => f.jobId === jobId).map((f) => [f.name, f.kind, f.status]).sort(),
    [['cover.jpg', 'cover', 'ready'], ['preview.mp4', 'preview', 'ready'], ['video.mp4', 'video', 'ready']]);
  assert.equal(S.st.s3Puts.find((p) => p.key.endsWith('cover.jpg')).contentType, 'image/jpeg');
  // a third call is a no-op (all rows done)
  const before = S.st.s3Puts.length;
  await uploadFiles(jobId, files, deps);
  assert.equal(S.st.s3Puts.length, before);
});

test('restart recovery: a running job with a dead pid goes back to the server (interrupted); an uploading render resumes', async (t) => {
  const { S, E, db, agentId } = await paired(t);
  const a = crypto.randomUUID();
  const b = crypto.randomUUID();
  const c = crypto.randomUUID();
  for (const [id, type] of [[a, 'claude_ask'], [b, 'render'], [c, 'research']]) {
    S.st.jobs.set(id, { id, agentId, type, status: 'running', progress: [], steps: [] });
  }
  const dirB = path.join(E.P.jobsDir, b);
  fs.mkdirSync(dirB, { recursive: true });
  fs.writeFileSync(path.join(dirB, 'video.mp4'), crypto.randomBytes(1000));
  fs.writeFileSync(path.join(dirB, 'preview.mp4'), crypto.randomBytes(100));
  fs.writeFileSync(path.join(dirB, 'cover.jpg'), 'c');
  fs.writeFileSync(path.join(dirB, 'result.json'), JSON.stringify({ durationSec: 15, sizeBytes: 1000, previewBytes: 100, width: 540, height: 960 }));
  db.insertJob({ id: a, type: 'claude_ask', data: {}, attempt: 1, workDir: path.join(E.P.jobsDir, a) });
  db.updateJob(a, { status: 'running', pid: 999999 });
  db.insertJob({ id: b, type: 'render', data: {}, attempt: 1, workDir: dirB });
  db.updateJob(b, { status: 'uploading' });
  db.insertJob({ id: c, type: 'research', data: {}, attempt: 1, workDir: path.join(E.P.jobsDir, c) });
  db.updateJob(c, { status: 'running' });
  S.st.helloCancel = [c];   // the server no longer leases c to us
  E.setAuth({ loggedIn: true });
  const agent = new Agent({ env: E.env, db });
  const run = agent.run();
  try {
    await S.waitFor(() => S.job(a).fail && S.job(b).status === 'succeeded', 10_000, 'recovery');
    assert.deepEqual(S.job(a).fail, { type: 'interrupted', message: 'The Mac app restarted during the job.', retryable: true });
    assert.deepEqual(S.job(b).result, { durationSec: 15, sizeBytes: 1000, previewBytes: 100, width: 540, height: 960 });
    assert.deepEqual([...S.st.files.values()].filter((f) => f.jobId === b).map((f) => [f.name, f.kind, f.size]).sort(),
      [['cover.jpg', 'cover', 1], ['preview.mp4', 'preview', 100], ['video.mp4', 'video', 1000]], 'the resumed upload sends both videos');
    assert.deepEqual(S.st.agents.get(agentId).hello.jobs.map((j) => j.id).sort(), [a, b, c].sort());
    assert.ok(!S.job(c).fail);
    assert.equal(db.getJob(c).status, 'canceled');
    await S.waitFor(() => !fs.existsSync(dirB), 3000, 'render work dir removed after upload');
    // the resumed upload also kept a copy in the reel library (lib/library.mjs; makeEnv points it at the temp dir)
    const kept = fs.readdirSync(path.join(E.root, 'library', 'Reels')).sort();
    assert.deepEqual(kept.map((f) => f.replace(/^\d{4}-\d\d-\d\d /, '')), ['Reel.jpg', 'Reel.mp4']);   // the master only
    assert.equal(fs.statSync(path.join(E.root, 'library', 'Reels', kept[1])).size, 1000);
  } finally {
    agent.stop();
    await run;
  }
});
