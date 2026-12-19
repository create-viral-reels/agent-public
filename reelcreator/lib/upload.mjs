// Uploads to presigned URLs (contract §5.4, §5.7): ≤ 5 MiB in one PUT, else multipart. Every finished part is
// recorded in SQLite `uploads`, so an upload resumes after a restart. A server that is down for a while (a deploy
// restarts the API: 502/503/504, connection refused or reset) is waited out: every server call and every part PUT is
// retried with backoff (1, 2, 4 ... 30 s) for up to RETRY_MS (15 min) before the upload fails. The rendered files stay.
import fs from 'node:fs';
import crypto from 'node:crypto';
import { JobError } from './claude.mjs';
import { HttpError } from './http.mjs';

const URL_MAX_AGE_MS = 50 * 60_000;    // presigned URLs live 1 h
const PART_TRIES = 3;
export const RETRY_MS = 15 * 60_000;    // how long a down server is waited out (deps.retryMs overrides)
const MAX_WAIT_MS = 30_000;

const backoff = (i) => Math.min(MAX_WAIT_MS, 1000 * 2 ** i);

/** A failure worth waiting out: no answer at all (network), 5xx, 429, 408. */
export function isTransient(e) {
  if (e instanceof HttpError) return !!e.retryable;
  const st = e && e.status;
  return !st || st >= 500 || st === 429 || st === 408;
}

/** Call fn() until it works: a transient failure is retried for `retryMs` from the first failure; others are thrown. */
async function serverCall(fn, { signal, sleep, retryMs }) {
  let since = null;
  for (let i = 0; ; i++) {
    if (signal?.aborted) throw new JobError('canceled', 'Canceled.');
    try {
      return await fn();
    } catch (e) {
      if (signal?.aborted) throw new JobError('canceled', 'Canceled.');
      since ??= Date.now();
      if (!isTransient(e) || Date.now() - since >= retryMs) throw e;
    }
    await sleep(backoff(i));
  }
}

async function fileInfo(p) {
  const st = fs.statSync(p);
  const h = crypto.createHash('sha256');
  await new Promise((resolve, reject) => {
    fs.createReadStream(p).on('data', (d) => h.update(d)).on('end', resolve).on('error', reject);
  });
  return { size: st.size, sha256: h.digest('hex') };
}

function readSlice(p, start, len) {
  const fd = fs.openSync(p, 'r');
  try {
    const buf = Buffer.alloc(len);
    let off = 0;
    while (off < len) {
      const n = fs.readSync(fd, buf, off, len - off, start + off);
      if (!n) break;
      off += n;
    }
    return buf.subarray(0, off);
  } finally { fs.closeSync(fd); }
}

async function putWithRetry(url, body, headers, { signal, fetchImpl, sleep, retryMs }) {
  let lastErr;
  const since = Date.now();
  // PART_TRIES tries for any failure; past that, a transient one (the server restarting) is tried for retryMs
  for (let i = 0; i < PART_TRIES || (isTransient(lastErr) && Date.now() - since < retryMs); i++) {
    if (signal?.aborted) throw new JobError('canceled', 'Canceled.');
    try {
      const res = await fetchImpl(url, { method: 'PUT', body, headers, signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(300_000)]) : AbortSignal.timeout(300_000) });
      if (res.ok) {
        await res.arrayBuffer().catch(() => null);
        return (res.headers.get('etag') || '').trim();
      }
      lastErr = new Error(`PUT answered ${res.status}`);
      lastErr.status = res.status;
      await res.arrayBuffer().catch(() => null);
      if (res.status === 403) break;   // URL expired or bad signature: ask for new URLs
    } catch (e) {
      if (signal?.aborted) throw new JobError('canceled', 'Canceled.');
      lastErr = e;
    }
    await sleep(i < PART_TRIES ? 500 * 2 ** i : backoff(i));
  }
  throw lastErr || new Error('upload failed');
}

/**
 * Upload `files` [{name, kind, path, contentType}] for a job. Resumes from SQLite rows.
 * deps: {db, api, signal, fetchImpl, onProgress(doneBytes,totalBytes)}. Returns [{name, fileId, size, sha256}].
 */
export async function uploadFiles(jobId, files, deps) {
  const { db, api } = deps;
  const fetchImpl = deps.fetchImpl || fetch;
  const sleep = deps.sleep || ((ms) => new Promise((r) => setTimeout(r, ms)));
  const signal = deps.signal;
  const retryMs = deps.retryMs ?? RETRY_MS;
  const infos = new Map();
  for (const f of files) infos.set(f.name, { ...f, ...(await fileInfo(f.path)) });
  const total = [...infos.values()].reduce((a, f) => a + f.size, 0);
  let doneBytes = 0;

  for (let round = 0; round < 3; round++) {
    // rows that are still usable: same file content, URLs fresh enough, not failed
    const rows = new Map();
    for (const r of db.uploadsFor(jobId)) {
      const f = infos.get(r.name);
      const fresh = r.parts && r.parts.at && Date.now() - r.parts.at < URL_MAX_AGE_MS;
      if (f && r.sha256 === f.sha256 && r.size === f.size && (r.status === 'done' || (r.status === 'pending' && fresh))) rows.set(r.name, r);
    }
    const missing = [...infos.values()].filter((f) => !rows.has(f.name));
    if (missing.length) {
      let reply;
      try {
        reply = await serverCall(() => api.request('POST', `/jobs/${jobId}/uploads`, {
          files: missing.map((f) => ({ name: f.name, kind: f.kind, size: f.size, sha256: f.sha256, contentType: f.contentType })),
        }, { kind: 'uploads', signal }), { signal, sleep, retryMs });
      } catch (e) {
        if (e instanceof JobError || (e instanceof HttpError && !e.retryable)) throw e;
        throw new JobError('upload_failed', `Could not start the upload: ${e.message}`);
      }
      const at = Date.now();
      for (const d of (reply.data && reply.data.files) || []) {
        const f = infos.get(d.name);
        if (!f || !d.fileId) continue;
        const method = d.method === 'multipart' ? 'multipart' : 'put';
        const parts = method === 'multipart'
          ? { at, parts: (d.parts || []).map((p) => ({ n: p.n, url: p.url })) }
          : { at, url: d.url, headers: d.headers || {} };
        const id = db.insertUpload({ jobId, fileId: d.fileId, name: f.name, localPath: f.path, size: f.size, sha256: f.sha256,
          method, partSize: d.partSize ?? null, parts, etags: {}, status: 'pending' });
        rows.set(f.name, { id, file_id: d.fileId, name: f.name, method, part_size: d.partSize, parts, etags: {}, status: 'pending' });
      }
      for (const f of missing) if (!rows.has(f.name)) throw new JobError('upload_failed', `The server did not return an upload URL for ${f.name}.`);
    }

    let expired = false;
    for (const f of infos.values()) {
      const r = rows.get(f.name);
      if (r.status === 'done') { doneBytes += f.size; deps.onProgress?.(doneBytes, total); continue; }
      try {
        let completeBody = {};
        if (r.method === 'put') {
          const body = fs.readFileSync(f.path);
          await putWithRetry(r.parts.url, body, { 'Content-Type': f.contentType, ...(r.parts.headers || {}) }, { signal, fetchImpl, sleep, retryMs });
          doneBytes += f.size; deps.onProgress?.(doneBytes, total);
        } else {
          const partSize = r.part_size || 10 * 1024 * 1024;
          const etags = { ...(r.etags || {}) };
          for (const p of r.parts.parts) {
            const len = Math.max(0, Math.min(partSize, f.size - (p.n - 1) * partSize));
            if (etags[p.n]) { doneBytes += len; continue; }
            const body = readSlice(f.path, (p.n - 1) * partSize, len);
            etags[p.n] = await putWithRetry(p.url, body, {}, { signal, fetchImpl, sleep, retryMs });
            db.setUploadEtags(r.id, etags);
            doneBytes += len; deps.onProgress?.(doneBytes, total);
          }
          completeBody = { parts: r.parts.parts.map((p) => ({ n: p.n, etag: etags[p.n] })) };
        }
        await completeWithRetry(api, jobId, r.file_id, completeBody, { signal, sleep, retryMs });
        db.setUploadStatus(r.id, 'done');
        r.status = 'done';
      } catch (e) {
        if (e instanceof JobError || e instanceof HttpError) throw e;
        if (e.status === 403) { db.setUploadStatus(r.id, 'expired'); expired = true; continue; }
        throw new JobError('upload_failed', `Upload of ${f.name} failed: ${e.message}`);
      }
    }
    if (!expired) {
      return [...infos.values()].map((f) => ({ name: f.name, fileId: rows.get(f.name).file_id, size: f.size, sha256: f.sha256 }));
    }
    doneBytes = 0;
  }
  throw new JobError('upload_failed', 'Upload URLs kept expiring.');
}

async function completeWithRetry(api, jobId, fileId, body, { signal, sleep, retryMs }) {
  try {
    return await serverCall(() => api.request('POST', `/jobs/${jobId}/uploads/${fileId}/complete`, body, { signal }), { signal, sleep, retryMs });
  } catch (e) {
    if (e instanceof JobError || (e instanceof HttpError && !e.retryable)) throw e;
    throw new JobError('upload_failed', `Could not finish the upload: ${e.message}`);
  }
}
