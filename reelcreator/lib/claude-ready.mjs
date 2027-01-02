// `reelcreator claude-ready`: the last step of the setup. The user sits at this Mac, so the usual sign-in of Claude Code
// opens the browser and comes back by itself (a local callback): no code to copy. Then one very small request shows that
// Claude really answers. A sign-in on the phone at the same time (login.mjs) ends the wait too.
import fs from 'node:fs';
import { runProcess, wrapperEnv, isExecutable } from './env.mjs';
import { authStatus, classify, NO_WEB } from './claude.mjs';
import { LoginSession } from './login.mjs';
import { mask } from './mask.mjs';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const WHY = {
  auth: 'Claude did not accept the sign-in. Sign in again.',
  rate_limit: 'Your Claude account is at its limit now. Try again later.',
  internal: 'Claude did not answer. Check your internet connection, then try again.',
};

/** One real request with the smallest model. Returns '' or the reason. */
export async function askOnce(P, timeoutMs = 90_000) {
  let r;
  try {
    r = await runProcess(P.cvrClaude, ['--here', '-p', '--model', 'haiku', '--no-session-persistence', '--strict-mcp-config', '--output-format', 'json',
      '--tools', '', '--setting-sources', '', ...NO_WEB], { env: wrapperEnv({ BROWSER: 'true' }), input: 'Reply with the word OK.', timeoutMs });
  } catch (e) { return WHY.internal; }
  let d = null;
  try { d = JSON.parse(r.stdout.trim()); } catch { /* the text below says why */ }
  if (r.code === 0 && d && d.is_error === false && String(d.result || '').trim()) return '';
  return WHY[classify(mask(`${d?.result || ''} ${r.stderr || ''}`))];
}

/** t: tunables(). Prints lines in the form of setup.sh (✓ · ✗), which the Mac app reads. Returns the exit code. */
export async function claudeReady(P, t, { print = console.log, browser = process.env.RC_LOGIN_BROWSER || '/usr/bin/open', waitMs = 600_000, pollMs = 3000 } = {}) {
  const fail = (m) => { print(`  ✗ ${m}`); return 1; };
  if (!isExecutable(P.cvrClaude)) return fail('Claude is not on this Mac. Download the render tools first.');
  if (!(await authStatus(P)).loggedIn) {
    const s = new LoginSession(P, t, { browser });
    const stop = () => { s.cancel().finally(() => process.exit(130)); };
    process.once('SIGTERM', stop); process.once('SIGINT', stop);
    try {
      await s.start();
      print('  · waiting for your Claude sign-in');
      const end = Date.now() + waitMs;
      let ok = false;
      while (!ok && Date.now() < end) {
        const over = s.closed;           // read before the look: the sign-in can finish between the two
        ok = (await authStatus(P)).loggedIn;
        if (ok || over) break;
        await sleep(pollMs);
      }
      if (!ok) return fail(s.closed ? 'The Claude sign-in did not finish. Try again.' : 'The Claude sign-in took too long. Try again.');
    } catch (e) { return fail(mask(e.message)); } finally {
      process.off('SIGTERM', stop); process.off('SIGINT', stop);
      await s.cancel();
    }
  }
  try { fs.writeFileSync(P.claudeMark, new Date().toISOString(), { mode: 0o600 }); } catch { /* the agent looks each 5 minutes too */ }
  print('  ✓ signed in to Claude');
  print('  · asking Claude one time');
  const why = await askOnce(P);
  if (why) return fail(why);
  print('  ✓ Claude answers');
  return 0;
}
