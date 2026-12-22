// Local state (contract §8): SQLite through node:sqlite, WAL, file mode 0600. Secrets are never stored here.
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';

export const SCHEMA_VERSION = '1';

const SCHEMA = `
CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS jobs (
  id TEXT PRIMARY KEY, type TEXT,
  status TEXT CHECK (status IN ('received','running','uploading','reporting','done','failed','canceled')),
  data_json TEXT, attempt INT, lease_until INT, work_dir TEXT, pid INT NULL,
  stage TEXT, pct INT, error_json TEXT NULL, created_at INT, updated_at INT);
CREATE TABLE IF NOT EXISTS outbox (
  id INTEGER PRIMARY KEY AUTOINCREMENT, job_id TEXT, method TEXT, path TEXT, body_json TEXT,
  kind TEXT CHECK (kind IN ('progress','step','complete','fail','hello','log')),
  attempts INT DEFAULT 0, next_at INT, created_at INT, sent_at INT NULL);
CREATE INDEX IF NOT EXISTS outbox_pending ON outbox (sent_at, next_at);
CREATE TABLE IF NOT EXISTS uploads (
  id INTEGER PRIMARY KEY, job_id TEXT, file_id TEXT, name TEXT, local_path TEXT, size INT, sha256 TEXT,
  method TEXT, part_size INT, parts_json TEXT, etags_json TEXT, status TEXT);
CREATE TABLE IF NOT EXISTS seen_commands (jti TEXT PRIMARY KEY, exp INT);
`;

export const TERMINAL = new Set(['done', 'failed', 'canceled']);
const now = () => Date.now();

export class Store {
  constructor(file) {
    fs.mkdirSync(path.dirname(file), { recursive: true, mode: 0o700 });
    const existed = fs.existsSync(file);
    if (!existed) fs.closeSync(fs.openSync(file, 'a', 0o600));
    this.db = new DatabaseSync(file);
    this.db.exec('PRAGMA journal_mode=WAL; PRAGMA synchronous=FULL; PRAGMA busy_timeout=5000;');
    this.db.exec(SCHEMA);
    this.migrateOutboxKinds();
    for (const f of [file, `${file}-wal`, `${file}-shm`]) { try { fs.chmodSync(f, 0o600); } catch { /* not yet created */ } }
    if (!this.getSetting('schema_version')) this.setSetting('schema_version', SCHEMA_VERSION);
    this.file = file;
  }

  /** Databases made before live logs have an outbox CHECK without 'log': rebuild the table (rows kept). */
  migrateOutboxKinds() {
    const r = this.db.prepare("SELECT sql FROM sqlite_master WHERE type='table' AND name='outbox'").get();
    if (!r || r.sql.includes("'log'")) return;
    this.tx(() => {
      this.db.exec(`ALTER TABLE outbox RENAME TO outbox_old;
        DROP INDEX IF EXISTS outbox_pending;
        CREATE TABLE outbox (
          id INTEGER PRIMARY KEY AUTOINCREMENT, job_id TEXT, method TEXT, path TEXT, body_json TEXT,
          kind TEXT CHECK (kind IN ('progress','step','complete','fail','hello','log')),
          attempts INT DEFAULT 0, next_at INT, created_at INT, sent_at INT NULL);
        INSERT INTO outbox SELECT * FROM outbox_old;
        DROP TABLE outbox_old;
        CREATE INDEX IF NOT EXISTS outbox_pending ON outbox (sent_at, next_at);`);
    });
  }

  close() { try { this.db.close(); } catch { /* already closed */ } }

  tx(fn) {
    this.db.exec('BEGIN IMMEDIATE');
    try { const r = fn(); this.db.exec('COMMIT'); return r; } catch (e) { this.db.exec('ROLLBACK'); throw e; }
  }

  // ---- settings
  getSetting(key) { const r = this.db.prepare('SELECT value FROM settings WHERE key=?').get(key); return r ? r.value : null; }
  setSetting(key, value) {
    this.db.prepare('INSERT INTO settings(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value')
      .run(key, String(value));
  }
  deleteSetting(key) { this.db.prepare('DELETE FROM settings WHERE key=?').run(key); }
  settings() { return Object.fromEntries(this.db.prepare('SELECT key,value FROM settings').all().map((r) => [r.key, r.value])); }

  // ---- jobs
  insertJob({ id, type, data, attempt, leaseUntil, workDir }) {
    const t = now();
    this.db.prepare(`INSERT INTO jobs(id,type,status,data_json,attempt,lease_until,work_dir,pid,stage,pct,created_at,updated_at)
      VALUES(?,?,?,?,?,?,?,NULL,'',0,?,?)
      ON CONFLICT(id) DO UPDATE SET type=excluded.type, status='received', data_json=excluded.data_json,
        attempt=excluded.attempt, lease_until=excluded.lease_until, work_dir=excluded.work_dir, pid=NULL,
        error_json=NULL, stage='', pct=0, updated_at=excluded.updated_at`)
      .run(id, type, 'received', JSON.stringify(data ?? {}), attempt ?? 1, leaseUntil ?? null, workDir, t, t);
  }
  getJob(id) {
    const r = this.db.prepare('SELECT * FROM jobs WHERE id=?').get(id);
    return r ? { ...r, data: JSON.parse(r.data_json || '{}'), error: r.error_json ? JSON.parse(r.error_json) : null } : null;
  }
  updateJob(id, patch) {
    const cols = { status: 'status', pid: 'pid', stage: 'stage', pct: 'pct', error: 'error_json', workDir: 'work_dir' };
    const sets = []; const vals = [];
    for (const [k, v] of Object.entries(patch)) {
      if (!cols[k]) continue;
      sets.push(`${cols[k]}=?`);
      vals.push(k === 'error' ? (v == null ? null : JSON.stringify(v)) : v);
    }
    if (!sets.length) return;
    sets.push('updated_at=?'); vals.push(now());
    this.db.prepare(`UPDATE jobs SET ${sets.join(',')} WHERE id=?`).run(...vals, id);
  }
  activeJobs() {
    return this.db.prepare("SELECT * FROM jobs WHERE status NOT IN ('done','failed','canceled') ORDER BY created_at").all()
      .map((r) => ({ ...r, data: JSON.parse(r.data_json || '{}') }));
  }
  jobCounts() {
    return Object.fromEntries(this.db.prepare('SELECT status, COUNT(*) n FROM jobs GROUP BY status').all().map((r) => [r.status, r.n]));
  }
  terminalJobsBefore(t) {
    return this.db.prepare("SELECT id, type, data_json, work_dir, updated_at, error_json FROM jobs WHERE status IN ('done','failed','canceled') AND updated_at < ? AND work_dir IS NOT NULL").all(t)
      .map((r) => ({ ...r, data: JSON.parse(r.data_json || '{}'), error: r.error_json ? JSON.parse(r.error_json) : null }));
  }
  /** Failed jobs of `type` whose error is upload_failed and whose work dir is still there (newest first). */
  uploadFailedJobs(type) {
    return this.db.prepare("SELECT * FROM jobs WHERE type=? AND status='failed' AND work_dir IS NOT NULL AND json_extract(error_json,'$.type')='upload_failed' ORDER BY updated_at DESC LIMIT 20").all(type)
      .map((r) => ({ ...r, data: JSON.parse(r.data_json || '{}') }));
  }
  clearWorkDir(id) { this.db.prepare('UPDATE jobs SET work_dir=NULL WHERE id=?').run(id); }

  // ---- outbox
  enqueue({ jobId = null, method = 'POST', path: p, body, kind }) {
    const t = now();
    return this.tx(() => {
      if (kind === 'progress') {
        this.db.prepare("DELETE FROM outbox WHERE kind='progress' AND sent_at IS NULL AND job_id IS ?").run(jobId);
      }
      const r = this.db.prepare('INSERT INTO outbox(job_id,method,path,body_json,kind,attempts,next_at,created_at) VALUES(?,?,?,?,?,0,?,?)')
        .run(jobId, method, p, JSON.stringify(body ?? {}), kind, t, t);
      return Number(r.lastInsertRowid);
    });
  }
  /** The oldest unsent row of every job (in-order per job), due now. */
  dueOutbox(t = now()) {
    return this.db.prepare(`SELECT o.* FROM outbox o
      WHERE o.sent_at IS NULL AND o.id = (SELECT MIN(id) FROM outbox x WHERE x.sent_at IS NULL AND x.job_id IS o.job_id)
        AND o.next_at <= ? ORDER BY o.id`).all(t);
  }
  pendingOutbox() { return this.db.prepare('SELECT * FROM outbox WHERE sent_at IS NULL ORDER BY id').all(); }
  nextOutboxAt() {
    const r = this.db.prepare('SELECT MIN(next_at) t FROM outbox WHERE sent_at IS NULL').get();
    return r && r.t != null ? r.t : null;
  }
  markSent(id) { this.db.prepare('UPDATE outbox SET sent_at=? WHERE id=?').run(now(), id); }
  dropJobOutbox(jobId) { this.db.prepare('UPDATE outbox SET sent_at=? WHERE job_id IS ? AND sent_at IS NULL').run(-now(), jobId); }
  retryLater(id, attempts, nextAt) { this.db.prepare('UPDATE outbox SET attempts=?, next_at=? WHERE id=?').run(attempts, nextAt, id); }
  pruneOutbox(before) { this.db.prepare('DELETE FROM outbox WHERE sent_at IS NOT NULL AND ABS(sent_at) < ?').run(before); }

  // ---- uploads
  uploadsFor(jobId) {
    return this.db.prepare('SELECT * FROM uploads WHERE job_id=? ORDER BY id').all(jobId).map((r) => ({
      ...r, parts: r.parts_json ? JSON.parse(r.parts_json) : null, etags: r.etags_json ? JSON.parse(r.etags_json) : {},
    }));
  }
  insertUpload(u) {
    const r = this.db.prepare(`INSERT INTO uploads(job_id,file_id,name,local_path,size,sha256,method,part_size,parts_json,etags_json,status)
      VALUES(?,?,?,?,?,?,?,?,?,?,?)`).run(u.jobId, u.fileId, u.name, u.localPath, u.size, u.sha256, u.method,
      u.partSize ?? null, JSON.stringify(u.parts ?? null), JSON.stringify(u.etags ?? {}), u.status || 'pending');
    return Number(r.lastInsertRowid);
  }
  setUploadEtags(id, etags) { this.db.prepare('UPDATE uploads SET etags_json=? WHERE id=?').run(JSON.stringify(etags), id); }
  setUploadStatus(id, status) { this.db.prepare('UPDATE uploads SET status=? WHERE id=?').run(status, id); }
  deleteUploads(jobId) { this.db.prepare('DELETE FROM uploads WHERE job_id=?').run(jobId); }

  // ---- seen_commands
  /** Records a jti; false when it was already seen. */
  rememberJti(jti, exp) {
    try { this.db.prepare('INSERT INTO seen_commands(jti,exp) VALUES(?,?)').run(jti, exp); return true; } catch { return false; }
  }
  pruneJti(nowSec = Math.floor(Date.now() / 1000)) { this.db.prepare('DELETE FROM seen_commands WHERE exp < ?').run(nowSec - 60); }
}
