// Ed25519 identity, request signatures and server envelopes (contract §2.2, §5.1).
// Encodings match saas/api/reels_api/crypto.py: public keys raw 32 bytes base64url without padding (43 chars);
// signatures standard base64 with padding; verifiers accept either alphabet and missing padding.
import crypto from 'node:crypto';

const PKCS8_PREFIX = Buffer.from('302e020100300506032b657004220420', 'hex');
const SPKI_PREFIX = Buffer.from('302a300506032b6570032100', 'hex');

export const b64url = (buf) => Buffer.from(buf).toString('base64url');
export const b64 = (buf) => Buffer.from(buf).toString('base64');

export function b64decodeAny(s) {
  if (typeof s !== 'string' || !s) throw new Error('empty base64');
  const t = s.trim().replace(/-/g, '+').replace(/_/g, '/');
  if (!/^[A-Za-z0-9+/]*={0,2}$/.test(t)) throw new Error('bad base64');
  return Buffer.from(t + '='.repeat((4 - (t.length % 4)) % 4), 'base64');
}

export const sha256hex = (data) => crypto.createHash('sha256').update(data).digest('hex');

/** Private key object from a 32-byte seed (Buffer or base64/base64url string). */
export function privateKeyFromSeed(seed) {
  const raw = Buffer.isBuffer(seed) ? seed : b64decodeAny(seed);
  if (raw.length !== 32) throw new Error('Ed25519 seed must be 32 bytes');
  return crypto.createPrivateKey({ key: Buffer.concat([PKCS8_PREFIX, raw]), format: 'der', type: 'pkcs8' });
}

export function publicKeyFromRaw(pub) {
  const raw = Buffer.isBuffer(pub) ? pub : b64decodeAny(pub);
  if (raw.length !== 32) throw new Error('Ed25519 public key must be 32 bytes');
  return crypto.createPublicKey({ key: Buffer.concat([SPKI_PREFIX, raw]), format: 'der', type: 'spki' });
}

export function rawPublicKey(privOrPub) {
  const pub = privOrPub.type === 'private' ? crypto.createPublicKey(privOrPub) : privOrPub;
  return pub.export({ format: 'der', type: 'spki' }).subarray(SPKI_PREFIX.length);
}

/** {seed: b64url (stored in the Keychain), publicKey: b64url 43 chars, priv: KeyObject} */
export function newIdentity() {
  const seed = crypto.randomBytes(32);
  const priv = privateKeyFromSeed(seed);
  return { seed: b64url(seed), publicKey: b64url(rawPublicKey(priv)), priv };
}

export function identityFromSeed(seedB64) {
  const priv = privateKeyFromSeed(seedB64);
  return { seed: seedB64, publicKey: b64url(rawPublicKey(priv)), priv };
}

export const signBytes = (priv, bytes) => b64(crypto.sign(null, Buffer.from(bytes), priv));

export function verifyBytes(pubB64, bytes, sigB64) {
  try {
    const sig = b64decodeAny(sigB64);
    if (sig.length !== 64) return false;
    return crypto.verify(null, Buffer.from(bytes), publicKeyFromRaw(pubB64), sig);
  } catch { return false; }
}

/** "RC1\n"+METHOD+"\n"+PATH_WITH_QUERY+"\n"+ts+"\n"+nonce+"\n"+hex(sha256(body)) */
export function requestString(method, pathWithQuery, ts, nonce, body) {
  return ['RC1', method.toUpperCase(), pathWithQuery, String(ts), nonce, sha256hex(body ?? '')].join('\n');
}

/** Headers for one signed agent request. `body` is the exact string/bytes sent. */
export function signRequest({ priv, token, agentId, method, pathWithQuery, body, ts, nonce }) {
  const t = ts ?? Math.floor(Date.now() / 1000);
  const n = nonce ?? crypto.randomBytes(16).toString('hex');
  return {
    Authorization: `Bearer ${token}`,
    'X-RC-Agent': agentId,
    'X-RC-Ts': String(t),
    'X-RC-Nonce': n,
    'X-RC-Sig': signBytes(priv, requestString(method, pathWithQuery, t, n, body)),
  };
}

export const pairString = (deviceCode) => `RC1-PAIR\n${deviceCode}`;
export const pairSig = (priv, deviceCode) => signBytes(priv, pairString(deviceCode));

export class EnvelopeError extends Error {
  constructor(code, message) { super(message || code); this.code = code; }
}

/**
 * Verify a server envelope {env, sig}. Checks signature (pinned key), version, aud, exp, kind and jti replay.
 * `seen(jti, exp)` must record the jti and return false if it was already recorded.
 * Returns the parsed env object.
 */
export function verifyEnvelope(envelope, { serverPublicKey, agentId, kind, seen, now = Date.now() / 1000 }) {
  if (!envelope || typeof envelope.env !== 'string' || typeof envelope.sig !== 'string') throw new EnvelopeError('malformed', 'not a signed envelope');
  if (!verifyBytes(serverPublicKey, Buffer.from(envelope.env, 'utf8'), envelope.sig)) throw new EnvelopeError('bad_sig', 'bad envelope signature');
  let env;
  try { env = JSON.parse(envelope.env); } catch { throw new EnvelopeError('malformed', 'envelope is not JSON'); }
  if (!env || typeof env !== 'object' || env.v !== 1) throw new EnvelopeError('version', 'unsupported envelope version');
  if (env.aud !== agentId) throw new EnvelopeError('aud', 'envelope is for another agent');
  if (typeof env.exp !== 'number' || now > env.exp) throw new EnvelopeError('expired', 'envelope expired');
  if (kind && env.kind !== kind) throw new EnvelopeError('kind', `expected a ${kind} envelope, got ${env.kind}`);
  if (typeof env.jti !== 'string' || !env.jti) throw new EnvelopeError('malformed', 'envelope has no jti');
  if (seen && !seen(env.jti, env.exp)) throw new EnvelopeError('replay', 'envelope jti was already used');
  if (!env.data || typeof env.data !== 'object') throw new EnvelopeError('malformed', 'envelope has no data');
  return env;
}

/** Server side (tests / fake server): build a signed envelope. */
export function buildEnvelope(priv, { aud, kind, data, iat, exp, jti }) {
  const i = iat ?? Math.floor(Date.now() / 1000);
  const env = JSON.stringify({ v: 1, aud, iat: i, exp: exp ?? i + 120, jti: jti ?? crypto.randomUUID(), kind, data });
  return { env, sig: signBytes(priv, Buffer.from(env, 'utf8')) };
}
