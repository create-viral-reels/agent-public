// Outbox (contract §8): progress, step, complete, fail, hello and log go through SQLite first and are sent in order
// per job, retried with backoff (1, 2, 4 … 30 s + jitter). Progress rows collapse to the newest unsent one per job.
// Live-log batches (kind log) are best effort: dropped after LOG_MAX_ATTEMPTS so they never hold up a job's steps,
// except while a restarting server (5xx/429/408/network) is waited out, up to the window of lib/retry.mjs.
// A caller can await a row's reply (steps need the signed reply); rows survive a crash and are sent after restart.
import { HttpError, LeaseLostError, RevokedError, UnknownAgentError } from './http.mjs';
import { unknownMs } from './poll.mjs';
import { isTransient, retryWindowMs } from './retry.mjs';
import * as L from './log.mjs';

const KIND_ENVELOPE = { step: 'step', hello: 'poll' };
export const LOG_MAX_ATTEMPTS = 5;

export class Outbox {
  /** deps: {db, api, t (tunables), onLeaseLost(jobId), onRevoked(), onReply(row, reply)} */
  constructor(deps) {
    Object.assign(this, deps);
    this.waiters = new Map();   // outbox id -> {resolve, reject}
    this.timer = null;
    this.running = false;
    this.stopped = false;
    this.inflight = false;
    this.kickPending = false;
  }

  /** Queue a request. Returns the row id. */
  add(kind, path, body, jobId = null) {
    const id = this.db.enqueue({ jobId, method: 'POST', path, body, kind });
    this.kick();
    return id;
  }

  /** Queue and wait for the reply (envelope data for step/hello; plain JSON otherwise). */
  send(kind, path, body, jobId = null) {
    const id = this.db.enqueue({ jobId, method: 'POST', path, body, kind });
    const p = new Promise((resolve, reject) => this.waiters.set(id, { resolve, reject }));
    this.kick();
    return p;
  }

  start() { this.stopped = false; this.kick(); }
  stop() { this.stopped = true; clearTimeout(this.timer); }

  kick() {
    if (this.stopped) return;
    if (this.inflight) { this.kickPending = true; return; }
    clearTimeout(this.timer);
    this.timer = setTimeout(() => this.flush(), 0);
  }

  backoff(attempts) {
    const base = Math.min(this.t.backoffMaxMs, this.t.backoffBaseMs * 2 ** Math.max(0, attempts - 1));
    return Math.round(base * (0.8 + Math.random() * 0.4));
  }

  async flush() {
    if (this.stopped || this.inflight) return;
    this.inflight = true;
    try {
      for (;;) {
        this.kickPending = false;
        const due = this.db.dueOutbox();
        if (!due.length) break;
        await Promise.all(due.map((row) => this.sendRow(row)));
        if (this.stopped) break;
      }
    } finally {
      this.inflight = false;
    }
    if (this.stopped) return;
    if (this.kickPending) { this.kick(); return; }
    const next = this.db.nextOutboxAt();
    if (next != null) {
      clearTimeout(this.timer);
      this.timer = setTimeout(() => this.flush(), Math.max(50, next - Date.now()));
    }
  }

  async sendRow(row) {
    const body = JSON.parse(row.body_json || '{}');
    const w = this.waiters.get(row.id);
    try {
      const reply = await this.api.request(row.method, row.path, body, { kind: KIND_ENVELOPE[row.kind] });
      this.db.markSent(row.id);
      this.waiters.delete(row.id);
      if (this.onReply) { try { this.onReply(row, reply); } catch (e) { L.warn('outbox reply handler failed', { error: e.message }); } }
      if (w) w.resolve(reply && reply.data !== undefined ? reply.data : reply);
    } catch (e) {
      if (e instanceof RevokedError) {
        this.waiters.delete(row.id);
        if (w) w.reject(e);
        this.onRevoked?.();
        return;
      }
      if (e instanceof LeaseLostError) {
        L.warn('lease lost', { jobId: row.job_id, kind: row.kind });
        this.db.dropJobOutbox(row.job_id);
        for (const [id, x] of this.waiters) {
          if (id === row.id) { x.reject(e); this.waiters.delete(id); }
        }
        if (row.job_id) this.onLeaseLost?.(row.job_id, e);
        this.rejectJob(row.job_id, e);
        return;
      }
      // a log batch is dropped after LOG_MAX_ATTEMPTS, but not while a restarting server is waited out (lib/retry.mjs)
      const restarting = isTransient(e) && Date.now() - (row.created_at || 0) < (this.t.serverRetryMs ?? retryWindowMs());
      const retryable = (!(e instanceof HttpError) || e.retryable)
        && !(row.kind === 'log' && (row.attempts || 0) + 1 >= LOG_MAX_ATTEMPTS && !restarting);
      if (!retryable) {
        L.warn('outbox row dropped', { kind: row.kind, path: row.path, status: e.status, type: e.type });
        this.db.markSent(row.id);
        this.waiters.delete(row.id);
        if (w) w.reject(e);
        return;
      }
      const attempts = (row.attempts || 0) + 1;
      this.db.retryLater(row.id, attempts, Date.now() + (e instanceof UnknownAgentError ? unknownMs(this.t) : this.backoff(attempts)));
      if (attempts === 1 || attempts % 10 === 0) L.info('outbox retry', { kind: row.kind, attempts, error: e.message });
    }
  }

  rejectJob(jobId, e) {
    // waiters of rows that were dropped with the job
    for (const [id, x] of [...this.waiters]) {
      const r = this.db.db.prepare('SELECT job_id, sent_at FROM outbox WHERE id=?').get(id);
      if (r && r.job_id === jobId && r.sent_at != null && r.sent_at < 0) { x.reject(e); this.waiters.delete(id); }
    }
  }

  pendingCount() { return this.db.pendingOutbox().length; }

  /** Wait until no row is unsent (or `ms` passes). */
  async drain(ms = 3000) {
    const end = Date.now() + ms;
    while (Date.now() < end && this.db.pendingOutbox().length) {
      this.kick();
      await new Promise((r) => setTimeout(r, 50));
    }
  }
}
