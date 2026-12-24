// A second installation (a test, a different HOME or CVR_ROOT) must not touch what the main agent of this user owns:
// its Keychain items (service "reelcreator") and its LaunchAgents (one launchd domain for the user).
// Nothing real is called here: the Keychain store refuses before it starts `security`, and setup.sh runs with a
// stand-in for `launchctl` and `security` that only writes down its arguments.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { startFakeServer } from './fake-server.mjs';
import { makeEnv } from './helpers.mjs';
import { Store } from '../lib/db.mjs';
import { pair, unpair } from '../lib/pair.mjs';
import { openKeystore, isMainInstall, ACCOUNTS } from '../lib/keystore.mjs';
import { defaultRoot } from '../lib/config.mjs';

const SETUP = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..', 'setup.sh');
const NOT_MAIN = /not the main installation/;

test('isMainInstall: only the default ROOT with its own state folder', () => {
  assert.equal(isMainInstall({}), true);
  assert.equal(isMainInstall({ CVR_ROOT: defaultRoot() + '/' }), true);
  assert.equal(isMainInstall({ CVR_ROOT: '/tmp/x/CreateViralReels' }), false);
  assert.equal(isMainInstall({ RC_STATE_DIR: '/tmp/x/state' }), false);
});

test('the Keychain store: the main installation keeps the service "reelcreator"; a second one is refused', async () => {
  const main = openKeystore({});
  assert.equal(main.describe(), 'login Keychain (service reelcreator)');
  assert.equal(main.refuse, '');
  for (const env of [{ CVR_ROOT: '/tmp/x/CreateViralReels' }, { RC_STATE_DIR: '/tmp/x/state' }]) {
    const ks = openKeystore(env);                                   // no read, no write and no delete reaches `security`
    await assert.rejects(ks.get(ACCOUNTS.token), NOT_MAIN);
    await assert.rejects(ks.set(ACCOUNTS.token, 'rc_at_x'), NOT_MAIN);
    await assert.rejects(ks.del(ACCOUNTS.token), NOT_MAIN);
    await assert.rejects(ks.del(ACCOUNTS.identity), NOT_MAIN);
  }
  const own = openKeystore({ CVR_ROOT: '/tmp/x/CreateViralReels', RC_KEYCHAIN_SERVICE: 'reelcreator-test' });
  assert.equal(own.describe(), 'login Keychain (service reelcreator-test)');
  assert.equal(own.refuse, '');
  assert.throws(() => openKeystore({ RC_KEYCHAIN_SERVICE: 'a b; rm' }), /RC_KEYCHAIN_SERVICE/);
  assert.match(openKeystore({ CVR_ROOT: '/tmp/x/CreateViralReels', RC_KEYSTORE_DIR: fs.mkdtempSync(path.join(os.tmpdir(), 'ks-')) }).describe(), /^files in /);
});

test('pair and unpair in a second installation without its own key store: refused, and the server gets no request', async (t) => {
  const S = await startFakeServer();
  const E = makeEnv({ env: { RC_KEYSTORE_DIR: '' } });
  const db = new Store(E.P.dbFile);
  t.after(async () => { db.close(); await S.close(); E.cleanup(); });
  await assert.rejects(pair({ server: S.url }, { db, env: E.env, openUrl: false, print: () => {}, sleep: async () => {} }), NOT_MAIN);
  assert.equal(S.st.pairings.size, 0);
  db.setSetting('agent_id', '11111111-2222-3333-4444-555555555555'); db.setSetting('server_url', S.url);
  await assert.rejects(unpair({ db, env: E.env }), NOT_MAIN);
  assert.equal(db.getSetting('agent_id'), '11111111-2222-3333-4444-555555555555');
  assert.equal(S.st.requests.length, 0);
});

test('setup.sh in a different HOME: no bootout, no new LaunchAgent, no Keychain delete with the labels of the main agent',
  { skip: process.platform !== 'darwin' ? 'needs macOS' : false }, () => {
    const tmp = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'second-'))), root = path.join(tmp, 'CreateViralReels');
    const fake = path.join(tmp, 'fakebin'), log = path.join(tmp, 'calls.log'), la = path.join(tmp, 'Library', 'LaunchAgents');
    fs.mkdirSync(fake); fs.mkdirSync(la, { recursive: true }); fs.mkdirSync(path.join(root, 'reelcreator-state'), { recursive: true });
    // `launchctl print` says "loaded" until a bootout: the worst case, a main agent that runs
    fs.writeFileSync(path.join(fake, 'launchctl'), `#!/bin/bash\necho "launchctl $*" >> '${log}'\ncase "$1" in print) [ ! -f '${tmp}/gone' ] ;; bootout) touch '${tmp}/gone' ;; esac\n`, { mode: 0o755 });
    fs.writeFileSync(path.join(fake, 'security'), `#!/bin/bash\necho "security $*" >> '${log}'\n`, { mode: 0o755 });
    const PATH = `${fake}:/usr/bin:/bin:/usr/sbin:/sbin`;
    const which = spawnSync('bash', ['-c', 'command -v launchctl; command -v security'], { encoding: 'utf8', env: { PATH } }).stdout.trim().split('\n');
    assert.deepEqual(which, [path.join(fake, 'launchctl'), path.join(fake, 'security')], 'the stand-ins must come first: this test never calls the real tools');
    const run = (args, env = {}) => spawnSync('bash', [SETUP, ...args], { encoding: 'utf8', env: { PATH, HOME: tmp, CVR_ROOT: root, ...env } });
    const calls = () => (fs.existsSync(log) ? fs.readFileSync(log, 'utf8').trim().split('\n') : []);
    const changes = () => calls().filter((c) => !c.startsWith('launchctl print '));
    const plist = (label) => path.join(la, label + '.plist');
    try {
      for (const l of ['com.createviralreels.reelcreator', 'com.createviralreels.render', 'com.createviralreels.reelcreator.test-second']) fs.writeFileSync(plist(l), '<plist/>\n');

      let r = run(['reelcreator-install', '--server', 'https://reels.example.com']);
      assert.notEqual(r.status, 0); assert.match(r.stderr, NOT_MAIN); assert.match(r.stderr, /CVR_REELCREATOR_LABEL/);
      r = run(['serve-install']);
      assert.notEqual(r.status, 0);
      r = run(['serve-uninstall']);
      assert.equal(r.status, 0, r.stderr); assert.match(r.stdout, NOT_MAIN);
      r = run(['reelcreator-uninstall']);
      assert.equal(r.status, 0, r.stderr); assert.match(r.stdout, /LaunchAgent com\.createviralreels\.reelcreator stays as it is/);
      assert.match(r.stdout, /Keychain items of the main agent stay as they are/);
      assert.deepEqual(changes(), [], 'no launchctl change and no security call');
      assert.ok(fs.existsSync(plist('com.createviralreels.reelcreator')) && fs.existsSync(plist('com.createviralreels.render')));
      assert.ok(!fs.existsSync(path.join(root, 'reelcreator-state')), 'its own folders are removed');

      // with its own label a second installation manages its own LaunchAgent; the Keychain items still stay
      r = run(['reelcreator-uninstall'], { CVR_REELCREATOR_LABEL: 'com.createviralreels.reelcreator.test-second' });
      assert.equal(r.status, 0, r.stderr);
      assert.deepEqual(changes(), [`launchctl bootout gui/${process.getuid()}/com.createviralreels.reelcreator.test-second`]);
      assert.ok(!fs.existsSync(plist('com.createviralreels.reelcreator.test-second')));
      assert.ok(fs.existsSync(plist('com.createviralreels.reelcreator')));
    } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
  });
