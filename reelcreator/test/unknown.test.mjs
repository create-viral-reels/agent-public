// The server does not know this Mac (its database is new, the address is the same): the agent keeps its pairing, asks slowly
// and says it to the Mac app. Only the explicit answer "agent_unknown" lets a new pairing take its place.
import test from 'node:test';
import assert from 'node:assert/strict';
import { makeEnv, sleep } from './helpers.mjs';
import { startFakeServer } from './fake-server.mjs';
import { Store } from '../lib/db.mjs';
import { Agent } from '../lib/agent.mjs';
import { pair, serverKnows, LinkError } from '../lib/pair.mjs';
import { status } from '../lib/status.mjs';
import { openKeystore, ACCOUNTS } from '../lib/keystore.mjs';

const CODE = 'rc_ml_' + 'Ab12'.repeat(8);

async function paired(t, env = {}) {
  const E = makeEnv({ env }), S = await startFakeServer(), db = new Store(E.P.dbFile);
  const deps = { db, env: E.env, openUrl: false, print: () => {}, sleep: () => sleep(5) };
  t.after(async () => { db.close(); await S.close(); E.cleanup(); });
  const { agentId } = await pair({ server: S.url, name: 'Studio Mac' }, deps);
  const ks = openKeystore(E.env), keys = async () => [await ks.get(ACCOUNTS.identity), await ks.get(ACCOUNTS.token), db.getSetting('agent_id')];
  return { E, S, db, deps, agentId, keys };
}

test('the agent: unknown → it stays paired, asks slowly and writes it down; the database comes back → all is as before', async (t) => {
  const { E, S, db, agentId, keys } = await paired(t, { RC_UNKNOWN_RETRY_MS: '400' });
  const before = await keys(), row = S.st.agents.get(agentId);
  S.st.agents.clear();                                     // a fresh database at the same address
  let calls = 0; const count = (u, o) => { calls++; return fetch(u, o); };
  const agent = new Agent({ env: E.env, db, fetchImpl: count });
  const running = agent.run();
  try {
  for (let i = 0; i < 100 && !db.getSetting('unknown_at'); i++) await sleep(20);
  assert.ok(+db.getSetting('unknown_at') > 0);
  calls = 0; await sleep(1000);
  assert.ok(calls >= 1 && calls <= 3, `slow: ${calls} requests in 1 s (the usual backoff starts at 50 ms)`);
  assert.deepEqual(await keys(), before, 'the keys and the pairing stay'); assert.equal(status(db, E.P).unknown, true);
  assert.equal(db.getSetting('revoked_at'), null);
  S.st.agents.set(agentId, row);                           // the restored database
  for (let i = 0; i < 100 && !db.getSetting('last_poll_at'); i++) await sleep(20);
  assert.equal(db.getSetting('unknown_at'), null); assert.ok(db.getSetting('last_poll_at')); assert.ok(row.hello);
  S.st.agents.clear();                                     // later, in the poll loop
  for (let i = 0; i < 100 && !db.getSetting('unknown_at'); i++) await sleep(20);
  calls = 0; await sleep(1000);
  assert.ok(db.getSetting('unknown_at')); assert.ok(calls <= 4, `slow polls: ${calls}`);
  } finally { agent.stop(); await running; }
});

test('a wrong signature or an old server is not "unknown"', async (t) => {
  const { E, S, db, agentId } = await paired(t);
  S.st.agents.get(agentId).tokenHash = 'x';
  const agent = new Agent({ env: E.env, db }), running = agent.run();
  await sleep(500); agent.stop(); await running;
  assert.equal(db.getSetting('unknown_at'), null);
});

test('serverKnows: only the explicit answer is "unknown"', async (t) => {
  const { S, db, deps, agentId } = await paired(t);
  const ask = (fetchImpl) => serverKnows({ ...deps, fetchImpl });
  const reply = (status, type) => async () => new Response(JSON.stringify({ error: { type, message: 'x' } }), { status });
  assert.equal(await ask(), 'known');
  for (const [s, k] of [[401, 'agent_auth'], [401, 'session'], [403, 'revoked'], [404, 'not_found'], [404, 'agent_unknown'], [500, 'internal'], [503, 'unavailable']]) assert.equal(await ask(reply(s, k)), 'unclear', `${s} ${k}`);
  assert.equal(await ask(async () => { throw new Error('no network'); }), 'unclear');
  assert.equal(await ask(async () => new Response('<html>', { status: 401 })), 'unclear');
  const row = S.st.agents.get(agentId); S.st.agents.clear();
  assert.equal(await ask(), 'unknown');
  S.st.oldServer = true; assert.equal(await ask(), 'unclear', 'an older server never says it');
  S.st.oldServer = false; S.st.agents.set(agentId, row); assert.equal(await ask(), 'known');
  assert.equal(db.getSetting('agent_id'), agentId);
});

test('a link code replaces a pairing that the server does not know, and keeps a good one', async (t) => {
  const { E, S, db, deps, agentId, keys } = await paired(t);
  const before = await keys();
  S.st.linkCodes = new Set([CODE]);
  const go = (fetchImpl) => pair({ server: S.url, linkCode: CODE }, { ...deps, fetchImpl });
  await assert.rejects(go(), /already paired/); assert.ok(S.st.linkCodes.has(CODE), 'the code is not used');
  await assert.rejects(go(async () => { throw new Error('offline'); }), /already paired/);
  await assert.rejects(go(async () => new Response('{}', { status: 500 })), /already paired/);
  assert.deepEqual(await keys(), before);

  db.insertJob({ id: 'old-job', type: 'render', data: {}, workDir: E.root });
  db.enqueue({ path: '/hello', body: {}, kind: 'hello' }); db.enqueue({ jobId: 'old-job', path: '/jobs/old-job/progress', body: {}, kind: 'progress' });
  db.setSetting('unknown_at', '1');
  S.st.agents.clear();
  await assert.rejects(pair({ server: S.url, linkCode: 'rc_ml_' + 'x'.repeat(32) }, deps), LinkError);
  assert.deepEqual(await keys(), before, 'a dead link changes nothing');
  const r = await go();
  assert.notEqual(r.agentId, agentId); assert.equal(db.getSetting('agent_id'), r.agentId); assert.equal(db.getSetting('unknown_at'), null);
  assert.deepEqual([S.st.agents.size, db.activeJobs().length, db.pendingOutbox().length], [1, 0, 0]);
  assert.equal(await serverKnows(deps), 'known');
});
