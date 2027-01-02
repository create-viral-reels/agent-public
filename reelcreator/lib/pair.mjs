// `reelcreator pair` / `unpair` (contract §5.1).
import os from 'node:os';
import { spawn } from 'node:child_process';
import { AGENT_VERSION } from './config.mjs';
import { openKeystore, ACCOUNTS } from './keystore.mjs';
import { newIdentity, identityFromSeed, pairSig, b64decodeAny } from './sign.mjs';
import { postPlain, HttpError, UnknownAgentError, Api } from './http.mjs';
import * as L from './log.mjs';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** The one-time code of an install line (POST /api/agents/pair-link of the server): it connects this Mac with no approval. */
export const LINK_RE = /^rc_ml_[A-Za-z0-9]{32}$/;
/** The link was used, or it is too old. `reelcreator pair` ends with code 3, and setup.sh says what to do. */
export class LinkError extends Error { constructor() { super('The link does not work now. Make a new link on your phone.'); } }

export function normalizeServer(url) {
  let u;
  try { u = new URL(String(url || '')); } catch { throw new Error('--server must be a URL like https://reels.example.com'); }
  if (!/^https?:$/.test(u.protocol)) throw new Error('--server must start with http:// or https://');
  if (u.protocol === 'http:' && !['localhost', '127.0.0.1', '[::1]'].includes(u.hostname)) {
    throw new Error('Use https:// for a server that is not on this Mac.');
  }
  return u.origin + u.pathname.replace(/\/+$/, '');
}

export function defaultName() {
  return os.hostname().replace(/\.local$/, '').replace(/[^\w .'-]/g, ' ').trim().slice(0, 80) || 'Mac';
}

/**
 * Asks the server about the pairing of this Mac, with a signed request that changes nothing.
 * 'known' | 'unknown' (only the explicit answer "no agent with this id") | 'unclear' (no network, a server error, an older
 * server, a wrong clock, keys that are not there, a removed Mac).
 */
export async function serverKnows(deps, { timeoutMs = 15_000 } = {}) {
  const s = deps.db.settings();
  try {
    const ks = openKeystore(deps.env || process.env);
    const [seed, token] = [await ks.get(ACCOUNTS.identity), await ks.get(ACCOUNTS.token)];
    if (!s.agent_id || !s.server_url || !seed || !token) return 'unclear';
    const api = new Api({ serverUrl: s.server_url, agentId: s.agent_id, token, priv: identityFromSeed(seed).priv,
      serverPublicKey: s.server_public_key, fetchImpl: deps.fetchImpl, seen: () => true });
    await api.request('GET', '/known', undefined, { timeoutMs });
    return 'known';
  } catch (e) { return e instanceof UnknownAgentError ? 'unknown' : 'unclear'; }
}

/**
 * deps: {db, env, fetchImpl, print(line), openUrl(url) | false, sleep}
 * Returns {agentId, name, orgId}.
 */
export async function pair({ server, name, force = false, linkCode = '' }, deps) {
  const { db } = deps;
  const env = deps.env || process.env;
  const print = deps.print || ((s) => process.stdout.write(s + '\n'));
  const sleep = deps.sleep || ((ms) => new Promise((r) => setTimeout(r, ms)));
  const ks = openKeystore(env);
  ks.guard();   // a second installation must not touch the keys of the main agent: fail before the server gets a request
  const serverUrl = normalizeServer(server);
  let before = '';   // the agent id that the new pairing replaces
  if (db.getSetting('agent_id') && !db.getSetting('revoked_at') && !force && (await ks.get(ACCOUNTS.token))) {
    // A pairing that its own server does not know is of no use: a new one can take its place. All else keeps it.
    if (db.getSetting('server_url') !== serverUrl || (await serverKnows(deps)) !== 'unknown') {
      throw new Error(`This Mac is already paired with ${db.getSetting('server_url')}. Run "reelcreator unpair" first.`);
    }
    before = db.getSetting('agent_id');
    L.info('the server does not know this Mac; a new pairing takes the place of the old one');
  }
  let seed = await ks.get(ACCOUNTS.identity);
  let id;
  if (seed) {
    try { id = identityFromSeed(seed); } catch { seed = null; }
  }
  if (!seed) {
    id = newIdentity();
    await ks.set(ACCOUNTS.identity, id.seed);
  }
  const reqName = String(name || defaultName()).slice(0, 80);
  if (linkCode && !LINK_RE.test(linkCode)) throw new LinkError();
  let start;
  try {
    start = await postPlain(serverUrl, '/pair/start', {
      publicKey: id.publicKey, hostname: os.hostname().slice(0, 120),
      platform: `darwin-${process.arch === 'arm64' ? 'arm64' : 'x64'}`, agentVersion: AGENT_VERSION, name: reqName,
      ...(linkCode ? { linkCode } : {}),
    }, { fetchImpl: deps.fetchImpl });
  } catch (e) {
    if (linkCode && e instanceof HttpError && e.reason === 'mac_link') throw new LinkError();
    throw e;
  }
  // linked: the code of the install line approved this Mac. An old server ignores the code and gives a code to approve.
  const linked = !!linkCode && start?.linked === true;
  if (!start || typeof start.deviceCode !== 'string' || (!linked && typeof start.userCode !== 'string')) throw new Error('The server gave an unexpected pairing reply.');
  if (!linked) {
    print('');
    print(`  Pairing code:  ${start.userCode}`);
    print(`  Approve it at: ${start.verifyUrl}`);
    print('  (signed in as an admin; the page opens by itself)');
    print('');
    if (deps.openUrl !== false && start.verifyUrl && /^https?:\/\//.test(start.verifyUrl)) {
      try { (deps.openUrl || openInBrowser)(start.verifyUrl); } catch { /* print is enough */ }
    }
  }
  const interval = Math.max(1, Math.min(30, +start.interval || 3)) * 1000;
  const end = Date.now() + Math.max(30, Math.min(3600, +start.expiresIn || 600)) * 1000;
  let wait = linked ? 0 : interval;
  while (Date.now() < end) {
    await sleep(wait);
    let r;
    try {
      r = await postPlain(serverUrl, '/pair/poll', { deviceCode: start.deviceCode, sig: pairSig(id.priv, start.deviceCode) }, { fetchImpl: deps.fetchImpl });
    } catch (e) {
      if (e instanceof HttpError && e.retryable) { wait = Math.min(30_000, wait * 2); continue; }
      throw e;
    }
    wait = interval;
    if (r.status === 'pending') continue;
    if (r.status === 'denied') throw new Error('The pairing was denied in the web app.');
    if (r.status === 'expired') throw new Error('The pairing code expired. Run reelcreator pair again.');
    if (r.status === 'approved') {
      if (!UUID_RE.test(String(r.agentId)) || !/^rc_at_[A-Za-z0-9_-]{20,}$/.test(String(r.agentToken))) throw new Error('The server gave an invalid pairing.');
      let pk;
      try { pk = b64decodeAny(String(r.serverPublicKey)); } catch { pk = null; }
      if (!pk || pk.length !== 32) throw new Error('The server gave an invalid public key.');
      await ks.set(ACCOUNTS.token, r.agentToken);
      db.tx(() => {
        // Jobs and messages of the old pairing: the server has no such jobs, so they end here.
        if (before) {
          for (const j of db.activeJobs()) { db.updateJob(j.id, { status: 'canceled' }); db.dropJobOutbox(j.id); }
          db.dropJobOutbox(null);
        }
        for (const k of ['revoked_at', 'unknown_at', 'last_hello_hash', 'last_poll_at']) db.deleteSetting(k);
        db.setSetting('server_url', serverUrl);
        db.setSetting('agent_id', r.agentId);
        db.setSetting('org_id', String(r.orgId || ''));
        db.setSetting('server_public_key', String(r.serverPublicKey));
        db.setSetting('name', String(r.name || reqName).slice(0, 80));
        db.setSetting('paired_at', new Date().toISOString());
      });
      L.info('paired', { agentId: r.agentId, server: serverUrl });
      print(`  Paired as "${r.name || reqName}". Start the agent with: reelcreator run`);
      return { agentId: r.agentId, name: r.name || reqName, orgId: r.orgId };
    }
    throw new Error(`Unexpected pairing status ${String(r.status).slice(0, 20)}`);
  }
  throw new Error('The pairing code expired. Run reelcreator pair again.');
}

function openInBrowser(url) {
  const c = spawn('/usr/bin/open', [url], { stdio: 'ignore', detached: true });
  c.on('error', () => {});
  c.unref();
}

/** Self-revoke on the server (errors ignored), then forget the keys and the pairing. */
export async function unpair(deps) {
  const { db } = deps;
  const ks = openKeystore(deps.env || process.env);
  const s = db.settings();
  let serverOk = false;
  const seed = await ks.get(ACCOUNTS.identity);
  const token = await ks.get(ACCOUNTS.token);
  if (s.agent_id && s.server_url && seed && token && !s.revoked_at) {
    try {
      const api = new Api({ serverUrl: s.server_url, agentId: s.agent_id, token, priv: identityFromSeed(seed).priv,
        serverPublicKey: s.server_public_key, fetchImpl: deps.fetchImpl, seen: () => true });
      await api.request('POST', '/unpair', {}, { timeoutMs: 10_000 });
      serverOk = true;
    } catch (e) {
      L.warn('unpair on server failed', { error: e.message });
    }
  }
  await ks.del(ACCOUNTS.token);
  await ks.del(ACCOUNTS.identity);
  db.tx(() => {
    for (const k of ['server_url', 'agent_id', 'org_id', 'server_public_key', 'name', 'paired_at', 'last_hello_hash', 'last_poll_at', 'revoked_at', 'unknown_at']) db.deleteSetting(k);
  });
  L.info('unpaired', { serverOk });
  return { serverOk };
}
