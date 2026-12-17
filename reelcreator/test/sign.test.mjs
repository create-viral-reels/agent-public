// Signing vectors and envelope reject cases (contract §2.2, §9 W4).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  privateKeyFromSeed, rawPublicKey, signBytes, verifyBytes, requestString, signRequest, pairString,
  verifyEnvelope, buildEnvelope, newIdentity, identityFromSeed, b64url, EnvelopeError, sha256hex,
} from '../lib/sign.mjs';
import { HERE } from './helpers.mjs';

// RFC 8032 §7.1 test vectors 1 and 2 (Ed25519): a fixed key produces a fixed signature.
const RFC = [
  { seed: '9d61b19deffd5a60ba844af492ec2cc44449c5697b326919703bac031cae7f60',
    pub: 'd75a980182b10ab7d54bfed3c964073a0ee172f3daa62325af021a68f707511a', msg: '',
    sig: 'e5564300c360ac729086e2cc806e828a84877f1eb8e5d974d873e065224901555fb8821590a33bacc61e39701cf9b46bd25bf5f0595bbe24655141438e7a100b' },
  { seed: '4ccd089b28ff96da9db6c346ec114e0f5b8a319f35aba624da8cf6ed4fb8a6fb',
    pub: '3d4017c3e843895a92b70aa74d1b7ebc9c982ccf2ec4968cc0cd55f12af4660c', msg: '72',
    sig: '92a009a9f0d4cab8720e820b5f642540a2b27b5416503f8fb3762223ebdb69da085ac1e43e15996e458f3613d0f11d8c387b2eaeb4302aeeb00d291612bb0c00' },
];

test('Ed25519 matches RFC 8032 vectors', () => {
  for (const v of RFC) {
    const priv = privateKeyFromSeed(Buffer.from(v.seed, 'hex'));
    assert.equal(rawPublicKey(priv).toString('hex'), v.pub);
    const sig = signBytes(priv, Buffer.from(v.msg, 'hex'));
    assert.equal(Buffer.from(sig, 'base64').toString('hex'), v.sig);
    assert.equal(sig.length, 88, 'standard base64 with padding');
    assert.ok(verifyBytes(b64url(Buffer.from(v.pub, 'hex')), Buffer.from(v.msg, 'hex'), sig));
    // verifiers accept base64url without padding too
    assert.ok(verifyBytes(b64url(Buffer.from(v.pub, 'hex')), Buffer.from(v.msg, 'hex'), Buffer.from(v.sig, 'hex').toString('base64url')));
  }
});

test('identity: seed round-trip, 43-char base64url public key', () => {
  const id = newIdentity();
  assert.equal(id.publicKey.length, 43);
  assert.match(id.publicKey, /^[A-Za-z0-9_-]{43}$/);
  assert.equal(identityFromSeed(id.seed).publicKey, id.publicKey);
});

test('request string and headers follow the contract', () => {
  const s = requestString('post', '/api/agent/v1/poll?x=1', 1700000000, 'ab'.repeat(16), '{"a":1}');
  assert.equal(s, `RC1\nPOST\n/api/agent/v1/poll?x=1\n1700000000\n${'ab'.repeat(16)}\n${sha256hex('{"a":1}')}`);
  assert.equal(requestString('GET', '/p', 1, 'n', ''), `RC1\nGET\n/p\n1\nn\n${sha256hex('')}`);
  const priv = privateKeyFromSeed(Buffer.from(RFC[0].seed, 'hex'));
  const h = signRequest({ priv, token: 'rc_at_x', agentId: 'A', method: 'POST', pathWithQuery: '/api/agent/v1/poll', body: '{}', ts: 1700000000, nonce: 'cd'.repeat(16) });
  assert.equal(h.Authorization, 'Bearer rc_at_x');
  assert.equal(h['X-RC-Agent'], 'A');
  assert.equal(h['X-RC-Ts'], '1700000000');
  // Ed25519 is deterministic: this signature is a fixed vector for the string above
  const again = signBytes(priv, requestString('POST', '/api/agent/v1/poll', 1700000000, 'cd'.repeat(16), '{}'));
  assert.equal(h['X-RC-Sig'], again);
  assert.ok(verifyBytes(b64url(Buffer.from(RFC[0].pub, 'hex')), Buffer.from(requestString('POST', '/api/agent/v1/poll', 1700000000, 'cd'.repeat(16), '{}')), h['X-RC-Sig']));
  assert.equal(pairString('DEV'), 'RC1-PAIR\nDEV');
});

function envFixture() {
  const server = newIdentity();
  const seen = new Set();
  const opts = { serverPublicKey: server.publicKey, agentId: 'agent-1', kind: 'poll', seen: (j) => (seen.has(j) ? false : (seen.add(j), true)) };
  return { server, opts };
}

test('envelope: valid one passes, then replay is rejected', () => {
  const { server, opts } = envFixture();
  const e = buildEnvelope(server.priv, { aud: 'agent-1', kind: 'poll', data: { commands: [] } });
  assert.deepEqual(verifyEnvelope(e, opts).data, { commands: [] });
  assert.throws(() => verifyEnvelope(e, opts), (x) => x instanceof EnvelopeError && x.code === 'replay');
});

test('envelope reject cases: bad sig, aud, exp, kind, malformed, foreign key', () => {
  const { server, opts } = envFixture();
  const good = buildEnvelope(server.priv, { aud: 'agent-1', kind: 'poll', data: {} });
  const code = (fn) => { try { fn(); return 'none'; } catch (e) { return e.code; } };
  // tampered env bytes
  assert.equal(code(() => verifyEnvelope({ env: good.env.replace('"poll"', '"step"'), sig: good.sig }, opts)), 'bad_sig');
  // flipped signature
  const sig = Buffer.from(good.sig, 'base64'); sig[5] ^= 1;
  assert.equal(code(() => verifyEnvelope({ env: good.env, sig: sig.toString('base64') }, opts)), 'bad_sig');
  // signed by another key
  const other = newIdentity();
  assert.equal(code(() => verifyEnvelope(buildEnvelope(other.priv, { aud: 'agent-1', kind: 'poll', data: {} }), opts)), 'bad_sig');
  assert.equal(code(() => verifyEnvelope(buildEnvelope(server.priv, { aud: 'agent-2', kind: 'poll', data: {} }), opts)), 'aud');
  const now = Math.floor(Date.now() / 1000);
  assert.equal(code(() => verifyEnvelope(buildEnvelope(server.priv, { aud: 'agent-1', kind: 'poll', data: {}, iat: now - 300, exp: now - 180 }), opts)), 'expired');
  assert.equal(code(() => verifyEnvelope(buildEnvelope(server.priv, { aud: 'agent-1', kind: 'lease', data: {} }), opts)), 'kind');
  assert.equal(code(() => verifyEnvelope({ env: 1, sig: 'x' }, opts)), 'malformed');
  assert.equal(code(() => verifyEnvelope(null, opts)), 'malformed');
  const v2 = JSON.stringify({ v: 2, aud: 'agent-1', iat: now, exp: now + 120, jti: 'j', kind: 'poll', data: {} });
  assert.equal(code(() => verifyEnvelope({ env: v2, sig: signBytes(server.priv, Buffer.from(v2)) }, opts)), 'version');
});

// Shared vectors from W2 (saas/api/tests/hub/vectors.json): request strings and signatures, the pairing proof,
// and envelope accept/reject cases, all checked with the agent's own code.
const VECTORS = path.resolve(HERE, '../../../saas/api/tests/hub/vectors.json');
test('W2 shared vectors (saas/api/tests/hub/vectors.json)', { skip: !fs.existsSync(VECTORS) && 'vectors.json not written by W2 yet' }, () => {
  const v = JSON.parse(fs.readFileSync(VECTORS, 'utf8'));
  const agentPriv = privateKeyFromSeed(Buffer.from(v.agent.seedHex, 'hex'));
  assert.equal(b64url(rawPublicKey(agentPriv)), v.agent.publicKey);
  const serverPriv = privateKeyFromSeed(Buffer.from(v.server.seedHex, 'hex'));
  assert.equal(b64url(rawPublicKey(serverPriv)), v.server.publicKey);
  assert.equal(identityFromSeed(v.server.seedB64).publicKey, v.server.publicKey);
  assert.ok(v.requests.length > 0);
  for (const r of v.requests) {
    assert.equal(sha256hex(r.body), r.bodySha256);
    assert.equal(requestString(r.method, r.pathWithQuery, r.ts, r.nonce, r.body), r.stringToSign);
    const h = signRequest({ priv: agentPriv, token: 'rc_at_x', agentId: v.agent.agentId, method: r.method, pathWithQuery: r.pathWithQuery, body: r.body, ts: r.ts, nonce: r.nonce });
    assert.equal(h['X-RC-Sig'], r.sig, `request sig for ${r.pathWithQuery}`);
  }
  assert.equal(pairString(v.pair.deviceCode), v.pair.stringToSign);
  assert.equal(signBytes(agentPriv, Buffer.from(v.pair.stringToSign, 'utf8')), v.pair.sig);
  for (const e of v.envelopes) {
    const seen = new Set();
    const run = () => verifyEnvelope(e.envelope, { serverPublicKey: v.server.publicKey, agentId: e.aud, now: e.verifyAt, seen: (j) => (seen.has(j) ? false : (seen.add(j), true)) });
    if (e.valid) {
      const env = run();
      assert.equal(env.aud, e.aud, e.name);
      assert.throws(run, (x) => x.code === 'replay', `${e.name}: replayed jti is rejected`);
    } else {
      const want = { exp: 'expired', aud: 'aud', sig: 'bad_sig' }[e.reason] || e.reason;
      assert.throws(run, (x) => x instanceof EnvelopeError && x.code === want, e.name);
    }
  }
});
