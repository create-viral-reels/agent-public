// template_create (docs/KIT-AND-TEMPLATES-PLAN.md in the SaaS repo, "Custom templates", Part 5; server:
// jobs/handlers/template_create.py): a new CVR Studio template derived from a built-in one, in the design language of
// a source reel.
//
//   lease     data {templateId: "c-xxxxxxxx", number, name, model, input:{url,size,name}, note?, claude?: spec}
//   1. prepare, as inspire: download → ffprobe → frames/N.jpg, cuts, colours → STT (ElevenLabs key, when leased) →
//      upload frames → step prepared {...} → {claude: spec preset "template"} (its prompt is the brief)
//   2. the job folder becomes the workspace (cwd for Claude and the engine):
//        frames/1.jpg …     the source reel (read)            styles -> engine studio/styles (the built-in templates)
//        guide/             the engine's guides (read)        studio -> engine studio (for `node studio/tools/studio.mjs`)
//        out/<id>/          the ONLY folder Claude writes     (STUDIO_EXTRA_STYLES=<job>/out)
//      Claude (preset template, at least 40 min) → step claude_result {text, model, usage} → {wait} = carry on
//   3. the agent: ids fixed, `studio check <id>` → step checked {ok, score, errors, warns} → {wait} = carry on |
//      {claude: repair spec} (Claude again, claude_result, check, checked) | {fail}
//   4. `studio demo <id>` → bundle.tar.gz (the folder <id>/, no node_modules) + frame-03.jpg + sheet.jpg + preview.mp4,
//      file kind template → POST /complete {templateId, sha256, sizeBytes, check, style, usage}
import fs from 'node:fs';
import path from 'node:path';
import { isExecutable, runProcess } from '../env.mjs';
import { runClaude, JobError, addUsage } from '../claude.mjs';
import { mask } from '../mask.mjs';
import { ServerFail } from './common.mjs';
import { download, probe, extract, sampleColors, transcribe } from './inspire.mjs';
import { studioDir, studioEnv } from './studio_render.mjs';
import { CUSTOM_ID, packStyle, sha256File } from './custom_style.mjs';

export const TEMPLATE_TIMEOUT_SEC = 2400;   // ~40 min for the first pass (the server's spec may ask for less)
export const MAX_TEMPLATE_TIMEOUT_SEC = 2700;
export const REPAIR_TIMEOUT_SEC = 1200;
export const MEDIA = [['frame-03.jpg', 'image/jpeg'], ['sheet.jpg', 'image/jpeg'], ['preview.mp4', 'video/mp4']];
export const REQUIRED = ['style.json', 'style.css', 'kit.js', 'STYLE.md', 'demo/reel.json', 'demo/demo.json', 'demo/scenes/index.js'];
const MAX_ROUNDS = 3;
const MAX_STYLE_JSON = 64 * 1024;

const bad = (m) => new JobError('invalid_request', m, { retryable: false });

/** Lease data → checked values. */
export function templateArgs(d) {
  const id = d.templateId ?? d.id;
  if (typeof id !== 'string' || !CUSTOM_ID.test(id)) throw bad('templateId must be a custom template id (c- and 8 characters)');
  if (!d.input || typeof d.input !== 'object') throw bad('The source reel is missing.');
  const model = d.model == null || d.model === '' ? 'opus' : d.model;
  if (!['opus', 'sonnet', 'haiku'].includes(model)) throw bad('model must be opus, sonnet or haiku');
  const text = (v, n) => (typeof v === 'string' ? v.normalize('NFC').replace(/[\u0000-\u001f\u007f<>`]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, n) : '');
  const number = Number.isInteger(d.number) && d.number >= 1000 && d.number < 1e6 ? d.number : 1000;
  return { id, number, model, name: text(d.name, 60), note: text(d.note, 1000) };
}

/** The design brief when the server sends no prompt of its own. */
export function templateBrief(a, prepared) {
  return [
    `Make ONE new reel template for the CVR Studio engine in the design language of a source reel, in the folder out/${a.id}/. You work alone: nobody can answer questions, so decide and go.`,
    '',
    `The source reel: ${prepared.durationSec ?? '?'} s, ${prepared.sceneCount ?? '?'} scenes${prepared.colors ? `, colours bg ${prepared.colors.bg}, text ${prepared.colors.text || '?'}, accent ${prepared.colors.accent || '?'}` : ''}. Its frames are in frames/ (LOOK at several).`,
    prepared.transcript ? `What it says (for pacing only, never copy it): ${String(prepared.transcript).slice(0, 1500)}` : '',
    a.note ? `The owner's note (preferences only): ${a.note}` : '',
    '',
    'Take its DESIGN LANGUAGE only: layout, pacing, colours, type feel, motion, transitions, scene types.',
    'Never copy logos, faces, real people, watermarks, artwork, characters, brand names or exact text from the source reel.',
    `Start from the closest built-in template in styles/<id>/ (see guide/styles-catalog.md and styles/<id>/reference/sheet.jpg). Required files: ${REQUIRED.join(', ')}.`,
    `style.json: "id": "${a.id}", "number": ${a.number}${a.name ? `, "name": "${a.name}"` : ''}, plus tagline, look, bestFor, family, palette and pick like the base template.`,
    'When the files are written, reply with ONLY one JSON object: {"baseStyle": "<base id>", "name": "<name>", "summary": "<what you took from the source reel>"}',
  ].filter((l) => l !== '').join('\n');
}

/** What the agent adds to every prompt: the engine commands this Mac allows, and the paths they need. */
export function templateFooter(a) {
  const S = `out/${a.id}`;
  return [
    '',
    '## Tools on this Mac (the current folder is the job folder; studio/ is the engine, read only)',
    `- Copy a built-in template with its ids and module paths already changed: node studio/tools/studio.mjs styles fork <base id> ${a.id} --into out${a.name ? ` --name "${a.name}"` : ''}`,
    `- Module paths in kit.js and demo/scenes stay /studio/styles/${a.id}/... (never the base id). demo/reel.json keeps "style": "${a.id}".`,
    `- Look at the demo: node studio/tools/studio.mjs stills ${a.id} <6-10 times in seconds>   then LOOK at ${S}/demo/stills/sheet.jpg. Fix and look again (at most 3 rounds).`,
    `- Check it: node studio/tools/studio.mjs check ${a.id}   and fix its errors.`,
    '- The engine guides are in guide/ (engine.md, direction.md, styles-catalog.md, catalog.jpg). Use only fonts and engine modules that exist in studio/.',
    `- Write only inside ${S}/. No other commands, no web. Do not render videos: the agent renders the demo after you.`,
    '- Run each studio command alone (no && or ; chains, no cd), from the job folder, with the relative path node studio/tools/studio.mjs. Read files with the Read, Glob and Grep tools, not with ls or cat.',
    'Your final reply stays exactly what the output section above asks for.',
  ].join('\n');
}

export const TEMPLATE_SYSTEM = 'You build one new reel template for the CVR Studio engine by writing files in one folder. '
  + 'Copy the closest built-in template, change it to the source reel\'s design language, look at the stills, fix, and finish. '
  + 'Never copy logos, faces, watermarks, artwork or exact text. Never print, open or write keys. Never ask questions: decide.';

/** The guide written next to the engine guides (the server prompt names guide/STYLE-GUIDE.md). */
export const STYLE_GUIDE = `# How a CVR Studio template folder works

A template is one folder <id>/ with:
- style.json  id, number, name, look, tagline, bestFor, family, palette, fonts, transition, layers, captions, motion, audio, pick
- style.css   the template's look (loaded after the engine's base.css)
- kit.js      the template's components (import from /studio/engine/*.js; its own files as /studio/styles/<id>/...)
- STYLE.md    the guide Claude reads before making a reel in this template
- demo/       a working demo reel: reel.json ("style": "<id>"), demo.json (still times), scenes/index.js
- assets/     optional pictures the template draws with
Read a built-in example fully before you write: styles/<id>/. Engine rules: guide/engine.md and guide/direction.md.
`;

/** After Claude: the ids the engine relies on, fixed in place, and the required files. Returns the style.json object. */
/** True when the new template is still an unchanged copy of its base (same kit.js, style.css and demo scenes,
 *  after the ids are swapped). `studio check` cannot see this: a copy scores 100/100. */
export function sameAsBase(sdir, id, baseDir, baseId) {
  if (!baseId || !fs.existsSync(baseDir)) return false;
  const norm = (t) => t.split(baseId).join(id).replace(/\s+/g, ' ').trim();
  for (const rel of ['kit.js', 'style.css', path.join('demo', 'scenes', 'index.js')]) {
    const a = path.join(sdir, rel), b = path.join(baseDir, rel);
    if (!fs.existsSync(a) || !fs.existsSync(b)) return false;
    if (norm(fs.readFileSync(a, 'utf8')) !== norm(fs.readFileSync(b, 'utf8'))) return false;
  }
  return true;
}

export function fixIds(dir, id, number = 1000) {
  const sf = path.join(dir, 'style.json');
  let st;
  try { st = JSON.parse(fs.readFileSync(sf, 'utf8')); } catch { throw new JobError('bad_output', 'Claude did not write a valid style.json for the new template.'); }
  if (!st || typeof st !== 'object' || Array.isArray(st)) throw new JobError('bad_output', 'The new style.json is not an object.');
  let changed = false;
  if (st.id !== id) { st.id = id; changed = true; }
  if (!Number.isInteger(st.number) || st.number < 1000) { st.number = number; changed = true; }
  if (typeof st.name !== 'string' || !st.name.trim()) { st.name = 'New template'; changed = true; }
  if (changed) fs.writeFileSync(sf, JSON.stringify(st, null, 2) + '\n');
  const rf = path.join(dir, 'demo', 'reel.json');
  if (fs.existsSync(rf)) {
    let reel;
    try { reel = JSON.parse(fs.readFileSync(rf, 'utf8')); } catch { throw new JobError('bad_output', 'The demo reel.json of the new template is not valid JSON.'); }
    if (reel.style !== id) { reel.style = id; fs.writeFileSync(rf, JSON.stringify(reel, null, 2) + '\n'); }
  }
  const miss = REQUIRED.filter((f) => !fs.existsSync(path.join(dir, f)));
  if (miss.length) throw new JobError('bad_output', `The new template is missing ${miss.join(', ')}.`);
  return st;
}

/** `studio check` output → {score, errors, warns, errorLines, warnLines} (null when there is no score line). */
export function parseCheck(out) {
  const s = String(out || '');
  const m = /Score (\d{1,3})\/100[^\n]*?(\d+) error\(s\), (\d+) warning\(s\)/.exec(s);
  if (!m) return null;
  const pick = (icon) => s.split('\n').filter((l) => l.startsWith(`- ${icon} `)).map((l) => l.slice(4).trim().slice(0, 300)).slice(0, 20);
  return { score: +m[1], errors: +m[2], warns: +m[3], errorLines: pick('✗'), warnLines: pick('!') };
}

/** The job folder as Claude's and the engine's workspace (frames/ is there already). Returns {out, extra}. */
export function makeWorkspace(P, dir, id) {
  const S = studioDir(P);
  const link = (target, name) => { const p = path.join(dir, name); fs.rmSync(p, { recursive: true, force: true }); fs.symlinkSync(target, p); };
  fs.mkdirSync(path.join(dir, '.studio'), { recursive: true, mode: 0o700 });
  link(S, 'studio');
  link(path.join(S, 'styles'), 'styles');
  const guide = path.join(dir, 'guide');
  fs.rmSync(guide, { recursive: true, force: true });
  fs.mkdirSync(guide);
  try { for (const f of fs.readdirSync(path.join(S, 'guides'))) fs.symlinkSync(path.join(S, 'guides', f), path.join(guide, f)); } catch { /* an engine without guides */ }
  if (!fs.existsSync(path.join(guide, 'STYLE-GUIDE.md'))) fs.writeFileSync(path.join(guide, 'STYLE-GUIDE.md'), STYLE_GUIDE);
  const out = path.join(dir, 'out');
  fs.rmSync(path.join(out, id), { recursive: true, force: true });
  fs.mkdirSync(out, { recursive: true });
  return { out, sdir: path.join(out, id), extra: { STUDIO_EXTRA_STYLES: out } };
}

async function prepare(ctx, d) {
  const key = ctx.secrets.elevenKey || null;
  if (!isExecutable(ctx.P.ffmpeg) || !isExecutable(ctx.P.ffprobe)) throw new JobError('unavailable', 'ffmpeg is not installed on this Mac.');
  ctx.progress('downloading', 'Downloading the source reel', 2);
  const src = await download(d.input, ctx.dir, { signal: ctx.signal });
  const info = await probe(ctx.P, src, { signal: ctx.signal });
  ctx.log?.('info', `Source reel: ${info.durationSec} s${info.width ? `, ${info.width}×${info.height}` : ''}`);
  ctx.progress('extracting', 'Reading the reel (frames, audio, cuts)', 5);
  const { frames, scenes } = await extract(ctx, src, info);
  fs.rmSync(src, { force: true });
  const colors = frames.length ? await sampleColors(ctx, frames).catch((e) => { if (e instanceof JobError) throw e; return null; }) : null;
  let transcript = null, tlang = null;
  const audio = path.join(ctx.dir, 'audio.mp3');
  if (key && fs.existsSync(audio) && fs.statSync(audio).size > 0) {
    ctx.progress('transcribing', 'Transcribing the voice (ElevenLabs)', 8);
    ({ text: transcript, lang: tlang } = await transcribe(ctx, audio, key));
  }
  if (frames.length) {
    ctx.progress('extracting', 'Uploading frames', 9);
    await ctx.upload(frames.map((f) => ({ name: path.basename(f), kind: 'frame', path: path.join(ctx.dir, f), contentType: 'image/jpeg' })));
  }
  const prepared = {
    durationSec: info.durationSec, hasAudio: info.hasAudio, width: info.width, height: info.height, sceneCount: scenes, frames,
    transcript, transcriptLang: transcript ? tlang : null,
  };
  if (colors) prepared.colors = colors;
  return prepared;
}

/** A step whose {wait} means "carry on" here. Returns {claude} | {} ; {fail} throws; {done} returns {done:true}. */
async function stepOn(ctx, step, data) {
  const reply = (await ctx.step(step, data)) || {};
  if (reply.fail) throw new ServerFail(reply.fail);
  return reply;
}

async function studio(ctx, extra, args, { timeoutMs, label, allowFail = false }) {
  const { P, dir } = ctx;
  const r = await runProcess(path.join(P.nodeDir, 'node'), [path.join(dir, 'studio', 'tools', 'studio.mjs'), ...args], {
    cwd: dir, env: studioEnv(P, dir, extra), timeoutMs, signal: ctx.signal, onSpawn: ctx.onSpawn,
  });
  if (r.aborted) throw new JobError('canceled', 'Canceled.');
  if (r.timedOut) throw new JobError('timeout', `${label} timed out.`);
  if (r.code !== 0 && !allowFail) {
    const tail = (r.stderr || r.stdout || '').trim().split('\n').slice(-3).join(' | ');
    throw new JobError('bad_output', mask(`${label} failed: ${tail}`).split(dir).join('<job>').slice(0, 500));
  }
  return r;
}

/** The Claude spec the agent runs: the server's prompt (or the agent's brief) + this Mac's tools; preset template. */
export function templateSpec(a, spec, prepared, { repair = false } = {}) {
  const s = spec && typeof spec === 'object' ? spec : {};
  const brief = typeof s.prompt === 'string' && s.prompt.trim() ? s.prompt : templateBrief(a, prepared);
  const min = repair ? REPAIR_TIMEOUT_SEC : TEMPLATE_TIMEOUT_SEC;
  return {
    preset: 'template', model: s.model || a.model, styleId: a.id,
    system: typeof s.system === 'string' && s.system.trim() ? s.system : TEMPLATE_SYSTEM,
    prompt: `${brief}\n${templateFooter(a)}`,
    timeoutSec: Math.min(MAX_TEMPLATE_TIMEOUT_SEC, Math.max(min, +s.timeoutSec || 0)),
  };
}

export async function run(ctx) {
  const { P, dir } = ctx;
  const d = ctx.data || {};
  const a = templateArgs(d);
  const log = (kind, text) => { if (typeof ctx.log === 'function') ctx.log(kind, text); };
  if (!isExecutable(path.join(P.nodeDir, 'node')) || !fs.existsSync(path.join(studioDir(P), 'tools', 'fork.mjs'))) {
    throw new JobError('unavailable', 'The CVR Studio engine on this Mac cannot make templates yet. Run the agent setup again.');
  }
  if (!fs.existsSync(path.join(studioDir(P), 'node_modules', 'playwright', 'package.json'))) {
    throw new JobError('unavailable', 'The CVR Studio engine has no render tools yet. Run the agent setup again.');
  }

  // 1. prepare, as inspire
  const prepared = await prepare(ctx, d);
  let reply = d.claude && typeof d.claude === 'object' ? { claude: d.claude } : await stepOn(ctx, 'prepared', prepared);
  if (reply.done) return;
  if (!reply.claude) throw new JobError('internal', 'The server sent no Claude spec for the template.');

  // 2-3. Claude writes out/<id>/, the agent checks it; the server may ask for one repair pass
  const { out, sdir, extra } = makeWorkspace(P, dir, a.id);
  let check = null;
  for (let round = 0; ; round++) {
    if (round >= MAX_ROUNDS) throw new JobError('bad_output', 'The new template did not pass the engine check.');
    ctx.progress('compose', round ? 'Claude is fixing the template' : 'Claude is building the new template', round ? 62 : 12);
    const spec = templateSpec(a, reply.claude, prepared, { repair: round > 0 });
    let r;
    try {
      r = await runClaude(spec, {
        P, jobDir: dir, env: extra, signal: ctx.signal, onSpawn: ctx.onSpawn, authCheck: ctx.authCheck, ai: ctx.ai,
        onLog: (kind, text) => log(kind === 'tool' ? 'tool' : 'claude', String(text).split(dir).join('<job>')),
      });
    } catch (e) {
      if (e && e.usage) { ctx.claudeUsage = addUsage(ctx.claudeUsage, e.usage); e.usage = ctx.claudeUsage; }
      throw e;
    }
    ctx.claudeUsage = addUsage(ctx.claudeUsage, r.usage);
    reply = await stepOn(ctx, 'claude_result', { text: r.text, model: r.model, provider: r.provider || 'claude', ...(ctx.claudeUsage ? { usage: ctx.claudeUsage } : {}) });
    if (reply.done) return;
    if (reply.claude) continue;   // the server wants another pass straight away
    if (!fs.existsSync(path.join(sdir, 'style.json'))) throw new JobError('bad_output', 'Claude did not write the new template folder.');

    ctx.progress('check', 'Checking the template', 66);
    let errors = [], warns = [];
    try { fixIds(sdir, a.id, a.number); } catch (e) { if (e.type !== 'bad_output') throw e; errors = [e.message]; }
    if (!errors.length) {
      const c = await studio(ctx, extra, ['check', a.id], { timeoutMs: 10 * 60_000, label: 'check', allowFail: true });
      check = parseCheck(c.stdout);
      if (!check) errors = [mask((c.stderr || c.stdout || 'the check did not run').trim().split('\n').slice(-3).join(' | ')).split(dir).join('<job>').slice(0, 300)];
      else { errors = check.errorLines.length ? check.errorLines : (check.errors ? [`${check.errors} error(s)`] : []); warns = check.warnLines; }
    }
    if (!errors.length) {
      let base = '';
      try { base = String(JSON.parse((r.text.match(/\{[\s\S]*\}/) || ['{}'])[0]).baseStyle || ''); } catch { base = ''; }
      if (/^[a-z0-9-]{1,40}$/.test(base) && sameAsBase(sdir, a.id, path.join(studioDir(P), 'styles', base), base)) {
        errors = [`The template is still an unchanged copy of ${base}: change kit.js, style.css and the demo scenes to match the source reel's design.`];
      }
    }
    const ok = !errors.length;
    log(ok ? 'info' : 'warn', check ? `Template check: ${check.score}/100, ${check.errors} error(s), ${check.warns} warning(s)` : `Template check failed: ${errors[0]}`);
    reply = await stepOn(ctx, 'checked', { ok, ...(check ? { score: check.score } : {}), errors, warns });
    if (reply.done) return;
    if (reply.claude) continue;   // a repair pass
    if (!ok) throw new JobError('bad_output', `The new template did not pass the engine check: ${errors.slice(0, 3).join('; ')}`.slice(0, 500));
    break;
  }

  // 4. demo, bundle, upload, complete
  ctx.progress('render', 'Rendering the demo and preview', 72);
  await studio(ctx, extra, ['demo', a.id], { timeoutMs: ctx.t.renderTimeoutMs, label: 'demo' });
  const ref = path.join(sdir, 'reference');
  for (const [f] of MEDIA) if (!fs.existsSync(path.join(ref, f))) throw new JobError('bad_output', `The demo render made no ${f}.`);
  ctx.progress('uploading', 'Packing the template', 92);
  const bundle = path.join(dir, 'bundle.tar.gz');
  await packStyle(out, a.id, bundle, { signal: ctx.signal });
  const sha256 = sha256File(bundle);
  const sizeBytes = fs.statSync(bundle).size;
  const media = MEDIA.map(([f, contentType]) => {
    const dst = path.join(dir, f); fs.rmSync(dst, { force: true }); fs.copyFileSync(path.join(ref, f), dst);
    return { name: f, kind: 'template', path: dst, contentType };
  });
  ctx.setStatus('uploading');
  ctx.progress('uploading', 'Uploading the template', 95);
  await ctx.upload([{ name: 'bundle.tar.gz', kind: 'template', path: bundle, contentType: 'application/gzip' }, ...media]);
  const styleJson = JSON.parse(fs.readFileSync(path.join(sdir, 'style.json'), 'utf8'));
  const result = {
    templateId: a.id, sha256, sizeBytes,
    check: check ? { ok: !check.errors, score: check.score, errors: check.errorLines, warns: check.warnLines } : null,
    style: JSON.stringify(styleJson).length <= MAX_STYLE_JSON ? styleJson : { id: a.id, number: styleJson.number, name: styleJson.name },
  };
  if (ctx.claudeUsage) result.usage = ctx.claudeUsage;
  log('result', `Template ${a.id} (${styleJson.name}): bundle ${(sizeBytes / 1048576).toFixed(1)} MB, sha256 ${sha256.slice(0, 12)}`);
  await ctx.complete(result);
  ctx.removeWorkDir();
}
