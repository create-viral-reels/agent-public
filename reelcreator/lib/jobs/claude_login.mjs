// claude_login / claude_logout (contract §6).
import { LoginSession } from '../login.mjs';
import { runProcess, wrapperEnv, isExecutable } from '../env.mjs';
import { authStatus, JobError } from '../claude.mjs';
import { remember, forget } from '../mask.mjs';
import * as L from '../log.mjs';

export async function run(ctx) {
  const s = new LoginSession(ctx.P, ctx.t);
  ctx.onAbort(() => s.cancel());
  try {
    ctx.progress('starting', 'Starting the Claude sign-in', 5);
    const url = await s.start({ onSpawn: ctx.onSpawn });
    L.info('sign-in started', { jobId: ctx.id, mode: s.mode });
    // the reply is normally {wait:true}: the URL reached the web; the code comes later through poll
    const reply = (await ctx.step('url', { url })) || {};
    if (reply.fail) throw new JobError(reply.fail.type || 'internal', reply.fail.message || 'Sign-in failed.', { retryable: false });
    if (reply.done) return;
    ctx.progress('waiting_code', 'Waiting for the sign-in code', 20);
    const code = await ctx.waitLoginCode(ctx.t.loginCodeWaitMs);
    remember(code);
    try {
      ctx.progress('verifying', 'Checking the sign-in code', 60);
      const r = await s.submit(code);
      L.info('sign-in finished', { jobId: ctx.id, loggedIn: r.loggedIn });
      ctx.claudeChanged(r.status);
      await ctx.complete({ loggedIn: r.loggedIn, email: r.email, subscriptionType: r.subscriptionType, output: r.output });
    } finally {
      forget(code);
    }
  } finally {
    await s.cancel();
  }
}

export async function logout(ctx) {
  const { P } = ctx;
  if (!isExecutable(P.cvrClaude)) throw new JobError('unavailable', 'The isolated Claude Code CLI is not installed on this Mac.');
  ctx.progress('signing_out', 'Signing out of Claude', 20);
  const r = await runProcess(P.cvrClaude, ['auth', 'logout'], { env: wrapperEnv({ BROWSER: 'true' }), timeoutMs: 30_000, signal: ctx.signal, onSpawn: ctx.onSpawn });
  if (r.aborted) throw new JobError('canceled', 'Canceled.');
  if (r.timedOut) throw new JobError('timeout', 'Sign-out timed out.');
  const st = await authStatus(P);
  ctx.claudeChanged(st);
  if (st.loggedIn) throw new JobError('internal', 'Sign-out did not complete. Try again.');
  await ctx.complete({ loggedIn: false });
}
