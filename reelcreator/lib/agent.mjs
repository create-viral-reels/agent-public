// `reelcreator run`: hello, long-poll, commands, outbox, periodic status checks, clean shutdown.
import fs from 'node:fs';
import crypto from 'node:crypto';
import { paths, tunables, nodeOk } from './config.mjs';
import { Store } from './db.mjs';
import { openKeystore, ACCOUNTS } from './keystore.mjs';
import { identityFromSeed } from './sign.mjs';
import { Api } from './http.mjs';
import { Outbox } from './outbox.mjs';
import { Runner } from './jobs/index.mjs';
import { collectCaps, capsHash } from './caps.mjs';
import { authStatus } from './claude.mjs';
import { pollLoop } from './poll.mjs';
import * as L from './log.mjs';

export class NotPairedError extends Error {}

/** Load the pairing from SQLite + keystore. Throws NotPairedError. */
export async function loadIdentity(db, ks) {
  const s = db.settings();
  if (!s.agent_id || !s.server_url || !s.server_public_key) throw new NotPairedError('This Mac is not paired. Run: reelcreator pair --server <url>');
  const [seed, token] = [await ks.get(ACCOUNTS.identity), await ks.get(ACCOUNTS.token)];
  if (!seed || !token) throw new NotPairedError('The pairing keys are missing from the Keychain. Run: reelcreator unpair, then pair again.');
  return { settings: s, identity: identityFromSeed(seed), token };
}

export class Agent {
  /** opts: {env, fetchImpl, P, t, db} (tests inject) */
  constructor(opts = {}) {
    this.env = opts.env || process.env;
    this.P = opts.P || paths(this.env);
    this.t = opts.t || tunables(this.env);
    this.fetchImpl = opts.fetchImpl || fetch;
    this.db = opts.db || null;
    this.stopped = false;
    this.stopCtl = new AbortController();
    this.stopSignal = this.stopCtl.signal;
    this.timers = [];
    this.claude = null;
    this.exitCode = 0;
    this.sleepers = new Set();
    this.bootId = crypto.randomUUID();   // new for each process: the server sees a restart (its jobs go back free)
    this.serverVersion = undefined;      // the server's version from the last /hello reply (null: an old server)
  }

  sleep(ms) {
    return new Promise((resolve) => {
      const t = setTimeout(() => { this.sleepers.delete(s); resolve(); }, ms);
      const s = () => { clearTimeout(t); resolve(); };
      this.sleepers.add(s);
    });
  }

  async init() {
    if (!nodeOk()) throw new Error(`Node ${process.versions.node} is too old; reelcreator needs ≥ 22.13`);
    fs.mkdirSync(this.P.jobsDir, { recursive: true, mode: 0o700 });
    if (!this.db) this.db = new Store(this.P.dbFile);
    const ks = openKeystore(this.env);
    const { settings, identity, token } = await loadIdentity(this.db, ks);
    if (settings.revoked_at) throw new NotPairedError('This Mac was removed in the web app. Pair it again: reelcreator unpair && reelcreator pair --server <url>');
    this.agentId = settings.agent_id;
    this.api = new Api({
      serverUrl: settings.server_url, agentId: settings.agent_id, token, priv: identity.priv,
      serverPublicKey: settings.server_public_key, fetchImpl: this.fetchImpl,
      seen: (jti, exp) => this.db.rememberJti(jti, exp), onKnown: (known) => this.noteKnown(known),
    });
    this.outbox = new Outbox({
      db: this.db, api: this.api, t: this.t,
      onLeaseLost: (jobId) => this.runner.handleLeaseLost(jobId),
      onRevoked: () => this.onRevoked(),
      onReply: (row) => {
        if (!row.job_id || this.runner.active.has(row.job_id)) return;
        // rows sent after a restart: settle the local job state
        if (row.kind === 'complete') this.db.updateJob(row.job_id, { status: 'done' });
      },
    });
    this.runner = new Runner({
      db: this.db, api: this.api, outbox: this.outbox, P: this.P, t: this.t, fetchImpl: this.fetchImpl,
      onClaudeStatus: (st) => this.setClaude(st),
      refreshClaude: () => this.refreshClaude(),
      onSlotFreed: () => {},
    });
  }

  async helloBody() {
    if (!this.caps) this.caps = await collectCaps(this.P);
    if (!this.claude) this.claude = this.noteClaude(await authStatus(this.P));
    const { loggedIn, email, subscriptionType, checkedAt } = this.claude;
    return {
      ...this.caps,
      bootId: this.bootId,
      claude: { loggedIn, email, subscriptionType, checkedAt },
      jobs: this.db.activeJobs().map((j) => ({ id: j.id, status: j.status })),
    };
  }

  /** POST /hello through the outbox; applies the server's cancel list. */
  async hello() {
    const body = await this.helloBody();
    const hash = capsHash(body);
    const data = await this.outbox.send('hello', '/hello', body);
    this.db.setSetting('last_hello_hash', hash);
    this.serverVersion = data && typeof data.server === 'string' ? data.server : null;
    const cancel = Array.isArray(data && data.cancel) ? data.cancel.filter((x) => typeof x === 'string') : [];
    L.info('hello', { engine: body.engine.version, styles: body.styles.length, claude: body.claude.loggedIn, cancel: cancel.length });
    return cancel;
  }

  /** A poll reply's server version: a new server (a deploy) gets this Mac's capabilities at once. */
  noteServerVersion(v) {
    if (typeof v !== 'string' || !v || v === this.serverVersion || !this.started || this.stopped || this.helloAgain) return;
    L.info('server version changed; sending hello', { from: this.serverVersion, to: v });
    this.helloAgain = this.hello().then((c) => this.applyCancel(c))
      .catch((e) => L.warn('hello failed', { error: e.message }))
      .finally(() => { this.helloAgain = null; });
  }

  /** For the Mac app: "1:<ms>" = signed in to Claude, "0:<ms>" = not. A look that failed says nothing. */
  noteClaude(st) {
    if (!st.error) try { this.db.setSetting('claude_signed_in', `${st.loggedIn ? 1 : 0}:${Date.parse(st.checkedAt) || Date.now()}`); } catch { /* closed */ }
    return st;
  }

  setClaude(st) {
    this.noteClaude(st);
    const prev = this.claude;
    this.claude = st;
    const changed = !prev || prev.loggedIn !== st.loggedIn || prev.email !== st.email || prev.subscriptionType !== st.subscriptionType;
    if (changed && this.started) this.hello().then((c) => this.applyCancel(c)).catch((e) => L.warn('hello failed', { error: e.message }));
    return st;
  }

  async refreshClaude() {
    const st = await authStatus(this.P);
    return this.setClaude(st);
  }

  applyCancel(ids) {
    for (const id of ids || []) this.runner.cancel(id);
  }

  /** The time of the last sign-in with `reelcreator claude-ready` (the Mac app), so that the phone sees it in seconds. */
  markTime() { try { return fs.statSync(this.P.claudeMark).mtimeMs; } catch { return 0; } }

  async periodic() {
    try {
      this.caps = await collectCaps(this.P);
      const st = await authStatus(this.P);
      this.claude = this.noteClaude(st);
      const body = await this.helloBody();
      if (capsHash(body) !== this.db.getSetting('last_hello_hash')) this.applyCancel(await this.hello());
    } catch (e) {
      L.warn('status check failed', { error: e.message });
    }
  }

  handleCommand(cmd) {
    if (!cmd || typeof cmd !== 'object') return;
    switch (cmd.type) {
      case 'job.lease': this.runner.lease(cmd.job); break;
      case 'job.cancel': this.runner.cancel(String(cmd.jobId || '')); break;
      case 'login.code': this.runner.deliverCode(String(cmd.jobId || ''), cmd.code); break;
      case 'claude.refresh':
        authStatus(this.P).then((st) => {
          this.claude = st;
          return this.hello().then((c) => this.applyCancel(c));
        }).catch((e) => L.warn('refresh failed', { error: e.message }));
        break;
      case 'shutdown':
        L.warn('shutdown requested by server', { reason: String(cmd.reason || '').slice(0, 40) });
        if (cmd.reason === 'revoked') this.onRevoked(); else this.stop('server shutdown');
        break;
      default: L.warn('unknown command', { type: String(cmd.type).slice(0, 40) });
    }
  }

  /** For the Mac app: `unknown_at` (ms) is there while the server does not know this Mac. The pairing stays as it is: the
   *  database of the server can come back. The user connects this Mac again in the app or with an install line. */
  noteKnown(known) {
    if (this.known === known) return;
    try {
      if (!known) this.db.setSetting('unknown_at', String(Date.now()));
      else this.db.deleteSetting('unknown_at');
      if (!known) L.warn('the server does not know this Mac; it keeps its pairing and asks slowly');
      else if (this.known === false) L.info('the server knows this Mac again');
      this.known = known;
    } catch { /* closed */ }
  }

  onRevoked() {
    if (this.revoked) return;
    this.revoked = true;
    L.warn('agent revoked; stopping');
    try { this.db.setSetting('revoked_at', String(Date.now())); } catch { /* closed */ }
    this.stop('revoked');
  }

  async run() {
    await this.init();
    L.info('agent starting', { agentId: this.agentId, pid: process.pid });
    this.outbox.start();
    // hello first: its cancel list says which leftover jobs to drop; then recover the rest
    let cancel = [];
    try { cancel = await this.helloUntilSent(); } catch (e) { if (this.stopped) return this.finish(); throw e; }
    if (this.stopped) return this.finish();
    await this.runner.recover(cancel);
    this.started = true;
    this.timers.push(setInterval(() => this.periodic(), this.t.statusEveryMs));
    this.claudeMarkAt = this.markTime();
    this.timers.push(setInterval(() => { const m = this.markTime(); if (m !== this.claudeMarkAt) { this.claudeMarkAt = m; this.periodic(); } }, 5000));
    this.timers.push(setInterval(() => {
      try { this.db.pruneJti(); this.db.pruneOutbox(Date.now() - 3600_000); this.runner.sweepWorkDirs(); } catch { /* closing */ }
    }, this.t.pruneEveryMs));
    await pollLoop(this);
    return this.finish();
  }

  async helloUntilSent() {
    const p = this.hello();
    const stopped = new Promise((resolve) => this.stopSignal.addEventListener('abort', () => resolve(null), { once: true }));
    const r = await Promise.race([p, stopped]);
    p.catch(() => {});
    return r || [];
  }

  /** SIGTERM / SIGINT / server shutdown: lease no new job at once. A second signal skips the grace period. */
  stop(reason = 'stopped') {
    if (this.stopped) {
      if (!this.forceStop) { this.forceStop = true; L.warn('second stop signal: giving the jobs back now'); }
      for (const s of this.sleepers) s();
      return;
    }
    this.stopped = true;
    this.stopReason = reason;
    if (this.runner) this.runner.stopping = true;
    this.stopCtl.abort();
    for (const s of this.sleepers) s();
  }

  /** Let running jobs finish for up to t.stopGraceMs (launchd ExitTimeOut must be longer). */
  async graceWait() {
    const busy = () => [...this.runner.active.values()].filter((e) => !e.released).length;
    if (!busy()) return;
    const end = Date.now() + (this.t.stopGraceMs ?? 20_000);
    L.info('stopping: waiting for running jobs', { jobs: busy(), graceMs: this.t.stopGraceMs });
    while (busy() && Date.now() < end && !this.forceStop) await this.sleep(Math.min(250, Math.max(1, end - Date.now())));
    if (busy()) L.warn('stopping: giving running jobs back to the server', { jobs: busy() });
  }

  async finish() {
    for (const t of this.timers) clearInterval(t);
    if (this.runner) {
      if (this.revoked) {
        for (const e of this.runner.active.values()) { e.leaseLost = true; e.abort.abort(); }
        await Promise.all([...this.runner.active.values()].map((e) => this.runner.killChildren(e)));
      } else {
        this.runner.stopping = true;
        await this.graceWait();
        await this.runner.stopAll('The Mac app stopped during the job (an update or a restart).');
        await this.outbox.drain(3000);
      }
    }
    this.outbox?.stop();
    L.info('agent stopped', { reason: this.stopReason || 'end' });
    return 0;
  }
}
