// Long-poll loop (contract §5.3): exactly one POST /poll in flight; it is also the heartbeat.
// Network errors back off 1, 2, 4 … 30 s plus jitter. A server that does not know this Mac is asked slowly (unknownMs).
import { RevokedError, UnknownAgentError } from './http.mjs';
import * as L from './log.mjs';

export function backoffMs(failures, t) {
  const base = Math.min(t.backoffMaxMs, t.backoffBaseMs * 2 ** Math.max(0, failures - 1));
  return Math.round(base * (0.75 + Math.random() * 0.5));
}

/** Until the next try when the server does not know this Mac. */
export function unknownMs(t) { return Math.round((t.unknownRetryMs ?? 120_000) * (0.9 + Math.random() * 0.2)); }

/** agent: {api, runner, db, t, stopped, stopSignal, handleCommand(cmd), onRevoked()} */
export async function pollLoop(agent) {
  let failures = 0;
  while (!agent.stopped) {
    const body = { free: agent.runner.free(), running: agent.runner.running() };
    try {
      agent.lastPollStartedAt = Date.now();
      const r = await agent.api.request('POST', '/poll', body, { kind: 'poll', timeoutMs: agent.t.pollTimeoutMs, signal: agent.stopSignal });
      if (failures) L.info('poll recovered', { after: failures });
      failures = 0;
      agent.db.setSetting('last_poll_at', String(Date.now()));
      agent.noteServerVersion?.(r.data && r.data.server);
      const cmds = Array.isArray(r.data.commands) ? r.data.commands : [];
      for (const cmd of cmds) {
        try { agent.handleCommand(cmd); } catch (e) { L.error('command failed', { type: cmd && cmd.type, error: e.message }); }
      }
    } catch (e) {
      if (agent.stopped) break;
      if (e instanceof RevokedError) { agent.onRevoked(); break; }
      failures++;
      const wait = e instanceof UnknownAgentError ? unknownMs(agent.t) : backoffMs(failures, agent.t);
      if (failures === 1 || failures % 10 === 0) L.warn('poll failed', { failures, status: e.status, type: e.type, error: e.message, retryInMs: wait });
      await agent.sleep(wait);
    }
  }
}
