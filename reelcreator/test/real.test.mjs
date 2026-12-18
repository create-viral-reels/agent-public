// Real-toolchain tests on this Mac (skipped when the isolated runtime is not installed):
//  - inspire extraction with the real ffmpeg/ffprobe on a generated clip
//  - one real engine draft render (15 s, --workers 2) through the full agent and the render handler,
//    uploaded to the fake server. Skip it with RC_SKIP_REAL_RENDER=1.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { defaultRoot, paths, tunables } from '../lib/config.mjs';
import { probe, extract } from '../lib/jobs/inspire.mjs';
import { startFakeServer } from './fake-server.mjs';
import { Store } from '../lib/db.mjs';
import { pair } from '../lib/pair.mjs';
import { Agent } from '../lib/agent.mjs';
import { initLog } from '../lib/log.mjs';
import { sleep } from './helpers.mjs';

const ROOT = defaultRoot();
const REAL = paths({ CVR_ROOT: ROOT });
const haveFF = fs.existsSync(REAL.ffmpeg) && fs.existsSync(REAL.ffprobe);
const haveEngine = fs.existsSync(path.join(REAL.engineDir, 'cli.mjs')) && fs.existsSync(REAL.cvrReel);

test('real ffmpeg: probe + extract a generated clip (same commands as bridge inspire.extract)', { skip: !haveFF && 'runtime ffmpeg not installed', timeout: 60_000 }, async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rc-ff-'));
  try {
    const clip = path.join(dir, 'clip.mp4');
    const r = spawnSync(REAL.ffmpeg, ['-v', 'error', '-f', 'lavfi', '-i', 'testsrc=size=360x640:rate=25:duration=4',
      '-f', 'lavfi', '-i', 'sine=frequency=440:duration=4', '-shortest', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-c:a', 'aac', clip]);
    assert.equal(r.status, 0, String(r.stderr));
    const info = await probe(REAL, clip);
    assert.equal(info.hasAudio, true);
    assert.equal(info.width, 360);
    assert.ok(Math.abs(info.durationSec - 4) < 0.3);
    const progress = [];
    const ctx = { id: 'x', P: REAL, dir, t: tunables({}), signal: new AbortController().signal, onSpawn: () => {}, progress: (...a) => progress.push(a) };
    const { frames, scenes } = await extract(ctx, clip, info);
    assert.ok(frames.length >= 4 && frames.length <= 5, frames.join(','));
    assert.equal(frames[0], 'frames/1.jpg');
    assert.ok(scenes >= 1);
    assert.ok(fs.statSync(path.join(dir, 'audio.mp3')).size > 0);
    assert.deepEqual(progress.map((p) => p[2]), [12, 20]);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('real engine: 15 s draft render through the agent (--workers 2), uploaded and completed', {
  skip: (!haveEngine && 'engine not installed') || (process.env.RC_SKIP_REAL_RENDER === '1' && 'RC_SKIP_REAL_RENDER=1'),
  timeout: 300_000,
}, async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'rc-real-'));
  const env = { ...process.env, CVR_ROOT: ROOT, RC_STATE_DIR: path.join(tmp, 'state'), RC_LOG_DIR: path.join(tmp, 'logs'),
    RC_KEYSTORE_DIR: path.join(tmp, 'keys'), RC_RENDER_WORKERS: '2', RC_BACKOFF_BASE_MS: '50', RC_BACKOFF_MAX_MS: '300' };
  const S = await startFakeServer({});
  const P = paths(env);
  initLog(P.logFile);
  fs.mkdirSync(P.stateDir, { recursive: true });
  fs.writeFileSync(path.join(P.stateDir, 'library-dir'), path.join(tmp, 'library'));   // never ~/Movies in a test
  const db = new Store(P.dbFile);
  let agent, run;
  try {
    await pair({ server: S.url, name: 'Real render' }, { db, env, openUrl: false, print: () => {}, sleep: () => sleep(5) });
    const agentId = db.getSetting('agent_id');
    agent = new Agent({ env, db });
    run = agent.run();
    await S.waitFor(() => S.st.agents.get(agentId).hello, 30_000, 'hello');
    const id = S.lease(agentId, { type: 'render', data: {
      style: 'headline-slam', lang: 'hinglish', lenSec: 15, draft: true, title: 'Chai pe SIP',
      scriptText: 'Roz ki *₹100* ki chai chhodo. Bas itna.\n\nYahi ₹3,000 mahina SIP mein daalo.\n\n15 saal baad ban jaata hai lagbhag *₹15 lakh*.\n\nSave karo aur follow karo.',
    } });
    const j = await S.waitFor(() => ['succeeded', 'failed'].includes(S.job(id).status) && S.job(id), 280_000, 'render end');
    assert.equal(j.status, 'succeeded', JSON.stringify(j.fail));
    assert.equal(j.result.width, 540);
    assert.equal(j.result.height, 960);
    assert.ok(Math.abs(j.result.durationSec - 15) < 3, `duration ${j.result.durationSec}`);
    const pcts = j.progress.map((p) => p.pct);
    assert.ok(pcts.every((p, i) => i === 0 || p >= pcts[i - 1]), 'pct is monotonic');
    assert.ok(j.progress.some((p) => p.stage === 'render'));
    const video = S.st.s3.get(`org/x/jobs/${id}/video.mp4`);
    assert.equal(video.length, j.result.sizeBytes);
    const out = path.join(tmp, 'v.mp4');
    fs.writeFileSync(out, video);
    if (haveFF) {
      const pr = JSON.parse(spawnSync(REAL.ffprobe, ['-v', 'error', '-print_format', 'json', '-show_streams', out], { encoding: 'utf8' }).stdout);
      const v = pr.streams.find((s) => s.codec_type === 'video');
      assert.equal(`${v.codec_name} ${v.width}x${v.height}`, 'h264 540x960');
      assert.ok(pr.streams.some((s) => s.codec_type === 'audio'));
    }
    assert.match(S.st.s3.get(`org/x/jobs/${id}/captions.srt`).toString(), /-->/);
    assert.ok(S.st.s3.get(`org/x/jobs/${id}/cover.jpg`).length > 1000);
    // complete reaches the server first, then the agent keeps the library copy and removes the work dir: wait for it
    await S.waitFor(() => !fs.existsSync(path.join(P.jobsDir, id)), 10_000, 'work dir removed after the upload was acknowledged');
  } finally {
    if (agent) { agent.stop(); await run.catch(() => {}); }
    db.close();
    await S.close();
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});
