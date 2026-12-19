// Token usage: parsing Claude's `result` event (real CLI samples) and summing repair rounds into the step data.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseUsage, addUsage } from '../lib/claude.mjs';
import { startFakeServer } from './fake-server.mjs';
import { makeEnv, sleep } from './helpers.mjs';
import { Store } from '../lib/db.mjs';
import { pair } from '../lib/pair.mjs';
import { Agent } from '../lib/agent.mjs';
import { initLog } from '../lib/log.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));

function resultEvent(file) {
  for (const line of fs.readFileSync(file, 'utf8').split('\n')) {
    if (!line.trim()) continue;
    const ev = JSON.parse(line);
    if (ev.type === 'result') return ev;
  }
  return null;
}

// The `result` line of a real CLI recording (saas/bridge/testdata/stream_haiku_frames.jsonl), kept here so this repo
// tests on its own.
const HAIKU_RESULT = path.join(HERE, 'fixtures', 'stream-haiku-frames-result.jsonl');

test('parseUsage: a real Claude Code 2.1.349 stream-json result event (haiku, frames)', {
  skip: !fs.existsSync(HAIKU_RESULT) && `fixture missing: ${path.relative(process.cwd(), HAIKU_RESULT)} (copy the result line of saas/bridge/testdata/stream_haiku_frames.jsonl)`,
}, () => {
  const ev = resultEvent(HAIKU_RESULT);
  assert.ok(ev, 'sample has a result event');
  const u = parseUsage(ev, 'haiku');
  assert.deepEqual(u, {
    input: 4, output: 341, cacheWrite: 13767, cacheRead: 16798, total: 4 + 341 + 13767 + 16798,
    costUsd: 0.00309228, model: 'claude-haiku-5-5',
  });
});

test('parseUsage: top-level snake_case usage when modelUsage is empty, cost from total_cost_usd', () => {
  const u = parseUsage({
    type: 'result', result: 'OK', modelUsage: { 'claude-opus-4-5': {} }, total_cost_usd: 0.0123,
    usage: { input_tokens: 10, output_tokens: 2, cache_creation_input_tokens: 300, cache_read_input_tokens: 4000 },
  }, 'opus');
  assert.deepEqual(u, { input: 10, output: 2, cacheWrite: 300, cacheRead: 4000, total: 4312, costUsd: 0.0123, model: 'opus' });
});

test('parseUsage: several models are summed; the model is the one with the most tokens', () => {
  const u = parseUsage({
    modelUsage: {
      'claude-haiku-4-5': { inputTokens: 100, outputTokens: 10, cacheReadInputTokens: 0, cacheCreationInputTokens: 0, costUSD: 0.001 },
      'claude-opus-4-5': { inputTokens: 5, outputTokens: 900, cacheReadInputTokens: 20000, cacheCreationInputTokens: 1000, costUSD: 0.2 },
    },
  });
  assert.equal(u.input, 105); assert.equal(u.output, 910); assert.equal(u.cacheRead, 20000); assert.equal(u.cacheWrite, 1000);
  assert.equal(u.total, 105 + 910 + 20000 + 1000);
  assert.equal(u.costUsd, 0.201);
  assert.equal(u.model, 'claude-opus-4-5');
});

test('parseUsage: nothing usable → null (old CLI, recorded fixtures without usage, junk)', () => {
  assert.equal(parseUsage(resultEvent(path.join(HERE, 'fixtures', 'stream-inspire.jsonl'))), null);
  assert.equal(parseUsage({}), null);
  assert.equal(parseUsage(null), null);
  assert.equal(parseUsage({ usage: { input_tokens: -5, output_tokens: 'x' } }), null);
});

test('addUsage: sums tokens and cost, keeps the latest model, tolerates null', () => {
  const a = { input: 1, output: 2, cacheWrite: 3, cacheRead: 4, total: 10, costUsd: 0.5, model: 'm1' };
  const b = { input: 10, output: 20, cacheWrite: 30, cacheRead: 40, total: 100, costUsd: null, model: 'm2' };
  assert.deepEqual(addUsage(a, b), { input: 11, output: 22, cacheWrite: 33, cacheRead: 44, total: 110, costUsd: 0.5, model: 'm2' });
  assert.deepEqual(addUsage(null, a), a);
  assert.deepEqual(addUsage(a, null), a);
  assert.equal(addUsage(null, null), null);
});

async function setup(t, so) {
  const S = await startFakeServer(so);
  const E = makeEnv({});
  initLog(E.P.logFile);
  const db = new Store(E.P.dbFile);
  await pair({ server: S.url, name: 'Test Mac' }, { db, env: E.env, openUrl: false, print: () => {}, sleep: () => sleep(5) });
  const agentId = db.getSetting('agent_id');
  E.setAuth({ loggedIn: true, email: 'creator@example.com', subscriptionType: 'max' });
  const agent = new Agent({ env: E.env, db });
  const running = agent.run();
  await S.waitFor(() => S.st.agents.get(agentId).hello, 10_000, 'hello');
  t.after(async () => { agent.stop('test end'); await running.catch(() => {}); db.close(); await S.close(); E.cleanup(); });
  return { E, S, agentId };
}
const jobDone = (S, id) => S.waitFor(() => ['succeeded', 'failed', 'canceled'].includes(S.job(id).status) && S.job(id), 20_000, `job ${id} end`);
const U = (i, o, w, r) => ({ input_tokens: i, output_tokens: o, cache_creation_input_tokens: w, cache_read_input_tokens: r });

test('claude_result carries the attempt\'s usage so far; a repair round is added to the first', async (t) => {
  let n = 0;
  const { E, S, agentId } = await setup(t, { stepHandler: () => (++n === 1
    ? { claude: { preset: 'repair', model: 'sonnet', prompt: 'fix', system: 'R', timeoutSec: 60 } } : { done: true }) });
  E.config({ replies: [{ text: 'bad', usage: U(100, 50, 1000, 2000), cost: 0.01 }, { text: 'good', usage: U(10, 5, 0, 3000), cost: 0.002 }] });
  const id = S.lease(agentId, { type: 'claude_ask', data: { claude: { preset: 'ask', model: 'sonnet', prompt: 'hi' } } });
  const j = await jobDone(S, id);
  assert.equal(j.status, 'succeeded');
  assert.deepEqual(j.steps[0].data.usage, { input: 100, output: 50, cacheWrite: 1000, cacheRead: 2000, total: 3150, costUsd: 0.01, model: 'sonnet', provider: 'claude' });
  assert.deepEqual(j.steps[1].data.usage, { input: 110, output: 55, cacheWrite: 1000, cacheRead: 5000, total: 6165, costUsd: 0.012, model: 'sonnet', provider: 'claude' });
});

test('a failed Claude call still reports its tokens in /fail', async (t) => {
  const { E, S, agentId } = await setup(t, {});
  E.config({ replies: [{ error: 'Something broke', usage: U(7, 3, 0, 90) }] });
  const id = S.lease(agentId, { type: 'claude_ask', data: { prompt: 'x', model: 'haiku' } });
  const j = await jobDone(S, id);
  assert.equal(j.status, 'failed');
  assert.equal(j.fail.type, 'internal');
  assert.equal(j.fail.usage.total, 100);
});

test('no usage in the result event → no usage field (older CLI)', async (t) => {
  const { S, agentId } = await setup(t, { stepHandler: () => ({ done: true }) });
  const id = S.lease(agentId, { type: 'claude_ask', data: { prompt: 'x', model: 'haiku' } });
  const j = await jobDone(S, id);
  assert.equal(j.status, 'succeeded');
  assert.equal('usage' in j.steps[0].data, false);
});
