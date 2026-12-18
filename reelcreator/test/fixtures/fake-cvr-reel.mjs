// Fake `cvr-reel make …` for tests. FAKE_DIR/config.json: {render:{mode:'ok'|'hang'|'fail', videoBytes, delayMs}}
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawn } from 'node:child_process';

const DIR = process.env.FAKE_DIR;
const cfg = (() => { try { return JSON.parse(fs.readFileSync(path.join(DIR, 'config.json'), 'utf8')).render || {}; } catch { return {}; } })();
const args = process.argv.slice(2);
const opt = (k) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : undefined; };
const key = process.env.CVR_ELEVENLABS_KEY || '';
fs.appendFileSync(path.join(DIR, 'reel-calls.jsonl'), JSON.stringify({
  args, cwd: process.cwd(), keySha: key ? crypto.createHash('sha256').update(key).digest('hex') : null,
  script: fs.existsSync(opt('--script') || '') ? fs.readFileSync(opt('--script'), 'utf8') : null,
}) + '\n');
const emit = (o) => process.stdout.write(JSON.stringify(o) + '\n');

if (cfg.mode === 'hang') {
  const child = spawn('/bin/sleep', ['300'], { stdio: 'ignore' });
  fs.writeFileSync(path.join(DIR, 'hang.pids'), JSON.stringify({ main: process.pid, child: child.pid }));
  let pct = 10;
  emit({ event: 'progress', stage: 'render', pct });
  setInterval(() => { pct = Math.min(99, pct + 1); emit({ event: 'progress', stage: 'render', pct }); }, 150);
} else if (cfg.mode === 'fail') {
  emit({ event: 'error', ok: false, error: 'style kit crashed (key sk_ABCDEFGH123live leaked?)' });
  process.exitCode = 1;
} else {
  if (cfg.delayMs) {   // a slow but good render (the stop grace-time test)
    fs.writeFileSync(path.join(DIR, 'slow.started'), '1');
    Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, cfg.delayMs);
  }
  const out = path.join(opt('--out'), 'out');
  fs.mkdirSync(out, { recursive: true });
  for (const [stage, pcts] of [['new', [100]], ['voice', [50, 100]], ['render', [10, 50, 100]], ['export', [100]]]) {
    for (const pct of pcts) emit({ event: 'progress', stage, pct });
  }
  const video = path.join(out, 'reel.mp4');
  fs.writeFileSync(video, crypto.randomBytes(cfg.videoBytes || 1000));
  fs.writeFileSync(path.join(out, 'reel-cover.jpg'), Buffer.from('cover'));
  fs.writeFileSync(path.join(out, 'reel.srt'), '1\n00:00:00,000 --> 00:00:01,000\nhi\n');
  emit({ event: 'result', ok: true, video, cover: path.join(out, 'reel-cover.jpg'), srt: path.join(out, 'reel.srt'),
    duration: 15.2, size: cfg.videoBytes || 1000, width: 540, height: 960 });
}
