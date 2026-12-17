// Secrets at rest (contract §2.2): the identity key and the agent token live in the login Keychain,
// service "reelcreator", accounts "identity-key" / "agent-token". Values are written through `security -i`
// (commands on stdin) so they never appear in a process argument list.
// Tests set RC_KEYSTORE_DIR to use 0600 files instead of the Keychain.
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';

const SERVICE = 'reelcreator';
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

class KeychainStore {
  async get(account) {
    const r = await run('/usr/bin/security', ['find-generic-password', '-s', SERVICE, '-a', account, '-w']);
    return r.code === 0 ? r.out.replace(/\n$/, '') : null;
  }
  async set(account, value) {
    if (!SAFE.test(value)) throw new Error('keystore: value has unexpected characters');
    const r = await run('/usr/bin/security', ['-i'],
      `add-generic-password -U -s ${SERVICE} -a ${account} -l "Create Viral Reels agent" -w ${value}\n`);
    if (r.code !== 0 || /error|SecKeychain/i.test(r.err)) throw new Error(`keychain write failed (${account})`);
    if ((await this.get(account)) !== value) throw new Error(`keychain write did not stick (${account})`);
  }
  async del(account) {
    await run('/usr/bin/security', ['delete-generic-password', '-s', SERVICE, '-a', account]);
  }
  describe() { return 'login Keychain (service reelcreator)'; }
}

class FileStore {
  constructor(dir) { this.dir = dir; fs.mkdirSync(dir, { recursive: true, mode: 0o700 }); }
  f(account) { return path.join(this.dir, `${SERVICE}.${account}`); }
  async get(account) { try { return fs.readFileSync(this.f(account), 'utf8'); } catch { return null; } }
  async set(account, value) { fs.writeFileSync(this.f(account), value, { mode: 0o600 }); }
  async del(account) { fs.rmSync(this.f(account), { force: true }); }
  describe() { return `files in ${this.dir}`; }
}

export function openKeystore(env = process.env) {
  return env.RC_KEYSTORE_DIR ? new FileStore(env.RC_KEYSTORE_DIR) : new KeychainStore();
}

export const ACCOUNTS = { identity: 'identity-key', token: 'agent-token' };
