// MiniMax runs through the owner's signed-in `mcode` CLI (MiniMax Code, M Plan): `mcode exec`, one prompt, no TUI.
// The job picks it with `ai: {provider: "minimax", model?}`; lib/claude.mjs runClaude() is the one switch that sends a
// spec here. The spec is the same sanitized Claude spec (preset, prompt, system, timeoutSec, frames, styleId).
//
// mcode has no per-command tool allowlist, so the guards are:
//   - tool-less presets (ask, repair, inspire) run in `--mode lightweight`: mcode gives the model no tools at all;
//     inspire frames go in as `--file` attachments instead of a Read tool
//   - research, studio, template run in standard mode with `--permission smart` (the strictest non-interactive policy:
//     `full` bypasses checks and `off` allows every local tool call) and a `--max-steps` cap per preset
//   - cwd and `--cwd` are the job's own work folder; the environment is rebuilt (no agent secrets)
//   - `--timeout` = the spec's timeoutSec, and runProcess kills the whole process group HARD_GRACE_SEC later
//   - the rules the Claude allowlist enforces are written into the appended system prompt
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { runProcess, isExecutable } from './env.mjs';
import { mask } from './mask.mjs';
import { JobError, classify, studioEnvFor, IG_DOMAINS } from './claude.mjs';

export const PROVIDERS = ['claude', 'minimax'];
export const MINIMAX_MODELS = ['MiniMax-M3.1-Flash', 'MiniMax-M3'];
const MODEL_RE = /^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/;
// No model asked for: the Claude alias picks one (opus = the big model, sonnet / haiku = the fast one)
export const MODEL_FOR_ALIAS = { opus: 'MiniMax-M3', sonnet: 'MiniMax-M3.1-Flash', haiku: 'MiniMax-M3.1-Flash' };
export const NOT_INSTALLED = 'MiniMax (mcode) is not installed on this Mac';
export const HARD_GRACE_SEC = 60;
const LIGHT = ['ask', 'repair', 'inspire'];
export const MAX_STEPS = { ask: 1, repair: 1, inspire: 1, research: 60, studio: 400, template: 400, studio_edit: 300, studio_face: 300, hf_edit: 120 };
const MAX_FILES = 9;   // mcode: max_attachments_count of the MiniMax models
const COMMON_PATHS = ['.minimax-code/bin/mcode', '.local/bin/mcode', '.npm-global/bin/mcode'];
const SYSTEM_PATHS = ['/opt/homebrew/bin/mcode', '/usr/local/bin/mcode'];

/** The job's `ai` field → {provider, model|null}. Missing = Claude. Throws JobError invalid_request on a bad value. */
export function aiChoice(ai) {
  if (ai == null || ai === '') return { provider: 'claude', model: null };
  if (typeof ai !== 'object' || Array.isArray(ai)) throw new JobError('invalid_request', 'ai must be an object', { retryable: false });
  const provider = ai.provider == null || ai.provider === '' ? 'claude' : ai.provider;
  if (!PROVIDERS.includes(provider)) throw new JobError('invalid_request', `unknown AI provider ${String(provider).slice(0, 20)}`, { retryable: false });
  let model = null;
  if (ai.model != null && ai.model !== '') {
    model = typeof ai.model === 'string' ? ai.model.replace(/^minimax\//, '') : '';
    if (!MODEL_RE.test(model)) throw new JobError('invalid_request', 'ai.model is not a valid model name', { retryable: false });
  }
  return { provider, model };
}

/** The MiniMax model one spec runs with. */
export function minimaxModel(spec, choice) {
  return (choice && choice.provider === 'minimax' && choice.model) || MODEL_FOR_ALIAS[spec.model] || MINIMAX_MODELS[0];
}

/** Path of the `mcode` CLI, or null. RC_MCODE_BIN (set) wins; then PATH; then the usual install folders. */
export function findMcode(env = process.env) {
  if (env.RC_MCODE_BIN != null && env.RC_MCODE_BIN !== '') return isExecutable(env.RC_MCODE_BIN) ? env.RC_MCODE_BIN : null;
  const dirs = String(env.PATH || '').split(':').filter((d) => d && path.isAbsolute(d));
  const home = env.HOME || os.homedir();
  const all = [...dirs.map((d) => path.join(d, 'mcode')), ...COMMON_PATHS.map((p) => path.join(home, p)), ...SYSTEM_PATHS];
  return all.find((p) => isExecutable(p)) || null;
}

/** `mcode --version` (no model call, no cost) → "0.8.0", or null when mcode is missing or broken. */
export async function mcodeVersion(env = process.env) {
  const bin = findMcode(env);
  if (!bin) return null;
  try {
    const r = await runProcess(bin, ['--version'], { env: mcodeEnv(null, {}, env), timeoutMs: 20_000 });
    const m = /(\d+\.\d+\.\d+)/.exec(r.stdout);
    return r.code === 0 && m ? m[1] : null;
  } catch { return null; }
}

/** /hello caps: claude always; minimax only when `mcode --version` works. */
export async function aiProviders(env = process.env) {
  return (await mcodeVersion(env)) ? ['claude', 'minimax'] : ['claude'];
}

/** A rebuilt environment: HOME (mcode keeps its sign-in in ~/.minimax), a short PATH with the agent's node, no secrets. */
export function mcodeEnv(P, extra = {}, env = process.env) {
  const e = {};
  for (const k of ['HOME', 'USER', 'LOGNAME', 'TERM', 'LANG', 'TMPDIR']) if (env[k]) e[k] = env[k];
  e.SHELL = '/bin/bash';
  const dirs = P ? [P.nodeDir, path.dirname(P.ffmpeg)] : [];
  e.PATH = [...dirs, '/usr/bin', '/bin', '/usr/sbin', '/sbin'].join(':');
  if (P) {
    e.CVR_HOME = P.root;
    e.PLAYWRIGHT_BROWSERS_PATH = path.join(P.root, 'runtime', 'ms-playwright');
    e.PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD = '1';
  }
  return { ...e, BROWSER: 'true', ...extra };
}

/** The rules the Claude allowlist enforces for a preset, as prompt text (mcode cannot enforce them per command). */
export function guardText(spec) {
  const base = 'Work only inside the current workspace folder. Never read, write or delete files outside it. '
    + 'Never read or print keys, tokens or files under ~/.minimax, ~/.ssh or ~/Library. Never install software.';
  switch (spec.preset) {
    case 'research':
      return `${base} Use only web search and web fetch. Run no shell commands and write no files. `
        + `Never fetch ${IG_DOMAINS.join(', ')} or their subdomains.`;
    case 'studio':
      return `${base} Write or edit files only under videos/. Do not use the web. Run only these shell commands: `
        + '`node studio/tools/studio.mjs stills ...`, `node studio/tools/studio.mjs check ...`, '
        + '`node studio/tools/studio.mjs styles ...`, `node studio/tools/studio.mjs blender render ...`, '
        + '`node studio/tools/studio.mjs blender check ...`. Never render, mix or export the reel: the agent does that.';
    case 'studio_edit':
      return `${base} Write or edit files only under videos/. Do not use the web. Run only these shell commands: `
        + '`node studio/tools/studio.mjs stills ...`, `node studio/tools/studio.mjs check ...`, `node studio/tools/studio.mjs scenes ...`'
        + (spec.animation ? ', `node studio/tools/studio.mjs animation check|stills|render ...`' : '')
        + '. Never render, mix or export the reel, and never record a voice: the agent does that.';
    case 'studio_face':
      return `${base} Write or edit files only in videos/reel/scenes/ and the files videos/reel/post.json and videos/reel/project.css. Do not use the web. `
        + 'Run only these shell commands: `node studio/tools/studio.mjs stills ...`, `node studio/tools/studio.mjs face check ...`, '
        + '`node studio/tools/studio.mjs icons ...`. Never render, mix or export the reel: the agent does that.';
    case 'hf_edit':
      return `${base} Write or edit files only under edit/work/. Do not use the web. Run no shell commands.`;
    case 'template':
      return `${base} Write or edit files only under out/${spec.styleId}/. Do not use the web. Run only these shell commands: `
        + '`node studio/tools/studio.mjs check ...`, `node studio/tools/studio.mjs stills ...`, `node studio/tools/studio.mjs styles ...`.';
    default:
      return '';
  }
}

/** Exact argv after the mcode path. `files`: attachments (inspire frames); `sysFile`: the system prompt file. */
export function buildMcodeArgs(spec, { model, cwd, sysFile, files = [] }) {
  const light = LIGHT.includes(spec.preset);
  const a = ['exec', '--input', '-', '--output-format', 'stream-json', '--permission', 'smart',
    '--cwd', cwd, '--model', `minimax/${model}`, '--timeout', `${spec.timeoutSec}s`,
    '--max-steps', String(MAX_STEPS[spec.preset] ?? 1)];
  if (light) a.push('--mode', 'lightweight');
  if (sysFile) a.push(spec.preset === 'ask' ? '--system-prompt-file' : '--append-system-prompt-file', sysFile);
  for (const f of files.slice(0, MAX_FILES)) a.push('--file', f);
  return a;
}

/** inspire with frames: the frame images in the job folder (sorted, at most MAX_FILES). */
function frameFiles(spec, jobDir) {
  if (spec.preset !== 'inspire' || !spec.frames || !jobDir) return [];
  const dir = path.join(jobDir, 'frames');
  try {
    return fs.readdirSync(dir).filter((f) => /\.(jpe?g|png|webp)$/i.test(f)).sort()
      .slice(0, MAX_FILES).map((f) => path.join(dir, f));
  } catch { return []; }
}

const tok = (v) => (Number.isFinite(+v) && +v > 0 ? Math.round(+v) : 0);

/** Usage of one mcode run (ExecResult `usage`) in the agent's usage shape, plus provider. Never null. */
export function parseMcodeUsage(result, model) {
  const u = (result && typeof result.usage === 'object' && result.usage) || {};
  const out = {
    input: tok(u.inputTokens ?? u.input_tokens), output: tok(u.outputTokens ?? u.output_tokens),
    cacheWrite: tok(u.cacheWriteTokens ?? u.cacheCreationTokens ?? u.cache_creation_input_tokens),
    cacheRead: tok(u.cacheReadTokens ?? u.cache_read_input_tokens),
  };
  out.total = out.input + out.output + out.cacheWrite + out.cacheRead;
  const cost = +(result && (result.costUsd ?? result.total_cost_usd));
  out.costUsd = Number.isFinite(cost) && cost > 0 ? Math.round(cost * 1e8) / 1e8 : null;
  const m = result && result.model && typeof result.model === 'object' ? result.model.modelId : null;
  out.model = String(m || model || '').slice(0, 80);
  out.provider = 'minimax';
  return out;
}

const one = (s, n = 300) => {
  const t = String(s ?? '').replace(/\s+/g, ' ').trim();
  return t.length > n ? `${t.slice(0, n - 1)}…` : t;
};

/** One stream-json event → live-log lines ({kind, text}). */
export function logLines(ev, jobDir) {
  if (!ev || ev.type !== 'item.completed' || !ev.item) return [];
  const it = ev.item;
  const rel = (s) => (jobDir ? String(s).split(jobDir + path.sep).join('') : String(s));
  if (it.type === 'agent_message' && it.content) return [{ kind: 'claude', text: one(rel(it.content), 1000) }];
  if (it.type === 'tool_call' && it.toolCall) {
    const tc = it.toolCall; const inp = tc.input || {};
    const arg = inp.command || inp.path || inp.file_path || inp.query || inp.url || inp.pattern || '';
    return [{ kind: 'tool', text: one(`${tc.name || 'tool'} ${rel(arg)}`, 300) }];
  }
  return [];
}

/**
 * Run one sanitized spec with mcode. ctx as runClaude's ({P, jobDir, signal, onSpawn, onLog, env}).
 * Returns {text, model, provider: "minimax", usage}. Throws JobError (with `.usage` when tokens were spent).
 */
export async function runMinimax(spec, ctx, choice) {
  const bin = findMcode(ctx.procEnv || process.env);
  if (!bin) throw new JobError('unavailable', NOT_INSTALLED, { retryable: false });
  const model = minimaxModel(spec, choice);
  const cwd = ctx.jobDir;
  if (!cwd || !fs.existsSync(cwd)) throw new JobError('internal', 'The job work folder is missing.');
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'rc-mcode-'));
  try {
    fs.chmodSync(tmp, 0o700);
    const sys = [spec.system || '', guardText(spec)].filter((s) => s.trim()).join('\n\n');
    let sysFile = null;
    if (sys) { sysFile = path.join(tmp, 'system.txt'); fs.writeFileSync(sysFile, sys, { mode: 0o600 }); }
    const args = buildMcodeArgs(spec, { model, cwd, sysFile, files: frameFiles(spec, cwd) });
    const onLog = typeof ctx.onLog === 'function' ? ctx.onLog : null;
    if (onLog) onLog('info', `MiniMax ${model} (mcode) is working`);
    let result = null;
    const r = await runProcess(bin, args, {
      cwd, env: mcodeEnv(ctx.P, studioEnvFor(spec, ctx), ctx.procEnv || process.env), input: spec.prompt,
      timeoutMs: (spec.timeoutSec + (ctx.graceSec ?? HARD_GRACE_SEC)) * 1000, signal: ctx.signal, onSpawn: ctx.onSpawn,
      onLine: (line) => {
        const s = line.trim();
        if (!s.startsWith('{')) return;
        let ev; try { ev = JSON.parse(s); } catch { return; }
        if (ev && ev.type === 'exec.completed' && ev.result) result = ev.result;
        else if (ev && ev.type === 'exec.result') result = ev;   // --output-format json (one object)
        if (onLog) for (const l of logLines(ev, cwd)) onLog(l.kind, l.text);
      },
    });
    if (r.aborted) throw new JobError('canceled', 'Canceled.');
    const usage = parseMcodeUsage(result, model);
    const fail = (e) => { if (usage.total) e.usage = usage; return e; };
    const status = String((result && result.status) || '').toLowerCase();
    if (r.timedOut || /time.?out/.test(status)) {
      throw fail(new JobError('timeout', `MiniMax took longer than ${Math.round(spec.timeoutSec / 60) || 1} minutes and was stopped.`));
    }
    const text = result && typeof result.output === 'string' ? result.output : '';
    let failed = r.code !== 0 || !result || !['succeeded', 'success', 'completed', 'ok'].includes(status);
    // mcode quirk (mcode-provider): the answer was given, only its own shutdown step failed afterwards
    if (failed && text.trim() && /cleanup failed/i.test(`${r.stderr} ${JSON.stringify(result && result.error)}`)) failed = false;
    if (failed) {
      const err = result && result.error;
      const raw = (err && (err.message || (typeof err === 'string' ? err : ''))) || r.stderr || text || `mcode exec failed (exit ${r.code})`;
      // eslint-disable-next-line no-control-regex
      const msg = mask(String(raw).replace(/\x1b\[[0-9;]*m/g, '').trim().slice(0, 300));
      const low = msg.toLowerCase();
      const type = /sign in|signed in|log ?in|unauthori[sz]ed/.test(low) ? 'auth' : classify(msg);
      if (type === 'auth') throw fail(new JobError('auth', 'MiniMax (mcode) is not signed in on this Mac. Run `mcode login` in Terminal.', { retryable: false }));
      if (type === 'rate_limit') throw fail(new JobError('rate_limit', `Your MiniMax plan limit was reached: ${msg}`));
      throw fail(new JobError('internal', `MiniMax: ${msg}`));
    }
    if (!text.trim()) throw fail(new JobError('internal', 'MiniMax returned an empty reply.'));
    return { text, model: usage.model || model, provider: 'minimax', usage };
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
}
