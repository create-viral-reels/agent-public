// Live logs: the stream-json → line converter against recorded CLI transcripts (fixtures/stream-*.jsonl, recorded
// from the isolated CLI 2.1.349 with haiku and trimmed), the runner's masking / caps / batching, and the outbox
// migration that allows kind 'log'.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { ClaudeLog, convertTranscript, describeTool } from '../lib/claudelog.mjs';
import { Runner, MAX_LOG_LINES } from '../lib/jobs/index.mjs';
import { Store } from '../lib/db.mjs';
import { remember, forget } from '../lib/mask.mjs';
import { FIX } from './helpers.mjs';

const sample = (name) => fs.readFileSync(path.join(FIX, name), 'utf8');

test('converter: recorded inspire transcript (Read frames, thinking, text, result)', () => {
  const lines = convertTranscript(sample('stream-inspire.jsonl'), { jobDir: '/JOB' });
  const res = JSON.parse(sample('stream-inspire.jsonl').trim().split('\n').pop()).result;
  assert.deepEqual(lines, [
    { kind: 'info', text: 'Claude started (claude-haiku-5-5)' },
    { kind: 'tool', text: 'Read frames/1.jpg' },
    { kind: 'tool', text: 'Read frames/2.jpg' },
    { kind: 'info', text: 'Claude plan usage is close to its limit (seven_day)' },
    { kind: 'info', text: 'Claude is thinking…' },
    { kind: 'claude', text: res },
    { kind: 'result', text: 'Claude finished in 3.3 s, 3 turns' },
  ]);
});

test('converter: recorded research transcript (denied Instagram fetch, WebFetch, answer)', () => {
  const lines = convertTranscript(sample('stream-research.jsonl'));
  const kinds = lines.map((l) => l.kind);
  assert.deepEqual(kinds, ['info', 'tool', 'warn', 'warn', 'tool', 'claude', 'result']);
  assert.equal(lines[1].text, 'WebFetch: https://www.instagram.com/cristiano/');
  assert.equal(lines[2].text, 'Blocked: WebFetch denied access to domain:www.instagram.com.');
  assert.equal(lines[3].text, 'WebFetch failed: WebFetch denied access to domain:www.instagram.com.');
  assert.equal(lines[4].text, 'WebFetch: https://example.com');
  assert.match(lines[5].text, /^- https:\/\/www\.instagram\.com\/cristiano\/: did not work/);
  assert.equal(lines[6].text, 'Claude finished in 5.1 s, 3 turns');
});

test('converter: tool descriptions, errors, partial events ignored, long text capped', () => {
  assert.equal(describeTool('WebSearch', { query: '  best   reels\nhooks ' }), 'WebSearch: best reels hooks');
  assert.equal(describeTool('Read', { file_path: '/w/job/frames/12.jpg' }, { jobDir: '/w/job' }), 'Read frames/12.jpg');
  assert.equal(describeTool('Skill', { skill: 'reel-style' }), 'Skill: reel-style');
  assert.equal(describeTool('Bash', { command: 'ls' }), 'Bash {"command":"ls"}');
  const c = new ClaudeLog();
  assert.deepEqual(c.feed({ type: 'stream_event', event: { type: 'content_block_delta', delta: { type: 'text_delta', text: 'x' } } }), []);
  assert.deepEqual(c.feed({ type: 'system', subtype: 'status', status: 'requesting' }), []);
  assert.deepEqual(c.feed(null), []);
  assert.deepEqual(c.feed({ type: 'result', subtype: 'error_max_turns', is_error: true, duration_ms: 2000 }),
    [{ kind: 'error', text: 'Claude stopped (error_max_turns) in 2.0 s' }]);
  assert.deepEqual(c.feed({ type: 'result', is_error: true, result: 'Invalid API key · Please run /login' }),
    [{ kind: 'error', text: 'Claude stopped (error): Invalid API key · Please run /login' }]);
  assert.deepEqual(c.feed({ type: 'rate_limit_event', rate_limit_info: { status: 'rejected', rateLimitType: 'five_hour' } }),
    [{ kind: 'warn', text: 'Claude plan limit: rejected (five_hour)' }]);
  const long = c.feed({ type: 'assistant', message: { content: [{ type: 'text', text: 'y'.repeat(5000) }] } });
  assert.equal(long[0].text.length, 2000);
});

function fakeRunner() {
  const added = [];
  const outbox = { add: (kind, p, body, jobId) => added.push({ kind, path: p, body, jobId }) };
  const r = new Runner({ db: { updateJob() {} }, api: {}, outbox, P: { jobsDir: '/nonexistent' }, t: { logFlushMs: 10_000, progressMinMs: 0 } });
  return { r, added };
}

test('runner: lines are masked, capped at 2000 chars and 2000 lines, batched ≤ 200 per outbox row', () => {
  const { r, added } = fakeRunner();
  const e = r.makeEntry({ id: 'j1', type: 'research', slot: 'claude', data: {}, secrets: {}, dir: '/x', attempt: 2 });
  remember('ELEVEN-SECRET-VALUE');
  r.log(e, 'claude', 'key ELEVEN-SECRET-VALUE and sk-ant-api03-abc and Bearer zzz');
  r.log(e, 'bogus', 'z'.repeat(3000));
  r.log(e, 'info', '   ');
  forget('ELEVEN-SECRET-VALUE');
  for (let i = 0; i < MAX_LOG_LINES + 50; i++) r.log(e, 'tool', `line ${i}`);
  r.flushLog(e);
  clearTimeout(e.logTimer);
  const lines = added.flatMap((a) => a.body.lines);
  assert.ok(added.every((a) => a.kind === 'log' && a.path === '/jobs/j1/log' && a.body.attempt === 2 && a.body.lines.length <= 200));
  assert.equal(lines.length, MAX_LOG_LINES);
  assert.equal(lines[0].text, 'key *** and *** and Bearer ***');
  assert.equal(lines[1].kind, 'info');
  assert.equal(lines[1].text.length, 2000);
  assert.deepEqual(lines.map((l) => l.n), Array.from({ length: MAX_LOG_LINES }, (_, i) => i + 1));
  assert.deepEqual(lines.at(-1), { ...lines.at(-1), kind: 'warn', text: `Log truncated after ${MAX_LOG_LINES} lines.` });
  r.active.clear();
});

test('runner: a stage line per new stage text, not per pct change', () => {
  const { r, added } = fakeRunner();
  r.outbox.add = (kind, p, body) => { if (kind === 'log') added.push(...body.lines); };
  const e = r.makeEntry({ id: 'j2', type: 'research', slot: 'claude', data: {}, secrets: {}, dir: '/x', attempt: 1 });
  r.progress(e, 'searching', 'Searching the web', 10);
  r.progress(e, 'searching', 'Searching the web', 16);
  r.progress(e, 'reading', 'Reading sources', 40);
  r.flushLog(e);
  clearTimeout(e.progressTimer); clearTimeout(e.logTimer);
  assert.deepEqual(added.map((l) => `${l.kind}|${l.text}`), ['stage|Searching the web', 'stage|Reading sources']);
  r.active.clear();
});

test('db: an outbox made before live logs is rebuilt to allow kind log, rows kept', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rc-mig-'));
  const file = path.join(dir, 'x.db');
  const old = new DatabaseSync(file);
  old.exec(`CREATE TABLE outbox (
    id INTEGER PRIMARY KEY AUTOINCREMENT, job_id TEXT, method TEXT, path TEXT, body_json TEXT,
    kind TEXT CHECK (kind IN ('progress','step','complete','fail','hello')),
    attempts INT DEFAULT 0, next_at INT, created_at INT, sent_at INT NULL);
    INSERT INTO outbox(job_id,method,path,body_json,kind,attempts,next_at,created_at) VALUES('j','POST','/jobs/j/fail','{}','fail',0,1,1);`);
  old.close();
  const s = new Store(file);
  assert.equal(s.pendingOutbox().length, 1);
  const id = s.enqueue({ jobId: 'j', path: '/jobs/j/log', body: { lines: [] }, kind: 'log' });
  assert.ok(id > 1);
  assert.deepEqual(s.pendingOutbox().map((r) => r.kind), ['fail', 'log']);
  s.close();
  new Store(file).close();   // idempotent
  fs.rmSync(dir, { recursive: true });
});
