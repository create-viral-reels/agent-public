// Fake `cvr-claude` for tests. FAKE_DIR (baked into the wrapper) holds config.json, auth.json and calls.jsonl.
// config: {keepPrompts, replies:[{text, write, say, error, exitCode, hang, events:[stream-json events to replay]}], goodCode}
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';

const DIR = process.env.FAKE_DIR;
const cfg = (() => { try { return JSON.parse(fs.readFileSync(path.join(DIR, 'config.json'), 'utf8')); } catch { return {}; } })();
const authFile = path.join(DIR, 'auth.json');
const auth = () => { try { return JSON.parse(fs.readFileSync(authFile, 'utf8')); } catch { return { loggedIn: false }; } };
const args = process.argv.slice(2);
const record = (o) => fs.appendFileSync(path.join(DIR, 'calls.jsonl'), JSON.stringify({ ...o, args, cwd: process.cwd(), browser: process.env.BROWSER ?? null }) + '\n');

async function readStdin() {
  const chunks = [];
  for await (const c of process.stdin) chunks.push(c);
  return Buffer.concat(chunks).toString('utf8');
}

if (args[0] === '--version') {
  console.log('2.1.349 (Claude Code)');
} else if (args[0] === 'auth' && args[1] === 'status') {
  const a = auth();
  console.log(JSON.stringify({ loggedIn: !!a.loggedIn, authMethod: a.loggedIn ? 'claude.ai' : 'none', email: a.email, subscriptionType: a.subscriptionType }, null, 2));
  process.exitCode = a.loggedIn ? 0 : 1;
} else if (args[0] === 'auth' && args[1] === 'logout') {
  fs.writeFileSync(authFile, JSON.stringify({ loggedIn: false }));
  console.log('Successfully logged out');
} else if (args[0] === 'auth' && args[1] === 'login') {
  record({ kind: 'login', tty: !!process.stdin.isTTY });
  const url = 'https://claude.ai/oauth/authorize?z-FAKEchallenge0123456789abcdefghijklmnopqrstu';
  if (process.env.BROWSER) {
    try { spawn(process.env.BROWSER, ['https://claude.com/cai/oauth/authorize?code=true&state=x'], { stdio: 'ignore' }).on('error', () => {}); } catch { /* ignore */ }
  }
  process.stdout.write('Opening browser to sign in…\r\nIf the browser didn\'t open, visit:\r\n'
    + `\x1b]8;;${url}\x07\x1b[94m${url}\x1b[39m\x1b]8;;\x07\r\nPaste code here if prompted > `);
  let buf = '';
  process.stdin.setEncoding('utf8');
  process.stdin.on('data', (d) => {
    buf += d;
    const nl = buf.search(/[\r\n]/);
    if (nl < 0) return;
    const code = buf.slice(0, nl).trim();
    record({ kind: 'code', codeLen: code.length });
    if (code === cfg.goodCode) {
      fs.writeFileSync(authFile, JSON.stringify({ loggedIn: true, email: 'creator@example.com', subscriptionType: 'max' }));
      process.stdout.write('\r\nLogin successful. Signed in as creator@example.com\r\n');
      setTimeout(() => process.exit(0), 100);
    } else {
      process.stdout.write(`\r\nCouldn't log in: That code wasn't accepted (got ${code}).\r\n`);
      setTimeout(() => process.exit(1), 100);
    }
  });
} else if (args.includes('-p')) {
  const prompt = await readStdin();
  const calls = (() => { try { return fs.readFileSync(path.join(DIR, 'calls.jsonl'), 'utf8').split('\n').filter((l) => l.includes('"kind":"run"')).length; } catch { return 0; } })();
  const replies = cfg.replies || [{}];
  const r = replies[Math.min(calls, replies.length - 1)] || {};
  record({ kind: 'run', promptLen: prompt.length, promptHead: prompt.slice(0, 40), ...(cfg.keepPrompts ? { prompt } : {}) });
  // a reply with `write` {path: text} changes files in the workspace, as a real run does
  for (const [f, text] of Object.entries(r.write || {})) { fs.mkdirSync(path.dirname(path.resolve(f)), { recursive: true }); fs.writeFileSync(path.resolve(f), text); }
  const model = args[args.indexOf('--model') + 1];
  const full = { opus: 'claude-opus-4-5', sonnet: 'claude-sonnet-4-5', haiku: 'claude-haiku-4-5' }[model] || model;
  // a reply with `usage` reports tokens the way the real CLI does (snake_case usage + total_cost_usd)
  const U = r.usage ? { usage: r.usage, total_cost_usd: r.cost ?? 0 } : {};
  if (r.hang) {
    const child = spawn('/bin/sleep', ['300'], { stdio: 'ignore' });
    fs.writeFileSync(path.join(DIR, 'hang.pids'), JSON.stringify({ main: process.pid, child: child.pid }));
    setInterval(() => {}, 1000);
  } else if (r.error) {
    console.log(JSON.stringify({ type: 'result', is_error: true, result: r.error, ...U }));
    process.exitCode = r.exitCode ?? 1;
  } else if (args.includes('stream-json') && Array.isArray(r.events)) {
    // a recorded transcript (test/fixtures/stream-*.jsonl) replayed as is
    for (const e of r.events) console.log(JSON.stringify(e));
  } else if (args.includes('stream-json') && !args.includes('WebSearch,WebFetch')) {
    const ev = (o) => console.log(JSON.stringify(o));
    ev({ type: 'system', subtype: 'init', model: full });
    if (args.includes('--add-dir')) {
      const dir = args[args.indexOf('--add-dir') + 1];
      ev({ type: 'assistant', message: { content: [{ type: 'tool_use', id: 'r1', name: 'Read', input: { file_path: path.join(dir, '1.jpg') } }] } });
      ev({ type: 'user', message: { content: [{ type: 'tool_result', tool_use_id: 'r1', content: [{ type: 'image', source: { type: 'base64', data: 'AAAA' } }] }] } });
    }
    const text = r.text ?? `echo:${prompt.slice(0, 20)}`;
    ev({ type: 'assistant', message: { content: [{ type: 'text', text: r.say ?? text }] } });
    ev({ type: 'result', subtype: 'success', is_error: false, duration_ms: 1234, num_turns: 1, result: text, modelUsage: { [full]: {} }, ...U });
  } else if (args.includes('stream-json')) {
    const ev = (o) => console.log(JSON.stringify(o));
    ev({ type: 'system', subtype: 'init', model: full });
    ev({ type: 'assistant', message: { content: [{ type: 'tool_use', id: 's1', name: 'WebSearch', input: { query: 'x' } }] } });
    ev({ type: 'user', message: { content: [{ type: 'tool_result', tool_use_id: 's1' }] } });
    ev({ type: 'assistant', message: { content: [{ type: 'tool_use', id: 'f1', name: 'WebFetch', input: { url: 'https://example.com/a' } }] } });
    ev({ type: 'user', message: { content: [{ type: 'tool_result', tool_use_id: 'f1' }] } });
    ev({ type: 'assistant', message: { content: [{ type: 'tool_use', id: 'f2', name: 'WebFetch', input: { url: 'https://www.instagram.com/someone/' } }] } });
    ev({ type: 'user', message: { content: [{ type: 'tool_result', tool_use_id: 'f2', is_error: true }] } });
    ev({ type: 'stream_event', event: { type: 'content_block_delta', delta: { type: 'text_delta', text: 'x'.repeat(400) } } });
    ev({ type: 'result', is_error: false, result: r.text ?? '{"plan":true}', modelUsage: { [full]: {} }, ...U });
  } else {
    console.log(JSON.stringify({ type: 'result', is_error: false, result: r.text ?? `echo:${prompt.slice(0, 20)}`, modelUsage: { [full]: {} } }));
  }
} else {
  console.error('fake-claude: unknown args ' + args.join(' '));
  process.exitCode = 2;
}
