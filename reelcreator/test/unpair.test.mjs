// `reelcreator unpair` must reach the server: the Mac then leaves "Your Macs" without a click in the web app.
// The fault was in lib/http.mjs: unpair gave `fetchImpl: undefined` to Api, and that value replaced the default.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { startFakeServer } from './fake-server.mjs';
import { makeEnv, sleep, HERE, NODE } from './helpers.mjs';
import { Store } from '../lib/db.mjs';
import { pair, unpair } from '../lib/pair.mjs';
import { Api } from '../lib/http.mjs';
import { initLog } from '../lib/log.mjs';

async function paired(t) {
  const S = await startFakeServer();
  const E = makeEnv();
  initLog(E.P.logFile);
  const db = new Store(E.P.dbFile);
  await pair({ server: S.url, name: 'Test Mac' }, { db, env: E.env, openUrl: false, print: () => {}, sleep: () => sleep(5) });
  const agentId = db.getSetting('agent_id');
  t.after(async () => { try { db.close(); } catch { /* closed in the test */ } await S.close(); E.cleanup(); });
  return { S, E, db, agentId };
}
const keyFiles = (E) => fs.readdirSync(E.env.RC_KEYSTORE_DIR);

test('Api: a caller that gives fetchImpl: undefined gets the default fetch', () => {
  assert.equal(new Api({ serverUrl: 'http://127.0.0.1:9', fetchImpl: undefined }).fetchImpl, fetch);
  assert.equal(new Api({ serverUrl: 'http://127.0.0.1:9' }).fetchImpl, fetch);
  const mine = async () => {};
  assert.equal(new Api({ serverUrl: 'http://127.0.0.1:9', fetchImpl: mine }).fetchImpl, mine);
});

test('unpair tells the server (signed POST /unpair), then forgets the keys and the pairing', async (t) => {
  const { S, E, db, agentId } = await paired(t);
  assert.equal(keyFiles(E).length, 2);
  const r = await unpair({ db, env: E.env });                       // no fetchImpl: the case of the CLI
  assert.deepEqual(r, { serverOk: true });
  assert.equal(S.st.agents.get(agentId).revoked, true, 'the server has the Mac as removed');
  const reqs = S.st.requests.filter((q) => q.path.endsWith('/unpair'));
  assert.equal(reqs.length, 1);
  assert.equal(reqs[0].method, 'POST');
  assert.equal(reqs[0].agentId, agentId);
  assert.deepEqual(keyFiles(E), []);
  assert.equal(db.getSetting('agent_id'), null);
  assert.equal(db.getSetting('server_url'), null);
});

test('the command `reelcreator unpair` reports "Removed from the server"', async (t) => {
  const { S, E, db, agentId } = await paired(t);
  db.close();
  // not spawnSync: the fake server lives in this process and must answer
  const r = await new Promise((resolve) => {
    const c = spawn(NODE, ['--disable-warning=ExperimentalWarning', path.join(HERE, '..', 'reelcreator.mjs'), 'unpair'], { env: E.env });
    let stdout = '', stderr = '';
    c.stdout.on('data', (d) => { stdout += d; }); c.stderr.on('data', (d) => { stderr += d; });
    c.on('close', (status) => resolve({ status, stdout, stderr }));
  });
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /Removed from the server and forgotten on this Mac/);
  assert.equal(S.st.agents.get(agentId).revoked, true);
  assert.deepEqual(keyFiles(E), []);
});

test('unpair with no server: the keys go, and the answer says that the server was not told', async (t) => {
  const { S, E, db, agentId } = await paired(t);
  await S.close();
  const r = await unpair({ db, env: E.env });
  assert.deepEqual(r, { serverOk: false });
  assert.equal(S.st.agents.get(agentId).revoked, false);
  assert.deepEqual(keyFiles(E), []);
  assert.equal(db.getSetting('agent_id'), null);
});
