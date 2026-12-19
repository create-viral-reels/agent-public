// AI provider switch: a job with ai.provider "minimax" runs the same spec with `mcode exec` (lib/minimax.mjs).
// A fake `mcode` (node script) records its argv, cwd and stdin and replies in mcode's stream-json format.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { runClaude, JobError } from '../lib/claude.mjs';
import { aiChoice, findMcode, aiProviders, buildMcodeArgs, parseMcodeUsage, runMinimax, NOT_INSTALLED } from '../lib/minimax.mjs';
import { pidAlive } from '../lib/env.mjs';
import { makeEnv, sleep, NODE } from './helpers.mjs';
import { startFakeServer } from './fake-server.mjs';
import { Store } from '../lib/db.mjs';
import { pair } from '../lib/pair.mjs';
import { Agent } from '../lib/agent.mjs';
import { initLog } from '../lib/log.mjs';

const FAKE = `
const fs = require('node:fs'), path = require('node:path'), cp = require('node:child_process');
const dir = process.env.FAKE_MCODE_DIR || __FAKE_DIR__;
const argv = process.argv.slice(2);
if (argv[0] === '--version') { console.log('0.8.0'); process.exit(0); }
let cfg = {}; try { cfg = JSON.parse(fs.readFileSync(path.join(dir, 'mcode.json'), 'utf8')); } catch {}
let input = ''; process.stdin.setEncoding('utf8');
process.stdin.on('data', (d) => { input += d; });
process.stdin.on('end', () => {
  const sys = argv.includes('--system-prompt-file') ? argv[argv.indexOf('--system-prompt-file') + 1]
    : (argv.includes('--append-system-prompt-file') ? argv[argv.indexOf('--append-system-prompt-file') + 1] : null);
  fs.appendFileSync(path.join(dir, 'mcode-calls.jsonl'), JSON.stringify({ argv, cwd: process.cwd(), input,
    system: sys ? fs.readFileSync(sys, 'utf8') : null, envKeys: Object.keys(process.env).sort(), pid: process.pid }) + '\\n');
  if (cfg.mode === 'hang') {
    const kid = cp.spawn('/bin/sleep', ['600'], { stdio: 'ignore' });
    fs.writeFileSync(path.join(dir, 'kid.pid'), String(kid.pid));
    setInterval(() => {}, 1000);
    return;
  }
  const out = (o) => console.log(JSON.stringify({ schemaVersion: 1, ...o }));
  out({ type: 'exec.started' });
  out({ type: 'item.completed', item: { type: 'tool_call', toolCall: { name: 'bash', input: { command: 'ls' } } } });
  out({ type: 'item.completed', item: { type: 'agent_message', content: cfg.text || 'OK' } });
  const model = { providerId: 'minimax', modelId: (argv[argv.indexOf('--model') + 1] || '').replace('minimax/', '') };
  const usage = { inputTokens: 800, outputTokens: 20, cacheReadTokens: 200, totalTokens: 1020 };
  if (cfg.mode === 'fail') {
    out({ type: 'exec.completed', result: { type: 'exec.result', status: 'failed', output: '', error: { message: cfg.error || 'boom' }, model, usage } });
    process.exit(1);
  }
  out({ type: 'exec.completed', result: { type: 'exec.result', status: 'succeeded', output: cfg.text || 'OK', model, usage } });
});
`;

function fakeMcode(t) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'rc-mcode-test-'));
  const bin = path.join(root, 'bin'); const dir = path.join(root, 'fake'); const job = path.join(root, 'job');
  for (const d of [bin, dir, job]) fs.mkdirSync(d, { recursive: true });
  const js = path.join(root, 'fake-mcode.cjs');
  fs.writeFileSync(js, FAKE.replace('__FAKE_DIR__', JSON.stringify(dir)));
  fs.writeFileSync(path.join(bin, 'mcode'), `#!/bin/sh\nexec '${NODE}' '${js}' "$@"\n`, { mode: 0o755 });
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const procEnv = { PATH: `${bin}:/usr/bin:/bin`, HOME: root, TMPDIR: os.tmpdir() };
  return {
    root, bin, dir, job, procEnv, mcode: path.join(bin, 'mcode'),
    config: (o) => fs.writeFileSync(path.join(dir, 'mcode.json'), JSON.stringify(o)),
    calls: () => { try { return fs.readFileSync(path.join(dir, 'mcode-calls.jsonl'), 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l)); } catch { return []; } },
  };
}
const P = makeEnv({ claude: false, engine: false, ffmpeg: 'none' });
test.after(() => P.cleanup());

test('aiChoice: missing = claude; minimax with or without a model; bad values are invalid_request', () => {
  assert.deepEqual(aiChoice(undefined), { provider: 'claude', model: null });
  assert.deepEqual(aiChoice({}), { provider: 'claude', model: null });
  assert.deepEqual(aiChoice({ provider: 'minimax' }), { provider: 'minimax', model: null });
  assert.deepEqual(aiChoice({ provider: 'minimax', model: 'minimax/MiniMax-M3' }), { provider: 'minimax', model: 'MiniMax-M3' });
  assert.throws(() => aiChoice({ provider: 'gpt' }), (e) => e instanceof JobError && e.type === 'invalid_request');
  assert.throws(() => aiChoice({ provider: 'minimax', model: '../x; rm' }), (e) => e.type === 'invalid_request');
});

test('findMcode / aiProviders: minimax only when mcode is found and --version works', async (t) => {
  const F = fakeMcode(t);
  assert.equal(findMcode(F.procEnv), F.mcode);
  assert.deepEqual(await aiProviders(F.procEnv), ['claude', 'minimax']);
  const none = { PATH: '/usr/bin:/bin', HOME: F.root };
  assert.equal(findMcode(none), null);
  assert.deepEqual(await aiProviders(none), ['claude']);
  assert.deepEqual(await aiProviders({ ...F.procEnv, RC_MCODE_BIN: path.join(F.root, 'nope') }), ['claude']);
  const broken = path.join(F.root, 'broken'); fs.writeFileSync(broken, '#!/bin/sh\nexit 3\n', { mode: 0o755 });
  assert.deepEqual(await aiProviders({ ...F.procEnv, RC_MCODE_BIN: broken }), ['claude']);
});

test('buildMcodeArgs: tool-less presets are lightweight with 1 step; studio is standard, smart, capped', () => {
  const ask = buildMcodeArgs({ preset: 'ask', timeoutSec: 300 }, { model: 'MiniMax-M3.1-Flash', cwd: '/j', sysFile: '/s' });
  assert.deepEqual(ask, ['exec', '--input', '-', '--output-format', 'stream-json', '--permission', 'smart', '--cwd', '/j',
    '--model', 'minimax/MiniMax-M3.1-Flash', '--timeout', '300s', '--max-steps', '1', '--mode', 'lightweight', '--system-prompt-file', '/s']);
  const st = buildMcodeArgs({ preset: 'studio', timeoutSec: 1800 }, { model: 'MiniMax-M3', cwd: '/w', sysFile: '/s' });
  assert.ok(!st.includes('lightweight'));
  assert.ok(!st.includes('off') && !st.includes('full'));
  assert.equal(st[st.indexOf('--max-steps') + 1], '400');
  assert.equal(st[st.indexOf('--append-system-prompt-file') + 1], '/s');
});

test('parseMcodeUsage: ExecResult usage → agent usage shape with provider', () => {
  assert.deepEqual(parseMcodeUsage({ model: { modelId: 'MiniMax-M3.1-Flash' }, usage: { inputTokens: 864, outputTokens: 14, cacheReadTokens: 188, totalTokens: 1066 } }, 'x'),
    { input: 864, output: 14, cacheWrite: 0, cacheRead: 188, total: 1066, costUsd: null, model: 'MiniMax-M3.1-Flash', provider: 'minimax' });
  assert.equal(parseMcodeUsage(null, 'MiniMax-M3').total, 0);
});

test('runClaude with ai minimax: same prompt and folder through mcode; text, model, usage, live log', async (t) => {
  const F = fakeMcode(t);
  F.config({ text: 'Five reel ideas' });
  const logs = [];
  const r = await runClaude({ preset: 'ask', model: 'sonnet', prompt: 'give me ideas' }, {
    P: P.P, jobDir: F.job, ai: { provider: 'minimax' }, procEnv: F.procEnv, onLog: (k, x) => logs.push([k, x]),
  });
  assert.equal(r.text, 'Five reel ideas');
  assert.equal(r.provider, 'minimax');
  assert.equal(r.model, 'MiniMax-M3.1-Flash');   // sonnet → the fast model
  assert.equal(r.usage.provider, 'minimax');
  assert.equal(r.usage.total, 1020);
  const [c] = F.calls();
  assert.equal(c.input, 'give me ideas');
  assert.equal(fs.realpathSync(c.cwd), fs.realpathSync(F.job));
  assert.ok(c.argv.includes('lightweight'));
  assert.match(c.system, /Instagram creator/);   // the ask system prompt replaces the mcode identity
  assert.ok(!c.envKeys.includes('RC_STATE_DIR') && !c.envKeys.includes('CLAUDE_CONFIG_DIR'));
  assert.ok(logs.some(([k, x]) => k === 'tool' && x === 'bash ls'));
  // an explicit model wins
  await runClaude({ preset: 'studio', model: 'opus', prompt: 'build', system: 'S' }, { P: P.P, jobDir: F.job, ai: { provider: 'minimax', model: 'MiniMax-M3' }, procEnv: F.procEnv });
  const s = F.calls()[1];
  assert.equal(s.argv[s.argv.indexOf('--model') + 1], 'minimax/MiniMax-M3');
  assert.equal(s.argv[s.argv.indexOf('--timeout') + 1], '1800s');   // the studio floor, as for Claude
  assert.match(s.system, /^S\n\n/);
  assert.match(s.system, /only under videos\//);
});

test('minimax asked but mcode missing: the job fails with a clear message, no fallback to Claude', async (t) => {
  const F = fakeMcode(t);
  await assert.rejects(
    runClaude({ preset: 'ask', prompt: 'x' }, { P: P.P, jobDir: F.job, ai: { provider: 'minimax' }, procEnv: { PATH: '/usr/bin:/bin', HOME: F.root } }),
    (e) => e instanceof JobError && e.type === 'unavailable' && e.message === NOT_INSTALLED && e.retryable === false,
  );
});

test('mcode failures: auth, plan limit and other errors keep their tokens', async (t) => {
  const F = fakeMcode(t);
  const run = () => runClaude({ preset: 'ask', prompt: 'x' }, { P: P.P, jobDir: F.job, ai: { provider: 'minimax' }, procEnv: F.procEnv });
  F.config({ mode: 'fail', error: 'Not logged in. Please sign in.' });
  await assert.rejects(run(), (e) => e.type === 'auth' && /mcode login/.test(e.message) && e.usage.provider === 'minimax');
  F.config({ mode: 'fail', error: '429 quota exceeded' });
  await assert.rejects(run(), (e) => e.type === 'rate_limit');
  F.config({ mode: 'fail', error: 'model exploded' });
  await assert.rejects(run(), (e) => e.type === 'internal' && /model exploded/.test(e.message));
});

test('hard timeout: the whole mcode process group is killed', async (t) => {
  const F = fakeMcode(t);
  F.config({ mode: 'hang' });
  const t0 = Date.now();
  await assert.rejects(
    runMinimax({ preset: 'ask', model: 'haiku', prompt: 'x', system: '', timeoutSec: 1 }, { P: P.P, jobDir: F.job, procEnv: F.procEnv, graceSec: 1 }, { provider: 'minimax' }),
    (e) => e.type === 'timeout' && /MiniMax took longer/.test(e.message),
  );
  assert.ok(Date.now() - t0 < 15_000);
  const kid = +fs.readFileSync(path.join(F.dir, 'kid.pid'), 'utf8');
  await sleep(300);
  assert.equal(pidAlive(kid), false, 'the child of mcode is gone too');
});

test('a leased job with data.ai minimax: hello lists minimax; steps and the result record provider and model', async (t) => {
  const F = fakeMcode(t);
  F.config({ text: 'A hook' });
  const old = process.env.RC_MCODE_BIN;
  process.env.RC_MCODE_BIN = F.mcode;
  const S = await startFakeServer({ stepHandler: () => ({ done: true }) });
  const E = makeEnv({});
  initLog(E.P.logFile);
  const db = new Store(E.P.dbFile);
  await pair({ server: S.url, name: 'Test Mac' }, { db, env: E.env, openUrl: false, print: () => {}, sleep: () => sleep(5) });
  const agentId = db.getSetting('agent_id');
  E.setAuth({ loggedIn: true, email: 'creator@example.com', subscriptionType: 'max' });
  const agent = new Agent({ env: E.env, db });
  const running = agent.run();
  t.after(async () => {
    agent.stop('test end'); await running.catch(() => {}); db.close(); await S.close(); E.cleanup();
    if (old == null) delete process.env.RC_MCODE_BIN; else process.env.RC_MCODE_BIN = old;
  });
  const hello = await S.waitFor(() => S.st.agents.get(agentId).hello, 10_000, 'hello');
  assert.deepEqual(hello.ai_providers, ['claude', 'minimax']);
  const id = S.lease(agentId, { type: 'claude_ask', data: { prompt: 'hook please', model: 'haiku', ai: { provider: 'minimax', model: 'MiniMax-M3.1-Flash' } } });
  const j = await S.waitFor(() => ['succeeded', 'failed'].includes(S.job(id).status) && S.job(id), 20_000, 'job end');
  assert.equal(j.status, 'succeeded', JSON.stringify(j.fail));
  assert.equal(j.steps[0].data.text, 'A hook');
  assert.equal(j.steps[0].data.provider, 'minimax');
  assert.equal(j.steps[0].data.usage.provider, 'minimax');
  assert.equal(j.steps[0].data.usage.model, 'MiniMax-M3.1-Flash');
  assert.equal(F.calls()[0].input.includes('hook please'), true);
});
