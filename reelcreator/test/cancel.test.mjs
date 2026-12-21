// Cancel from the panel (server job.cancel): the whole process tree of the job goes within a few seconds (also a
// child in its own process group), the job reports "canceled", nothing of it is uploaded or completed, its work dir
// is deleted and the slot is free again, even when the handler waits on something that ignores the abort signal.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { startFakeServer } from './fake-server.mjs';
import { makeEnv, sleep, pidAlive, NODE } from './helpers.mjs';
import { Store } from '../lib/db.mjs';
import { pair } from '../lib/pair.mjs';
import { Agent } from '../lib/agent.mjs';
import { initLog } from '../lib/log.mjs';
import { HANDLERS } from '../lib/jobs/index.mjs';
import { runProcess } from '../lib/env.mjs';

async function setup(t, env = {}) {
  const S = await startFakeServer({});
  const E = makeEnv({ env: { RC_CANCEL_WAIT_MS: '1500', ...env } });
  initLog(E.P.logFile);
  const db = new Store(E.P.dbFile);
  await pair({ server: S.url, name: 'Test Mac' }, { db, env: E.env, openUrl: false, print: () => {}, sleep: () => sleep(5) });
  const agentId = db.getSetting('agent_id');
  E.setAuth({ loggedIn: true, email: 'creator@example.com', subscriptionType: 'max' });
  const agent = new Agent({ env: E.env, db });
  const running = agent.run();
  await S.waitFor(() => S.st.agents.get(agentId).hello, 10_000, 'hello');
  t.after(async () => {
    agent.stop('test end');
    await running.catch(() => {});
    db.close();
    await S.close();
    E.cleanup();
  });
  return { E, S, db, agentId };
}

const jobEnd = (S, id, ms = 10_000) => S.waitFor(() => ['succeeded', 'failed', 'canceled'].includes(S.job(id).status) && S.job(id), ms, `job ${id} end`);
const reqs = (S, id, what) => S.st.requests.filter((r) => r.path.includes(`/jobs/${id}/${what}`));

// a long job like a render: node → a child in the same group + a grandchild in its own process group (setsid-like)
const TREE = `
const { spawn } = require('node:child_process');
const fs = require('node:fs');
const child = spawn('/bin/sleep', ['300'], { stdio: 'ignore' });
const own = spawn('/bin/sh', ['-c', 'exec /bin/sleep 301'], { stdio: 'ignore', detached: true });
fs.writeFileSync(process.argv[1], JSON.stringify({ main: process.pid, child: child.pid, own: own.pid }));
setInterval(() => {}, 1000);`;

/** A render handler that runs TREE, then (after the kill) ignores the abort: it waits forever, or tries to finish. */
function fakeRender(pidsFile, after) {
  return {
    async run(ctx) {
      fs.writeFileSync(path.join(ctx.dir, 'partial.mp4'), 'half a reel');
      ctx.progress('render', 'Rendering the frames', 10);
      await runProcess(NODE, ['-e', TREE, pidsFile], { cwd: ctx.dir, signal: ctx.signal, onSpawn: ctx.onSpawn });
      await after(ctx);
    },
  };
}

function useHandler(t, type, h) {
  const was = HANDLERS[type];
  HANDLERS[type] = h;
  t.after(() => { HANDLERS[type] = was; });
}

async function treeUp(S, pidsFile) {
  await S.waitFor(() => fs.existsSync(pidsFile) && fs.statSync(pidsFile).size > 0, 10_000, 'tree started');
  const pids = JSON.parse(fs.readFileSync(pidsFile, 'utf8'));
  assert.ok(pidAlive(pids.main) && pidAlive(pids.child) && pidAlive(pids.own), 'the whole tree runs');
  return pids;
}

test('cancel: the whole tree goes in < 5 s, canceled is reported, work dir deleted, slot freed', async (t) => {
  const { E, S, agentId } = await setup(t);
  const pidsFile = path.join(E.fakeDir, 'tree.pids');
  useHandler(t, 'render', fakeRender(pidsFile, () => new Promise(() => {})));   // a handler that never returns
  const id = S.lease(agentId, { type: 'render', data: { style: 'headline-slam', scriptText: 'x', lenSec: 15 } });
  const pids = await treeUp(S, pidsFile);
  const dir = path.join(E.P.jobsDir, id);
  assert.ok(fs.existsSync(path.join(dir, 'partial.mp4')));
  const t0 = Date.now();
  S.push(agentId, { type: 'job.cancel', jobId: id });
  await S.waitFor(() => !pidAlive(pids.main) && !pidAlive(pids.child) && !pidAlive(pids.own), 5000, 'tree gone');
  const j = await jobEnd(S, id, 6000);
  assert.ok(Date.now() - t0 < 5000, `${Date.now() - t0} ms`);
  assert.equal(j.status, 'canceled');
  assert.equal(j.fail.type, 'canceled');
  assert.equal(j.fail.retryable, false);
  assert.equal(reqs(S, id, 'uploads').length, 0, 'nothing uploaded');
  assert.equal(reqs(S, id, 'complete').length, 0, 'no result');
  await S.waitFor(() => !fs.existsSync(dir), 3000, 'work dir deleted');
  // the render slot is free: the next poll says so, and a new render runs on it
  await S.waitFor(() => S.st.agents.get(agentId).lastPoll && S.st.agents.get(agentId).lastPoll.free.render === 1, 8000, 'slot free');
});

test('cancel: a handler that goes on after the kill cannot upload or complete', async (t) => {
  const { E, S, agentId } = await setup(t);
  const pidsFile = path.join(E.fakeDir, 'tree2.pids');
  useHandler(t, 'render', fakeRender(pidsFile, async (ctx) => {
    await ctx.upload([{ kind: 'render_video', name: 'video.mp4', path: path.join(ctx.dir, 'partial.mp4'), contentType: 'video/mp4' }]);
    await ctx.complete({ files: { video: 'video.mp4' } });
  }));
  const id = S.lease(agentId, { type: 'render', data: { style: 'headline-slam', scriptText: 'x', lenSec: 15 } });
  const pids = await treeUp(S, pidsFile);
  S.push(agentId, { type: 'job.cancel', jobId: id });
  const j = await jobEnd(S, id);
  assert.equal(j.status, 'canceled');
  assert.equal(j.result, null);
  await sleep(300);
  assert.equal(reqs(S, id, 'uploads').length, 0);
  assert.equal(reqs(S, id, 'complete').length, 0);
  assert.equal(S.st.s3Puts.length, 0);
  assert.ok(!pidAlive(pids.main) && !pidAlive(pids.child) && !pidAlive(pids.own));
});

test('cancel: the Claude CLI and its child stop', async (t) => {
  const { E, S, agentId } = await setup(t);
  E.config({ replies: [{ hang: true }] });
  const id = S.lease(agentId, { type: 'claude_ask', data: { claude: { preset: 'ask', model: 'sonnet', prompt: 'Hi', timeoutSec: 600 } } });
  const pidsFile = path.join(E.fakeDir, 'hang.pids');
  await S.waitFor(() => fs.existsSync(pidsFile), 10_000, 'claude started');
  const pids = JSON.parse(fs.readFileSync(pidsFile, 'utf8'));
  assert.ok(pidAlive(pids.main) && pidAlive(pids.child));
  const t0 = Date.now();
  S.push(agentId, { type: 'job.cancel', jobId: id });
  await S.waitFor(() => !pidAlive(pids.main) && !pidAlive(pids.child), 5000, 'claude gone');
  const j = await jobEnd(S, id);
  assert.ok(Date.now() - t0 < 5000);
  assert.equal(j.status, 'canceled');
  assert.equal(reqs(S, id, 'complete').length, 0);
});

test('cancel of a job this Mac does not run is ignored', async (t) => {
  const { S, agentId } = await setup(t);
  S.push(agentId, { type: 'job.cancel', jobId: '00000000-0000-4000-8000-000000000000' });
  await sleep(400);
  const id = S.lease(agentId, { type: 'claude_ask', data: { claude: { preset: 'ask', model: 'sonnet', prompt: 'Hello', timeoutSec: 60 } } });
  S.st.stepHandler = () => ({ done: true });
  const j = await jobEnd(S, id);
  assert.equal(j.status, 'succeeded');
});
