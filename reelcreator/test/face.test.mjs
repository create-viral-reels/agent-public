// Face videos on the Mac: face_prepare, the render of a face reel, "Change style", "Correct it" and the quality gate, with
// a fake server, a fake engine (test/fixtures/fake-studio.mjs) and a fake Claude. The real tools have their own tests in
// the engine. Contract: docs/FACE-VIDEO-CONTRACT.md in the SaaS repo.
import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import zlib from 'node:zlib';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import http from 'node:http';
import { startFakeServer } from './fake-server.mjs';
import { addStudio, makeEnv, sleep } from './helpers.mjs';
import { Store } from '../lib/db.mjs';
import { pair } from '../lib/pair.mjs';
import { Agent } from '../lib/agent.mjs';
import { initLog } from '../lib/log.mjs';
import { collectCaps, faceVideoInfo } from '../lib/caps.mjs';
import { faceIdOf, reelKey } from '../lib/jobs/index.mjs';
import { applyFixes, correctPrompt, parseFixes, similarity } from '../lib/jobs/face_prepare.mjs';
import { cleanFace, cleanPrepare, quietLog, sweepCache } from '../lib/jobs/face_common.mjs';
import { SPEECH_MODELS, getSpeechModel } from '../lib/jobs/speech_models.mjs';
import { applyTuning, facePrompt, readPost } from '../lib/jobs/face_render.mjs';
import { buildArgs, sanitizeSpec } from '../lib/claude.mjs';
import { guardText } from '../lib/minimax.mjs';

const sha = (b) => crypto.createHash('sha256').update(b).digest('hex');
const FID = '11111111-2222-4333-8444-555555555555';
const SETUP = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..', 'setup.sh');

async function start(t, { env = {}, styles } = {}) {
  const S = await startFakeServer({}), E = makeEnv({ env: { RC_CANCEL_WAIT_MS: '1500', RC_ELEVENLABS_API: S.url, RC_STT_RETRY_MS: '5', RC_FACE_MIN_DISK_GB: '0', RC_SERVER_RETRY_MS: '300', ...env } });
  const studio = addStudio(E, styles);
  initLog(E.P.logFile);
  const db = new Store(E.P.dbFile);
  await pair({ server: S.url, name: 'Test Mac' }, { db, env: E.env, openUrl: false, print: () => {}, sleep: () => sleep(5) });
  const agentId = db.getSetting('agent_id');
  E.setAuth({ loggedIn: true, email: 'creator@example.com', subscriptionType: 'max' });
  const agent = new Agent({ env: E.env, db }), running = agent.run();
  await S.waitFor(() => S.st.agents.get(agentId).hello, 10_000, 'hello');
  t.after(async () => { agent.stop('test end'); await running.catch(() => {}); db.close(); await S.close(); E.cleanup(); });
  const up = (key, v) => { const b = Buffer.isBuffer(v) ? v : Buffer.from(v); S.st.s3.set(key, b); return { url: `${S.url}/dl/${key}?X-Amz-Signature=secretsig`, size: b.length, sha256: sha(b) }; };
  const end = async (id, ms = 20_000) => { await S.waitFor(() => ['succeeded', 'failed', 'canceled'].includes(S.job(id).status), ms, 'job end'); await S.waitFor(() => !agent.runner.active.has(id), 5000, 'slot free'); return S.job(id); };
  const names = (id) => [...S.st.files.values()].filter((f) => f.jobId === id).map((f) => f.name).sort();
  const file = (id, name) => S.st.s3.get(`org/x/jobs/${id}/${name}`);
  const logs = (id) => (S.job(id).logs || []).map((l) => l.text).join('\n');
  return { S, E, db, agent, agentId, studio, up, end, names, file, logs, steps: () => studio.calls().map((c) => c.step) };
}
const stages = (j) => [...new Set(j.progress.map((p) => p.stage))].filter((s) => s !== 'starting' && s !== 'done');

// ── face_prepare ────────────────────────────────────────────────────────────────────────────────────────────────
const prepData = (X, o = {}) => ({ faceVideoId: FID, options: { lang: 'auto', layout: 'auto', person: 'auto', ...(o.options || {}) }, source: { ...X.up('src.mov', 'a real person speaks'), ext: 'mov' }, brandWords: [], stt: 'offline', ...o.data });

test('face_prepare without a key: the step order, the result, the uploads and no private file left', async (t) => {
  const X = await start(t, { env: { RC_PROGRESS_MIN_MS: '0' } });
  X.E.config({ replies: [{ text: '[{"i":1,"w":"mathlab"},{"i":3,"w":"love"}]' }] });
  const j = await X.end(X.S.lease(X.agentId, { type: 'face_prepare', data: prepData(X) }));
  assert.equal(j.status, 'succeeded', JSON.stringify(j.fail));
  assert.deepEqual(stages(j), ['download', 'normalize', 'sound', 'words', 'face', 'cuts', 'upload']);
  assert.deepEqual(X.steps().filter((s) => s !== 'face doctor'), ['face normalize', 'face sound', 'face words', 'face face', 'face cuts']);
  const w = X.studio.calls().find((c) => c.step === 'face words');
  assert.ok(!w.args.includes('--allow-download'), 'the agent downloads the models, not the engine'); assert.equal(w.key, null); assert.equal(w.ffmpeg, X.E.P.ffmpeg);
  assert.deepEqual(X.names(j.id), ['before.mp4', 'clip.mp4', 'face-data.json.gz']);
  const kinds = Object.fromEntries([...X.S.st.files.values()].map((f) => [f.name, f.kind]));
  assert.deepEqual(kinds, { 'clip.mp4': 'face_clip', 'before.mp4': 'face_before', 'face-data.json.gz': 'face_data' });
  assert.deepEqual(j.result.words.map((x) => x.w), ['In', 'mathlab', 'you', 'like', 'code', 'and', 'ship', 'it', 'धीरे', 'धीरे']);   // "like" is certain: Claude cannot change it
  assert.deepEqual([j.result.words[1].by, j.result.words[1].orig, j.result.words[1].p], ['claude', 'matlab', 0.7]);
  assert.equal(j.result.probe.dur, 3); assert.equal(j.result.probe.lufs, -30.8); assert.deepEqual(j.result.warnings, ['low_sound']);
  assert.deepEqual(j.result.people, [{ id: 'p1', share: 0.95, cx: 0.5 }]); assert.equal(j.result.cuts[0].why, 'end');
  const data = JSON.parse(zlib.gunzipSync(X.file(j.id, 'face-data.json.gz')));
  assert.equal(data.words[1].w, 'mathlab'); assert.equal(data.v, 1); assert.ok(data.track);
  assert.equal(fs.existsSync(path.join(X.E.P.jobsDir, j.id)), false);
  assert.deepEqual(fs.readdirSync(path.join(X.E.P.faceCache, FID)), ['clip.mp4']);
  for (const s of ['matlab', 'धीरे', 'secretsig']) assert.ok(!X.logs(j.id).includes(s) && !X.E.logText().includes(s), `no "${s}" in the logs`);
});

test('repeated takes: the groups go to the server in a key of their own, and a reel gets the cuts of the server', async (t) => {
  const X = await start(t), takes = [{ id: 'g1', kind: 'repeat', sure: true, pick: 'g1b', why: 'last', keep: 'g1b', parts: [{ id: 'g1a', take: true, from: 0, to: 3, s: 0, e: 1.1, full: true }, { id: 'g1b', take: true, from: 4, to: 7, s: 1.1, e: 2.1, full: true }] }];
  X.E.config({ replies: [{ text: '[]' }] }); X.studio.set({ takes });
  const j = await X.end(X.S.lease(X.agentId, { type: 'face_prepare', data: prepData(X) }));
  assert.equal(j.status, 'succeeded', JSON.stringify(j.fail)); assert.deepEqual(j.result.takes, takes); assert.deepEqual(j.result.cuts.map((c) => c.why), ['end'], 'an older server knows each cut');
  assert.deepEqual(JSON.parse(zlib.gunzipSync(X.file(j.id, 'face-data.json.gz'))).takes, takes); assert.ok(!X.logs(j.id).includes('matlab'));
  X.studio.set({}); const k = await X.end(X.S.lease(X.agentId, { type: 'face_prepare', data: prepData(X) })); assert.equal('takes' in k.result, false);
  const cut = { id: 'g1a', s: 0, e: 1.1, why: 'take', on: true }; assert.deepEqual(cleanFace({ faceVideoId: FID, words: j.result.words, cuts: [cut], clip: X.up('c.mp4', 'c'), data: X.up('d.gz', 'd') }).cuts, [cut]);
});

test('face_prepare with a key: scribe_v1 word times, and the Mac does it when ElevenLabs refuses', async (t) => {
  const X = await start(t);
  X.E.config({ replies: [{ text: '[]' }] });
  X.S.st.sttAnswer = { language_code: 'eng', words: [{ text: 'Hello', start: 0.1, end: 0.4, type: 'word', logprob: -0.1 }, { text: ' ', start: 0.4, end: 0.5, type: 'spacing' }, { text: 'big', start: 0.5, end: 0.7, type: 'word', logprob: -0.1 }, { text: 'world.', start: 0.7, end: 1, type: 'word', logprob: -2 }] };
  const j = await X.end(X.S.lease(X.agentId, { type: 'face_prepare', data: prepData(X, { data: { stt: 'elevenlabs' } }), secrets: { elevenKey: 'sk_secret_eleven_1234' } }));
  assert.equal(j.status, 'succeeded', JSON.stringify(j.fail));
  assert.deepEqual(j.result.words.map((w) => w.w), ['Hello', 'big', 'world.']); assert.equal(X.S.st.stt[0].model, 'scribe_v1');
  assert.ok(X.studio.calls().every((c) => c.key === null), 'the key never reaches the engine');
  assert.ok(!X.logs(j.id).includes('sk_secret_eleven_1234') && !X.E.logText().includes('sk_secret_eleven_1234'));
  X.S.st.sttStatus = 401;
  const k = await X.end(X.S.lease(X.agentId, { type: 'face_prepare', data: prepData(X), secrets: { elevenKey: 'sk_secret_eleven_1234' } }));
  assert.equal(k.status, 'succeeded'); assert.equal(X.S.st.stt.length, 2, 'no more tries after 401'); assert.equal(k.result.words.length, 10);
});

test('face_prepare: the types of the clip errors, and the private files go away', async (t) => {
  const X = await start(t);
  for (const [step, type, retry] of [['face normalize', 'too_short', false], ['face normalize', 'no_sound', false], ['face words', 'no_speech', false], ['face words', 'stt_missing', true], ['face face', 'no_face', true]]) {
    X.studio.set({ fail: { [step]: { code: 3, type, message: 'text of the engine' } } });
    const j = await X.end(X.S.lease(X.agentId, { type: 'face_prepare', data: prepData(X) }));
    assert.deepEqual([j.fail.type, j.fail.retryable], [type, retry]); assert.equal(fs.existsSync(path.join(X.E.P.jobsDir, j.id)), false, `${type}: job folder`);
    assert.deepEqual(X.names(j.id), []);
  }
  X.studio.set({ fail: { 'face normalize': { code: 3, type: 'too_long', message: 'This video is 4:10 long. Use one up to 3 minutes.' } } });
  assert.match((await X.end(X.S.lease(X.agentId, { type: 'face_prepare', data: prepData(X) }))).fail.message, /4:10/);
  X.studio.set({ fail: { 'face sound': { code: 1, message: 'write failed: No space left on device' } } });
  assert.equal((await X.end(X.S.lease(X.agentId, { type: 'face_prepare', data: prepData(X) }))).fail.type, 'disk_full');
  X.studio.set({ fail: { 'face sound': { code: 1, message: 'boom' } } });
  assert.equal((await X.end(X.S.lease(X.agentId, { type: 'face_prepare', data: prepData(X) }))).fail.type, 'internal');
  assert.equal((await X.end(X.S.lease(X.agentId, { type: 'face_prepare', data: { ...prepData(X), source: { url: `${X.S.url}/dl/none`, size: 5, sha256: null } } }))).fail.type, 'source_deleted');
  assert.equal((await X.end(X.S.lease(X.agentId, { type: 'face_prepare', data: { faceVideoId: '../x' } }))).fail.type, 'invalid_request');
});

test('face_prepare: low disk space, no engine tool, and Claude away', async (t) => {
  const X = await start(t, { env: { RC_FACE_MIN_DISK_GB: '9000000' } });
  const j = await X.end(X.S.lease(X.agentId, { type: 'face_prepare', data: prepData(X) }));
  assert.deepEqual([j.fail.type, j.fail.retryable, j.fail.message], ['disk_full', true, 'Your Mac needs 5 GB of free space.']);
  const Y = await start(t);
  Y.E.config({ replies: [{ error: 'Claude usage limit reached' }] });
  assert.equal((await Y.end(Y.S.lease(Y.agentId, { type: 'face_prepare', data: prepData(Y) }))).status, 'succeeded', 'no correction pass: the job continues');
  fs.rmSync(path.join(Y.E.P.engineDir, 'studio', 'tools', 'face.mjs'));
  assert.equal((await Y.end(Y.S.lease(Y.agentId, { type: 'face_prepare', data: prepData(Y) }))).fail.type, 'agent_update');
});

test('a cancel in each step deletes the job folder and the cache', async (t) => {
  const X = await start(t);
  const cut = async (type, data, hang) => {
    X.studio.set({ hang }); fs.rmSync(path.join(X.E.fakeDir, 'hanging'), { force: true });
    fs.mkdirSync(path.join(X.E.P.faceCache, FID), { recursive: true }); fs.writeFileSync(path.join(X.E.P.faceCache, FID, 'clip.mp4'), 'old');
    const id = X.S.lease(X.agentId, { type, data });
    await X.S.waitFor(() => fs.existsSync(path.join(X.E.fakeDir, 'hanging')) || X.S.job(id).fail, 15_000, `${hang} runs`);
    X.S.push(X.agentId, { type: 'job.cancel', jobId: id });
    const j = await X.end(id);
    assert.equal(j.status, 'canceled', `${hang}: ${JSON.stringify(j.fail)}`);
    assert.equal(fs.existsSync(path.join(X.E.P.jobsDir, id)), false, `${hang}: job folder`); assert.equal(fs.existsSync(path.join(X.E.P.faceCache, FID)), false, `${hang}: cache`);
    assert.deepEqual(X.names(id), []);
  };
  for (const s of ['normalize', 'sound', 'words', 'face', 'cuts']) await cut('face_prepare', prepData(X), `face ${s}`);
  const F = faceData(X); X.E.config({ replies: [GRAPHICS] });
  for (const s of ['new', 'face cut', 'face build', 'stills', 'face check', 'render', 'export']) await cut('render', F, s);
});

test('a lost connection at the upload: the clip stays for one more try, without new work', async (t) => {
  const X = await start(t);
  X.E.config({ replies: [{ text: '[]' }] });
  X.S.failNext((req, p) => req.method === 'PUT' && p.startsWith('/s3/'), 503, null, 1000);
  const data = prepData(X), id = X.S.lease(X.agentId, { type: 'face_prepare', data }), j = await X.end(id, 60_000);
  assert.equal(j.fail.type, 'upload_failed'); assert.ok(fs.existsSync(path.join(X.E.P.jobsDir, id, 'result.json')));
  assert.equal(fs.existsSync(path.join(X.E.P.jobsDir, id, 'source.mov')), false);
  X.S.st.failRules.length = 0; const n = X.steps().length;
  X.S.lease(X.agentId, { id, type: 'face_prepare', data, attempt: 2 });
  const k = await X.end(id);
  assert.equal(k.status, 'succeeded', JSON.stringify(k.fail)); assert.equal(X.steps().slice(n).filter((s) => s !== 'face doctor').length, 0); assert.equal(k.result.words.length, 10);
});

// ── the speech models ───────────────────────────────────────────────────────────────────────────────────────────
/** A file server that can break: plan = one entry for each request: {cut: bytes, then the connection closes}, {status}, {hang}. */
async function modelServer(t, { plan = [], range = true } = {}) {
  const body = Buffer.concat([Buffer.from('lmgg'), crypto.randomBytes(300_000)]), seen = [];
  const s = http.createServer((q, r) => {
    const p = plan.shift() || {}, m = range && /^bytes=(\d+)-/.exec(q.headers.range || ''), at = m ? +m[1] : 0;
    seen.push(q.headers.range || null);
    if (p.status) { r.writeHead(p.status); r.end(); return; }
    r.writeHead(m ? 206 : 200, { 'Content-Length': body.length - at, ...(m ? { 'Content-Range': `bytes ${at}-${body.length - 1}/${body.length}` } : {}) });
    if (p.cut == null) { r.end(p.wrong ? Buffer.alloc(body.length - at) : body.subarray(at)); return; }
    r.write(body.subarray(at, at + p.cut), () => { if (!p.hang) setTimeout(() => r.destroy(), 30); });
  });
  await new Promise((ok) => { s.listen(0, '127.0.0.1', ok); }); t.after(() => { s.closeAllConnections(); s.close(); });
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rc-model-')); t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const model = { file: 'm.bin', size: body.length, sha256: sha(body), url: `http://127.0.0.1:${s.address().port}/m.bin` }, stop = new AbortController();
  const ctx = { P: { modelsDir: dir }, t: { speechModels: { turbo: model, small: { ...model, file: 's.bin' } }, speechFreeBytes: 0 }, signal: stop.signal, sleep: () => sleep(2), log: () => {} };
  return { body, seen, dir, model, ctx, stop, f: (n) => path.join(dir, n), get: (o) => getSpeechModel(ctx, 'turbo', { waitMs: 1, ...o }) };
}

test('a model download that breaks continues at the same byte, and the hash is correct', async (t) => {
  const M = await modelServer(t, { plan: [{ cut: 100_000 }, { status: 503 }, { cut: 50_000 }] }), at = [];
  const r = await M.get({ onProgress: (n) => at.push(n) });
  assert.equal(r.downloaded, M.body.length, 'no byte came two times'); assert.deepEqual(M.seen, [null, 'bytes=100000-', 'bytes=100000-', 'bytes=150000-']);
  assert.equal(sha(fs.readFileSync(M.f('m.bin'))), M.model.sha256); assert.deepEqual(fs.readdirSync(M.dir), ['m.bin']); assert.ok(at.every((n, i) => !i || n > at[i - 1]));
  assert.equal((await M.get()).downloaded, 0); assert.equal(M.seen.length, 4, 'it is here: no request');
});

test('a model download: cancel and a new job continue it, a silent server is left, a wrong file is never kept', async (t) => {
  const M = await modelServer(t, { plan: [{ cut: 120_000, hang: true }] });
  await assert.rejects(M.get({ onProgress: (n) => { if (n >= 120_000) M.stop.abort(); } }), (e) => e.type === 'canceled');
  assert.equal(fs.statSync(M.f('m.bin.partial')).size, 120_000);
  M.ctx.signal = new AbortController().signal; assert.equal((await M.get()).downloaded, M.body.length - 120_000);
  const H = await modelServer(t, { plan: [{ cut: 1000, hang: true }] }); await H.get({ stallMs: 80 }); assert.equal(H.seen[1], 'bytes=1000-');
  const N = await modelServer(t, { range: false, plan: [{ cut: 1000 }] }); await N.get(); assert.equal(sha(fs.readFileSync(N.f('m.bin'))), N.model.sha256);
  const W1 = await modelServer(t, { plan: [{ wrong: true }, { wrong: true }] }); await assert.rejects(W1.get(), /checksum/); assert.deepEqual(fs.readdirSync(W1.dir), []);
  const D = await modelServer(t, { plan: Array(9).fill({ status: 500 }) }); await assert.rejects(D.get(), /Try again: it continues/); assert.equal(D.seen.length, 5);
  const F = await modelServer(t); F.ctx.t.speechFreeBytes = 2 ** 60; await assert.rejects(F.get(), (e) => e.type === 'disk_full');
  for (const m of Object.values(SPEECH_MODELS)) assert.match(m.sha256, /^[0-9a-f]{64}$/);
});

test('face_prepare: the download shows its state, its time is not in the limit, and only English gets model 2', async (t) => {
  const M = await modelServer(t, { plan: [{ cut: 1000, hang: true }] }), models = JSON.stringify({ turbo: M.model, small: { ...M.model, file: 's.bin' } });
  const X = await start(t, { env: { RC_SPEECH_MODELS: models, RC_FACE_TIMEOUT_MS: '6000', RC_PROGRESS_MIN_MS: '0' } });
  X.E.config({ replies: [{ text: '[]' }] }); X.studio.set({ lang: 'hi' });
  const id = X.S.lease(X.agentId, { type: 'face_prepare', data: prepData(X) });
  await X.S.waitFor(() => M.seen.length === 1, 10_000, 'download'); await sleep(7000);   // longer than the limit of the job
  assert.ok(['leased', 'running'].includes(X.S.job(id).status), X.S.job(id).status); assert.match(X.S.job(id).progress.at(-1).stageText, /^Download in progress: speech model, \d+% of \d+ MB/);
  X.S.push(X.agentId, { type: 'job.cancel', jobId: id }); await X.end(id);
  assert.equal(fs.statSync(path.join(X.E.P.modelsDir, 'm.bin.partial')).size, 1000, 'the partial model is not private: it stays');
  const j = await X.end(X.S.lease(X.agentId, { type: 'face_prepare', data: prepData(X) }));
  assert.equal(j.status, 'succeeded', JSON.stringify(j.fail));
  assert.equal(M.seen[1], 'bytes=1000-'); assert.deepEqual(fs.readdirSync(X.E.P.modelsDir), ['m.bin']);
  X.studio.set({}); const n = X.steps().length;   // English: model 2 comes, and the words are done again
  assert.equal((await X.end(X.S.lease(X.agentId, { type: 'face_prepare', data: prepData(X) }))).status, 'succeeded');
  assert.deepEqual(fs.readdirSync(X.E.P.modelsDir).sort(), ['m.bin', 's.bin']); assert.equal(X.steps().slice(n).filter((s) => s === 'face words').length, 2);
});

// ── the correction pass ─────────────────────────────────────────────────────────────────────────────────────────
const W = (...w) => w.map((x, i) => ({ i, w: x[0], s: i, e: i + 0.5, p: x[1] }));
test('the correction pass: only words that are not certain, that sound alike, and 10% at most', () => {
  const words = W(['In', 0.9], ['matlab', 0.4], ['you', 0.9], ['like', 0.9], ['code', 0.9], ['and', 0.9], ['ship', 0.9], ['it', 0.9], ['to', 0.9], ['Verzel', 0.9]);
  const text = (r) => r.words.map((w) => w.w).join(' ');
  assert.equal(text(applyFixes(words, [{ i: 1, w: 'MATLAB' }])), 'In MATLAB you like code and ship it to Verzel');
  for (const bad of [{ i: 1, w: 'a whole new sentence' }, { i: 1, w: 'spreadsheet' }, { i: 3, w: 'likes' }, { i: 99, w: 'x' }, { i: 1, w: '' }, { i: 1, w: 'm'.repeat(41) }, { i: '1', w: 'mat' }]) {
    const r = applyFixes(words, [bad]); assert.equal(text(r), text({ words }), JSON.stringify(bad)); assert.equal(r.changed, 0);
  }
  assert.equal(applyFixes(words, [{ i: 9, w: 'Vercel' }]).changed, 0); assert.equal(applyFixes(words, [{ i: 9, w: 'Vercel' }], { special: ['We use Vercel daily'] }).changed, 1);
  const weak = words.map((w) => ({ ...w, p: 0.2 }));
  assert.equal(applyFixes(weak, [{ i: 1, w: 'matlap' }, { i: 3, w: 'liked' }]).changed, 0, '2 of 10 words: all changes are refused');
  assert.equal(applyFixes(weak, [{ i: 1, w: 'matlap' }]).words[1].s, 1, 'the times stay');
});

test('Hinglish: one Latin word for each Hindi word, without the 10% limit; "धीरे धीरे" stays two words', () => {
  const words = W(['धीरे', 0.9], ['धीरे', 0.9], ['matlab', 0.9], ['करो', 0.3]);
  const r = applyFixes(words, [{ i: 0, w: 'dheere' }, { i: 1, w: 'dheere' }, { i: 3, w: 'karo' }], { hinglish: true });
  assert.deepEqual(r.words.map((w) => w.w), ['dheere', 'dheere', 'matlab', 'karo']); assert.equal(r.words[0].orig, 'धीरे'); assert.equal(r.words[3].p, 0.3);
  assert.equal(applyFixes(words, [{ i: 0, w: 'dheere' }]).changed, 0, 'not for hi');
  assert.match(correctPrompt(words, { hinglish: true, lang: 'hinglish' }), /Latin letters/); assert.doesNotMatch(correctPrompt(words, { lang: 'hi' }), /Latin letters/);
  assert.equal(similarity('Vercel', 'vercel,'), 1); assert.ok(similarity('cat', 'dog') < 0.4);
  assert.deepEqual(parseFixes('```json\n[{"i":1,"w":"a"}]\n```'), [{ i: 1, w: 'a' }]); assert.equal(parseFixes('no'), null);
});

// ── the reel ────────────────────────────────────────────────────────────────────────────────────────────────────
const GRAPHICS = { write: { 'videos/reel/scenes/index.js': '// graphics', 'videos/reel/post.json': '{"caption":"Code in public","hashtags":["#code","build fast"],"mood":"cinematic","cover":1.1}' }, text: 'DONE 4' };
const CUTS = [{ id: 'c1', s: 2.7, e: 2.9, why: 'end', on: true }];
const WORDS = ['In', 'matlab', 'you', 'like', 'code'].map((w, i) => ({ i, w, s: 0.2 + i * 0.4, e: 0.5 + i * 0.4, p: 0.9 }));
const TRACK = { by: 'vision', fps: 10, handsFps: 4, people: [{ id: 'p1', share: 0.9 }], faces: [], hands: [] };
function faceData(X, o = {}) {
  const data = { v: 1, clip: { w: 1920, h: 1080, fps: 30, frames: 90, dur: 3 }, words: [{ i: 0, w: 'old', s: 0, e: 1 }], silences: [], cuts: [], scenes: [], track: TRACK };
  return { style: 'aurora-glass', scriptText: 'In matlab you like code', lang: 'en', lenSec: 3, title: 'My clip', draft: false, voiceId: 'abc123', qualityGate: 'enforce', qualityRounds: 2, ...o.data,
    face: { faceVideoId: FID, rev: 1, layout: 'split', person: 'auto', words: WORDS, cuts: CUTS, segs: [[0, 2.7], [2.9, 3]], dur: 3, lang: 'en', notes: 'Say hi', graphicsOnly: false, people: [],
      clip: X.up('clip.mp4', '{"frames":90,"clip":true}'), cut: null, data: X.up('data.gz', zlib.gzipSync(JSON.stringify(data))), ...o.face } };
}
const untar = (b) => { const d = fs.mkdtempSync(path.join(os.tmpdir(), 'rc-tgz-')); fs.writeFileSync(path.join(d, 'p.tgz'), b); execFileSync('/usr/bin/tar', ['-xzf', 'p.tgz'], { cwd: d }); return d; };

test('a face reel: the step order, the frozen words, the files, the quality and the voice', async (t) => {
  const X = await start(t, { env: { RC_PROGRESS_MIN_MS: '0' } });
  X.E.config({ keepPrompts: true, replies: [GRAPHICS] });
  const j = await X.end(X.S.lease(X.agentId, { type: 'render', data: faceData(X), secrets: { elevenKey: 'sk_must_not_be_used' } }));
  assert.equal(j.status, 'succeeded', JSON.stringify(j.fail));
  assert.deepEqual(stages(j).filter((s) => s !== 'uploading'), ['script', 'cut', 'plan', 'claude', 'check', 'render', 'verify', 'export']);
  assert.deepEqual(X.steps().filter((s) => s !== 'face doctor'), ['new', 'face cut', 'face build', 'stills', 'face check', 'render', 'export', 'scenes']);
  assert.ok(X.studio.calls().find((c) => c.step === 'render').args.includes('--final'));
  assert.deepEqual(X.studio.calls().find((c) => c.step === 'face build').args.slice(2), ['reel', '--layout', 'split', '--person', 'auto', '--json']);
  assert.equal((X.S.st.stt || []).length, 0); assert.ok(X.studio.calls().every((c) => c.key === null && c.step !== 'voice'));
  assert.deepEqual(X.names(j.id), ['captions.srt', 'cover.jpg', 'cut.mp4', 'preview.mp4', 'project.tgz', 'strip-01.jpg', 'video.mp4']);
  assert.equal([...X.S.st.files.values()].find((f) => f.name === 'cut.mp4').kind, 'face_cut');
  assert.deepEqual([j.result.quality.passed, j.result.quality.score, j.result.quality.rounds], [true, 97, 0]);
  assert.deepEqual(j.result.post, { caption: 'Code in public', hashtags: ['code', 'buildfast'] });
  assert.match(j.result.voiceCheck.before, /^[0-9a-f]{64}$/); assert.equal(j.result.voiceCheck.before, j.result.voiceCheck.after);
  const d = untar(X.file(j.id, 'project.tgz')); t.after(() => fs.rmSync(d, { recursive: true, force: true }));
  const reel = JSON.parse(fs.readFileSync(path.join(d, 'reel.json'))); assert.deepEqual([reel.music.mood, reel.cover], ['cinematic', 1.1]);
  assert.ok(!fs.existsSync(path.join(d, 'cut.mp4')) && !fs.existsSync(path.join(d, 'footage', 'face')), 'the clip is not in the project file');
  assert.deepEqual(JSON.parse(fs.readFileSync(path.join(d, 'build', 'face-data.json'))).words.map((w) => w.w), WORDS.map((w) => w.w));
  const call = X.E.calls().filter((c) => c.kind === 'run')[0];
  assert.match(call.prompt, /Say hi/); assert.match(call.prompt, /LOOK at videos\/reel\/stills\/shots\.jpg/); assert.ok(call.args.includes('Bash(node studio/tools/studio.mjs face check:*)'));
  assert.equal(fs.existsSync(path.join(X.E.P.jobsDir, j.id)), false);
  for (const s of ['matlab', 'Code in public', 'secretsig']) assert.ok(!X.logs(j.id).includes(s), `no "${s}" in the job log`);
  // the next version with the same cuts uses the cut clip of this Mac
  const n = X.steps().length, k = await X.end(X.S.lease(X.agentId, { type: 'render', data: faceData(X, { face: { rev: 2, layout: 'full' } }) }));
  assert.equal(k.status, 'succeeded'); assert.ok(!X.steps().slice(n).includes('face cut')); assert.equal(k.result.voiceCheck.after, j.result.voiceCheck.after);
});

test('the repair cut-meaning turns all cuts off: the result says it, also in the next version', async (t) => {
  const X = await start(t), meaning = { score: 70, items: [{ kind: 'cut-meaning', level: 'error', t: 0, text: 'a cut removes a spoken word' }] }, ok = { score: 97, items: [] };
  X.E.config({ replies: [GRAPHICS] }); X.studio.set({ checks: [meaning, ok], repairs: [{ cutsOff: true, fixed: [{ kind: 'cut-meaning', level: 'error', t: 0 }] }] });
  const j = await X.end(X.S.lease(X.agentId, { type: 'render', data: faceData(X) }));
  assert.equal(j.status, 'succeeded', JSON.stringify(j.fail)); assert.equal(j.result.cutsOff, true); assert.equal(j.result.quality.passed, true);
  assert.ok(X.logs(j.id).includes('turned all cuts off'));
  const v = await X.end(X.S.lease(X.agentId, { type: 'render', data: faceData(X, { face: { rev: 2, faceVideoId: FID.replace('1', '4') } }) }));   // the checks pass now
  assert.equal(v.status, 'succeeded', JSON.stringify(v.fail)); assert.equal('cutsOff' in v.result, false);
});

test('a face reel without the full clip: cut.mp4 of an earlier reel is enough', async (t) => {
  const X = await start(t); X.E.config({ replies: [GRAPHICS] });
  const j = await X.end(X.S.lease(X.agentId, { type: 'render', data: faceData(X, { face: { clip: null, cut: X.up('cut.mp4', '{"frames":84}') } }) }));
  assert.equal(j.status, 'succeeded', JSON.stringify(j.fail)); assert.ok(!X.steps().includes('face cut'));
  // the frame count shows that this clip has no cuts at all
  const k = await X.end(X.S.lease(X.agentId, { type: 'render', data: faceData(X, { face: { faceVideoId: FID.replace('1', '2'), clip: null, cut: X.up('cut2.mp4', '{"frames":90}') } }) }));
  assert.equal(k.status, 'succeeded', JSON.stringify(k.fail));
  const l = await X.end(X.S.lease(X.agentId, { type: 'render', data: faceData(X, { face: { faceVideoId: FID.replace('1', '3'), clip: null, cut: X.up('cut3.mp4', '{"frames":50}') } }) }));
  assert.equal(l.fail.type, 'source_deleted');
});

const BAD = { score: 82, items: [{ kind: 'empty', level: 'error', t: 1, end: 2, text: 'an empty area' }] };
test('the gate: enforce sends the preview only after 2 rounds, warn and an old server send the master', async (t) => {
  const X = await start(t); X.E.config({ replies: [GRAPHICS] }); X.studio.set({ checks: [BAD] });
  const run = async (data) => { const n = X.steps().length, c = X.E.calls().length, j = await X.end(X.S.lease(X.agentId, { type: 'render', data: faceData(X, { data }) })); assert.equal(j.status, 'succeeded', JSON.stringify(j.fail)); return { j, steps: X.steps().slice(n), claude: X.E.calls().slice(c).filter((x) => x.kind === 'run').length }; };
  const a = await run({ qualityGate: 'enforce' });
  assert.deepEqual([a.j.result.quality.passed, a.j.result.quality.rounds, a.claude], [false, 2, 3]);
  assert.deepEqual(X.names(a.j.id), ['captions.srt', 'cover.jpg', 'cut.mp4', 'preview.mp4', 'project.tgz', 'strip-01.jpg']);
  assert.ok(!X.studio.calls().filter((c) => c.step === 'render').at(-1).args.includes('--final'));
  assert.ok(!fs.existsSync(path.join(X.E.root, 'library')), 'a held reel has no copy in the library');
  assert.ok((await run({ qualityGate: 'block', qualityRounds: 0 })).claude === 1);
  for (const gate of ['warn', 'off', undefined]) {
    const b = await run({ qualityGate: gate });
    assert.equal(b.j.result.quality.passed, false); assert.ok(X.names(b.j.id).includes('video.mp4'), `${gate}: the master is there`);
  }
  X.studio.set({ checks: [{ crash: true }] });
  const c = await run({ qualityGate: 'enforce' });
  assert.equal(c.j.result.quality.items[0].kind, 'no-check'); assert.ok(!X.names(c.j.id).includes('video.mp4'));
  // a finished file with a wrong length does not pass, although the check did
  X.studio.set({ exports: [{ frames: 40 }] });
  const d = await run({ qualityGate: 'enforce' });
  assert.deepEqual([d.j.result.quality.passed, X.names(d.j.id).includes('video.mp4')], [false, false]);
  // only the sound fails: one more mix
  X.studio.set({ exports: [{ lufs: -20 }, { lufs: -20 }, { lufs: -20 }, { lufs: -20 }, { lufs: -20 }, { lufs: -20 }, { lufs: -20 }, { lufs: -20 }, {}] });
  const e = await run({ qualityGate: 'enforce' });
  assert.equal(e.steps.filter((s) => s === 'export').length, 2); assert.equal(e.j.result.quality.passed, true);
});

test('the check runs on each other Studio reel, but not on a draft', async (t) => {
  const X = await start(t); X.E.config({ replies: [GRAPHICS] });
  const base = { style: 'aurora-glass', scriptText: 'Hello there', lang: 'en', lenSec: 15, voiceId: 'abc' };
  const j = await X.end(X.S.lease(X.agentId, { type: 'render', data: base, secrets: { elevenKey: 'sk_eleven_key_12345' } }));
  assert.equal(j.status, 'succeeded', JSON.stringify(j.fail)); assert.equal(j.result.quality.passed, true); assert.ok(X.steps().includes('check') && X.steps().includes('voice'));
  assert.equal(j.result.post, undefined);
  const n = X.steps().length, k = await X.end(X.S.lease(X.agentId, { type: 'render', data: { ...base, voiceId: '', draft: true } }));
  assert.equal(k.result.quality, undefined); assert.ok(!X.steps().slice(n).includes('check'));
});

// ── Change style, Correct it ────────────────────────────────────────────────────────────────────────────────────
test('"Change style": the same voice file, 0 voice requests, a new template', async (t) => {
  const X = await start(t); X.E.config({ replies: [GRAPHICS] });
  const base = { style: 'aurora-glass', scriptText: 'Hello there', lang: 'en', lenSec: 15, voiceId: 'abc' };
  const j = await X.end(X.S.lease(X.agentId, { type: 'render', data: base, secrets: { elevenKey: 'sk_eleven_key_12345' } })), n = X.steps().length;
  const again = { sourceJobId: j.id, keepVoice: true, fromStyle: 'aurora-glass', project: X.up('p.tgz', X.file(j.id, 'project.tgz')) };
  const k = await X.end(X.S.lease(X.agentId, { type: 'render', data: { ...base, style: 'comic-pop', restyle: again }, secrets: { elevenKey: 'sk_eleven_key_12345' } }));
  assert.equal(k.status, 'succeeded', JSON.stringify(k.fail));
  assert.ok(!X.steps().slice(n).includes('voice')); assert.equal((X.S.st.stt || []).length, 0); assert.ok(X.studio.calls().slice(n).every((c) => c.key === null));
  assert.equal(k.result.voiceCheck.before, sha('spoken 0')); assert.equal(k.result.voiceCheck.after, sha('spoken 0'));
  const d = untar(X.file(k.id, 'project.tgz')); t.after(() => fs.rmSync(d, { recursive: true, force: true }));
  const reel = JSON.parse(fs.readFileSync(path.join(d, 'reel.json'))); assert.deepEqual([reel.style, reel.duration], ['comic-pop', 3]);
  assert.equal(fs.readFileSync(path.join(d, 'script.txt'), 'utf8').trim(), 'Hello there');
});

test('"Change style" and "Correct it" of a face reel: the old words, cuts and voice', async (t) => {
  const X = await start(t); X.E.config({ replies: [GRAPHICS] });
  const j = await X.end(X.S.lease(X.agentId, { type: 'render', data: faceData(X) }));
  fs.rmSync(X.E.P.faceCache, { recursive: true, force: true });   // another day, or another Mac
  const link = { sourceJobId: j.id, keepVoice: true, fromStyle: 'aurora-glass', project: X.up('p.tgz', X.file(j.id, 'project.tgz')) }, cut = X.up('cut.mp4', X.file(j.id, 'cut.mp4'));
  const n = X.steps().length, k = await X.end(X.S.lease(X.agentId, { type: 'render', data: faceData(X, { data: { style: 'comic-pop', restyle: link }, face: { cut } }) }));
  assert.equal(k.status, 'succeeded', JSON.stringify(k.fail)); assert.ok(!X.steps().slice(n).includes('face cut') && X.steps().slice(n).includes('new'));
  assert.equal(k.result.voiceCheck.before, j.result.voiceCheck.after); assert.equal(k.result.voiceCheck.after, j.result.voiceCheck.after);
  // correct: the saved project, one repair round at least, no new project
  X.studio.set({ checks: [BAD, { score: 100, items: [] }] }); fs.rmSync(path.join(X.E.fakeDir, 'studio-calls.jsonl'));
  X.E.config({ keepPrompts: true, replies: [{ write: { 'videos/reel/scenes/index.js': '// repaired', 'videos/reel/audio/vo.mp3': 'another voice', 'videos/reel/layout.json': '{}' }, text: 'DONE' }] });
  const c = await X.end(X.S.lease(X.agentId, { type: 'render', data: faceData(X, { data: { correct: { ...link, items: BAD.items } }, face: { cut } }) }));
  assert.equal(c.status, 'succeeded', JSON.stringify(c.fail)); assert.deepEqual([c.result.quality.passed, c.result.quality.first, c.result.quality.rounds], [true, 82, 1]);
  assert.ok(!X.steps().includes('new') && !X.steps().includes('face cut') && X.steps().includes('face build')); assert.equal(c.result.voiceCheck.after, j.result.voiceCheck.after);
  assert.match(X.E.calls().filter((x) => x.kind === 'run').at(-1).prompt, /an empty area/); assert.match(X.logs(c.id), /put the file\(s\) back/);
  assert.match(JSON.parse(X.file(c.id, 'video.mp4').length ? '{"ok":"1"}' : '{}').ok, /1/);
});

test('post.json: the mood and the cover go to reel.json only when they are correct', (t) => {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'rc-tune-')); t.after(() => fs.rmSync(d, { recursive: true, force: true }));
  const run = (post, o) => { fs.writeFileSync(path.join(d, 'reel.json'), '{"duration":10,"music":{"mood":"lofi"}}'); fs.writeFileSync(path.join(d, 'post.json'), JSON.stringify(post)); const done = applyTuning(d, o), r = JSON.parse(fs.readFileSync(path.join(d, 'reel.json'))); return [done.length, r.music.mood, r.cover]; };
  assert.deepEqual(run({ mood: 'tension', cover: 1.25 }), [2, 'tension', 1.25]); assert.deepEqual(run({ mood: 'tension', cover: 1 }, { moodChosen: true }), [1, 'lofi', 1]);
  assert.deepEqual(run({ mood: '../x', cover: 99 }), [0, 'lofi', undefined]); assert.deepEqual(run({ cover: '1' }), [0, 'lofi', undefined]);
});

// ── small parts ─────────────────────────────────────────────────────────────────────────────────────────────────
test('caps.faceVideo: with the engine tool, without it, and offline speech without a model', async (t) => {
  const E = makeEnv(); t.after(() => E.cleanup());
  assert.deepEqual(await faceVideoInfo(E.P), { installed: false, v: 1, faces: null, hands: false, stt: { offline: false, model: null } });
  const s = addStudio(E);
  assert.deepEqual((await collectCaps(E.P)).faceVideo, { installed: true, v: 1, faces: 'vision', hands: true, stt: { offline: true, model: null } });
  s.set({ doctor: { takes: true } }); assert.equal((await faceVideoInfo(E.P)).takes, true);
  s.set({ doctor: { stt: { offline: false, program: false, model: null } } }); assert.equal((await faceVideoInfo(E.P)).stt.offline, false);
  s.set({ fail: { 'face doctor': { code: 1 } } }); assert.equal((await faceVideoInfo(E.P)).installed, false);
});

test('reel keys: another request is another reel, a new signed address is the same reel', () => {
  const d = { scriptText: 'a', face: { faceVideoId: FID, rev: 1, clip: { url: 'https://a?sig=1', sha256: 'x' } } };
  assert.equal(reelKey(d), reelKey({ ...d, face: { ...d.face, clip: { url: 'https://a?sig=2', sha256: 'x' } } }));
  assert.notEqual(reelKey(d), reelKey({ ...d, face: { ...d.face, rev: 2 } })); assert.notEqual(reelKey(d), reelKey({ ...d, restyle: { sourceJobId: '1' } })); assert.notEqual(reelKey(d), reelKey({ ...d, correct: { sourceJobId: '1' } }));
  assert.equal(faceIdOf('render', d), FID); assert.equal(faceIdOf('render', { scriptText: 'a' }), null); assert.equal(faceIdOf('face_prepare', { faceVideoId: FID }), FID);
});

test('the cache: 24 hours, and never the clip of a job that runs', (t) => {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'rc-cache-')); t.after(() => fs.rmSync(d, { recursive: true, force: true }));
  for (const n of ['old', 'busy', 'new']) fs.mkdirSync(path.join(d, n));
  const past = new Date(Date.now() - 25 * 3600_000); for (const n of ['old', 'busy']) fs.utimesSync(path.join(d, n), past, past);
  assert.equal(sweepCache({ faceCache: d }, 24 * 3600_000, new Set(['busy'])), 1); assert.deepEqual(fs.readdirSync(d).sort(), ['busy', 'new']);
  assert.equal(sweepCache({ faceCache: path.join(d, 'none') }, 1), 0);
});

test('Claude for a face reel: only the scenes, post.json and three commands; the prompt has the rules', () => {
  const spec = sanitizeSpec({ preset: 'studio_face', prompt: 'p', system: 'S' }), args = buildArgs(spec, { jobDir: '/tmp/none-ws' }), at = args.indexOf('--allowedTools');
  const allowed = args.slice(at + 1).filter((x, i, all) => all.slice(0, i + 1).every((y) => !y.startsWith('--')));
  assert.deepEqual(allowed, ['Read', 'Glob', 'Grep', 'Edit(//tmp/none-ws/videos/reel/scenes/**)', 'Edit(//tmp/none-ws/videos/reel/post.json)', 'Edit(//tmp/none-ws/videos/reel/project.css)', 'Bash(node studio/tools/studio.mjs stills:*)', 'Bash(node studio/tools/studio.mjs face check:*)', 'Bash(node studio/tools/studio.mjs icons:*)']);
  assert.match(guardText(spec), /videos\/reel\/scenes\//); assert.doesNotMatch(guardText(spec), /blender/);
  const p = facePrompt({ style: 'aurora-glass', lang: 'en' }, { shots: 6, notes: 'be calm' });
  const named = facePrompt({ style: 'aurora-glass', lang: 'en', brand: { handle: 'mycreator' } }, { shots: 6 });
  assert.match(named, /name of the creator is mycreator\./); assert.doesNotMatch(named, /@/);
  for (const re of [/Do not round them/, /project\.css/, /"mood"/, /Do not add a fact/, /words in the mouth/, /each 1\.5 s/, /Do not import, move or hide the face clip/, /sound effect on the main moments/, /post\.json/, /be calm/]) assert.match(p, re);
});

test('lease checks, post.json and the quiet log', (t) => {
  assert.equal(cleanFace(null), null); assert.throws(() => cleanFace({ faceVideoId: 'x' }), /faceVideoId/); assert.throws(() => cleanPrepare({ faceVideoId: FID }), /video is missing/);
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'rc-post-')); t.after(() => fs.rmSync(d, { recursive: true, force: true }));
  fs.writeFileSync(path.join(d, 'post.json'), '{"caption":"By @mycreator. (@two) a@b.in"}'); assert.equal(readPost(d).caption, 'By mycreator. (two) a@b.in'); fs.rmSync(path.join(d, 'post.json'));
  assert.equal(readPost(d), null); fs.writeFileSync(path.join(d, 'post.json'), '{"caption":5,"hashtags":["#a b",3]}'); assert.deepEqual(readPost(d), { caption: '', hashtags: ['ab'] });
  const out = [], log = quietLog((k, x) => out.push(`${k} ${x}`), '/ws');
  log('claude', 'the speaker says secret'); log('tool', 'Edit {"file_path":"/ws/videos/reel/scenes/index.js","new_string":"secret"}'); log('tool', 'Bash {"command":"node studio/tools/studio.mjs stills videos/reel 1"}'); log('warn', 'Edit failed: secret'); log('tool', 'Grep: secret'); log('info', 'Claude started');
  assert.deepEqual(out, ['tool Edit <ws>/videos/reel/scenes/index.js', 'tool Bash node studio/tools/studio.mjs stills videos/reel 1', 'warn Edit', 'tool Grep', 'info Claude started']);
});

test('setup.sh whisper-install: sha256 checked, only the program and its libraries, and it never stops the install', { skip: process.platform !== 'darwin' }, (t) => {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'rc-wh-')); t.after(() => fs.rmSync(d, { recursive: true, force: true }));
  const src = path.join(d, 'whisper-cpp', '1.8.3', 'libexec'); for (const x of ['bin', 'lib']) fs.mkdirSync(path.join(src, x), { recursive: true });
  fs.writeFileSync(path.join(src, 'bin', 'whisper-cli'), '#!/bin/sh\necho usage\n', { mode: 0o755 }); fs.writeFileSync(path.join(src, 'bin', 'whisper-server'), 'x'); fs.writeFileSync(path.join(src, 'lib', 'liba.1.dylib'), 'x'); fs.symlinkSync('liba.1.dylib', path.join(src, 'lib', 'liba.dylib'));
  const tgz = path.join(d, 'w.tgz'); execFileSync('/usr/bin/tar', ['-czf', tgz, '-C', d, 'whisper-cpp']);
  const run = (root, env) => execFileSync('/bin/bash', ['-c', `"${SETUP}" whisper-install 2>&1`], { encoding: 'utf8', env: { ...process.env, CVR_ROOT: path.join(d, root, 'CreateViralReels'), CVR_WHISPER_TARBALL: tgz, ...env } }), W2 = path.join(d, 'a', 'CreateViralReels', 'runtime', 'whisper');
  assert.match(run('a', { CVR_WHISPER_SHA256: sha(fs.readFileSync(tgz)) }), /sha256 verified/);
  assert.deepEqual(fs.readdirSync(path.join(W2, 'bin')), ['whisper-cli']); assert.equal(fs.readlinkSync(path.join(W2, 'lib', 'liba.dylib')), 'liba.1.dylib');
  assert.match(run('a', { CVR_WHISPER_SHA256: 'x' }), /already installed/);
  assert.match(run('b', { CVR_WHISPER_SHA256: '00' }), /checksum mismatch/); assert.equal(fs.existsSync(path.join(d, 'b', 'CreateViralReels', 'runtime', 'whisper')), false);
  assert.match(run('c', { CVR_SKIP_WHISPER: '1' }), /skipped/);
});
