// setup.sh connect: the Mac app pairs the Mac before the render tools are there (Node and the agent code only).
// Everything is fake: a temp HOME and ROOT, a stand-in for reelcreator.mjs (CVR_REELCREATOR_SRC). No Keychain, no
// launchctl, no network: the Node of this test run stands in for the pinned Node download.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const SETUP = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..', 'setup.sh');
const pinned = (fs.readFileSync(SETUP, 'utf8').match(/^NODE_VERSION="([^"]+)"/m) || [])[1];

// The stand-in for the agent CLI: it writes down its arguments, prints what `reelcreator pair` prints and stores a pairing.
const FAKE = `import fs from 'node:fs'; import path from 'node:path'; import { DatabaseSync } from 'node:sqlite';
const a = process.argv.slice(2); const root = process.env.CVR_ROOT;
fs.appendFileSync(path.join(root, 'calls.log'), a.join(' ') + '\\n');
if (a.includes('--link-stdin')) { const c = fs.readFileSync(0, 'utf8'); fs.writeFileSync(path.join(root, 'stdin.log'), c); if (c.endsWith('OLD')) process.exit(3); }
if (a[0] === 'pair') {
  const server = a[a.indexOf('--server') + 1];
  console.log('\\n  Pairing code:  WDJB-MJHT\\n  Approve it at: ' + server + '/#/agents/pair?code=WDJB-MJHT\\n');
  fs.mkdirSync(path.join(root, 'reelcreator-state'), { recursive: true });
  const db = new DatabaseSync(path.join(root, 'reelcreator-state', 'reelcreator.db'));
  db.exec("CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT NOT NULL)");
  const ins = db.prepare('INSERT OR REPLACE INTO settings VALUES (?, ?)');
  ins.run('agent_id', '11111111-2222-3333-4444-555555555555'); ins.run('server_url', server); db.close();
}
`;

test('setup.sh connect: Node and the agent code, the pairing code, no LaunchAgent; a second run changes nothing',
  { skip: process.platform !== 'darwin' || process.version !== 'v' + pinned ? `needs macOS and Node v${pinned} (the pinned runtime)` : false }, () => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'connect-')), root = path.join(tmp, 'CreateViralReels'), src = path.join(tmp, 'src');
    fs.mkdirSync(src); fs.writeFileSync(path.join(src, 'reelcreator.mjs'), FAKE); fs.writeFileSync(path.join(src, 'package.json'), '{"version":"9.9.9","type":"module"}');
    // the pinned Node is "already installed": a link to the Node that runs this test
    fs.mkdirSync(path.join(root, 'runtime'), { recursive: true });
    fs.symlinkSync(path.dirname(path.dirname(process.execPath)), path.join(root, 'runtime', 'node'));
    const run = (args, env = {}) => spawnSync('bash', [SETUP, 'connect', ...args], { encoding: 'utf8',
      env: { PATH: '/usr/bin:/bin:/usr/sbin:/sbin', HOME: tmp, CVR_ROOT: root, CVR_REELCREATOR_SRC: src, CVR_REELCREATOR_LABEL: 'com.createviralreels.reelcreator.test-connect', ...env } });
    const calls = () => fs.readFileSync(path.join(root, 'calls.log'), 'utf8').trim().split('\n');
    try {
      let r = run([]); assert.notEqual(r.status, 0); assert.match(r.stderr, /usage: .* connect --server/);
      r = run(['--server', 'http://example.com']); assert.notEqual(r.status, 0); assert.match(r.stderr, /must be https/);

      r = run(['--server', 'http://127.0.0.1:9/', '--name', 'Studio Mac'], { CVR_PAIR_NO_OPEN: '1' });
      assert.equal(r.status, 0, r.stderr + r.stdout);
      assert.match(r.stdout, /already installed/);                       // no Node download
      assert.match(r.stdout, /reelcreator v9\.9\.9 copied/);
      assert.match(r.stdout, /Pairing code:  WDJB-MJHT/);
      assert.match(r.stdout, /paired \(agent 11111111-2222-3333-4444-555555555555\)/);
      assert.deepEqual(calls(), ['pair --server http://127.0.0.1:9 --name Studio Mac --no-open']);   // the app shows the code itself
      assert.ok(fs.existsSync(path.join(root, 'bin', 'reelcreator')));
      assert.ok(!fs.existsSync(path.join(root, 'bin', 'cvr-claude')), 'the render tools are not part of connect');
      assert.ok(!fs.existsSync(path.join(tmp, 'Library', 'LaunchAgents')), 'connect writes no LaunchAgent');

      r = run(['--server', 'http://127.0.0.1:9']);                       // again: idempotent
      assert.equal(r.status, 0, r.stderr); assert.match(r.stdout, /already paired with http:\/\/127\.0\.0\.1:9/);
      assert.equal(calls().length, 1);
      r = run(['--server', 'https://other.example']);
      assert.notEqual(r.status, 0); assert.match(r.stderr, /paired with http:\/\/127\.0\.0\.1:9, not https:\/\/other\.example/);

      // without the variable the browser may open, as before (the Terminal flow)
      fs.rmSync(path.join(root, 'reelcreator-state'), { recursive: true });
      r = run(['--server', 'http://127.0.0.1:9']); assert.equal(r.status, 0, r.stderr);
      assert.equal(calls()[1], 'pair --server http://127.0.0.1:9');

      // the line of a link: the code goes on stdin, not to the arguments and not to the output
      fs.rmSync(path.join(root, 'reelcreator-state'), { recursive: true });
      r = run(['--server', 'http://127.0.0.1:9'], { CVR_LINK_CODE: 'rc_ml_OLD' }); assert.notEqual(r.status, 0);
      assert.match(r.stderr, /The link does not work now\. Make a new link on your phone\./);
      r = run(['--server', 'http://127.0.0.1:9'], { CVR_LINK_CODE: 'rc_ml_GOOD' }); assert.equal(r.status, 0, r.stderr);
      assert.equal(calls()[3], 'pair --server http://127.0.0.1:9 --link-stdin'); assert.equal(fs.readFileSync(path.join(root, 'stdin.log'), 'utf8'), 'rc_ml_GOOD');
      assert.doesNotMatch(r.stdout + r.stderr, /rc_ml_/);
    } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
  });
