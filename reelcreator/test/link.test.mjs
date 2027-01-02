// The install line with a one-time code (pair with linkCode), and the last step of the setup (claude-ready).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { makeEnv, sleep } from './helpers.mjs';
import { startFakeServer } from './fake-server.mjs';
import { Store } from '../lib/db.mjs';
import { pair, LinkError } from '../lib/pair.mjs';
import { claudeReady } from '../lib/claude-ready.mjs';
import { mask } from '../lib/mask.mjs';

const CODE = 'rc_ml_' + 'Ab12'.repeat(8);

test('a link connects one Mac with no code to approve; the second use says what to do', async () => {
  const E = makeEnv(), S = await startFakeServer(), db = new Store(E.P.dbFile), out = [], opened = [];
  const deps = { db, env: E.env, openUrl: (u) => opened.push(u), print: (s) => out.push(s), sleep: () => sleep(5) };
  try {
    S.st.linkCodes = new Set([CODE]);
    await assert.rejects(pair({ server: S.url, linkCode: 'rc_ml_short' }, deps), LinkError);
    const r = await pair({ server: S.url, name: 'Studio Mac', linkCode: CODE }, deps);
    assert.equal(r.agentId, db.getSetting('agent_id'));
    assert.deepEqual(opened, []); assert.doesNotMatch(out.join('\n'), /Pairing code|rc_ml_/);
    await assert.rejects(pair({ server: S.url, force: true, linkCode: CODE }, deps), LinkError);
  } finally { db.close(); await S.close(); E.cleanup(); }
});

test('an old server does not know the code: the usual code and approval', async () => {
  const E = makeEnv(), S = await startFakeServer(), db = new Store(E.P.dbFile), out = [], opened = [];
  try {
    S.st.autoApprove = true;
    await pair({ server: S.url, linkCode: CODE }, { db, env: E.env, openUrl: (u) => opened.push(u), print: (s) => out.push(s), sleep: () => sleep(5) });
    assert.match(out.join('\n'), /Pairing code: {2}WDJB-MJHT/); assert.equal(opened.length, 1);
  } finally { db.close(); await S.close(); E.cleanup(); }
});

test('the code never goes to a log', () => { assert.equal(mask(`x ${CODE} y`), 'x *** y'); });

test('claude-ready: the browser of this Mac opens, the sign-in ends the wait, then Claude answers one time', { skip: process.platform !== 'darwin' }, async () => {
  const E = makeEnv(), out = [], url = path.join(E.root, 'opened'), browser = path.join(E.root, 'browser');
  fs.writeFileSync(browser, `#!/bin/sh\nprintf %s "$1" > '${url}'\n`, { mode: 0o755 });
  const run = (o) => claudeReady(E.P, E.t, { print: (s) => out.push(s), browser, pollMs: 50, ...o });
  try {
    const p = run(); let i = 0;
    while (!fs.existsSync(url) && i++ < 200) await sleep(50);
    assert.match(fs.readFileSync(url, 'utf8'), /^https:\/\/claude\.com\//);
    assert.ok(!out.join('').includes('✓'), 'nothing is ready before the sign-in');
    E.setAuth({ loggedIn: true, email: 'creator@example.com', subscriptionType: 'max' });
    assert.equal(await p, 0, out.join('\n')); assert.match(out.join('\n'), /✓ signed in to Claude[\s\S]*✓ Claude answers/);
    assert.ok(fs.existsSync(E.P.claudeMark)); assert.equal(E.calls().filter((c) => c.kind === 'run').length, 1);

    out.length = 0; assert.equal(await run(), 0); assert.equal(E.calls().filter((c) => c.kind === 'login').length, 1);      // signed in: no second sign-in
    for (const [error, want] of [['Claude usage limit reached', /limit/], ['strange', /did not answer/]]) {
      E.config({ replies: [{ error }] }); out.length = 0; assert.equal(await run(), 1); assert.match(out.join('\n'), want); assert.doesNotMatch(out.join('\n'), /Claude answers/);
    }
    E.setAuth({ loggedIn: false }); out.length = 0; assert.equal(await run({ waitMs: 300 }), 1); assert.match(out.join('\n'), /✗ .*too long/);
  } finally { E.cleanup(); }
});

test('the agent writes down if Claude is signed in, for the Mac app (a look that failed says nothing)', async () => {
  const { Agent } = await import('../lib/agent.mjs');
  const kept = {}, me = { db: { setSetting: (k, v) => { kept[k] = v; } } };
  const at = '2026-12-31T00:00:00.000Z', ms = Date.parse(at);
  Agent.prototype.noteClaude.call(me, { loggedIn: true, checkedAt: at }); assert.equal(kept.claude_signed_in, `1:${ms}`);
  Agent.prototype.noteClaude.call(me, { loggedIn: false, checkedAt: at }); assert.equal(kept.claude_signed_in, `0:${ms}`);
  Agent.prototype.noteClaude.call(me, { loggedIn: true, checkedAt: at }); Agent.prototype.noteClaude.call(me, { loggedIn: false, checkedAt: at, error: 'timeout' });
  assert.equal(kept.claude_signed_in, `1:${ms}`);
});
