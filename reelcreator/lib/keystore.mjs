// Secrets at rest (contract §2.2): the identity key and the agent token live in the login Keychain,
// service "reelcreator", accounts "identity-key" / "agent-token". Values are written through `security -i`
// (commands on stdin) so they never appear in a process argument list.
// Tests set RC_KEYSTORE_DIR to use 0600 files instead of the Keychain.
//
// One Keychain, one agent: the service name is the same for each folder of this user. A second installation (a test,
// a different CVR_ROOT or RC_STATE_DIR) with the Keychain can thus read, replace or delete the keys of the main
// agent. The Keychain store refuses that: only the main installation (the default folders) uses the service
// "reelcreator". A second one must name its own store: RC_KEYSTORE_DIR (files) or RC_KEYCHAIN_SERVICE (a different
// service name). The main installation needs neither, and its behaviour is the same as before.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { paths, defaultRoot } from './config.mjs';

const SERVICE = 'reelcreator';
const SERVICE_RE = /^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/;
const SAFE = /^[A-Za-z0-9_\-+/=.:]{1,4096}$/;

function run(cmd, args, input) {
  return new Promise((resolve) => {
    const c = spawn(cmd, args, { stdio: ['pipe', 'pipe', 'pipe'] });
    let out = '', err = '';
    c.stdout.on('data', (d) => { out += d; });
    c.stderr.on('data', (d) => { err += d; });
    c.on('error', (e) => resolve({ code: -1, out, err: e.message }));
    c.on('close', (code) => resolve({ code, out, err }));
    c.stdin.end(input || '');
  });
}

const same = (a, b) => path.resolve(a) === path.resolve(b);

/** True when `env` points at the main installation of this user: the default ROOT and the state folder below it. */
export function isMainInstall(env = process.env) {
  const P = paths(env);
  let pw = '';
  try { pw = os.userInfo().homedir || ''; } catch { /* no passwd entry */ }
  const roots = [defaultRoot()];
  if (pw) roots.push(path.join(pw, 'Library', 'Application Support', 'CreateViralReels'));
  return roots.some((r) => same(P.root, r)) && same(P.stateDir, path.join(P.root, 'reelcreator-state'));
}

class KeychainStore {
  /** `refuse`: a text when this installation must not use the service (see the head of this file). */
  constructor(service = SERVICE, refuse = '') { this.service = service; this.refuse = refuse; }
  guard() { if (this.refuse) throw new Error(this.refuse); }
  async get(account) {
    this.guard();
    const r = await run('/usr/bin/security', ['find-generic-password', '-s', this.service, '-a', account, '-w']);
    return r.code === 0 ? r.out.replace(/\n$/, '') : null;
  }
  async set(account, value) {
    this.guard();
    if (!SAFE.test(value)) throw new Error('keystore: value has unexpected characters');
    const r = await run('/usr/bin/security', ['-i'],
      `add-generic-password -U -s ${this.service} -a ${account} -l "Create Viral Reels agent" -w ${value}\n`);
    if (r.code !== 0 || /error|SecKeychain/i.test(r.err)) throw new Error(`keychain write failed (${account})`);
    if ((await this.get(account)) !== value) throw new Error(`keychain write did not stick (${account})`);
  }
  async del(account) {
    this.guard();
    await run('/usr/bin/security', ['delete-generic-password', '-s', this.service, '-a', account]);
  }
  describe() { return `login Keychain (service ${this.service})`; }
}

class FileStore {
  constructor(dir) { this.dir = dir; fs.mkdirSync(dir, { recursive: true, mode: 0o700 }); }
  guard() {}
  f(account) { return path.join(this.dir, `${SERVICE}.${account}`); }
  async get(account) { try { return fs.readFileSync(this.f(account), 'utf8'); } catch { return null; } }
  async set(account, value) { fs.writeFileSync(this.f(account), value, { mode: 0o600 }); }
  async del(account) { fs.rmSync(this.f(account), { force: true }); }
  describe() { return `files in ${this.dir}`; }
}

export function openKeystore(env = process.env) {
  if (env.RC_KEYSTORE_DIR) return new FileStore(env.RC_KEYSTORE_DIR);
  const service = env.RC_KEYCHAIN_SERVICE || SERVICE;
  if (!SERVICE_RE.test(service)) throw new Error('RC_KEYCHAIN_SERVICE must be 1 to 64 letters, digits, ".", "_" or "-"');
  const refuse = service === SERVICE && !isMainInstall(env)
    ? `This is not the main installation (${paths(env).root}), so it cannot use the Keychain items of the main agent. `
      + 'Set RC_KEYSTORE_DIR=<folder> (keys in files) or RC_KEYCHAIN_SERVICE=<a different name>.'
    : '';
  return new KeychainStore(service, refuse);
}

export const ACCOUNTS = { identity: 'identity-key', token: 'agent-token' };
