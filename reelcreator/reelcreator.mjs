#!/usr/bin/env node
// reelcreator: the Create Viral Reels Mac agent (docs/BUILD-CONTRACT.md §5-§8).
//   reelcreator pair --server <url> [--name "Studio Mac"] [--no-open]
//   reelcreator run
//   reelcreator status [--json]
//   reelcreator doctor [--json]
//   reelcreator unpair
//   reelcreator logs [-f]
//   reelcreator claude-ready
//   reelcreator known

// node:sqlite prints an ExperimentalWarning on Node 22; the LaunchAgent passes --disable-warning too.
const emit = process.emitWarning;
process.emitWarning = function (w, ...rest) {
  const type = typeof rest[0] === 'string' ? rest[0] : rest[0] && rest[0].type;
  if (type === 'ExperimentalWarning' || (w && w.name === 'ExperimentalWarning')) return;
  return emit.call(process, w, ...rest);
};

const HELP = `reelcreator — Create Viral Reels Mac agent

  reelcreator pair --server <url> [--name "Studio Mac"] [--no-open]   pair this Mac (approve the code in the web app)
  reelcreator run                                                     run the agent (the LaunchAgent does this)
  reelcreator status [--json]                                         pairing, last poll, jobs, outbox
  reelcreator doctor [--json]                                         check the local toolchain and the server
  reelcreator unpair                                                  remove this Mac from the server and forget the keys
  reelcreator logs [-f]                                               show (or follow) the agent log
  reelcreator claude-ready                                            sign in to Claude on this Mac when necessary, then ask Claude one time
  reelcreator known                                                   does the server know this Mac: known, unknown or unclear
`;

function parseArgs(argv) {
  const o = { _: [] };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '-f') o.f = true;
    else if (a.startsWith('--')) {
      const eq = a.indexOf('=');
      if (eq > 0) { o[a.slice(2, eq)] = a.slice(eq + 1); continue; }
      const k = a.slice(2); const nx = argv[i + 1];
      if (nx === undefined || nx.startsWith('-')) o[k] = true; else { o[k] = nx; i++; }
    } else o._.push(a);
  }
  return o;
}

async function main() {
  const { nodeOk, paths, tunables } = await import('./lib/config.mjs');
  if (!nodeOk()) { console.error(`reelcreator needs Node ≥ 22.13 (this is ${process.versions.node}).`); return 1; }
  const o = parseArgs(process.argv.slice(2));
  const cmd = o._[0];
  const P = paths();
  const L = await import('./lib/log.mjs');
  L.initLog(P.logFile, { stderr: cmd === 'run' && (process.stderr.isTTY || process.env.RC_LOG_STDERR === '1') });
  const { Store } = await import('./lib/db.mjs');

  switch (cmd) {
    case 'pair': {
      if (!o.server || o.server === true) { console.error('usage: reelcreator pair --server <url> [--name "Studio Mac"]'); return 2; }
      const { pair, LinkError } = await import('./lib/pair.mjs');
      // The code comes on stdin: a command line is visible to other users of this Mac.
      const linkCode = o['link-stdin'] ? (await import('node:fs')).readFileSync(0, 'utf8').trim() : '';
      const db = new Store(P.dbFile);
      try {
        await pair({ server: o.server, name: typeof o.name === 'string' ? o.name : undefined, force: !!o.force, linkCode },
          { db, openUrl: o['no-open'] || process.env.RC_NO_OPEN === '1' ? false : undefined });
        return 0;
      } catch (e) { console.error(`  ✗ ${e.message}`); return e instanceof LinkError ? 3 : 1; } finally { db.close(); }
    }
    case 'known': {
      // For setup.sh: one word, known | unknown | unclear (lib/pair.mjs serverKnows). It changes nothing.
      const { serverKnows } = await import('./lib/pair.mjs');
      const db = new Store(P.dbFile);
      try { console.log(await serverKnows({ db })); return 0; } finally { db.close(); }
    }
    case 'claude-ready': return (await import('./lib/claude-ready.mjs')).claudeReady(P, tunables());
    case 'run': {
      const { Agent, NotPairedError } = await import('./lib/agent.mjs');
      const agent = new Agent();
      for (const sig of ['SIGTERM', 'SIGINT', 'SIGHUP']) process.on(sig, () => agent.stop(sig));
      try {
        return await agent.run();
      } catch (e) {
        if (e instanceof NotPairedError) {
          L.warn('not paired', { message: e.message });
          console.error(e.message);
          return 0;   // the LaunchAgent restarts only on failure; an unpaired agent should stay down
        }
        L.error('agent crashed', { error: e.message });
        console.error(e.stack || e.message);
        return 1;
      }
    }
    case 'status': {
      const { status } = await import('./lib/status.mjs');
      const db = new Store(P.dbFile);
      try {
        const s = status(db, P, tunables());
        if (o.json) console.log(JSON.stringify(s, null, 2));
        else console.log(formatStatus(s));
        return 0;
      } finally { db.close(); }
    }
    case 'doctor': {
      const { doctor } = await import('./lib/status.mjs');
      const db = new Store(P.dbFile);
      try {
        const r = await doctor(db, P);
        if (o.json) console.log(JSON.stringify(r, null, 2));
        else for (const c of r.checks) console.log(`  ${c.ok ? '✓' : c.warn ? '!' : '✗'} ${c.name}${c.detail ? ': ' + c.detail : ''}`);
        return r.ok ? 0 : 1;
      } finally { db.close(); }
    }
    case 'unpair': {
      const { unpair } = await import('./lib/pair.mjs');
      const db = new Store(P.dbFile);
      try {
        const r = await unpair({ db });
        console.log(r.serverOk ? '  ✓ Removed from the server and forgotten on this Mac.' : '  ✓ Forgotten on this Mac (the server could not be told; revoke it in the web app if it is still listed).');
        return 0;
      } finally { db.close(); }
    }
    case 'logs': {
      const fs = await import('node:fs');
      if (!fs.existsSync(P.logFile)) { console.log('(no log yet)'); return 0; }
      const { spawn } = await import('node:child_process');
      const c = spawn('/usr/bin/tail', o.f ? ['-n', '200', '-F', P.logFile] : ['-n', '200', P.logFile], { stdio: 'inherit' });
      return await new Promise((r) => c.on('close', (code) => r(code ?? 0)));
    }
    case undefined: case 'help': case '--help': case '-h':
      process.stdout.write(HELP);
      return 0;
    default:
      console.error(`unknown command ${cmd}\n\n${HELP}`);
      return 2;
  }
}

function formatStatus(s) {
  const lines = [];
  lines.push(`  paired:      ${s.paired ? `yes, as "${s.name}" (${s.agentId})` : 'no'}`);
  if (s.paired) lines.push(`  server:      ${s.serverUrl}`);
  if (s.unknown) lines.push('  unknown:     yes (the server does not know this Mac; connect it again)');
  if (s.revoked) lines.push('  revoked:     yes (removed in the web app; pair again)');
  lines.push(`  last poll:   ${s.lastPollAt ? `${s.lastPollAt} (${s.lastPollAgoSec}s ago${s.online ? ', online' : ''})` : 'never'}`);
  lines.push(`  jobs:        ${Object.entries(s.jobs).map(([k, v]) => `${k} ${v}`).join(', ') || 'none'}`);
  for (const j of s.activeJobs) lines.push(`    ${j.id} ${j.type} ${j.status} ${j.stage || ''} ${j.pct ?? ''}%`);
  lines.push(`  outbox:      ${s.outboxPending} pending`);
  lines.push(`  log:         ${s.logFile}`);
  return lines.join('\n');
}

main().then((code) => { process.exitCode = code; setTimeout(() => process.exit(code), 100).unref(); },
  (e) => { console.error(e.stack || e.message); process.exit(1); });
