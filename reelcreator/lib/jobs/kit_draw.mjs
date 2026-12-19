// kit_draw (docs/KIT-AND-TEMPLATES-PLAN.md in the SaaS repo, "Job kit_draw"): one kit image drawn by the CVR Studio
// engine. No AI image generation anywhere.
//   data {what: "host"|"prop"|"background", host?:{skin,hair,hairStyle,top,top2,glasses,beard,lips}, name?, note?,
//         palette?:[hex], claude?: spec, svg?: string}
//   host        → `studio draw host --opts <json>` (engine/characters.js narrator), 1024x1024 PNG, clear background
//   prop        → Claude (a tool-less preset) writes one SVG → step claude_result {text, model, usage} → the server
//                 replies {render:{svg, width, height}} (sanitized) | {claude} (another pass) | {fail}
//                 → `studio draw svg` 1024x1024 PNG
//   background  → the same, 1080x1920 PNG, cover-fit
//   character   → the same as a prop (one pose of a story character: data {key, pose}), 1024x1024 PNG
// Then: upload kit.png (file kind kit_image) → POST /complete {what, width, height, sizeBytes, sha256}.
import fs from 'node:fs';
import path from 'node:path';
import { runProcess, isExecutable } from '../env.mjs';
import { runClaude, JobError, addUsage } from '../claude.mjs';
import { mask } from '../mask.mjs';
import { ServerFail } from './common.mjs';
import { cleanHost } from './kit.mjs';
import { studioDir, studioEnv } from './studio_render.mjs';
import { sha256File } from './custom_style.mjs';

export const WHATS = ['host', 'prop', 'background', 'character'];
export const SIZES = { host: [1024, 1024], prop: [1024, 1024], background: [1080, 1920], character: [1024, 1024] };
export const MAX_SVG = 2 * 1024 * 1024;
const TOOLLESS = ['ask', 'repair'];
/** The SVG out of a server reply: {render: {svg}} (jobs/handlers/kit_draw.py) or {svg}. */
const replySvg = (r) => (r && r.render && typeof r.render.svg === 'string' ? r.render.svg : r && typeof r.svg === 'string' ? r.svg : null);

/** Lease data → {what, host} checked. */
export function drawArgs(d) {
  const bad = (m) => new JobError('invalid_request', m, { retryable: false });
  if (!WHATS.includes(d.what)) throw bad('what must be host, prop, background or character');
  return { what: d.what, host: d.what === 'host' ? (cleanHost(d.host, 'host') || {}) : null };
}

/** The engine command line (after `node studio.mjs`) for one drawing. */
export function drawCommand(what, { host, svgFile, out }) {
  const [w, h] = SIZES[what];
  if (what === 'host') return ['draw', 'host', '--opts', JSON.stringify(host || {}), '--out', out, '--size', `${w}x${h}`];
  return ['draw', 'svg', svgFile, '--out', out, '--size', `${w}x${h}`, ...(what === 'background' ? ['--fit', 'cover'] : [])];
}

/** One SVG drawing out of a reply (the server normally sends it already cleaned): the <svg>…</svg> part, or null. */
export function extractSvg(text) {
  if (typeof text !== 'string' || text.length > MAX_SVG) return null;
  const m = /<svg[\s>][\s\S]*<\/svg\s*>/i.exec(text);
  return m ? m[0] : null;
}

/** Claude writes the SVG; the server checks and cleans it. Returns the SVG text. */
async function svgFromServer(ctx, d) {
  if (typeof d.svg === 'string' && extractSvg(d.svg)) return extractSvg(d.svg);
  let spec = d.claude && typeof d.claude === 'object' ? d.claude : null;
  if (!spec) {
    const reply = await waitReply(ctx, 'prepared', { what: d.what });
    if (replySvg(reply) != null) return checkSvg(replySvg(reply));
    spec = reply.claude;
  }
  for (let round = 0; round < 3; round++) {
    const run = { preset: 'ask', ...spec };
    if (!TOOLLESS.includes(run.preset)) run.preset = 'ask';   // a drawing never needs tools or the web
    if (round > 0) ctx.log?.('info', 'The server asked Claude for another drawing');
    let r;
    try {
      r = await runClaude(run, { P: ctx.P, jobDir: ctx.dir, signal: ctx.signal, onSpawn: ctx.onSpawn, authCheck: ctx.authCheck, onLog: ctx.log, ai: ctx.ai });
    } catch (e) {
      if (e && e.usage) { ctx.claudeUsage = addUsage(ctx.claudeUsage, e.usage); e.usage = ctx.claudeUsage; }
      throw e;
    }
    ctx.claudeUsage = addUsage(ctx.claudeUsage, r.usage);
    const reply = await waitReply(ctx, 'claude_result', { text: r.text, model: r.model, provider: r.provider || 'claude', ...(ctx.claudeUsage ? { usage: ctx.claudeUsage } : {}) });
    if (replySvg(reply) != null) return checkSvg(replySvg(reply));
    if (!reply.claude) break;
    spec = reply.claude;
  }
  throw new JobError('bad_output', 'Claude did not draw a usable SVG.');
}

function checkSvg(t) {
  const svg = extractSvg(t);
  if (!svg) throw new JobError('bad_output', 'The server sent no usable SVG drawing.');
  return svg;
}

/** Send a step; {wait} → again after 2 s; {fail} → ServerFail; {done} → canceled by the server (nothing to draw). */
async function waitReply(ctx, step, data) {
  for (let i = 0; i < 30; i++) {
    const reply = (await ctx.step(step, data)) || {};
    if (reply.fail) throw new ServerFail(reply.fail);
    if (reply.done) throw new JobError('internal', `The server ended the job at step ${step}.`, { retryable: false });
    if (reply.wait) { await ctx.sleep(2000); continue; }
    return reply;
  }
  throw new JobError('internal', `Unexpected reply to step ${step}.`);
}

export async function run(ctx) {
  const { P, dir } = ctx;
  const d = ctx.data || {};
  const a = drawArgs(d);
  const studioMjs = path.join(studioDir(P), 'tools', 'studio.mjs');
  if (!isExecutable(path.join(P.nodeDir, 'node')) || !fs.existsSync(path.join(studioDir(P), 'tools', 'draw.mjs'))) {
    throw new JobError('unavailable', 'The CVR Studio engine on this Mac cannot draw kit images yet. Run the agent setup again.');
  }
  if (!fs.existsSync(path.join(studioDir(P), 'node_modules', 'playwright', 'package.json'))) {
    throw new JobError('unavailable', 'The CVR Studio engine has no render tools yet. Run the agent setup again.');
  }
  const log = (kind, text) => { if (typeof ctx.log === 'function') ctx.log(kind, text); };
  const out = path.join(dir, 'kit.png');
  let svgFile = null;
  if (a.what !== 'host') {
    ctx.progress('drawing', 'Claude is drawing the picture', 10);
    const svg = await svgFromServer(ctx, d);
    svgFile = path.join(dir, 'kit.svg');
    fs.writeFileSync(svgFile, svg, { mode: 0o600 });
    log('info', `SVG drawing: ${(svg.length / 1024).toFixed(1)} KB`);
  }
  ctx.progress('render', a.what === 'host' ? 'Drawing the host' : 'Turning the drawing into a picture', 70);
  const r = await runProcess(path.join(P.nodeDir, 'node'), [studioMjs, ...drawCommand(a.what, { host: a.host, svgFile, out })], {
    cwd: dir, env: studioEnv(P, dir), timeoutMs: 3 * 60_000, signal: ctx.signal, onSpawn: ctx.onSpawn,
  });
  if (r.aborted) throw new JobError('canceled', 'Canceled.');
  if (r.timedOut) throw new JobError('timeout', 'Drawing the picture timed out.');
  if (r.code !== 0 || !fs.existsSync(out)) {
    const tail = (r.stderr || r.stdout || '').trim().split('\n').slice(-2).join(' | ');
    throw new JobError('internal', mask(`The engine could not draw the picture: ${tail}`).split(dir).join('<job>').slice(0, 500));
  }
  const [width, height] = SIZES[a.what];
  const result = { what: a.what, width, height, sizeBytes: fs.statSync(out).size, sha256: sha256File(out) };
  log('result', `Drew the ${a.what}: ${width}x${height} PNG, ${(result.sizeBytes / 1024).toFixed(0)} KB`);
  ctx.setStatus('uploading');
  ctx.progress('uploading', 'Uploading the picture', 95);
  await ctx.upload([{ name: 'kit.png', kind: 'kit_image', path: out, contentType: 'image/png' }]);
  await ctx.complete(ctx.claudeUsage ? { ...result, usage: ctx.claudeUsage } : result);
  ctx.removeWorkDir();
}
