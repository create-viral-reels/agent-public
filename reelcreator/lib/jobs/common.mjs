// Shared handler pieces: the Claude round-trip loop (run spec → step claude_result → done | new spec | fail).
import { runClaude, JobError, addUsage } from '../claude.mjs';

export const DONE = Symbol('done');

export class ServerFail extends JobError {
  constructor(f) { super((f && f.type) || 'internal', (f && f.message) || 'The server failed the job.', { retryable: false }); this.fromServer = true; }
}

/** Send a step and turn the reply into DONE, a spec, or an error. `{wait:true}` re-sends the step after 2 s. */
export async function stepUntil(ctx, step, data, { maxWaits = 30 } = {}) {
  for (let i = 0; ; i++) {
    const reply = (await ctx.step(step, data)) || {};
    if (reply.done) return DONE;
    if (reply.fail) throw new ServerFail(reply.fail);
    if (reply.claude) return reply.claude;
    if (reply.wait && i < maxWaits) { await ctx.sleep(2000); continue; }
    throw new JobError('internal', `Unexpected reply to step ${step}.`);
  }
}

/**
 * Run Claude specs until the server says done. `defaults.preset` fills a spec without one.
 * opts: {onRetry(round) to report a "tidying" stage, onProgress for research, noWeb: never run the web preset
 * `research` (a spec naming it runs tool-less as `repair`)}
 */
export async function claudeLoop(ctx, spec, { preset, onRetry, onProgress, noWeb = false } = {}) {
  let cur = spec;
  for (let round = 0; round < 4; round++) {
    if (round > 0 && onRetry) onRetry(round, cur);
    const log = typeof ctx.log === 'function' ? ctx.log : null;
    if (log && round > 0) log('info', `The server asked Claude for another pass (${(cur && cur.preset) || preset})`);
    let r;
    try {
      const run = { preset, ...cur };
      if (noWeb && run.preset === 'research') run.preset = 'repair';
      r = await runClaude(run, {
        P: ctx.P, jobDir: ctx.dir, signal: ctx.signal, onSpawn: ctx.onSpawn,
        onProgress, authCheck: ctx.authCheck, onLog: log,
      });
    } catch (e) {
      if (e && e.usage) { ctx.claudeUsage = addUsage(ctx.claudeUsage, e.usage); e.usage = ctx.claudeUsage; }
      throw e;
    }
    // usage = every Claude call of this attempt so far (repair / nudge rounds included); the server keeps the
    // latest value per attempt, so a re-sent step never counts twice
    ctx.claudeUsage = addUsage(ctx.claudeUsage, r.usage);
    const data = { text: r.text, model: r.model };
    if (ctx.claudeUsage) data.usage = ctx.claudeUsage;
    if (r.trace) data.trace = r.trace;
    const next = await stepUntil(ctx, 'claude_result', data);
    if (next === DONE) return DONE;
    cur = next;   // a follow-up (research repair, inspire nudge) normally names its own preset
  }
  throw new JobError('internal', 'Claude needed too many rounds.');
}

/** The longest reel (3 min). The API validates lenSec 15..180; the agent accepts 10..MAX_LEN_SEC. */
export const MAX_LEN_SEC = 180;
/** A render step timeout that grows with the reel: `baseMs` for a reel up to 60 s, then in proportion
 *  (a 3-minute reel gets 3x). `baseMs` is the configured timeout (RC_RENDER_TIMEOUT_MS) or a step's own. */
export function lenTimeoutMs(baseMs, lenSec) {
  const n = Number.isFinite(+lenSec) && +lenSec > 0 ? +lenSec : 30;
  return Math.round(baseMs * Math.max(1, n / 60));
}
