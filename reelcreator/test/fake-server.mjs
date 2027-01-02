// A fake SaaS API implementing the agent endpoints of docs/BUILD-CONTRACT.md §5 (pairing, signed requests,
// envelopes, long-poll, job lifecycle, presigned uploads incl. multipart) plus a fake S3 under /s3/.
import http from 'node:http';
import crypto from 'node:crypto';
import { buildEnvelope, newIdentity, verifyBytes, requestString, pairString, sha256hex } from '../lib/sign.mjs';

const P = '/api/agent/v1';

export async function startFakeServer(opts = {}) {
  const server = { ...newIdentity() };
  const st = {
    agents: new Map(),         // id -> {publicKey, tokenHash, revoked, hello, lastPoll}
    pairings: new Map(),       // deviceCode -> {publicKey, status, name}
    requests: [],              // {method, path, headers, body}
    nonces: new Set(),
    commands: new Map(),       // agentId -> [cmd]
    waiters: new Map(),        // agentId -> resolve
    jobs: new Map(),           // id -> {agentId, type, status, progress[], steps[], result, fail, uploads}
    files: new Map(),          // fileId -> {key, name, size, sha256, method, parts, status}
    s3: new Map(),             // key -> Buffer (single) | Map(n -> Buffer)
    s3Puts: [],
    failRules: [],             // {match(req) -> bool, status, body, times}
    helloCancel: [],
    serverVersion: opts.serverVersion ?? null,   // sent as data.server in /hello and /poll replies (null: an old server)
    autoApprove: opts.autoApprove ?? true,
    pollHoldMs: opts.pollHoldMs ?? 300,
    partSize: opts.partSize ?? 10 * 1024 * 1024,
    singleMax: opts.singleMax ?? 5 * 1024 * 1024,
    stepHandler: opts.stepHandler || (() => ({ done: true })),
    envelopeHook: null,        // (env fields) -> modified fields (tests of reject cases)
  };
  let base = '';

  const json = (res, status, obj, headers = {}) => {
    const b = JSON.stringify(obj);
    res.writeHead(status, { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(b), ...headers });
    res.end(b);
  };
  const err = (res, status, type, message = type) => json(res, status, { error: { type, message } });
  const envelope = (agentId, kind, data) => {
    let f = { aud: agentId, kind, data };
    if (st.envelopeHook) f = st.envelopeHook(f) || f;
    return buildEnvelope(server.priv, f);
  };

  function authAgent(req, raw) {
    const h = req.headers;
    const m = /^Bearer (rc_at_\S+)$/.exec(h.authorization || '');
    const a = st.agents.get(h['x-rc-agent']);
    if (m && !a && !st.oldServer) return [401, 'agent_unknown'];
    if (!m || !a || sha256hex(m[1]) !== a.tokenHash) return [401, 'agent_auth'];
    if (a.revoked) return [403, 'revoked'];
    const ts = +h['x-rc-ts'];
    if (!Number.isFinite(ts) || Math.abs(Date.now() / 1000 - ts) > 60) return [401, 'agent_auth'];
    const nonce = h['x-rc-nonce'] || '';
    if (!/^[0-9a-f]{32}$/.test(nonce) || st.nonces.has(nonce)) return [401, 'agent_auth'];
    const msg = requestString(req.method, req.url, h['x-rc-ts'], nonce, raw);
    if (!verifyBytes(a.publicKey, Buffer.from(msg), h['x-rc-sig'] || '')) return [401, 'agent_auth'];
    st.nonces.add(nonce);
    return [0, a];
  }

  function pushCommand(agentId, cmd) {
    if (!st.commands.has(agentId)) st.commands.set(agentId, []);
    st.commands.get(agentId).push(cmd);
    const w = st.waiters.get(agentId);
    if (w) { st.waiters.delete(agentId); w(); }
  }

  async function handle(req, res, raw) {
    const url = new URL(req.url, 'http://x');
    const p = url.pathname;
    const rule = st.failRules.find((r) => r.times > 0 && r.match(req, p));
    if (rule) { rule.times--; return json(res, rule.status, rule.body || { error: { type: 'internal', message: 'injected' } }); }

    if (req.method === 'PUT' && p.startsWith('/s3/')) {
      const key = p.slice(4);
      const n = url.searchParams.get('part');
      st.s3Puts.push({ key, part: n ? +n : null, size: raw.length, contentType: req.headers['content-type'] || null });
      const etag = `"${crypto.createHash('md5').update(raw).digest('hex')}"`;
      if (n) {
        if (!(st.s3.get(key) instanceof Map)) st.s3.set(key, new Map());
        st.s3.get(key).set(+n, raw);
      } else st.s3.set(key, raw);
      res.writeHead(200, { ETag: etag, 'Content-Length': 0 });
      return res.end();
    }
    if (req.method === 'GET' && p.startsWith('/dl/')) {
      const b = st.s3.get(p.slice(4));
      if (!b) return err(res, 404, 'not_found');
      res.writeHead(200, { 'Content-Length': b.length }); return res.end(b);
    }
    if (req.method === 'GET' && p === '/api/auth/setup') return json(res, 200, { needsSetup: false });
    if (req.method === 'POST' && p === '/v1/speech-to-text') {   // fake ElevenLabs STT
      const text = raw.toString('latin1');
      st.stt = (st.stt || []).concat({ key: req.headers['xi-api-key'], model: /name="model_id"\r\n\r\n(\w+)/.exec(text)?.[1], bytes: raw.length });
      if (st.sttRefuse && st.sttRefuse.includes(st.stt.at(-1).model)) return json(res, 422, { detail: { message: 'model not available' } });
      if (st.sttStatus) return json(res, st.sttStatus, { detail: 'no' });
      return json(res, 200, st.sttAnswer || { text: 'hello world', language_code: 'en' });
    }
    if (!p.startsWith(P)) return err(res, 404, 'not_found');
    const sub = p.slice(P.length);
    let body = {};
    if (raw.length) { try { body = JSON.parse(raw.toString('utf8')); } catch { return err(res, 400, 'invalid_request'); } }

    if (sub === '/pair/start') {
      const deviceCode = crypto.randomBytes(32).toString('base64url');
      const userCode = 'WDJB-MJHT';
      if (body.linkCode && st.linkCodes) {   // a server with links: the code works one time
        if (!st.linkCodes.delete(body.linkCode)) return json(res, 404, { error: { type: 'not_found', message: 'This link does not work now.' }, reason: 'mac_link' });
        st.pairings.set(deviceCode, { publicKey: body.publicKey, name: body.name, hostname: body.hostname, status: 'approved' });
        return json(res, 200, { deviceCode, linked: true, interval: 1, expiresIn: 600 });
      }
      st.pairings.set(deviceCode, { publicKey: body.publicKey, name: body.name, hostname: body.hostname, status: st.autoApprove ? 'approved' : 'pending' });
      return json(res, 200, { deviceCode, userCode, verifyUrl: `${base}/#/agents/pair?code=${userCode}`, interval: 1, expiresIn: 600 });
    }
    if (sub === '/pair/poll') {
      const pr = st.pairings.get(body.deviceCode);
      if (!pr) return json(res, 200, { status: 'expired' });
      if (!verifyBytes(pr.publicKey, Buffer.from(pairString(body.deviceCode)), body.sig || '')) return err(res, 401, 'agent_auth');
      if (pr.status !== 'approved') return json(res, 200, { status: pr.status });
      if (pr.consumed) return json(res, 200, { status: 'expired' });
      pr.consumed = true;
      const agentId = crypto.randomUUID();
      const token = 'rc_at_' + crypto.randomBytes(32).toString('base64url');
      st.agents.set(agentId, { id: agentId, publicKey: pr.publicKey, tokenHash: sha256hex(token), revoked: false, name: pr.name });
      return json(res, 200, { status: 'approved', agentId, agentToken: token, serverPublicKey: server.publicKey, orgId: crypto.randomUUID(), name: pr.name });
    }

    const [code, agent] = authAgent(req, raw);
    if (code) return err(res, code, agent);
    st.requests.push({ method: req.method, path: p, headers: req.headers, body: raw.toString('utf8'), agentId: agent.id, at: Date.now() });

    if (sub === '/hello') {
      agent.hello = body;
      agent.helloCount = (agent.helloCount || 0) + 1;
      const cancel = st.helloCancel; st.helloCancel = [];
      return json(res, 200, envelope(agent.id, 'poll', { cancel, ...(st.serverVersion ? { server: st.serverVersion } : {}) }));
    }
    if (sub === '/known' && !st.oldServer) return json(res, 200, { ok: true });
    if (sub === '/unpair') { agent.revoked = true; return json(res, 200, { ok: true }); }
    if (sub === '/poll') {
      agent.lastPoll = body;
      const q = st.commands.get(agent.id) || [];
      if (!q.length) {
        await new Promise((resolve) => {
          const t = setTimeout(() => { st.waiters.delete(agent.id); resolve(); }, st.pollHoldMs);
          st.waiters.set(agent.id, () => { clearTimeout(t); resolve(); });
          req.on('close', () => { clearTimeout(t); if (st.waiters.get(agent.id)) st.waiters.delete(agent.id); resolve(); });
        });
      }
      if (agent.revoked) return err(res, 403, 'revoked');
      const cmds = (st.commands.get(agent.id) || []).splice(0);
      for (const c of cmds) if (c.type === 'job.lease') {
        const j = st.jobs.get(c.job.id);
        if (j) j.deliveredAt = Date.now();
      }
      return json(res, 200, envelope(agent.id, 'poll', { commands: cmds, ...(st.serverVersion ? { server: st.serverVersion } : {}) }));
    }
    const lm = /^\/jobs\/([^/]+)\/log$/.exec(sub);
    if (lm) {   // live log: accepted while the job is (or was last) this agent's, never 409
      const j = st.jobs.get(lm[1]);
      if (!j || j.agentId !== agent.id) return json(res, 200, { ok: true, stored: 0, ignored: true });
      j.logs = j.logs || [];
      let stored = 0;
      for (const l of body.lines || []) {
        if (j.logs.some((x) => x.attempt === body.attempt && x.n === l.n)) continue;
        j.logs.push({ ...l, attempt: body.attempt }); stored++;
      }
      return json(res, 200, { ok: true, stored });
    }
    const m = /^\/jobs\/([^/]+)\/(start|progress|step|uploads|complete|fail)(?:\/([^/]+)\/complete)?$/.exec(sub);
    if (m) {
      const [, id, action, fileId] = m;
      const j = st.jobs.get(id);
      if (!j || j.agentId !== agent.id || j.lost || ['succeeded', 'failed', 'canceled'].includes(j.status)) return err(res, 409, 'lease_lost');
      if (action === 'start') { j.status = 'running'; return json(res, 200, { ok: true }); }
      if (action === 'progress') { j.progress.push(body); return json(res, 200, { ok: true }); }
      if (action === 'step') {
        j.steps.push(body);
        const reply = await st.stepHandler(j, body.step, body.data, body);
        if (reply && reply.done) { j.status = 'succeeded'; j.result = body.data; }
        return json(res, 200, envelope(agent.id, 'step', reply || { wait: true }));
      }
      if (action === 'uploads' && !fileId) {
        const out = [];
        for (const f of body.files || []) {
          const fid = crypto.randomUUID();
          const key = `org/x/jobs/${id}/${f.name}`;
          const rec = { key, name: f.name, kind: f.kind, size: f.size, sha256: f.sha256, contentType: f.contentType, status: 'pending', jobId: id };
          st.files.set(fid, rec);
          if (f.size <= st.singleMax) {
            rec.method = 'put';
            out.push({ fileId: fid, name: f.name, method: 'put', url: `${base}/s3/${key}?X-Amz-Signature=abc`, headers: { 'Content-Type': f.contentType } });
          } else {
            rec.method = 'multipart';
            const n = Math.ceil(f.size / st.partSize);
            out.push({ fileId: fid, name: f.name, method: 'multipart', partSize: st.partSize,
              parts: Array.from({ length: n }, (_, i) => ({ n: i + 1, url: `${base}/s3/${key}?part=${i + 1}&X-Amz-Signature=abc` })) });
          }
        }
        j.uploadsRequested = (j.uploadsRequested || 0) + 1;
        return json(res, 200, envelope(agent.id, 'uploads', { files: out }));
      }
      if (action === 'uploads' && fileId) {
        const rec = st.files.get(fileId);
        if (!rec) return err(res, 404, 'not_found');
        let data = st.s3.get(rec.key);
        if (rec.method === 'multipart') {
          const parts = data instanceof Map ? data : new Map();
          const list = body.parts || [];
          for (const pt of list) {
            const b = parts.get(pt.n);
            if (!b || `"${crypto.createHash('md5').update(b).digest('hex')}"` !== pt.etag) return err(res, 400, 'invalid_request', `bad part ${pt.n}`);
          }
          data = Buffer.concat(list.map((pt) => parts.get(pt.n)));
          st.s3.set(rec.key, data);
        }
        if (!Buffer.isBuffer(data) || data.length !== rec.size || sha256hex(data) !== rec.sha256) return err(res, 400, 'invalid_request', 'size or hash mismatch');
        rec.status = 'ready';
        return json(res, 200, { ok: true });
      }
      if (action === 'complete') { j.status = 'succeeded'; j.result = body.result; return json(res, 200, { ok: true }); }
      if (action === 'fail') { j.status = body.type === 'canceled' ? 'canceled' : 'failed'; j.fail = body; return json(res, 200, { ok: true }); }
    }
    return err(res, 404, 'not_found');
  }

  const httpServer = http.createServer((req, res) => {
    const chunks = [];
    req.on('data', (c) => chunks.push(c));
    req.on('end', () => {
      handle(req, res, Buffer.concat(chunks)).catch((e) => { if (!res.headersSent) err(res, 500, 'internal', e.message); });
    });
  });
  await new Promise((r) => httpServer.listen(0, '127.0.0.1', r));
  base = `http://127.0.0.1:${httpServer.address().port}`;

  const api = {
    url: base, st, server,
    agentIds: () => [...st.agents.keys()],
    /** Lease a job to an agent (pushed into its poll). */
    lease(agentId, { id = crypto.randomUUID(), type, data = {}, secrets = {}, attempt = 1 }) {
      st.jobs.set(id, { id, agentId, type, status: 'leased', progress: [], steps: [], result: null, fail: null });
      pushCommand(agentId, { type: 'job.lease', job: { id, type, attempt, leaseUntil: new Date(Date.now() + 30_000).toISOString(), data, secrets } });
      return id;
    },
    push: pushCommand,
    job: (id) => st.jobs.get(id),
    revoke(agentId) { st.agents.get(agentId).revoked = true; const w = st.waiters.get(agentId); if (w) { st.waiters.delete(agentId); w(); } },
    failNext(match, status, body, times = 1) { st.failRules.push({ match, status, body, times }); },
    async waitFor(pred, ms = 10_000, what = 'condition') {
      const end = Date.now() + ms;
      for (;;) {
        const v = pred();
        if (v) return v;
        if (Date.now() > end) throw new Error(`timed out waiting for ${what}`);
        await new Promise((r) => setTimeout(r, 25));
      }
    },
    allRequestText: () => st.requests.map((r) => `${r.path} ${JSON.stringify(r.headers)} ${r.body}`).join('\n'),
    close: () => new Promise((r) => { httpServer.closeAllConnections?.(); httpServer.close(() => r()); }),
  };
  return api;
}
