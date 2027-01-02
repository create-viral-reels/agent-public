// Signed HTTPS client for /api/agent/v1/* (contract §2.2, §5). Every request is signed; every reply that carries
// instructions is a verified envelope. Errors are classified so callers know whether to retry.
import crypto from 'node:crypto';
import { signRequest, verifyEnvelope, EnvelopeError } from './sign.mjs';
import { maskExact } from './mask.mjs';

export const API_PREFIX = '/api/agent/v1';

export class HttpError extends Error {
  constructor(status, type, message, { retryable = false } = {}) {
    super(message || type);
    this.status = status; this.type = type; this.retryable = retryable;
  }
}
export class NetworkError extends HttpError { constructor(m) { super(0, 'network', m, { retryable: true }); } }
export class LeaseLostError extends HttpError { constructor(m) { super(409, 'lease_lost', m || 'lease lost'); } }
export class RevokedError extends HttpError { constructor(m) { super(403, 'revoked', m || 'agent revoked'); } }
export class AgentAuthError extends HttpError { constructor(m) { super(401, 'agent_auth', m || 'agent auth failed', { retryable: true }); } }
/** The server has no agent with this id: its database is new or older, or the workspace is gone. The pairing stays on this
 *  Mac, because that database can come back. Only this answer permits a new pairing in place of the old one (pair.mjs). */
export class UnknownAgentError extends HttpError { constructor(m) { super(401, 'agent_unknown', m || 'the server does not know this Mac', { retryable: true }); } }

export function apiUrl(serverUrl, p) {
  const u = new URL(API_PREFIX + p, serverUrl.replace(/\/+$/, '') + '/');
  return u;
}

async function readError(res) {
  let type = 'http_' + res.status, message = res.statusText || '', reason = '';
  try {
    const j = await res.json();
    if (j && j.error) { type = j.error.type || type; message = j.error.message || message; }
    if (j && typeof j.reason === 'string') reason = j.reason.slice(0, 40);
  } catch { /* not JSON */ }
  return { type, message: String(message).slice(0, 300), reason };
}

/** Unauthenticated POST used only by pairing. */
export async function postPlain(serverUrl, p, body, { fetchImpl = fetch, timeoutMs = 20_000 } = {}) {
  let res;
  try {
    res = await fetchImpl(apiUrl(serverUrl, p), {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
      signal: AbortSignal.timeout(timeoutMs),
    });
  } catch (e) { throw new NetworkError(e.message); }
  if (!res.ok) {
    const { type, message, reason } = await readError(res);
    throw Object.assign(new HttpError(res.status, type, message, { retryable: res.status >= 500 || res.status === 429 }), { reason });
  }
  return res.json();
}

export class Api {
  /** opts: {serverUrl, agentId, token, priv, serverPublicKey, seen(jti,exp), fetchImpl, onKnown(bool)}
   *  onKnown: each answer that says if the server knows this Mac. */
  constructor(opts) {
    Object.assign(this, opts);
    // A caller can pass `fetchImpl: undefined` (unpair does). Object.assign copies that value, so the default goes here.
    if (typeof this.fetchImpl !== 'function') this.fetchImpl = fetch;
  }

  /**
   * Signed request. Returns {data, env} for an envelope reply (verified, `kind` checked when given),
   * otherwise the plain JSON. Throws HttpError subclasses.
   */
  async request(method, p, body, { kind, timeoutMs = 30_000, signal } = {}) {
    const url = apiUrl(this.serverUrl, p);
    const raw = body === undefined ? '' : maskExact(JSON.stringify(body));
    const headers = signRequest({
      priv: this.priv, token: this.token, agentId: this.agentId, method,
      pathWithQuery: url.pathname + url.search, body: raw,
      nonce: crypto.randomBytes(16).toString('hex'),
    });
    if (raw) headers['Content-Type'] = 'application/json';
    const signals = [AbortSignal.timeout(timeoutMs)];
    if (signal) signals.push(signal);
    let res;
    try {
      res = await this.fetchImpl(url, { method, headers, body: raw || undefined, signal: AbortSignal.any(signals) });
    } catch (e) {
      if (signal?.aborted) throw e;
      throw new NetworkError(e.name === 'TimeoutError' ? 'request timed out' : e.message);
    }
    if (!res.ok) {
      const { type, message } = await readError(res);
      if (res.status === 403 && type === 'revoked') throw new RevokedError(message);
      if (res.status === 409 && type === 'lease_lost') throw new LeaseLostError(message);
      if (res.status === 401 && type === 'agent_unknown') { this.onKnown?.(false); throw new UnknownAgentError(message); }
      if (res.status === 401) throw new AgentAuthError(message);
      throw new HttpError(res.status, type, message, { retryable: res.status >= 500 || res.status === 429 || res.status === 408 });
    }
    this.onKnown?.(true);
    let json;
    try { json = await res.json(); } catch { throw new HttpError(res.status, 'bad_reply', 'reply is not JSON', { retryable: true }); }
    if (json && typeof json === 'object' && 'env' in json && 'sig' in json) {
      try {
        const env = verifyEnvelope(json, { serverPublicKey: this.serverPublicKey, agentId: this.agentId, kind, seen: this.seen });
        return { env, data: env.data };
      } catch (e) {
        if (e instanceof EnvelopeError) throw new HttpError(res.status, 'bad_envelope', e.message, { retryable: false });
        throw e;
      }
    }
    if (kind) throw new HttpError(res.status, 'bad_envelope', `expected a signed ${kind} envelope`, { retryable: false });
    return json;
  }
}
