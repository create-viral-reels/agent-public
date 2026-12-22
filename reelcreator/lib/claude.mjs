// Claude runs with fixed presets (contract §7.1). The server only chooses preset, model, system, prompt,
// timeoutSec and frames; flags never come from the server.
import fs from 'node:fs';
import path from 'node:path';
import { runProcess, wrapperEnv, isExecutable } from './env.mjs';
import { mask } from './mask.mjs';
import { ClaudeLog } from './claudelog.mjs';
import { aiChoice, runMinimax } from './minimax.mjs';
import { STUDIO_3D_ENABLED } from './flags.mjs';

export const MODELS = ['opus', 'sonnet', 'haiku'];
export const PRESETS = ['ask', 'inspire', 'research', 'repair', 'studio', 'template', 'studio_edit', 'studio_face', 'hf_edit'];
export const MAX_PROMPT = 200_000;
export const MAX_TIMEOUT_SEC = 600;
// studio: Claude writes and checks a whole CVR Studio reel (scenes, stills, check), so it may take longer;
// a Blender HD 3D template (3d-story) also previews and draft-renders its 3D shots (STYLE.md: 3D renders take time): 1 h
// template: Claude writes a whole new template folder from a built-in one and renders its demo stills (template_create)
// studio_edit: a reel edit (lib/jobs/reel_edit.mjs): Claude changes the picked scenes of a saved reel project
export const MAX_TIMEOUT_SEC_BY = { studio: 3600, template: 2700, studio_edit: 3600, studio_face: 3600, hf_edit: 1800 };
export const DEFAULT_TIMEOUT_SEC = { ask: 300, inspire: 360, research: 300, repair: 120, studio: 1800, template: 2400, studio_edit: 1800, studio_face: 1800, hf_edit: 900 };
// Safe floors: a spec never runs Claude for less than this (a unit slip once gave the studio step 1.8 s).
// studio is agent-made (studio_render.mjs), so its base 30 min is the floor; every other preset gets MIN_TIMEOUT_SEC.
export const MIN_TIMEOUT_SEC = 30;
export const MIN_TIMEOUT_SEC_BY = { studio: 1800, studio_edit: 300, studio_face: 300, hf_edit: 300 };
export const STYLE_ID_RE = /^[a-z0-9][a-z0-9-]{0,63}$/;
// Only these environment values reach a studio / template Claude run (and through it the studio commands it runs).
const PASS_ENV = ['STUDIO_EXTRA_STYLES'];
export const ASK_SYSTEM = 'You help an Instagram creator plan reels (ideas, hooks, scripts, captions, hashtags). '
  + 'Reply with only the requested output. No preface, no notes, no tool use.';

// Copy of bridge/project_research.py DENY_RULES (Instagram, its CDN and short links are never fetched).
export const IG_DOMAINS = ['instagram.com', 'instagr.am', 'cdninstagram.com', 'ig.me'];
export const DENY_RULES = [...IG_DOMAINS.map((d) => `WebFetch(domain:${d})`), ...IG_DOMAINS.map((d) => `WebFetch(domain:*.${d})`)];
// Tool-less presets (ask, repair: also the competitor-scan research plan) deny the web tools explicitly on top of
// `--tools ''`, so no CLI default or settings file can ever give them web access.
export const NO_WEB = ['--disallowedTools', 'WebSearch', 'WebFetch'];

export class JobError extends Error {
  constructor(type, message, { retryable } = {}) {
    super(message);
    this.type = type;
    this.retryable = retryable ?? ['internal', 'timeout', 'upload_failed', 'unavailable'].includes(type);
  }
}

/** Keep only the allowed spec fields, validated. Throws JobError invalid_request. */
export function sanitizeSpec(spec, defaults = {}) {
  const s = { ...defaults, ...(spec && typeof spec === 'object' ? spec : {}) };
  const out = {};
  out.preset = s.preset;
  if (!PRESETS.includes(out.preset)) throw new JobError('invalid_request', `unknown Claude preset ${String(s.preset).slice(0, 20)}`);
  out.model = s.model == null || s.model === '' ? 'opus' : s.model;
  if (!MODELS.includes(out.model)) throw new JobError('invalid_request', 'model must be opus, sonnet or haiku');
  if (typeof s.prompt !== 'string' || !s.prompt.trim()) throw new JobError('invalid_request', 'prompt is empty');
  if (s.prompt.length > MAX_PROMPT) throw new JobError('invalid_request', `prompt is longer than ${MAX_PROMPT} characters`);
  out.prompt = s.prompt;
  out.system = typeof s.system === 'string' ? s.system.slice(0, 50_000) : (out.preset === 'ask' ? ASK_SYSTEM : '');
  const t = Number.isFinite(+s.timeoutSec) && +s.timeoutSec > 0 ? +s.timeoutSec : DEFAULT_TIMEOUT_SEC[out.preset];
  out.timeoutSec = Math.min(MAX_TIMEOUT_SEC_BY[out.preset] ?? MAX_TIMEOUT_SEC, Math.max(MIN_TIMEOUT_SEC_BY[out.preset] ?? MIN_TIMEOUT_SEC, t));
  out.frames = s.frames === true;
  if (out.preset === 'studio_edit') out.animation = s.animation === true;   // CVR Animation: the take commands too
  if (out.preset === 'template') {   // the one style folder Claude may write (the agent sets it from the job, never Claude)
    if (typeof s.styleId !== 'string' || !STYLE_ID_RE.test(s.styleId)) throw new JobError('invalid_request', 'template: styleId is missing');
    out.styleId = s.styleId;
  }
  return out;
}

// Every preset streams events (one JSON object per line) so the job's live log can show what Claude does; the
// final answer is the `result` event. `--verbose` is required by the CLI for stream-json with -p.
export const STREAM = ['--output-format', 'stream-json', '--verbose'];

/**
 * The one folder Claude may write: an Edit rule (it covers Write and Edit; a Write(...) rule is not matched for files).
 * With the job folder known the rule is absolute ("//abs/path/**"): a "./" rule follows the shell's current folder, so
 * after Claude runs `cd out/<id>` in Bash every later write was refused (found in a real template_create run).
 */
export function editRule(jobDir, rel) {
  if (!jobDir) return `Edit(./${rel}/**)`;
  let root = path.resolve(jobDir);
  try { root = fs.realpathSync(root); } catch { /* not made yet: the plain path */ }
  return `Edit(/${root}/${rel}/**)`;
}

/** The film subcommands a studio Claude run may use (only with STUDIO_3D_ENABLED). Never `film stop`: only the user answers. */
export const FILM_ALLOWED = ['new', 'check', 'preview', 'stage', 'kits'];

/** Exact argv after the cvr-claude path (contract §7.1). threeD: the 3D switch (tests pass it; default the flag). */
export function buildArgs(spec, { jobDir, threeD = STUDIO_3D_ENABLED } = {}) {
  const a = ['--here', '-p', '--model', spec.model, '--no-session-persistence', '--strict-mcp-config'];
  switch (spec.preset) {
    case 'ask':
      a.push(...STREAM, '--tools', '', '--setting-sources', '', '--system-prompt', spec.system, ...NO_WEB);
      break;
    case 'inspire': {
      a.push(...STREAM, '--setting-sources', 'user', '--append-system-prompt', spec.system);
      const frames = jobDir ? path.join(jobDir, 'frames') : null;
      if (spec.frames && frames && fs.existsSync(frames)) {
        a.push('--tools', 'Read,Skill', '--allowedTools', 'Read', 'Skill', '--add-dir', frames);
      } else {
        a.push('--tools', 'Skill', '--allowedTools', 'Skill');
      }
      break;
    }
    case 'research':
      a.push(...STREAM, '--include-partial-messages', '--setting-sources', '',
        '--append-system-prompt', spec.system, '--tools', 'WebSearch,WebFetch', '--allowedTools', 'WebSearch', 'WebFetch',
        '--disallowedTools', ...DENY_RULES);
      break;
    case 'repair':
      a.push(...STREAM, '--tools', '', '--setting-sources', '', '--append-system-prompt', spec.system, ...NO_WEB);
      break;
    case 'studio':   // a CVR Studio reel (lib/jobs/studio_render.mjs): cwd = the job's workspace. Files in videos/ only,
      // and only the studio commands that look at a reel (stills, check) or find an icon name (icons, read only); render, mix and export stay with the agent.
      // A Blender template (3d-story) also needs `blender render` (shot previews and draft shots) and `blender check`;
      // the HD shot renders stay with the agent. Note: a shot script is Python that Blender runs unsandboxed.
      // `blender check` covers `blender check --cam` (the camera speed check). `blender kits` (read only) and `blender stage` (the next approval-stop stage; the agent shows its stills to the
      // user). Never `blender stop` / `film stop`: only the user answers a stop (the agent runs it with the answer).
      // CVR Animation (cvr-animation) needs `animation new|check|stills|render|faces|stage` (the take into the
      // project's footage/; faces: the Brand kit host's faces; stage: the story world of a topic, read only).
      // Not `animation brief` (its --out writes any path) or `animation html`. `film` only with STUDIO_3D_ENABLED:
      // CVR Film (cvr-film) needs `film new` (film/ from the template, inside the project), `film check` (the build and
      // the camera check, renders nothing), `film preview` (half-size stills into film/check/preview), `film kits`
      // (read only) and `film stage`. Never `film stop`. film.py is Python that Blender runs unsandboxed, like a shot script.
      a.push(...STREAM, '--setting-sources', '', '--append-system-prompt', spec.system,
        '--tools', 'Read,Write,Edit,Glob,Grep,Bash',
        '--allowedTools', 'Read', 'Glob', 'Grep', editRule(jobDir, 'videos'),
        'Bash(node studio/tools/studio.mjs stills:*)', 'Bash(node studio/tools/studio.mjs check:*)',
        'Bash(node studio/tools/studio.mjs styles:*)', 'Bash(node studio/tools/studio.mjs icons:*)',
        'Bash(node studio/tools/studio.mjs blender render:*)', 'Bash(node studio/tools/studio.mjs blender check:*)',
        'Bash(node studio/tools/studio.mjs blender stage:*)', 'Bash(node studio/tools/studio.mjs blender kits:*)',
        'Bash(node studio/tools/studio.mjs animation new:*)', 'Bash(node studio/tools/studio.mjs animation check:*)',
        'Bash(node studio/tools/studio.mjs animation stills:*)', 'Bash(node studio/tools/studio.mjs animation render:*)',
        'Bash(node studio/tools/studio.mjs animation faces:*)', 'Bash(node studio/tools/studio.mjs animation stage:*)',
        ...(threeD ? FILM_ALLOWED.map((c) => `Bash(node studio/tools/studio.mjs film ${c}:*)`) : []), ...NO_WEB);
      break;
    case 'studio_edit':   // a reel edit (lib/jobs/reel_edit.mjs): cwd = the job's workspace with the saved project in
      // videos/reel/. Files in videos/ only. Only the commands that look at a reel: stills, check and scenes (the scene
      // list), and icons (the icon search, read only); for CVR Animation also the take commands that work inside the project (check, stills, render). No
      // render, mix, export, voice, Blender, film or web: the agent renders, and records a new voice itself.
      a.push(...STREAM, '--setting-sources', '', '--append-system-prompt', spec.system,
        '--tools', 'Read,Write,Edit,Glob,Grep,Bash',
        '--allowedTools', 'Read', 'Glob', 'Grep', editRule(jobDir, 'videos'),
        'Bash(node studio/tools/studio.mjs stills:*)', 'Bash(node studio/tools/studio.mjs check:*)',
        'Bash(node studio/tools/studio.mjs scenes:*)', 'Bash(node studio/tools/studio.mjs icons:*)',
        ...(spec.animation ? ['Bash(node studio/tools/studio.mjs animation check:*)', 'Bash(node studio/tools/studio.mjs animation stills:*)',
          'Bash(node studio/tools/studio.mjs animation render:*)'] : []), ...NO_WEB);
      break;
    case 'studio_face':   // the graphics of a face reel (lib/jobs/face_render.mjs): cwd = the job's workspace. Write only the
      // scenes, post.json and project.css of videos/reel/: the clip, the layout, the words and the voice are not in the rule. Only the
      // commands that look at the reel: stills, `face check` (the check with the face rules) and icons (read only).
      a.push(...STREAM, '--setting-sources', '', '--append-system-prompt', spec.system,
        '--tools', 'Read,Write,Edit,Glob,Grep,Bash',
        '--allowedTools', 'Read', 'Glob', 'Grep', editRule(jobDir, 'videos/reel/scenes'), editRule(jobDir, 'videos/reel').replace('/**)', '/post.json)'), editRule(jobDir, 'videos/reel').replace('/**)', '/project.css)'),
        'Bash(node studio/tools/studio.mjs stills:*)', 'Bash(node studio/tools/studio.mjs face check:*)',
        'Bash(node studio/tools/studio.mjs icons:*)', ...NO_WEB);
      break;
    case 'hf_edit':   // a HyperFrames reel edit (lib/jobs/hf_edit.mjs): cwd = the job folder. Read anywhere in it (the
      // pictures, notes and old frames in edit/), write only edit/work/ (index.html). No shell, no web.
      a.push(...STREAM, '--setting-sources', '', '--append-system-prompt', spec.system,
        '--tools', 'Read,Write,Edit,Glob,Grep', '--allowedTools', 'Read', 'Glob', 'Grep', editRule(jobDir, 'edit/work'), ...NO_WEB);
      break;
    case 'template':   // a new CVR Studio template (lib/jobs/template_create.mjs): cwd = the job folder. Read anywhere
      // (frames/, the 52 templates in styles/, guide/, the engine in studio/), write only the new style folder ./out/<id>/,
      // and only the studio commands that check and preview a template or find an icon name (icons, read only). No web, no other commands.
      a.push(...STREAM, '--setting-sources', '', '--append-system-prompt', spec.system,
        '--tools', 'Read,Write,Edit,Glob,Grep,Bash',
        '--allowedTools', 'Read', 'Glob', 'Grep', editRule(jobDir, `out/${spec.styleId}`),
        'Bash(node studio/tools/studio.mjs check:*)', 'Bash(node studio/tools/studio.mjs stills:*)',
        'Bash(node studio/tools/studio.mjs styles:*)', 'Bash(node studio/tools/studio.mjs icons:*)', ...NO_WEB);
      break;
    default:
      throw new JobError('invalid_request', 'unknown preset');
  }
  return a;
}

const AUTH_WORDS = ['not logged in', '/login', 'please log in', 'invalid api key', 'authentication', 'oauth token', '401'];
const RATE_WORDS = ['limit', 'usage', 'quota', '429', 'rate'];

/** Port of bridge.run_claude's classification; `msg` is already masked. */
export function classify(msg) {
  const low = String(msg || '').toLowerCase();
  if (AUTH_WORDS.some((w) => low.includes(w))) return 'auth';
  if (RATE_WORDS.some((w) => low.includes(w))) return 'rate_limit';
  return 'internal';
}

/** Port of research_jobs._Trace: stage/pct from stream-json events, plus an audit of searches and fetches. */
export class Trace {
  constructor() {
    this.searches = 0; this.fetches = new Map(); this.result = null; this.textChars = 0;
    this.searchIds = new Set(); this.searchResults = 0; this.denied = 0;
  }
  stage() {
    if (this.textChars > 300) return ['planning', 'Planning your project', 85];
    if (this.fetches.size || this.searchResults >= 2) {
      return ['reading', 'Reading sources', Math.min(75, 40 + 8 * this.fetches.size + 2 * this.searchResults)];
    }
    return ['searching', 'Searching the web', Math.min(35, 10 + 6 * this.searches)];
  }
  feed(ev) {
    if (!ev || typeof ev !== 'object') return;
    const t = ev.type;
    const content = (ev.message && Array.isArray(ev.message.content)) ? ev.message.content : [];
    if (t === 'assistant') {
      for (const c of content) {
        if (!c || c.type !== 'tool_use') continue;
        const inp = c.input || {};
        if (c.name === 'WebSearch') { this.searches++; this.searchIds.add(c.id); }
        else if (c.name === 'WebFetch') this.fetches.set(c.id, { url: String(inp.url || '').slice(0, 1000), ok: null });
        this.textChars = 0;
      }
    } else if (t === 'user') {
      for (const c of content) {
        if (!c || c.type !== 'tool_result') continue;
        if (this.fetches.has(c.tool_use_id)) this.fetches.get(c.tool_use_id).ok = !c.is_error;
        else if (this.searchIds.has(c.tool_use_id)) this.searchResults++;
      }
    } else if (t === 'stream_event') {
      const e = ev.event || {}; const d = e.delta || {};
      if (e.type === 'content_block_delta' && d.type === 'text_delta') this.textChars += String(d.text || '').length;
    } else if (t === 'result') {
      this.result = ev;
    }
    if (t === 'system' && ev.subtype === 'permission_denied') this.denied++;
  }
  /** Raw trace for the server (it builds the audit with is_instagram_url). */
  toJSON() {
    return { searches: this.searches, fetches: [...this.fetches.values()].map((f) => ({ url: f.url, ok: f.ok === true })) };
  }
}

const tok = (v) => (Number.isFinite(+v) && +v > 0 ? Math.round(+v) : 0);

/**
 * Token usage of one `claude -p` run from its `result` event (stream-json) or single JSON object:
 * {input, output, cacheWrite, cacheRead, total, costUsd, model} with total = input + output + cacheWrite + cacheRead.
 * `modelUsage` (per model, camelCase) is preferred because it also counts sub-model calls; the top-level `usage`
 * (snake_case, Messages API names) is the fallback. costUsd is `total_cost_usd` (an estimate at list prices; on a
 * Claude subscription nothing is billed per token). Returns null when the event carries no usage at all.
 */
export function parseUsage(data, alias = '') {
  if (!data || typeof data !== 'object') return null;
  const mu = data.modelUsage && typeof data.modelUsage === 'object' && !Array.isArray(data.modelUsage) ? data.modelUsage : null;
  let u = null;
  let model = '';
  if (mu) {
    let best = -1;
    for (const [name, m] of Object.entries(mu)) {
      if (!m || typeof m !== 'object') continue;
      const one = {
        input: tok(m.inputTokens), output: tok(m.outputTokens),
        cacheWrite: tok(m.cacheCreationInputTokens), cacheRead: tok(m.cacheReadInputTokens),
      };
      const n = one.input + one.output + one.cacheWrite + one.cacheRead;
      if (!n) continue;
      u = u || { input: 0, output: 0, cacheWrite: 0, cacheRead: 0, costUsd: 0 };
      for (const k of ['input', 'output', 'cacheWrite', 'cacheRead']) u[k] += one[k];
      if (Number.isFinite(+m.costUSD) && +m.costUSD > 0) u.costUsd += +m.costUSD;
      if (n > best) { best = n; model = name; }
    }
  }
  if (!u && data.usage && typeof data.usage === 'object') {
    const x = data.usage;
    u = {
      input: tok(x.input_tokens), output: tok(x.output_tokens),
      cacheWrite: tok(x.cache_creation_input_tokens), cacheRead: tok(x.cache_read_input_tokens), costUsd: 0,
    };
    if (!(u.input + u.output + u.cacheWrite + u.cacheRead)) u = null;
  }
  if (!u) return null;
  if (Number.isFinite(+data.total_cost_usd) && +data.total_cost_usd > 0) u.costUsd = +data.total_cost_usd;
  u.total = u.input + u.output + u.cacheWrite + u.cacheRead;
  u.costUsd = u.costUsd > 0 ? Math.round(u.costUsd * 1e8) / 1e8 : null;
  u.model = String(model || alias || '').slice(0, 80);
  return u;
}

/** Sum two usages (either may be null): tokens and cost add up, `model` keeps the latest non-empty one. */
export function addUsage(a, b) {
  if (!a) return b ? { ...b } : null;
  if (!b) return { ...a };
  const out = {};
  for (const k of ['input', 'output', 'cacheWrite', 'cacheRead']) out[k] = tok(a[k]) + tok(b[k]);
  out.total = out.input + out.output + out.cacheWrite + out.cacheRead;
  const c = (+a.costUsd || 0) + (+b.costUsd || 0);
  out.costUsd = c > 0 ? Math.round(c * 1e8) / 1e8 : null;
  out.model = b.model || a.model || '';
  const provider = b.provider || a.provider;   // claude | minimax (only when a usage names it)
  if (provider) out.provider = provider;
  return out;
}

function modelUsed(data, alias) {
  const used = Object.keys((data && data.modelUsage) || {});
  return used.find((m) => m.includes(alias)) || used[0] || alias;
}

/** studio / template runs: the job's workspace and the allowed extra values (ctx.env); nothing for other presets. */
export function studioEnvFor(spec, ctx) {
  if (!['studio', 'template', 'studio_edit', 'studio_face'].includes(spec.preset)) return {};
  const out = { STUDIO_WORKSPACE: ctx.jobDir };
  for (const k of PASS_ENV) if (ctx.env && typeof ctx.env[k] === 'string' && ctx.env[k]) out[k] = ctx.env[k];
  return out;
}

/**
 * Run one preset. ctx: {P, jobDir, signal, onSpawn(child), onProgress(stage,text,pct) for research, authCheck(),
 * onLog(kind, text) for the live log, ai: the job's {provider, model?}}. Returns {text, model, provider, usage
 * (parseUsage, or null), trace?}. Throws JobError (with `.usage` when Claude ran and reported tokens before failing).
 * The one AI provider switch: ai.provider "minimax" runs the same spec with the `mcode` CLI (lib/minimax.mjs).
 */
export async function runClaude(rawSpec, ctx) {
  const spec = sanitizeSpec(rawSpec);
  const choice = aiChoice(ctx.ai);
  if (choice.provider === 'minimax') return runMinimax(spec, ctx, choice);
  const { P } = ctx;
  if (!isExecutable(P.cvrClaude)) throw new JobError('unavailable', 'The isolated Claude Code CLI is not installed on this Mac.');
  const args = buildArgs(spec, { jobDir: ctx.jobDir });
  const trace = spec.preset === 'research' ? new Trace() : null;
  const conv = new ClaudeLog({ jobDir: ctx.jobDir });
  const onLog = typeof ctx.onLog === 'function' ? ctx.onLog : null;
  let last = null;
  let resultEv = null;
  const r = await runProcess(P.cvrClaude, args, {
    // studio, template: the studio commands Claude runs (stills, check) must use this job's workspace (engine studio/tools/paths.mjs)
    cwd: ctx.jobDir, env: wrapperEnv({ BROWSER: 'true', ...studioEnvFor(spec, ctx) }), input: spec.prompt,
    timeoutMs: spec.timeoutSec * 1000, signal: ctx.signal, onSpawn: ctx.onSpawn,
    onLine: (line) => {
      const s = line.trim();
      if (!s.startsWith('{')) return;
      let ev; try { ev = JSON.parse(s); } catch { return; }
      if (ev && ev.type === 'result') resultEv = ev;
      if (onLog) for (const l of conv.feed(ev)) onLog(l.kind, l.text);
      if (trace) {
        trace.feed(ev);
        const st = trace.stage();
        if (ctx.onProgress && (!last || st[0] !== last[0] || st[2] !== last[2])) { last = st; ctx.onProgress(...st); }
      }
    },
  });
  if (r.aborted) throw new JobError('canceled', 'Canceled.');
  if (r.timedOut) {
    throw new JobError('timeout', `Claude took longer than ${Math.round(spec.timeoutSec / 60) || 1} minutes and was stopped.`);
  }
  let data = resultEv;
  if (!data) {   // not stream-json after all (an older CLI): a single JSON object
    try { data = JSON.parse(r.stdout.trim() || '{}'); } catch { data = {}; }
  }
  if (!data || typeof data !== 'object' || Array.isArray(data)) data = {};
  const text = typeof data.result === 'string' ? data.result : '';
  const usage = parseUsage(data, spec.model);
  if (usage) usage.provider = 'claude';
  const fail = (e) => { if (usage) e.usage = usage; return e; };   // tokens spent on a failed call still count
  if (r.code !== 0 || data.is_error || (!resultEv && !text)) {
    const msg = mask((text || r.stderr || r.stdout || 'claude -p failed').trim().slice(0, 300));
    let type = classify(msg);
    if (type === 'internal' && ctx.authCheck) {
      try { const st = await ctx.authCheck(); if (st && st.loggedIn === false) type = 'auth'; } catch { /* keep internal */ }
    }
    if (type === 'auth') throw fail(new JobError('auth', 'Claude is not signed in on this Mac (or the sign-in expired). Sign in again.'));
    if (type === 'rate_limit') throw fail(new JobError('rate_limit', `Your Claude plan limit was reached: ${msg}`));
    throw fail(new JobError('internal', msg));
  }
  if (!text.trim()) throw fail(new JobError('internal', 'Claude returned an empty reply.'));
  const out = { text, model: modelUsed(data, spec.model), provider: 'claude', usage };
  if (trace) out.trace = trace.toJSON();
  return out;
}

/** `cvr-claude auth status --json` (it exits 1 when signed out but still prints JSON). */
export async function authStatus(P) {
  const checkedAt = new Date().toISOString();
  if (!isExecutable(P.cvrClaude)) return { loggedIn: false, email: null, subscriptionType: null, checkedAt, error: 'not_installed' };
  try {
    const r = await runProcess(P.cvrClaude, ['auth', 'status', '--json'], { env: wrapperEnv({ BROWSER: 'true' }), timeoutMs: 30_000 });
    const data = JSON.parse(r.stdout.trim() || '{}');
    const logged = !!data.loggedIn;
    return {
      loggedIn: logged, email: logged ? (data.email ?? null) : null,
      subscriptionType: logged ? (data.subscriptionType ?? null) : null, checkedAt,
    };
  } catch (e) {
    return { loggedIn: false, email: null, subscriptionType: null, checkedAt, error: e.name || 'error' };
  }
}

export async function claudeVersion(P) {
  if (!isExecutable(P.cvrClaude)) return null;
  try {
    const r = await runProcess(P.cvrClaude, ['--version'], { env: wrapperEnv(), timeoutMs: 20_000 });
    const m = /(\d+\.\d+\.\d+)/.exec(r.stdout);
    return m ? m[1] : null;
  } catch { return null; }
}
