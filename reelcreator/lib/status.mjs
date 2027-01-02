// `reelcreator status` and `doctor`.
import fs from 'node:fs';
import { nodeOk } from './config.mjs';
import { isExecutable } from './env.mjs';
import { openKeystore, ACCOUNTS } from './keystore.mjs';
import { wrapperPassesBrowser } from './login.mjs';
import { authStatus } from './claude.mjs';
import { engineInfo, ffmpegVersion, diskFreeGb } from './caps.mjs';

export function status(db, P) {
  const s = db.settings();
  const last = s.last_poll_at ? +s.last_poll_at : null;
  const ago = last ? Math.round((Date.now() - last) / 1000) : null;
  return {
    paired: !!s.agent_id, agentId: s.agent_id || null, name: s.name || null, serverUrl: s.server_url || null,
    pairedAt: s.paired_at || null, revoked: !!s.revoked_at, unknown: !!s.unknown_at,
    lastPollAt: last ? new Date(last).toISOString() : null, lastPollAgoSec: ago, online: ago != null && ago < 40,
    jobs: db.jobCounts(),
    activeJobs: db.activeJobs().map((j) => ({ id: j.id, type: j.type, status: j.status, stage: j.stage, pct: j.pct })),
    outboxPending: db.pendingOutbox().length,
    db: P.dbFile, logFile: P.logFile,
  };
}

export async function doctor(db, P, { fetchImpl = fetch } = {}) {
  const checks = [];
  const add = (name, ok, detail = '', warn = false) => checks.push({ name, ok: !!ok, warn: !ok && warn, detail });
  add('node ≥ 22.13', nodeOk(), process.versions.node);
  add('runtime root', fs.existsSync(P.root), P.root);
  add('cvr-claude wrapper', isExecutable(P.cvrClaude), P.cvrClaude);
  add('cvr-claude passes BROWSER through', wrapperPassesBrowser(P),
    wrapperPassesBrowser(P) ? '' : 'setup.sh not updated yet; sign-in runs the CLI directly with BROWSER=true and no-op open shims', true);
  add('/usr/bin/script (Claude sign-in)', isExecutable('/usr/bin/script'));
  const ff = await ffmpegVersion(P);
  add('ffmpeg + ffprobe', !!ff, ff || 'missing (inspire jobs need them)', true);
  const eng = engineInfo(P);
  add('reel engine', eng.installed, eng.installed ? `v${eng.version}, ${eng.styles.length} styles` : 'missing (render jobs need it)', true);
  const disk = diskFreeGb(fs.existsSync(P.root) ? P.root : '/');
  add('free disk ≥ 5 GB', disk != null && disk >= 5, `${disk} GB`, true);
  const st = await authStatus(P);
  add('Claude signed in (isolated CLI)', st.loggedIn, st.loggedIn ? `${st.email || ''} ${st.subscriptionType || ''}`.trim() : 'sign in from the web app (Connections)', true);
  try {
    fs.mkdirSync(P.stateDir, { recursive: true, mode: 0o700 });
    fs.accessSync(P.stateDir, fs.constants.W_OK);
    add('state dir writable', true, P.stateDir);
  } catch (e) { add('state dir writable', false, e.message); }
  const s = db.settings();
  const ks = openKeystore();
  const token = await ks.get(ACCOUNTS.token).catch(() => null);
  add('paired', !!(s.agent_id && token) && !s.revoked_at, s.agent_id ? `${s.name || ''} → ${s.server_url}${s.revoked_at ? ' (revoked)' : s.unknown_at ? ' (the server does not know this Mac: connect it again)' : ''}` : 'run reelcreator pair --server <url>');
  if (s.server_url) {
    try {
      const r = await fetchImpl(new URL('/api/auth/setup', s.server_url), { signal: AbortSignal.timeout(8000) });
      add('server reachable', r.status < 500, `HTTP ${r.status}`);
    } catch (e) { add('server reachable', false, e.message); }
  }
  return { ok: checks.every((c) => c.ok || c.warn), checks };
}
