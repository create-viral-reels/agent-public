// Claude sign-in relayed through the browser (contract §6), a port of bridge.login_start / login_finish.
//
// `claude auth login --claudeai` needs a terminal. Node has no PTY, so it runs under /usr/bin/script.
// M1 spike result: Node's stdio "pipe" is a socketpair and `script` refuses it (tcgetattr/ioctl: Operation not
// supported on socket), so stdin is fed through `cat` (a real pipe(2)): sh -c 'cat | exec script -q /dev/null "$@"'.
// The CLI calls $BROWSER with the full OAuth URL first; BROWSER=true makes that a no-op, and when the installed
// cvr-claude wrapper does not pass BROWSER through yet (setup.sh before the W6 change), the CLI binary is run
// directly with the same isolated environment plus a PATH that starts with no-op `open` shims.
import fs from 'node:fs';
import { spawn } from 'node:child_process';
import { isolatedEnv, wrapperEnv, ensureNoOpenShims, terminate, isExecutable } from './env.mjs';
import { authStatus, JobError } from './claude.mjs';
import { mask } from './mask.mjs';

export const ANSI = /\x1b\[[0-9;?]*[ -/]*[@-~]|\x1b\][^\x07\x1b]*(?:\x07|\x1b\\)/g;
const URL_DONE = /https:\/\/\S+\s*\n/;
const RESULT_RE = /logged in|login successful|success|error|invalid|failed|couldn't|could not|wasn't accepted|not accepted/i;
const SCRIPT = '/usr/bin/script';

/** Does the installed wrapper pass BROWSER through (W6 change)? */
export function wrapperPassesBrowser(P) {
  try { return /BROWSER/.test(fs.readFileSync(P.cvrClaude, 'utf8')); } catch { return false; }
}

/** [cmd, args, env] for `auth login --claudeai`. The usual browser 'true' opens nothing on this Mac (claude-ready.mjs gives a real one). */
export function loginCommand(P, browser = 'true') {
  if (isExecutable(P.cvrClaude) && wrapperPassesBrowser(P)) {
    return { cmd: P.cvrClaude, args: ['auth', 'login', '--claudeai'], env: wrapperEnv({ BROWSER: browser }), mode: 'wrapper' };
  }
  if (!isExecutable(P.claudeBin)) throw new JobError('unavailable', 'The isolated Claude Code CLI is not installed on this Mac.');
  const shims = ensureNoOpenShims(P.shimDir);
  const env = isolatedEnv(P, { BROWSER: browser });
  env.PATH = `${shims}:${env.PATH}`;
  return { cmd: P.claudeBin, args: ['auth', 'login', '--claudeai'], env, mode: 'direct' };
}

/** The sign-in URL from PTY output, joined across wrapped lines exactly like bridge.login_start. */
export function extractUrl(out) {
  const text = out.replace(ANSI, '').replace(/\r/g, '');
  const i = text.indexOf('https://');
  if (i < 0) return null;
  const url = text.slice(i).split(/\s{2,}|\n\s*\n|Paste|Enter|Browser/)[0].replace(/\s+/g, '');
  return url || null;
}

export class LoginSession {
  constructor(P, t, { browser } = {}) { this.P = P; this.t = t; this.browser = browser; this.child = null; this.buf = ''; this.waiters = []; this.closed = false; }

  _wait(test, ms) {
    return new Promise((resolve) => {
      const check = () => test(this.buf.replace(ANSI, ''));
      if (check() || this.closed) { resolve(); return; }
      const w = { check, resolve, timer: null };
      w.timer = setTimeout(() => { this.waiters = this.waiters.filter((x) => x !== w); resolve(); }, ms);
      this.waiters.push(w);
    });
  }

  _feed(d) {
    this.buf += d.toString('utf8');
    if (this.buf.length > 256 * 1024) this.buf = this.buf.slice(-128 * 1024);
    for (const w of [...this.waiters]) {
      if (w.check() || this.closed) { clearTimeout(w.timer); this.waiters = this.waiters.filter((x) => x !== w); w.resolve(); }
    }
  }

  /** Start the CLI and return the sign-in URL. */
  async start({ onSpawn } = {}) {
    if (!isExecutable(SCRIPT)) throw new JobError('unavailable', '/usr/bin/script is missing on this Mac.');
    const { cmd, args, env, mode } = loginCommand(this.P, this.browser);
    this.mode = mode;
    this.child = spawn('/bin/sh', ['-c', `cat | exec ${SCRIPT} -q /dev/null "$@"`, 'sh', cmd, ...args], {
      cwd: this.P.workspace && fs.existsSync(this.P.workspace) ? this.P.workspace : undefined,
      env, stdio: ['pipe', 'pipe', 'pipe'], detached: true,
    });
    this.child.stdin.on('error', () => { /* closed */ });
    this.child.stdout.on('data', (d) => this._feed(d));
    this.child.stderr.on('data', (d) => this._feed(d));
    this.child.on('close', () => { this.closed = true; this._feed(Buffer.alloc(0)); });
    if (onSpawn) onSpawn(this.child);
    await this._wait((s) => URL_DONE.test(s.replace(/\r/g, '')), this.t.loginUrlWaitMs);
    const url = extractUrl(this.buf);
    if (!url) {
      await this.cancel();
      throw new JobError('internal', 'Claude sign-in did not give a sign-in link. Try again.');
    }
    return url;
  }

  /** Type the code, wait for the CLI's verdict, then read `auth status`. */
  async submit(code) {
    const c = String(code || '').trim();
    if (!c || c.length > 2000 || /[\r\n]/.test(c)) throw new JobError('invalid_request', 'The sign-in code is not valid.');
    if (!this.child || this.closed) throw new JobError('invalid_request', 'No sign-in in progress. Start the sign-in again.');
    const from = this.buf.length;
    this.child.stdin.write(c + '\r');
    await this._wait((s) => RESULT_RE.test(this.buf.slice(from).replace(ANSI, '').replace(c, '')), this.t.loginResultWaitMs);
    await new Promise((r) => setTimeout(r, this.t.loginSettleMs));
    const st = await authStatus(this.P);
    const out = this.buf.slice(from).replace(ANSI, '').replace(/\r/g, '');
    const tail = mask(out.split(c).join('***'), [c]).replace(/[ \t]+/g, ' ').replace(/\n+/g, ' ').trim().slice(-300);
    return { loggedIn: !!st.loggedIn, email: st.email ?? null, subscriptionType: st.subscriptionType ?? null, output: tail, status: st };
  }

  async cancel() {
    if (this.child) await terminate(this.child, 1000);
    this.closed = true;
  }
}
