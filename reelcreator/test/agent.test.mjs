// The whole agent against the fake server: pairing, hello, long-poll, every job type, cancel, lease lost,
// revoke, masking. Fake claude / engine / ffmpeg binaries; no network, no Keychain, no real ~/Library.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { startFakeServer } from './fake-server.mjs';
import { makeEnv, sleep, pidAlive } from './helpers.mjs';
import { Store } from '../lib/db.mjs';
import { pair } from '../lib/pair.mjs';
import { Agent } from '../lib/agent.mjs';
import { initLog } from '../lib/log.mjs';

const ELEVEN = 'sk_live_TESTKEY_abcdefghijklmnop';

async function setup(t, { server: so = {}, env: eo = {} } = {}) {
  const S = await startFakeServer(so);
  if (eo.env && eo.env.RC_ELEVENLABS_API === 'FAKE') eo = { ...eo, env: { ...eo.env, RC_ELEVENLABS_API: S.url } };
  const E = makeEnv(eo);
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
  return { E, S, db, agent, agentId, running };
}

const jobDone = (S, id) => S.waitFor(() => ['succeeded', 'failed', 'canceled'].includes(S.job(id).status) && S.job(id), 20_000, `job ${id} end`);

test('pair stores the pairing (no token in SQLite) and hello reports capabilities', async (t) => {
  const { E, S, db, agentId } = await setup(t);
  const s = db.settings();
  assert.equal(s.server_url, S.url);
  assert.equal(s.server_public_key, S.server.publicKey);
  assert.equal(s.name, 'Test Mac');
  assert.ok(!JSON.stringify(s).includes('rc_at_'), 'token is not in SQLite');
  assert.equal(fs.statSync(E.P.dbFile).mode & 0o777, 0o600);
  const tok = fs.readFileSync(path.join(E.env.RC_KEYSTORE_DIR, 'reelcreator.agent-token'), 'utf8');
  assert.match(tok, /^rc_at_/);
  const h = S.st.agents.get(agentId).hello;
  assert.equal(h.agentVersion, '0.1.0');
  assert.match(h.platform, /^darwin-(arm64|x64)$/);
  assert.ok(h.cores > 0 && h.ramGb > 0);
  assert.equal(h.ffmpeg, '9.1-fake');
  assert.equal(h.claudeVersion, '2.1.349');
  assert.deepEqual(h.engine, { installed: true, version: '0.1.0' });
  assert.deepEqual(h.styles, ['headline-slam']);
  assert.deepEqual(h.slots, { render: 1, claude: 2 });
  assert.equal(h.claude.loggedIn, true);
  assert.equal(h.claude.email, 'creator@example.com');
  assert.deepEqual(h.jobs, []);
  // polls keep coming with the free slots
  await S.waitFor(() => S.st.agents.get(agentId).lastPoll, 5000, 'poll');
  assert.deepEqual(S.st.agents.get(agentId).lastPoll.free, { render: 1, claude: 2, login: 1 });
});

test('claude_ask: preset ask, reply through step claude_result', async (t) => {
  const { E, S, agentId } = await setup(t, { server: { stepHandler: () => ({ done: true }) } });
  const id = S.lease(agentId, { type: 'claude_ask', data: { claude: { preset: 'ask', model: 'sonnet', prompt: 'Hello there', system: 'SYS', timeoutSec: 60, evil: '--x' } } });
  const j = await jobDone(S, id);
  assert.equal(j.status, 'succeeded');
  assert.deepEqual(j.steps.map((s) => s.step), ['claude_result']);
  assert.deepEqual(j.steps[0].data, { text: 'echo:Hello there', model: 'claude-sonnet-4-5', provider: 'claude' });
  const run = E.calls().find((c) => c.kind === 'run');
  assert.deepEqual(run.args, ['--here', '-p', '--model', 'sonnet', '--no-session-persistence', '--strict-mcp-config', '--output-format', 'stream-json', '--verbose',
    '--tools', '', '--setting-sources', '', '--system-prompt', 'SYS', '--disallowedTools', 'WebSearch', 'WebFetch']);
  assert.equal(fs.realpathSync(run.cwd), fs.realpathSync(path.join(E.P.jobsDir, id)));
  assert.equal(run.browser, 'true');
  // live log: sent before the step, numbered, attempt-tagged
  const logs = j.logs || [];
  assert.deepEqual(logs.map((l) => [l.kind, l.text]), [['stage', 'Claude is writing'],
    ['info', 'Claude started (claude-sonnet-4-5)'], ['claude', 'echo:Hello there'], ['result', 'Claude finished in 1.2 s, 1 turn']]);
  assert.deepEqual(logs.map((l) => l.n), [1, 2, 3, 4]);
  assert.ok(logs.every((l) => l.attempt === 1 && !Number.isNaN(Date.parse(l.t))));
  const order = S.st.requests.filter((r) => r.path.includes(id)).map((r) => r.path.split('/').pop());
  assert.ok(order.indexOf('log') < order.indexOf('step'), order.join(','));
});

test('claude_ask: auth failure is classified, reported, and refreshes the status', async (t) => {
  const { E, S, agentId } = await setup(t);
  E.config({ replies: [{ error: 'Invalid API key · Please run /login' }] });
  E.setAuth({ loggedIn: false });
  const before = S.st.requests.filter((r) => r.path.endsWith('/hello')).length;
  const id = S.lease(agentId, { type: 'claude_ask', data: { prompt: 'x', model: 'haiku' } });
  const j = await jobDone(S, id);
  assert.equal(j.status, 'failed');
  assert.equal(j.fail.type, 'auth');
  await S.waitFor(() => S.st.requests.filter((r) => r.path.endsWith('/hello')).length > before, 5000, 'hello after auth change');
  assert.equal(S.st.agents.get(agentId).hello.claude.loggedIn, false);
});

test('research: stream-json trace drives stages; repair spec runs once', async (t) => {
  let n = 0;
  const { E, S, agentId } = await setup(t, { server: { stepHandler: (j, step, data) => {
    n++;
    if (n === 1) return { claude: { preset: 'repair', model: 'sonnet', prompt: 'fix this', system: 'R', timeoutSec: 120 } };
    return { done: true };
  } } });
  E.config({ replies: [{ text: 'not json' }, { text: '{"fixed":true}' }] });
  const id = S.lease(agentId, { type: 'research', data: { claude: { preset: 'research', model: 'sonnet', prompt: 'research @x', system: 'RS', timeoutSec: 300 } } });
  const j = await jobDone(S, id);
  assert.equal(j.status, 'succeeded');
  assert.equal(j.steps.length, 2);
  assert.deepEqual(j.steps[0].data.trace, { searches: 1, fetches: [{ url: 'https://example.com/a', ok: true }, { url: 'https://www.instagram.com/someone/', ok: false }] });
  assert.equal(j.steps[1].data.text, '{"fixed":true}');
  const runs = E.calls().filter((c) => c.kind === 'run');
  assert.ok(runs[0].args.includes('--disallowedTools') && runs[0].args.includes('WebFetch(domain:*.instagram.com)'));
  assert.ok(runs[1].args.includes('--append-system-prompt') && runs[1].args[runs[1].args.indexOf('--tools') + 1] === '');
  const stages = j.progress.map((p) => p.stage);
  assert.ok(stages.includes('searching') && stages.includes('planning'), stages.join(','));
});

test('research in scan mode: no web tools, never "Searching the web"', async (t) => {
  const { E, S, agentId } = await setup(t, { server: { stepHandler: () => ({ done: true }) } });
  E.config({ replies: [{ text: '{"plan":true}' }] });
  // data.scan plus a spec that (wrongly) names the web preset: the agent still runs tool-less
  for (const data of [{ scan: true, claude: { preset: 'research', model: 'opus', prompt: 'plan from scan', system: 'SS', timeoutSec: 300 } },
    { claude: { preset: 'repair', model: 'opus', prompt: 'plan from scan', system: 'SS', timeoutSec: 300 } }]) {
    const before = E.calls().filter((c) => c.kind === 'run').length;
    const id = S.lease(agentId, { type: 'research', data });
    const j = await jobDone(S, id);
    assert.equal(j.status, 'succeeded', JSON.stringify(j.fail));
    const run = E.calls().filter((c) => c.kind === 'run')[before];
    const a = run.args;
    assert.equal(a[a.indexOf('--tools') + 1], '', 'no tools at all');
    assert.ok(!a.includes('--allowedTools') && !a.includes('--include-partial-messages'));
    assert.ok(!a.some((x) => /^WebSearch,|WebFetch\(/.test(x)), a.join(' '));
    assert.deepEqual(a.slice(a.indexOf('--disallowedTools'), a.indexOf('--disallowedTools') + 3), ['--disallowedTools', 'WebSearch', 'WebFetch']);
    assert.ok(!('trace' in j.steps[0].data), 'no web trace in scan mode');
    // progress is throttled (1 s), so the fake (instant) Claude may finish before "Planning" is sent; the live log
    // has every stage
    const texts = j.progress.map((p) => p.stageText);
    assert.equal(texts[0], 'Reading competitor data');
    assert.ok(!texts.some((x) => /web|sources/i.test(x)), texts.join(','));
    const stages = (j.logs || []).filter((l) => l.kind === 'stage').map((l) => l.text);
    assert.deepEqual(stages.slice(0, 2), ['Reading competitor data', 'Planning your project']);
    assert.ok(!(j.logs || []).some((l) => /Searching the web|Reading sources/.test(l.text)), 'no web stage in the live log');
  }
});

test('inspire: download, probe, extract, STT with the lease key, frame upload, prepared, Claude', async (t) => {
  const { E, S, agentId } = await setup(t, {
    env: { env: { RC_ELEVENLABS_API: 'FAKE' } },
    server: { stepHandler: (j, step) => (step === 'prepared'
      ? { claude: { preset: 'inspire', model: 'sonnet', system: 'IS', prompt: 'analyse', timeoutSec: 360, frames: true } }
      : { done: true }) },
  });
  E.config({ frames: 3, scenes: 2 });
  S.st.s3.set('in.mov', crypto.randomBytes(5000));
  const { url } = S;
  // point STT at the fake server
  S.st.sttRefuse = ['scribe_v2'];
  const id = S.lease(agentId, { type: 'inspire', data: { input: { url: `${url}/dl/in.mov`, size: 5000, name: 'clip.mov' } }, secrets: { elevenKey: ELEVEN } });
  const j = await jobDone(S, id);
  assert.equal(j.status, 'succeeded', JSON.stringify(j.fail));
  const prepared = j.steps.find((s) => s.step === 'prepared').data;
  assert.deepEqual(prepared, { durationSec: 12, hasAudio: true, width: 720, height: 1280, sceneCount: 3,
    frames: ['frames/1.jpg', 'frames/2.jpg', 'frames/3.jpg'], transcript: 'hello world', transcriptLang: 'en' });
  assert.deepEqual(S.st.stt.map((x) => x.model), ['scribe_v2', 'scribe_v1'], 'falls back to scribe_v1');
  assert.ok(S.st.stt.every((x) => x.key === ELEVEN));
  const frames = [...S.st.files.values()].filter((f) => f.jobId === id);
  assert.deepEqual(frames.map((f) => [f.name, f.kind, f.status]), [['1.jpg', 'frame', 'ready'], ['2.jpg', 'frame', 'ready'], ['3.jpg', 'frame', 'ready']]);
  const run = E.calls().find((c) => c.kind === 'run');
  assert.ok(run.args.includes('--add-dir'));
  assert.equal(fs.realpathSync(run.args[run.args.indexOf('--add-dir') + 1]), fs.realpathSync(path.join(E.P.jobsDir, id, 'frames')));
  const ff = E.ffCalls();
  assert.deepEqual(ff.find((c) => c.tool === 'ffmpeg' && c.args.includes('-vn')).args.slice(0, 6), ['-nostdin', '-hide_banner', '-y', '-v', 'error', '-i']);
  assert.ok(ff.some((c) => c.args.includes('fps=1.00000,scale=540:-2')));
  assert.ok(!fs.readdirSync(path.join(E.P.jobsDir, id)).some((f) => f.startsWith('input.')), 'input video deleted after extraction');
  // live log: milestones, the Claude tool calls (paths relative to the job dir), never the key
  const texts = (j.logs || []).map((l) => `${l.kind}|${l.text}`);
  for (const want of ['stage|Downloading the video', 'info|Video: 12 s, 720×1280, with audio', 'info|ffmpeg: 3 frames at 540 px, 3 scenes',
    'stage|Transcribing the voice (ElevenLabs)', 'info|Transcribed 11 characters (scribe_v1, en)', 'info|Uploaded 3 frames',
    'stage|Claude is studying the reel', 'tool|Read frames/1.jpg', 'result|Claude finished in 1.2 s, 1 turn']) {
    assert.ok(texts.includes(want), `missing ${want} in\n${texts.join('\n')}`);
  }
  // the key never reaches the API or the log
  assert.ok(!S.allRequestText().includes(ELEVEN));
  assert.ok(!E.logText().includes(ELEVEN));
});

test('inspire: a file with no video stream fails invalid_request', async (t) => {
  const { E, S, agentId } = await setup(t);
  E.config({ probe: { streams: [{ codec_type: 'audio' }], format: { duration: '3' } } });
  S.st.s3.set('a.mp4', Buffer.from('x'));
  const id = S.lease(agentId, { type: 'inspire', data: { input: { url: `${S.url}/dl/a.mp4`, size: 1, name: 'a.mp4' } } });
  const j = await jobDone(S, id);
  assert.equal(j.fail.type, 'invalid_request');
  assert.match(j.fail.message, /no video stream/);
  assert.equal(j.fail.retryable, false);
});

test('render: engine make, progress mapping, multipart upload, complete, key only in the child env', async (t) => {
  const { E, S, agentId } = await setup(t, { server: { partSize: 1024 * 1024, singleMax: 1024 * 1024 }, env: { env: { RC_RENDER_WORKERS: '2' } } });
  E.config({ render: { mode: 'ok', videoBytes: 2.5 * 1024 * 1024 } });
  const id = S.lease(agentId, { type: 'render', secrets: { elevenKey: ELEVEN },
    data: { style: 'headline-slam', scriptText: 'Line one.\r\n\r\nLine two.', lang: 'hinglish', lenSec: 15, draft: true, voiceId: 'abc', title: 'T' } });
  const j = await jobDone(S, id);
  assert.equal(j.status, 'succeeded', JSON.stringify(j.fail));
  // the render (2.5 MiB) is encoded once into the Instagram master (fake: 1/2) and the panel preview (fake: 1/10)
  assert.deepEqual(j.result, { durationSec: 15.2, sizeBytes: 1.25 * 1024 * 1024, previewBytes: 262144, width: 540, height: 960 });
  const enc = E.ffCalls().filter((c) => c.tool === 'ffmpeg' && c.args.includes('-c:v'));
  assert.deepEqual(enc.map((c) => path.basename(c.args.at(-1))), ['video.part.mp4', 'preview.part.mp4']);
  assert.ok(enc.every((c) => path.basename(c.args[c.args.indexOf('-i') + 1]) === 'render.mp4'), 'both from the render output');
  const call = E.reelCalls()[0];
  assert.equal(call.keySha, crypto.createHash('sha256').update(ELEVEN).digest('hex'));
  assert.equal(call.script, 'Line one.\n\nLine two.');
  assert.deepEqual(call.args.slice(0, 2), ['make', '--style']);
  assert.ok(call.args.includes('--workers') && call.args.includes('--draft') && call.args.includes('--voice-id'));
  const pcts = j.progress.map((p) => p.pct);
  assert.ok(pcts.every((p, i) => i === 0 || p >= pcts[i - 1]), `monotonic ${pcts}`);
  assert.equal(j.progress.at(-1).stage, 'uploading');
  const files = [...S.st.files.values()].filter((f) => f.jobId === id);
  assert.deepEqual(files.map((f) => [f.name, f.kind, f.method, f.status]).sort(),
    [['captions.srt', 'srt', 'put', 'ready'], ['cover.jpg', 'cover', 'put', 'ready'], ['preview.mp4', 'preview', 'put', 'ready'], ['video.mp4', 'video', 'multipart', 'ready']]);
  assert.equal(S.st.s3Puts.filter((p) => p.key.endsWith('video.mp4')).length, 2, '2 parts of 1 MiB');
  await S.waitFor(() => !fs.existsSync(path.join(E.P.jobsDir, id)), 3000, 'work dir removed after upload');
  assert.ok(!S.allRequestText().includes(ELEVEN));
  assert.ok(!E.logText().includes(ELEVEN));
});

test('render: engine error is masked and reported internal', async (t) => {
  const { E, S, agentId } = await setup(t);
  E.config({ render: { mode: 'fail' } });
  const id = S.lease(agentId, { type: 'render', data: { style: 'headline-slam', scriptText: 'x', lenSec: 15 } });
  const j = await jobDone(S, id);
  assert.equal(j.fail.type, 'internal');
  assert.ok(!j.fail.message.includes('sk_ABCDEFGH123live'), j.fail.message);
  assert.match(j.fail.message, /style kit crashed/);
});

test('cancel kills the whole process group in < 5 s and reports canceled', async (t) => {
  const { E, S, agentId } = await setup(t);
  E.config({ render: { mode: 'hang' } });
  const id = S.lease(agentId, { type: 'render', data: { style: 'headline-slam', scriptText: 'x', lenSec: 15 } });
  const pidsFile = path.join(E.fakeDir, 'hang.pids');
  await S.waitFor(() => fs.existsSync(pidsFile), 10_000, 'engine started');
  const pids = JSON.parse(fs.readFileSync(pidsFile, 'utf8'));
  assert.ok(pidAlive(pids.main) && pidAlive(pids.child));
  const t0 = Date.now();
  S.push(agentId, { type: 'job.cancel', jobId: id });
  await S.waitFor(() => !pidAlive(pids.main) && !pidAlive(pids.child), 5000, 'processes gone');
  const ms = Date.now() - t0;
  assert.ok(ms < 5000, `${ms} ms`);
  const j = await jobDone(S, id);
  assert.equal(j.status, 'canceled');
  assert.equal(j.fail.type, 'canceled');
});

test('lease lost (409) mid-run: the job is killed and its work dir deleted', async (t) => {
  const { E, S, agentId } = await setup(t);
  E.config({ render: { mode: 'hang' } });
  const id = S.lease(agentId, { type: 'render', data: { style: 'headline-slam', scriptText: 'x', lenSec: 15 } });
  const pidsFile = path.join(E.fakeDir, 'hang.pids');
  await S.waitFor(() => fs.existsSync(pidsFile), 10_000, 'engine started');
  const pids = JSON.parse(fs.readFileSync(pidsFile, 'utf8'));
  S.job(id).lost = true;
  await S.waitFor(() => !pidAlive(pids.main) && !pidAlive(pids.child), 6000, 'processes gone');
  await S.waitFor(() => !fs.existsSync(path.join(E.P.jobsDir, id)), 3000, 'work dir deleted');
  assert.equal(S.job(id).fail, null, 'nothing reported for a lost lease');
});

for (const passthrough of [true, false]) {
  test(`claude_login relay through the PTY (${passthrough ? 'wrapper passes BROWSER' : 'direct CLI + open shims'})`, async (t) => {
    const { E, S, agentId } = await setup(t, { server: { stepHandler: (j, step) => (step === 'url' ? { wait: true } : { done: true }) }, env: { browserPassthrough: passthrough } });
    E.setAuth({ loggedIn: false });
    E.config({ goodCode: 'GOODCODE-123#state-xyz' });
    const id = S.lease(agentId, { type: 'claude_login' });
    await S.waitFor(() => S.job(id).steps.length, 15_000, 'url step');
    assert.deepEqual(S.job(id).steps[0], { step: 'url', data: { url: 'https://claude.ai/oauth/authorize?z-FAKEchallenge0123456789abcdefghijklmnopqrstu' } });
    S.push(agentId, { type: 'login.code', jobId: id, code: 'GOODCODE-123#state-xyz' });
    const j = await jobDone(S, id);
    assert.equal(j.status, 'succeeded', JSON.stringify(j.fail));
    assert.equal(j.result.loggedIn, true);
    assert.equal(j.result.email, 'creator@example.com');
    assert.equal(j.result.subscriptionType, 'max');
    assert.match(j.result.output, /Login successful/);
    assert.ok(!j.result.output.includes('GOODCODE'), j.result.output);
    const login = E.calls().find((c) => c.kind === 'login');
    assert.equal(login.tty, true, 'the CLI saw a terminal');
    assert.equal(login.browser, 'true', 'BROWSER=true reached the CLI');
    assert.equal(E.calls().find((c) => c.kind === 'code').codeLen, 'GOODCODE-123#state-xyz'.length);
    assert.ok(!S.allRequestText().includes('GOODCODE'));
    assert.ok(!E.logText().includes('GOODCODE'));
    await S.waitFor(() => S.st.agents.get(agentId).hello.claude.loggedIn === true, 5000, 'hello with loggedIn');
  });
}

test('claude_login: a wrong code completes with loggedIn false; cancel kills the PTY', async (t) => {
  const { E, S, agentId } = await setup(t, { server: { stepHandler: () => ({ wait: true }) } });
  E.setAuth({ loggedIn: false });
  E.config({ goodCode: 'right' });
  const id = S.lease(agentId, { type: 'claude_login' });
  await S.waitFor(() => S.job(id).steps.length, 15_000, 'url step');
  S.push(agentId, { type: 'login.code', jobId: id, code: 'wrong-code-1' });
  const j = await jobDone(S, id);
  assert.equal(j.result.loggedIn, false);
  assert.match(j.result.output, /wasn't accepted/);
  assert.ok(!j.result.output.includes('wrong-code-1'));
  // cancel while waiting for a code
  const id2 = S.lease(agentId, { type: 'claude_login' });
  await S.waitFor(() => S.job(id2).steps.length, 15_000, 'url step 2');
  S.push(agentId, { type: 'job.cancel', jobId: id2 });
  const j2 = await jobDone(S, id2);
  assert.equal(j2.status, 'canceled');
});

test('claude_logout runs auth logout and reports loggedIn false', async (t) => {
  const { S, agentId } = await setup(t);
  const id = S.lease(agentId, { type: 'claude_logout' });
  const j = await jobDone(S, id);
  assert.deepEqual(j.result, { loggedIn: false });
});

test('render_import uploads legacy files or fails not_found', async (t) => {
  const { E, S, agentId } = await setup(t);
  const id = crypto.randomUUID();
  const d = path.join(E.P.legacyJobsDir, id);
  fs.mkdirSync(d, { recursive: true });
  fs.writeFileSync(path.join(d, 'video.mp4'), crypto.randomBytes(3000));
  fs.writeFileSync(path.join(d, 'cover.jpg'), 'c');
  S.lease(agentId, { id, type: 'render_import' });
  const j = await jobDone(S, id);
  assert.deepEqual(j.result, { durationSec: null, sizeBytes: 3000 });
  assert.equal([...S.st.files.values()].filter((f) => f.jobId === id && f.status === 'ready').length, 2);
  const id2 = S.lease(agentId, { type: 'render_import' });
  assert.equal((await jobDone(S, id2)).fail.type, 'not_found');
});

test('hello cancel list and claude.refresh', async (t) => {
  const { E, S, agentId } = await setup(t);
  E.setAuth({ loggedIn: true, email: 'other@example.com', subscriptionType: 'pro' });
  S.push(agentId, { type: 'claude.refresh' });
  await S.waitFor(() => S.st.agents.get(agentId).hello.claude.email === 'other@example.com', 5000, 'refreshed hello');
});

test('revoked: poll gets 403 revoked, the agent stops (exit 0) and remembers it', async (t) => {
  const { S, db, agentId, running } = await setup(t);
  S.revoke(agentId);
  const code = await Promise.race([running, sleep(5000).then(() => 'timeout')]);
  assert.equal(code, 0);
  assert.ok(db.getSetting('revoked_at'));
});

test('bad envelopes from the server are rejected (wrong aud)', async (t) => {
  const { S, agentId } = await setup(t);
  S.st.envelopeHook = (f) => ({ ...f, aud: 'someone-else' });
  const id = S.lease(agentId, { type: 'claude_ask', data: { prompt: 'x' } });
  await sleep(800);
  assert.equal(S.job(id).status, 'leased', 'a lease in a foreign-audience envelope is ignored');
  S.st.envelopeHook = null;
});

// ── stop / restart: jobs go back to the server (interrupted, no attempt used); a new server gets /hello at once ──

test('a new server version in a poll reply sends /hello again with the same boot id', async (t) => {
  const { S, agentId } = await setup(t);
  const a = S.st.agents.get(agentId);
  const first = a.helloCount;
  assert.match(a.hello.bootId, /^[0-9a-f-]{36}$/);
  const boot = a.hello.bootId;
  await sleep(700);   // some polls from an old server (no version): no extra hello
  assert.equal(a.helloCount, first);
  S.st.serverVersion = 'v2+abc';   // the deploy finished
  await S.waitFor(() => a.helloCount > first, 5000, 'hello after the server version changed');
  assert.equal(a.hello.bootId, boot);
  const n = a.helloCount;
  await sleep(1000);   // the same version again: no more hellos
  assert.equal(a.helloCount, n);
});

test('stop (SIGTERM): no new lease; a job that cannot finish in the grace time goes back as interrupted', async (t) => {
  const { E, S, agent, agentId, running } = await setup(t, { env: { env: { RC_STOP_GRACE_MS: '800' } } });
  E.config({ render: { mode: 'hang' } });
  const id = S.lease(agentId, { type: 'render', data: { style: 'headline-slam', scriptText: 'x', lenSec: 15 } });
  const pidsFile = path.join(E.fakeDir, 'hang.pids');
  await S.waitFor(() => fs.existsSync(pidsFile), 10_000, 'engine started');
  const pids = JSON.parse(fs.readFileSync(pidsFile, 'utf8'));
  const t0 = Date.now();
  agent.stop('SIGTERM');
  // a lease that reaches the stopping agent is given back at once, never started
  const late = S.lease(agentId, { type: 'claude_ask', data: { prompt: 'hi' } });
  agent.runner.lease({ id: late, type: 'claude_ask', attempt: 1, data: { prompt: 'hi' } });
  await running;
  const ms = Date.now() - t0;
  assert.ok(ms >= 700 && ms < 8000, `${ms} ms`);
  assert.ok(!pidAlive(pids.main) && !pidAlive(pids.child), 'processes gone');
  assert.equal(S.job(id).fail.type, 'interrupted');
  assert.equal(S.job(id).fail.retryable, true);
  assert.equal(S.job(late).fail.type, 'interrupted');
  assert.ok(!S.st.requests.some((r) => r.path.endsWith(`/jobs/${late}/start`)), 'the late lease never started');
});

test('stop (SIGTERM): a job that finishes in the grace time completes', async (t) => {
  const { E, S, agent, agentId, running } = await setup(t, { env: { env: { RC_STOP_GRACE_MS: '15000' } } });
  E.config({ render: { mode: 'ok', delayMs: 1500 } });
  const id = S.lease(agentId, { type: 'render', data: { style: 'headline-slam', scriptText: 'x', lenSec: 15 } });
  await S.waitFor(() => fs.existsSync(path.join(E.fakeDir, 'slow.started')), 10_000, 'engine started');
  agent.stop('SIGTERM');
  await running;
  const j = S.job(id);
  assert.equal(j.status, 'succeeded', JSON.stringify(j.fail));
});

test('stop (SIGTERM): a second signal skips the grace time', async (t) => {
  const { E, S, agent, agentId, running } = await setup(t, { env: { env: { RC_STOP_GRACE_MS: '15000' } } });
  E.config({ render: { mode: 'hang' } });
  const id = S.lease(agentId, { type: 'render', data: { style: 'headline-slam', scriptText: 'x', lenSec: 15 } });
  await S.waitFor(() => fs.existsSync(path.join(E.fakeDir, 'hang.pids')), 10_000, 'engine started');
  const t0 = Date.now();
  agent.stop('SIGTERM');
  await sleep(300);
  assert.ok(agent.runner.active.has(id), 'the job still runs in the grace time');
  agent.stop('SIGTERM');
  await running;
  assert.ok(Date.now() - t0 < 8000);
  assert.equal(S.job(id).fail.type, 'interrupted');
});
