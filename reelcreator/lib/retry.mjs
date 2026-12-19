// One retry policy for every server call a job makes (signed API calls, kit/asset/voice-over/template downloads,
// upload parts). A deploy restarts the API (one replica, Recreate), so the server answers 502/503/504 or refuses
// the connection for a short time. Such a failure is waited out with backoff (1, 2, 4 ... 30 s) for up to RETRY_MS
// (15 min) from the first failure. Auth errors (401/403), 404 and other 4xx are not retried here.
import { JobError } from './claude.mjs';
import { HttpError } from './http.mjs';

export const RETRY_MS = 15 * 60_000;    // how long a down server is waited out
const MAX_WAIT_MS = 30_000;

export const backoff = (i) => Math.min(MAX_WAIT_MS, 1000 * 2 ** i);
const realSleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** The wait-out window: RC_SERVER_RETRY_MS, else RC_UPLOAD_RETRY_MS (older name), else 15 min. */
export function retryWindowMs(env = process.env) {
  for (const v of [env.RC_SERVER_RETRY_MS, env.RC_UPLOAD_RETRY_MS]) {
    if (v != null && v !== '' && Number.isFinite(+v)) return +v;
  }
  return RETRY_MS;
}

/** An HTTP status worth waiting out: 5xx, 429, 408. */
export const isTransientStatus = (st) => st >= 500 || st === 429 || st === 408;

/** A failure worth waiting out: no answer at all (network, timeout), 5xx, 429, 408. */
export function isTransient(e) {
  if (e instanceof JobError) return false;
  const st = e && e.status;
  if (st === 401 || st === 403 || st === 404) return false;   // auth and gone: fail at once
  if (e instanceof HttpError) return !!e.retryable;
  return !st || isTransientStatus(st);
}

/**
 * Call fn() until it works: a transient failure is retried for `retryMs` from the first failure; others are thrown.
 * opts: {signal, sleep, retryMs}
 */
export async function withRetry(fn, { signal, sleep = realSleep, retryMs = retryWindowMs() } = {}) {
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

/**
 * fetch() that waits out a server restart. A 5xx/429/408 reply or a network error is retried (see withRetry); any
 * other reply (2xx, 401, 403, 404 ...) is returned at once. When the window ends, the last transient reply is
 * returned (its body is already read) or the last network error is thrown, so callers keep their own messages.
 * opts: {signal, timeoutMs (per try), sleep, retryMs, fetchImpl}
 */
export async function fetchRetry(url, init = {}, { signal, timeoutMs = 120_000, sleep, retryMs, fetchImpl = fetch } = {}) {
  let last = null;
  try {
    return await withRetry(async () => {
      const res = await fetchImpl(url, { ...init, signal: AbortSignal.any([AbortSignal.timeout(timeoutMs), ...(signal ? [signal] : [])]) });
      if (!isTransientStatus(res.status)) return res;
      await res.arrayBuffer().catch(() => null);
      last = res;
      const e = new Error(`HTTP ${res.status}`);
      e.status = res.status;
      throw e;
    }, { signal, sleep, retryMs });
  } catch (e) {
    if (last && e && e.status === last.status && !(e instanceof JobError)) return last;
    throw e;
  }
}
