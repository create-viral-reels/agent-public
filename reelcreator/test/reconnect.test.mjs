// setup.sh connect, with the real agent command and the fake server:
//  - a Mac with a valid pairing stays as it is (no LaunchAgent change, no new pairing),
//  - a Mac that the server does not know (a fresh database at the same address) connects with one link code. Without a
//    clear answer of the server the old pairing stays,
//  - a Mac that the user removed in the web app (revoked_at) pairs again: the old LaunchAgent stops for the pairing
//    and starts again after it.
// Also: the server address is compared exactly (http only for localhost and 127.0.0.1).
// Nothing real is touched: a temp HOME and ROOT, keys in files, a test label, and a stand-in for `launchctl`.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { DatabaseSync } from 'node:sqlite';
import { startFakeServer } from './fake-server.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const SETUP = path.join(HERE, '..', '..', 'setup.sh');
const INSTALL_APP = path.join(HERE, '..', '..', 'macapp-install', 'install-app.sh');
const pinned = (fs.readFileSync(SETUP, 'utf8').match(/^NODE_VERSION="([^"]+)"/m) || [])[1];
const LABEL = 'com.createviralreels.reelcreator.test-reconnect';
const BAD = ['http://example.com', 'http://localhost.example.com', 'http://127.0.0.1.example.com', 'http://localhost@example.com',
  'http://localhost:80@example.com', 'http://localhost:', 'ftp://localhost'];

test('setup.sh connect and reelcreator-install: http only for localhost or 127.0.0.1, compared exactly', { skip: process.platform !== 'darwin' ? 'needs macOS' : false }, () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'srv-'));
  try {
    for (const cmd of ['connect', 'reelcreator-install']) for (const server of BAD) {
      const r = spawnSync('bash', [SETUP, cmd, '--server', server], { encoding: 'utf8',
        env: { PATH: '/usr/bin:/bin:/usr/sbin:/sbin', HOME: tmp, CVR_ROOT: path.join(tmp, 'CreateViralReels'), CVR_REELCREATOR_LABEL: LABEL } });
      assert.notEqual(r.status, 0, `${cmd} ${server}`); assert.match(r.stderr, /must be https/, `${cmd} ${server}`);
    }
    assert.deepEqual(fs.readdirSync(tmp), [], 'a refused address makes no folder');
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
});

test('install-app.sh: the same rule for the download address', { skip: process.platform !== 'darwin' ? 'needs macOS' : false }, () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'srv-'));
  try {
    for (const server of BAD.filter((s) => s.startsWith('http://'))) {
      const r = spawnSync('bash', [INSTALL_APP], { encoding: 'utf8', env: { PATH: '/usr/bin:/bin:/usr/sbin:/sbin', HOME: tmp, TMPDIR: tmp, CVR_APP_BASE_URL: server + '/install' } });
      assert.notEqual(r.status, 0, server); assert.match(r.stderr + r.stdout, /must be https/, server);
    }
    assert.deepEqual(fs.readdirSync(tmp), [], 'a refused address downloads nothing');
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
});

test('setup.sh connect: a valid pairing stays; a Mac that was removed in the web app pairs again and its agent starts again',
  { skip: process.platform !== 'darwin' || process.version !== 'v' + pinned ? `needs macOS and Node v${pinned} (the pinned runtime)` : false }, async (t) => {
    const S = await startFakeServer();
    const tmp = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'reconnect-'))), root = path.join(tmp, 'CreateViralReels');
    t.after(async () => { await S.close(); fs.rmSync(tmp, { recursive: true, force: true }); });
    const src = path.join(tmp, 'src'), fake = path.join(tmp, 'fakebin'), log = path.join(tmp, 'calls.log'), loaded = path.join(tmp, 'loaded');
    const plist = path.join(tmp, 'Library', 'LaunchAgents', LABEL + '.plist'), dbFile = path.join(root, 'reelcreator-state', 'reelcreator.db');
    fs.mkdirSync(src); fs.mkdirSync(fake);
    // the real agent command, with its keys in files (the wrapper of setup.sh gives a clean environment)
    fs.writeFileSync(path.join(src, 'reelcreator.mjs'), `process.env.RC_KEYSTORE_DIR = ${JSON.stringify(path.join(tmp, 'keys'))};\nprocess.env.RC_LOG_DIR = ${JSON.stringify(path.join(tmp, 'logs'))};\nawait import(${JSON.stringify(pathToFileURL(path.join(HERE, '..', 'reelcreator.mjs')).href)});\n`);
    fs.writeFileSync(path.join(src, 'package.json'), '{"version":"9.9.9","type":"module"}');
    fs.writeFileSync(path.join(fake, 'launchctl'), `#!/bin/bash\necho "launchctl $*" >> '${log}'\ncase "$1" in\n  print) [ -f '${loaded}' ] && echo "	state = running" ;;\n  bootout) rm -f '${loaded}' ;;\n  bootstrap) touch '${loaded}' ;;\nesac\n`, { mode: 0o755 });
    fs.writeFileSync(path.join(fake, 'security'), `#!/bin/bash\necho "security $*" >> '${log}'\nexit 1\n`, { mode: 0o755 });
    const PATH = `${fake}:/usr/bin:/bin:/usr/sbin:/sbin`;
    assert.equal(spawnSync('bash', ['-c', 'command -v launchctl'], { encoding: 'utf8', env: { PATH } }).stdout.trim(), path.join(fake, 'launchctl'), 'the stand-in must come first');
    fs.mkdirSync(path.join(root, 'runtime'), { recursive: true });
    fs.symlinkSync(path.dirname(path.dirname(process.execPath)), path.join(root, 'runtime', 'node'));   // the pinned Node is "already installed"
    // not spawnSync: the fake server lives in this process and must answer
    const connect = (env = {}) => new Promise((resolve) => {
      const c = spawn('bash', [SETUP, 'connect', '--server', S.url, '--name', 'Studio Mac'],
        { env: { ...env, PATH, HOME: tmp, CVR_ROOT: root, CVR_REELCREATOR_SRC: src, CVR_REELCREATOR_LABEL: LABEL, CVR_PAIR_NO_OPEN: '1' } });
      let stdout = '', stderr = '';
      c.stdout.on('data', (d) => { stdout += d; }); c.stderr.on('data', (d) => { stderr += d; });
      c.on('close', (status) => resolve({ status, stdout, stderr }));
    });
    const changes = () => (fs.existsSync(log) ? fs.readFileSync(log, 'utf8').trim().split('\n') : []).filter((c) => !c.startsWith('launchctl print '));
    const setting = (k) => { const db = new DatabaseSync(dbFile, { readOnly: true }); try { return (db.prepare('SELECT value FROM settings WHERE key = ?').get(k) || {}).value; } finally { db.close(); } };

    // 1. a new Mac: the pairing, no LaunchAgent
    let r = await connect();
    assert.equal(r.status, 0, r.stderr + r.stdout);
    const first = setting('agent_id');
    assert.match(r.stdout, new RegExp(`paired \\(agent ${first}\\)`));
    assert.equal(S.st.agents.size, 1);
    assert.deepEqual(changes(), []);

    // 2. the Mac has its LaunchAgent and its agent runs: connect changes nothing
    fs.mkdirSync(path.dirname(plist), { recursive: true }); fs.writeFileSync(plist, '<plist/>\n');
    fs.writeFileSync(path.join(root, 'bin', 'cvr-claude'), '#!/bin/sh\n', { mode: 0o755 });
    fs.writeFileSync(loaded, '');
    const keysBefore = fs.readdirSync(path.join(tmp, 'keys')).map((f) => fs.readFileSync(path.join(tmp, 'keys', f), 'utf8'));
    r = await connect();
    assert.equal(r.status, 0, r.stderr + r.stdout);
    assert.match(r.stdout, new RegExp(`already paired with .* \\(agent ${first}\\)`));
    assert.doesNotMatch(r.stdout, /Pairing code/);
    assert.deepEqual(changes(), [], 'a valid pairing: no bootout, no bootstrap');
    assert.ok(fs.existsSync(loaded), 'the agent still runs');
    assert.equal(S.st.agents.size, 1); assert.equal(setting('agent_id'), first);
    assert.deepEqual(fs.readdirSync(path.join(tmp, 'keys')).map((f) => fs.readFileSync(path.join(tmp, 'keys', f), 'utf8')), keysBefore, 'the keys are the same');

    // 2b. a link code for a Mac with a good pairing, then a server with an error: nothing changes
    const CODE = 'rc_ml_' + 'Ab12'.repeat(8), row = S.st.agents.get(first);
    S.st.linkCodes = new Set([CODE]);
    r = await connect({ CVR_LINK_CODE: CODE });
    assert.match(r.stdout, /already paired/); assert.ok(S.st.linkCodes.has(CODE));
    S.st.failRules.push({ match: (q) => /\/known$/.test(q.url || q.path || ''), status: 500, body: { error: { type: 'internal', message: 'x' } }, times: 1 });
    S.st.agents.clear();
    r = await connect({ CVR_LINK_CODE: CODE });
    assert.equal(r.status, 0); assert.match(r.stdout, /already paired[\s\S]*no clear answer/);
    assert.equal(setting('agent_id'), first); assert.deepEqual(changes(), []);

    // 2c. the server does not know this Mac. A dead link: the old pairing stays and its agent runs again
    const uid0 = process.getuid(), cycle = [`launchctl bootout gui/${uid0}/${LABEL}`, `launchctl enable gui/${uid0}/${LABEL}`, `launchctl bootstrap gui/${uid0} ${plist}`];
    r = await connect({ CVR_LINK_CODE: 'rc_ml_' + 'x'.repeat(32) });
    assert.notEqual(r.status, 0); assert.match(r.stderr, /link does not work now/);
    assert.equal(setting('agent_id'), first); assert.deepEqual(changes(), cycle); assert.ok(fs.existsSync(loaded));
    // the good link: connected, with no code to approve
    fs.rmSync(log);
    r = await connect({ CVR_LINK_CODE: CODE });
    assert.equal(r.status, 0, r.stderr + r.stdout);
    const again = setting('agent_id');
    assert.notEqual(again, first); assert.match(r.stdout, new RegExp(`does not know this Mac[\\s\\S]*paired \\(agent ${again}\\)`)); assert.doesNotMatch(r.stdout + r.stderr, /Pairing code|rc_ml_/);
    assert.deepEqual([...S.st.agents.keys()], [again]); assert.deepEqual(changes(), cycle); assert.ok(fs.existsSync(loaded));
    fs.rmSync(log); S.st.linkCodes = null; S.st.agents.set(first, row);

    // 3. the user removed the Mac in the web app: the agent wrote revoked_at
    { const db = new DatabaseSync(dbFile); db.prepare('INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)').run('revoked_at', String(Date.now())); db.close(); }
    r = await connect();
    assert.equal(r.status, 0, r.stderr + r.stdout);
    assert.match(r.stdout, /Pairing code:/);
    const second = setting('agent_id');
    assert.ok(![first, again].includes(second));
    assert.match(r.stdout, new RegExp(`paired \\(agent ${second}\\)`));
    assert.equal(setting('revoked_at'), undefined);
    assert.equal(S.st.agents.size, 3);
    const uid = process.getuid();
    assert.deepEqual(changes(), [`launchctl bootout gui/${uid}/${LABEL}`, `launchctl enable gui/${uid}/${LABEL}`, `launchctl bootstrap gui/${uid} ${plist}`]);
    assert.ok(fs.existsSync(loaded), 'the agent runs again');
    assert.ok(!changes().some((c) => c.startsWith('security ')), 'no Keychain call');
  });
