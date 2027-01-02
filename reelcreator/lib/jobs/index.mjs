// Job runner: leases, slots, the per-job context handlers use, cancel / lease-lost / restart handling.
import fs from 'node:fs';
import path from 'node:path';
import { SLOTS, JOB_SLOT } from '../config.mjs';
import { JobError } from '../claude.mjs';
import { LeaseLostError, RevokedError, HttpError } from '../http.mjs';
import { mask, remember, forget } from '../mask.mjs';
import { uploadFiles } from '../upload.mjs';
import { withRetry } from '../retry.mjs';
import { terminate, pidAlive, killTree } from '../env.mjs';
import * as L from '../log.mjs';
import * as claudeAsk from './claude_ask.mjs';
import * as research from './research.mjs';
import * as inspire from './inspire.mjs';
import * as render from './render.mjs';
import * as renderImport from './render_import.mjs';
import * as login from './claude_login.mjs';
import * as hfRender from './hf_render.mjs';
import * as carouselRender from './carousel_render.mjs';
import * as kitDraw from './kit_draw.mjs';
import * as templateCreate from './template_create.mjs';
import * as reelTranscode from './reel_transcode.mjs';
import * as reelStrip from './reel_strip.mjs';
import * as voicePreview from './voice_preview.mjs';
import * as noteText from './note_text.mjs';
import * as narration from './narration.mjs';
import * as facePrepare from './face_prepare.mjs';
import { dropCache, sweepCache } from './face_common.mjs';

export const HANDLERS = {
  claude_ask: { run: claudeAsk.run },
  research: { run: research.run },
  inspire: { run: inspire.run },
  render: { run: render.run, resume: render.resume },
  render_import: { run: renderImport.run, resume: renderImport.resume },
  claude_login: { run: login.run },
  claude_logout: { run: login.logout },
  hf_render: { run: hfRender.run, resume: hfRender.resume },              // HyperFrames: voice | compose | render
  motion_preview: { run: hfRender.runPreview, resume: hfRender.resume },  // a motion item's 4 s preview
  carousel_render: { run: carouselRender.run, resume: carouselRender.resume },   // carousels: engine `carousel` (BUILD-CONTRACT §14)
  kit_draw: { run: kitDraw.run },                  // kit images: engine `studio draw` (KIT-AND-TEMPLATES-PLAN)
  template_create: { run: templateCreate.run },    // a new template: Claude preset template + `studio check|demo`
  reel_transcode: { run: reelTranscode.run, resume: reelTranscode.resume },   // "Make small copy" of an old reel (ffmpeg)
  reel_strip: { run: reelStrip.run, resume: reelStrip.resume },   // the frame strip of an old reel (ffmpeg; reel edit)
  face_prepare: { run: facePrepare.run, resume: facePrepare.resume },   // a face video: words, face track, cuts (its reel is a `render`)
  voice_preview: { run: voicePreview.run },   // Voicebox voice samples (a restart makes them again: they are short)
  note_text: { run: noteText.run, resume: noteText.resume },   // the words of a voice note, on this Mac (whisper-cli)
  narration: { run: narration.run, resume: narration.resume },   // the voice of a campaign reel, before its render
};

export const MAX_LOG_LINES = 2000;   // per job run (contract §4.4)
export const MAX_LOG_TEXT = 2000;
const LOG_BATCH = 200;
const LOG_KINDS = new Set(['stage', 'info', 'claude', 'tool', 'result', 'warn', 'error']);

const ID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

class Canceled extends Error {}

// The inputs that make a reel (server jobs/handlers/render.py LEASE_KEYS): equal keys = the same reel.
const REEL_KEYS = ['style', 'scriptText', 'lang', 'lenSec', 'voiceId', 'music', 'draft', 'title', 'theme', 'overrides', 'characters',
  'narration', 'notes',   // a campaign reel: another voice is another reel
  'edit',   // a reel edit (reel_edit.mjs) is never the same reel as its source
  'face', 'restyle', 'correct'];   // a face reel, "Change style", "Correct it": another request is another reel
// signed addresses are new in each lease of the same reel: they do not count
const noLinks = (v) => (Array.isArray(v) ? v.map(noLinks)
  : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).filter(([k]) => k !== 'url').map(([k, x]) => [k, noLinks(x)])) : v);
const NEW_KEYS = new Set(['narration', 'face', 'restyle', 'correct']);
const stable = (v) => (Array.isArray(v) ? v.map(stable)
  : v && typeof v === 'object' ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, stable(v[k])])) : v);
export function reelKey(data) {
  const d = data || {};
  if (typeof d.scriptText !== 'string' || !d.scriptText.trim()) return null;
  return JSON.stringify(REEL_KEYS.map((k) => [k, stable(NEW_KEYS.has(k) ? noLinks(d[k] ?? null) : d[k] ?? null)]));
}

/** The face video of a job (its files show a real person), or null. */
export function faceIdOf(type, data) {
  const d = data || {}, id = type === 'face_prepare' ? d.faceVideoId : type === 'render' && d.face && typeof d.face === 'object' ? d.face.faceVideoId : null;
  return typeof id === 'string' && id ? id.toLowerCase() : null;
}
/** A finished reel in a job folder: video.mp4, or only preview.mp4 for a reel that did not pass the quality check. */
function hasReel(dir) {
  if (fs.existsSync(path.join(dir, 'video.mp4'))) return true;
  try { return JSON.parse(fs.readFileSync(path.join(dir, 'result.json'), 'utf8')).held === true && fs.existsSync(path.join(dir, 'preview.mp4')); } catch { return false; }
}

// The agent stopped or restarted during the job: the server puts it back in the queue without using an attempt
// (an older server treats it as an ordinary retryable failure).
export const INTERRUPTED = 'interrupted';

export class Runner {
  /** deps: {db, api, outbox, P, t, onClaudeStatus(st), refreshClaude(), onSlotFreed()} */
  constructor(deps) {
    Object.assign(this, deps);
    this.active = new Map();
  }

  counts() {
    const c = { render: 0, claude: 0, login: 0 };
    for (const e of this.active.values()) if (!e.released) c[e.slot]++;   // released = reported to the server, only cleanup left
    return c;
  }

  free() {
    const c = this.counts();
    return { render: Math.max(0, SLOTS.render - c.render), claude: Math.max(0, SLOTS.claude - c.claude), login: Math.max(0, SLOTS.login - c.login) };
  }

  running() {
    return [...this.active.values()].map((e) => ({ id: e.id, stage: e.stage, pct: e.pct }));
  }

  workDir(id) { return path.join(this.P.jobsDir, id); }

  /** Handle a job.lease command. Never throws. */
  async lease(job) {
    try {
      await this._lease(job);
    } catch (e) {
      L.error('lease handling failed', { jobId: job && job.id, error: e.message });
    }
  }

  async _lease(job) {
    if (!job || !ID_RE.test(String(job.id || '')) || typeof job.type !== 'string') {
      L.warn('ignored malformed lease');
      return;
    }
    const { id, type } = job;
    if (this.active.has(id)) { L.info('duplicate lease ignored', { jobId: id }); return; }
    let data = job.data && typeof job.data === 'object' ? job.data : {};
    // the AI provider ({provider: claude | minimax, model?}): top level or in data; kept in data so a resume sees it
    if (job.ai != null && data.ai == null) data = { ...data, ai: job.ai };
    const secrets = job.secrets && typeof job.secrets === 'object' ? { elevenKey: typeof job.secrets.elevenKey === 'string' ? job.secrets.elevenKey : undefined } : {};
    const slot = JOB_SLOT[type];
    const dir = this.workDir(id);
    let reuse = this.reusable(id, type, data, dir);
    // leaseUntil: unix seconds (W2 vectors) or an ISO string; stored as ms
    const lu = typeof job.leaseUntil === 'number' ? job.leaseUntil * 1000 : (job.leaseUntil ? Date.parse(job.leaseUntil) || null : null);
    this.db.insertJob({ id, type, data, attempt: job.attempt, leaseUntil: lu, workDir: dir });
    if (this.stopping) {   // the lease reached a stopping agent: give it back at once
      this.postFail(id, new JobError(INTERRUPTED, 'The Mac app stopped before the job started.', { retryable: true }));
      return;
    }
    if (!slot || !HANDLERS[type]) {
      this.postFail(id, new JobError('invalid_request', `This agent cannot run ${String(type).slice(0, 20)} jobs.`, { retryable: false }));
      return;
    }
    if (this.free()[slot] <= 0) {
      this.postFail(id, new JobError('internal', 'This Mac is busy; try another one.', { retryable: true }));
      return;
    }
    const entry = this.makeEntry({ id, type, slot, data, secrets, dir, attempt: job.attempt });
    if (secrets.elevenKey) remember(secrets.elevenKey);
    try {
      fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
      L.info('job leased', { jobId: id, type, attempt: job.attempt, ...(reuse ? { reuseOf: reuse.id } : {}) });
      try {
        await this.start(entry);
      } catch (e) {
        if (e instanceof LeaseLostError) { this.handleLeaseLost(entry); return; }
        if (e instanceof RevokedError) return;
        L.warn('job start failed', { jobId: id, error: e.message });
        this.db.updateJob(id, { status: 'failed', error: reuse && reuse.dir === dir ? { type: 'upload_failed', message: 'start failed' } : { type: 'internal', message: 'start failed' } });
        if (!(reuse && reuse.dir === dir)) this.removeWorkDir(id, dir);   // a finished reel of this job stays for the next lease
        return;   // the server requeues a lease that never started
      }
      this.db.updateJob(id, { status: 'running' });
      if (reuse && reuse.dir !== dir) {   // an earlier job's finished reel: move its files into this job's folder
        try {
          for (const n of fs.readdirSync(reuse.dir)) fs.renameSync(path.join(reuse.dir, n), path.join(dir, n));
          this.removeWorkDir(reuse.id, reuse.dir);
        } catch (e) {
          L.warn('reuse move failed', { jobId: id, error: e.message });
          reuse = null;
        }
      }
      if (reuse && fs.existsSync(path.join(dir, 'result.json'))) {   // the reel is already rendered: upload it again, no new render
        await this.execute(entry, (ctx) => {
          ctx.log('info', 'This reel was already rendered on this Mac. Only the upload runs again.');
          return HANDLERS[type].resume(ctx);
        });
      } else {
        await this.execute(entry, HANDLERS[type].run);
      }
    } finally {
      this.finishEntry(entry);
    }
  }

  /** POST /jobs/{id}/start. A server restart is waited out (lib/retry.mjs); lease lost, revoked and 4xx fail at once. */
  async start(entry) {
    const signal = entry.abort.signal;
    await withRetry(() => this.api.request('POST', `/jobs/${entry.id}/start`, {}, { signal }), { signal, retryMs: this.t.serverRetryMs });
  }

  makeEntry({ id, type, slot, data, secrets, dir, attempt }) {
    const entry = {
      id, type, slot, data, secrets, dir, attempt, stage: 'starting', pct: 0,
      abort: new AbortController(), children: new Set(), abortHooks: [], canceled: false, leaseLost: false,
      codeWaiter: null, pendingCode: null, lastProgressAt: 0, progressTimer: null, finished: false,
      logBuf: [], logN: 0, logTimer: null, logCapped: false, loggedStage: null,
    };
    this.active.set(id, entry);
    return entry;
  }

  ctxFor(entry) {
    const self = this;
    const sig = entry.abort.signal;
    const raceAbort = (p) => new Promise((resolve, reject) => {
      // cancelled: the work's own late error (a file already deleted, a refused request) must not go unhandled
      if (sig.aborted) { Promise.resolve(p).catch(() => {}); reject(new Canceled()); return; }
      const onAbort = () => reject(new Canceled());
      sig.addEventListener('abort', onAbort, { once: true });
      p.then((v) => { sig.removeEventListener('abort', onAbort); resolve(v); },
        (e) => { sig.removeEventListener('abort', onAbort); reject(e); });
    });
    const ctx = {
      id: entry.id, type: entry.type, data: entry.data, secrets: entry.secrets, dir: entry.dir, P: this.P, t: this.t,
      ai: entry.data && entry.data.ai,   // lib/claude.mjs runClaude: the provider switch (missing = Claude)
      signal: sig,
      sleep: (ms) => raceAbort(new Promise((r) => setTimeout(r, ms))),
      onSpawn: (child) => {
        entry.children.add(child);
        this.db.updateJob(entry.id, { pid: child.pid });
        child.once('close', () => entry.children.delete(child));
      },
      onAbort: (fn) => entry.abortHooks.push(fn),
      progress: (stage, stageText, pct) => self.progress(entry, stage, stageText, pct),
      log: (kind, text) => self.log(entry, kind, text),
      setStatus: (status) => self.db.updateJob(entry.id, { status }),
      step: (step, data) => { self.flushLog(entry); return raceAbort(self.outbox.send('step', `/jobs/${entry.id}/step`, { step, data }, entry.id)); },
      complete: async (result) => {
        // the AI that ran this job (provider + model), from the usage of its Claude / MiniMax calls
        const u = ctx.claudeUsage;
        if (result && typeof result === 'object' && !Array.isArray(result) && result.ai == null && u && u.provider) {
          result = { ...result, ai: { provider: u.provider, model: u.model || null } };
        }
        self.flushProgress(entry);
        self.flushLog(entry);
        self.db.updateJob(entry.id, { status: 'reporting' });
        await raceAbort(self.outbox.send('complete', `/jobs/${entry.id}/complete`, { result }, entry.id));
        entry.completed = true;
        entry.released = true;
      },
      upload: (files) => raceAbort(uploadFiles(entry.id, files, {
        db: self.db, api: self.api, signal: sig, fetchImpl: self.fetchImpl, retryMs: self.t.serverRetryMs,
      })),
      removeWorkDir: () => self.removeWorkDir(entry.id, entry.dir),
      waitLoginCode: (ms) => raceAbort(new Promise((resolve, reject) => {
        if (entry.pendingCode) { const c = entry.pendingCode; entry.pendingCode = null; resolve(c); return; }
        const timer = setTimeout(() => { entry.codeWaiter = null; reject(new JobError('timeout', 'No sign-in code arrived in 15 minutes.', { retryable: false })); }, ms);
        sig.addEventListener('abort', () => clearTimeout(timer), { once: true });
        entry.codeWaiter = (code) => { clearTimeout(timer); entry.codeWaiter = null; resolve(code); };
      })),
      authCheck: () => self.refreshClaude ? self.refreshClaude() : null,
      renderBusy: () => self.counts().render > 0,   // voice_preview: a batch stops when a render runs
      claudeChanged: (st) => self.onClaudeStatus && self.onClaudeStatus(st),
    };
    return ctx;
  }

  async execute(entry, fn) {
    const ctx = this.ctxFor(entry);
    try {
      await this.untilCanceled(entry, Promise.resolve().then(() => fn(ctx)));
      if (entry.abort.signal.aborted) throw new Canceled();
      this.flushProgress(entry);
      this.flushLog(entry);
      this.db.updateJob(entry.id, { status: 'done', stage: 'done', pct: 100 });
      L.info('job done', { jobId: entry.id, type: entry.type });
    } catch (e) {
      await this.killChildren(entry);
      if (entry.leaseLost) {
        this.db.updateJob(entry.id, { status: 'failed', error: { type: 'lease_lost', message: 'lease lost' } });
        this.removeWorkDir(entry.id, entry.dir);
        return;
      }
      if (entry.stopping) return;   // stopAll reports it
      if (e instanceof RevokedError) { this.db.updateJob(entry.id, { status: 'failed' }); return; }
      if (e instanceof LeaseLostError) { this.handleLeaseLost(entry); return; }
      if (entry.canceled || e instanceof Canceled || (e instanceof JobError && e.type === 'canceled')) {
        this.postFail(entry.id, new JobError('canceled', 'Canceled.', { retryable: false }), 'canceled');
        // the whole tree is gone (killChildren): the half-made files go too, nothing of a cancelled job is uploaded
        if (entry.canceled) { this.removeWorkDir(entry.id, entry.dir); this.dropFace(entry.type, entry.data); }
        return;
      }
      let err = e;
      if (!(e instanceof JobError)) {
        L.error('job crashed', { jobId: entry.id, type: entry.type, error: e && e.message });
        err = e instanceof HttpError
          ? new JobError(e.retryable ? 'internal' : 'internal', `Server error: ${e.message}`, { retryable: e.retryable })
          : new JobError('internal', `The job failed unexpectedly: ${String(e && e.message).slice(0, 200)}`);
      }
      this.postFail(entry.id, err);
      if (err.type === 'auth' && this.refreshClaude) this.refreshClaude().catch(() => {});
    }
  }

  /**
   * The handler's promise. A cancelled job (server job.cancel) ends at most t.cancelWaitMs (RC_CANCEL_WAIT_MS, 5 s) after the cancel,
   * even when the handler waits on something that does not watch the abort signal: the slot is freed and the
   * server hears "canceled". The handler's late steps, uploads and complete are refused (raceAbort, lease_lost).
   */
  untilCanceled(entry, p) {
    p.catch(() => { /* a late failure after the cancel is not reported */ });
    const sig = entry.abort.signal;
    return new Promise((resolve, reject) => {
      let timer = null;
      const onAbort = () => {
        if (!entry.canceled) return;
        for (const c of entry.children) terminate(c, 2000);   // the process trees go now, not when the handler returns
        timer = setTimeout(() => reject(new Canceled()), this.t.cancelWaitMs ?? 5000);
      };
      if (sig.aborted) onAbort(); else sig.addEventListener('abort', onAbort, { once: true });
      const done = () => { clearTimeout(timer); sig.removeEventListener('abort', onAbort); };
      p.then((v) => { done(); resolve(v); }, (e) => { done(); reject(e); });
    });
  }

  postFail(id, err, status = 'failed') {
    const ae = this.active.get(id);
    if (ae) { this.flushLog(ae, true); ae.released = true; }
    const body = { type: err.type, message: mask(String(err.message || err.type)).slice(0, 500), retryable: !!err.retryable };
    if (err.usage && typeof err.usage === 'object') body.usage = err.usage;   // tokens of a Claude call that failed
    this.db.updateJob(id, { status, error: { type: body.type, message: body.message } });
    this.outbox.add('fail', `/jobs/${id}/fail`, body, id);
    this.dropPrivate(id, body.type);
    L.info('job failed', { jobId: id, type: body.type, retryable: body.retryable });
  }

  /** The clip of a person does not stay in the folder of a job that failed. A failed upload keeps it for one more try. */
  dropPrivate(id, errType) {
    if (errType === 'upload_failed') return;
    const e = this.active.get(id), j = e ? null : this.db.getJob(id);
    const type = e ? e.type : j && j.type, data = e ? e.data : j && j.data, dir = e ? e.dir : j && j.work_dir;
    if (dir && faceIdOf(type, data)) this.removeWorkDir(id, dir);
  }

  /** A cancel deletes the local copy of the face video too. */
  dropFace(type, data) {
    const id = faceIdOf(type, data);
    if (id) dropCache(this.P, id);
  }

  progress(entry, stage, stageText, pct) {
    if (entry.finished) return;
    entry.stage = String(stage || '').slice(0, 20);
    entry.stageText = String(stageText || '').slice(0, 120);
    if (entry.stageText && entry.stageText !== entry.loggedStage) {
      entry.loggedStage = entry.stageText;
      this.log(entry, 'stage', entry.stageText);
    }
    entry.pct = Math.max(0, Math.min(100, Math.round(+pct || 0)));
    const since = Date.now() - entry.lastProgressAt;
    if (since >= this.t.progressMinMs) this.flushProgress(entry);
    else if (!entry.progressTimer) {
      entry.progressTimer = setTimeout(() => { entry.progressTimer = null; this.flushProgress(entry); }, this.t.progressMinMs - since);
    }
  }

  flushProgress(entry) {
    clearTimeout(entry.progressTimer); entry.progressTimer = null;
    if (entry.finished || !entry.stage) return;
    if (entry.sentStage === entry.stage && entry.sentPct === entry.pct && entry.sentText === entry.stageText) return;
    entry.lastProgressAt = Date.now();
    entry.sentStage = entry.stage; entry.sentPct = entry.pct; entry.sentText = entry.stageText;
    this.db.updateJob(entry.id, { stage: entry.stage, pct: entry.pct });
    this.outbox.add('progress', `/jobs/${entry.id}/progress`, { stage: entry.stage, stageText: entry.stageText || '', pct: entry.pct }, entry.id);
  }

  /** One live-log line: masked, ≤ 2000 chars, ≤ 2000 lines per job run, batched into the outbox (kind log). */
  log(entry, kind, text) {
    if (entry.finished || entry.logCapped) return;
    let t = mask(String(text ?? '')).replace(/\r\n?/g, '\n').trim();
    if (!t) return;
    if (t.length > MAX_LOG_TEXT) t = `${t.slice(0, MAX_LOG_TEXT - 1)}…`;
    let k = LOG_KINDS.has(kind) ? kind : 'info';
    if (entry.logN >= MAX_LOG_LINES - 1) {
      entry.logCapped = true;
      k = 'warn'; t = `Log truncated after ${MAX_LOG_LINES} lines.`;
    }
    entry.logN++;
    entry.logBuf.push({ n: entry.logN, t: new Date().toISOString(), kind: k, text: t });
    if (entry.logBuf.length >= LOG_BATCH) this.flushLog(entry);
    else if (!entry.logTimer) entry.logTimer = setTimeout(() => { entry.logTimer = null; this.flushLog(entry); }, this.t.logFlushMs ?? 500);
  }

  flushLog(entry, force = false) {
    clearTimeout(entry.logTimer); entry.logTimer = null;
    if ((entry.finished && !force) || !entry.logBuf.length) return;
    while (entry.logBuf.length) {
      const lines = entry.logBuf.splice(0, LOG_BATCH);
      this.outbox.add('log', `/jobs/${entry.id}/log`, { attempt: entry.attempt ?? null, lines }, entry.id);
    }
  }

  async killChildren(entry) {
    for (const fn of entry.abortHooks) { try { await fn(); } catch { /* ignore */ } }
    await Promise.all([...entry.children].map((c) => terminate(c, 2000)));
  }

  finishEntry(entry) {
    if (!entry.leaseLost) this.flushLog(entry, true);
    entry.finished = true;
    clearTimeout(entry.progressTimer);
    clearTimeout(entry.logTimer);
    if (entry.secrets.elevenKey) forget(entry.secrets.elevenKey);
    entry.secrets.elevenKey = undefined;
    this.active.delete(entry.id);
    this.onSlotFreed?.();
  }

  removeWorkDir(id, dir) {
    if (!dir || !dir.startsWith(this.P.jobsDir + path.sep)) return;
    try { fs.rmSync(dir, { recursive: true, force: true }); } catch { /* best effort */ }
    this.db.clearWorkDir(id);
  }

  /** Server job.cancel: kill the job's process group(s), then /fail canceled. */
  cancel(jobId) {
    const e = this.active.get(jobId);
    if (e) {
      L.info('cancel requested', { jobId });
      e.canceled = true;
      e.abort.abort();
      return true;
    }
    const j = this.db.getJob(jobId);
    if (j && !['done', 'failed', 'canceled'].includes(j.status)) {
      if (j.pid && pidAlive(j.pid)) killTree(j.pid, 'SIGKILL');
      this.postFail(jobId, new JobError('canceled', 'Canceled.', { retryable: false }), 'canceled');
      this.dropFace(j.type, j.data);
      return true;
    }
    return false;
  }

  /** A 409 lease_lost for this job: kill it and delete its work dir, report nothing. */
  handleLeaseLost(entryOrId) {
    const e = typeof entryOrId === 'string' ? this.active.get(entryOrId) : entryOrId;
    const id = typeof entryOrId === 'string' ? entryOrId : entryOrId.id;
    if (e) {
      if (!e.leaseLost) {
        e.leaseLost = true;
        e.abort.abort();
      }
      this.db.updateJob(id, { status: 'failed', error: { type: 'lease_lost', message: 'lease lost' } });
      this.removeWorkDir(id, e.dir);
      return;
    }
    const j = this.db.getJob(id);
    if (j) {
      if (!['done', 'failed', 'canceled'].includes(j.status)) this.db.updateJob(id, { status: 'failed', error: { type: 'lease_lost', message: 'lease lost' } });
      if (j.work_dir) this.removeWorkDir(id, j.work_dir);
    }
  }

  deliverCode(jobId, code) {
    const e = this.active.get(jobId);
    if (!e || typeof code !== 'string') return false;
    if (e.codeWaiter) e.codeWaiter(code); else e.pendingCode = code;
    return true;
  }

  /** After a restart: resume uploads, fail what was running (its process is gone or orphaned). */
  async recover(cancelIds = []) {
    const cancel = new Set(cancelIds);
    for (const j of this.db.activeJobs()) {
      if (cancel.has(j.id)) {
        if (j.pid && pidAlive(j.pid)) killTree(j.pid, 'SIGKILL');
        this.db.updateJob(j.id, { status: 'canceled' });
        this.db.dropJobOutbox(j.id);
        if (j.work_dir) this.removeWorkDir(j.id, j.work_dir);
        this.dropFace(j.type, j.data);
        continue;
      }
      if (j.status === 'reporting') continue;   // its complete/fail row is still in the outbox
      if (j.status === 'uploading' && HANDLERS[j.type] && HANDLERS[j.type].resume) {
        L.info('resuming upload', { jobId: j.id });
        const entry = this.makeEntry({ id: j.id, type: j.type, slot: JOB_SLOT[j.type], data: j.data, secrets: {}, dir: j.work_dir, attempt: j.attempt });
        this.execute(entry, HANDLERS[j.type].resume).finally(() => this.finishEntry(entry));
        continue;
      }
      if (j.pid && pidAlive(j.pid)) killTree(j.pid, 'SIGKILL');
      this.postFail(j.id, new JobError(INTERRUPTED, 'The Mac app restarted during the job.', { retryable: true }));
    }
  }

  /** Shutdown: stop every job (children killed) and give each back to the server (interrupted, no attempt used). */
  async stopAll(reason = 'agent stopped') {
    const entries = [...this.active.values()];
    for (const e of entries) { e.stopping = true; e.abort.abort(); }
    await Promise.all(entries.map((e) => this.killChildren(e)));
    for (const e of entries) {
      if (!e.leaseLost) this.flushLog(e, true);
      e.finished = true;
      if (!e.leaseLost && !e.canceled && !e.released) {
        this.postFail(e.id, new JobError(INTERRUPTED, reason, { retryable: true }));
      }
    }
  }

  /** Delete work dirs 24 h after a terminal state. A reel that failed only at upload stays longer (keepUploadFailedMs):
   *  a Retry uploads it again without a new render (reusable()). */
  sweepWorkDirs() {
    const now = Date.now();
    const keep = this.t.keepUploadFailedMs ?? 7 * 24 * 3600_000;
    for (const r of this.db.terminalJobsBefore(now - this.t.workDirTtlMs)) {
      if (r.error && r.error.type === 'upload_failed' && r.updated_at > now - keep && !faceIdOf(r.type, r.data)) continue;   // a face video: 24 h at most
      this.removeWorkDir(r.id, r.work_dir);
    }
    narration.sweepNarrations(this.P, now);
    if (this.P.faceCache) sweepCache(this.P, this.t.faceCacheTtlMs ?? 24 * 3600_000, new Set([...this.active.values()].map((e) => faceIdOf(e.type, e.data)).filter(Boolean)), now);
  }

  /**
   * A finished render of this lease that only failed to upload, or null: the same job id again (a server requeue), or
   * an earlier `render` job with the same reel inputs (the panel's Retry makes a new job). Its work dir holds
   * result.json and the video. Never throws.
   */
  reusable(id, type, data, dir) {
    try {
      if (!HANDLERS[type] || !HANDLERS[type].resume) return null;
      const ready = (d) => !!d && fs.existsSync(path.join(d, 'result.json')) && (type !== 'render' || hasReel(d));
      const prev = this.db.getJob(id);
      if (prev && prev.status === 'failed' && prev.error && prev.error.type === 'upload_failed' && ready(dir)) return { id, dir };
      if (type !== 'render') return null;
      const key = reelKey(data);
      for (const j of this.db.uploadFailedJobs(type)) {
        if (j.id === id || this.active.has(j.id) || reelKey(j.data) !== key) continue;
        if (j.work_dir && j.work_dir.startsWith(this.P.jobsDir + path.sep) && ready(j.work_dir)) return { id: j.id, dir: j.work_dir };
      }
    } catch (e) {
      L.warn('reuse check failed', { jobId: id, error: e.message });
    }
    return null;
  }
}
