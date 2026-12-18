// Opt-in end-to-end test against a REAL SaaS stack (W1-W3 API + MinIO):
//   RC_E2E_SERVER=http://localhost:8081 RC_E2E_EMAIL=… RC_E2E_PASSWORD=… node --test test/e2e-real-server.test.mjs
// If the server still needs first-run setup, the owner is created with RC_E2E_EMAIL / RC_E2E_PASSWORD.
// The agent runs in-process with a temp state dir and a file keystore (the Keychain is not touched), uses the
// real engine in ~/Library/Application Support/CreateViralReels, pairs (approved through the web API),
// renders one 15 s draft (--workers 2), and the video is downloaded through /api/render/files.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { defaultRoot, paths } from '../lib/config.mjs';
import { Store } from '../lib/db.mjs';
import { pair } from '../lib/pair.mjs';
import { Agent } from '../lib/agent.mjs';
import { initLog } from '../lib/log.mjs';
import { sleep } from './helpers.mjs';

const SERVER = process.env.RC_E2E_SERVER;

class Web {
  constructor(base) { this.base = base; this.cookie = ''; }
  async req(method, p, body) {
    const headers = { 'X-CVR': '1' };
    if (this.cookie) headers.Cookie = this.cookie;
    if (body !== undefined) headers['Content-Type'] = 'application/json';
    const res = await fetch(this.base + p, { method, headers, body: body === undefined ? undefined : JSON.stringify(body), redirect: 'manual' });
    const sc = res.headers.getSetCookie?.() || [];
    for (const c of sc) if (c.startsWith('rc_session=')) this.cookie = c.split(';')[0];
    const text = await res.text();
    let json = null; try { json = JSON.parse(text); } catch { /* not JSON */ }
    return { status: res.status, json, text, headers: res.headers };
  }
}

test('real SaaS: setup/login, pair, one real draft render end to end', { skip: !SERVER && 'set RC_E2E_SERVER', timeout: 600_000 }, async () => {
  const email = process.env.RC_E2E_EMAIL; const password = process.env.RC_E2E_PASSWORD;
  assert.ok(email && password, 'RC_E2E_EMAIL and RC_E2E_PASSWORD are required');
  const web = new Web(SERVER);
  const setup = await web.req('GET', '/api/auth/setup');
  if (setup.json && setup.json.needsSetup) {
    const r = await web.req('POST', '/api/auth/setup', { email, password, name: 'Owner', orgName: 'Create Viral Reels' });
    assert.ok(r.status < 300, `setup ${r.status} ${r.text}`);
  } else {
    const r = await web.req('POST', '/api/auth/login', { email, password });
    assert.equal(r.status, 200, `login ${r.text}`);
  }
  assert.equal((await web.req('GET', '/api/auth/me')).status, 200);

  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'rc-e2e-'));
  const env = { ...process.env, CVR_ROOT: defaultRoot(), RC_STATE_DIR: path.join(tmp, 'state'), RC_LOG_DIR: path.join(tmp, 'logs'),
    RC_KEYSTORE_DIR: path.join(tmp, 'keys'), RC_RENDER_WORKERS: '2' };
  const P = paths(env);
  initLog(P.logFile);
  fs.mkdirSync(P.stateDir, { recursive: true });
  fs.writeFileSync(path.join(P.stateDir, 'library-dir'), path.join(tmp, 'library'));   // never ~/Movies in a test
  const db = new Store(P.dbFile);
  let agent, run;
  try {
    // pair: the agent prints a code; approve it through the web API as the admin
    const name = `e2e-${Date.now().toString(36)}`;
    let approved = false;
    await pair({ server: SERVER, name }, {
      db, env, openUrl: false,
      print: (line) => {
        const m = /Pairing code:\s+(\S+)/.exec(line);
        if (m && !approved) {
          approved = true;
          web.req('POST', '/api/agents/pair', { userCode: m[1], name }).then((r) => assert.ok(r.status < 300, `approve ${r.status} ${r.text}`));
        }
      },
    });
    const agentId = db.getSetting('agent_id');
    agent = new Agent({ env, db });
    run = agent.run();
    // the agent shows up online with the engine
    let st;
    for (let i = 0; i < 60; i++) {
      st = await web.req('GET', '/api/render/status');
      if (st.json && st.json.available) break;
      await sleep(500);
    }
    assert.ok(st.json.available, `render not available: ${st.text}`);
    const agents = (await web.req('GET', '/api/agents')).json;
    const me = agents.find((a) => a.id === agentId);
    assert.ok(me && me.online, 'agent listed online');
    assert.ok(me.capabilities.styles.includes('headline-slam'));

    const c = await web.req('POST', '/api/render/jobs', {
      style: 'headline-slam', lang: 'hinglish', lenSec: 15, draft: true, title: 'Chai pe SIP',
      scriptText: 'Roz ki *₹100* ki chai chhodo. Bas itna.\n\nYahi ₹3,000 mahina SIP mein daalo.\n\n15 saal baad ban jaata hai lagbhag *₹15 lakh*.\n\nSave karo aur follow karo.',
    });
    assert.equal(c.status, 202, c.text);
    const jobId = c.json.jobId;
    let j; const seen = [];
    for (let i = 0; i < 480; i++) {
      j = (await web.req('GET', `/api/render/jobs/${jobId}`)).json;
      seen.push(`${j.status}:${j.stage}:${j.pct}`);
      if (j.status === 'done' || j.status === 'error') break;
      await sleep(1000);
    }
    assert.equal(j.status, 'done', `${JSON.stringify(j.error)} ${seen.slice(-5).join(' ')}`);
    assert.equal(j.result.video, `/api/render/files/${jobId}/video.mp4`);
    // download the video through the API redirect (presigned MinIO URL on the same origin)
    const f = await fetch(SERVER + j.result.video, { headers: { Cookie: web.cookie } });
    assert.equal(f.status, 200);
    const buf = Buffer.from(await f.arrayBuffer());
    assert.equal(buf.length, j.result.sizeBytes);
    const out = path.join(tmp, 'v.mp4');
    fs.writeFileSync(out, buf);
    const pr = JSON.parse(spawnSync(paths({}).ffprobe, ['-v', 'error', '-print_format', 'json', '-show_streams', out], { encoding: 'utf8' }).stdout);
    const v = pr.streams.find((s) => s.codec_type === 'video');
    assert.equal(`${v.codec_name} ${v.width}x${v.height}`, 'h264 540x960');
    const srt = await fetch(SERVER + j.result.srt, { headers: { Cookie: web.cookie } });
    assert.match(await srt.text(), /-->/);
    console.log(`# e2e render ${jobId}: ${j.result.durationSec}s, ${j.result.sizeBytes} bytes; progress ${seen.filter((x, i) => x !== seen[i - 1]).join(' ')}`);
  } finally {
    if (agent) { agent.stop(); await run.catch(() => {}); }
    // remove this test agent from the server again
    const { unpair } = await import('../lib/pair.mjs');
    await unpair({ db, env }).catch(() => {});
    db.close();
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});
