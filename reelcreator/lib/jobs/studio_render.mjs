// studio_render: a reel with a CVR Studio template (docs/STUDIO-ENGINE-GOAL.md in the SaaS repo, phase 3).
// The render job (lib/jobs/render.mjs) hands over here when data.style is a CVR Studio style
// (<ROOT>/engine/studio/styles/<id>/style.json). Same lease data, same outputs (video.mp4, cover.jpg, captions.srt).
//
// <job>/ws/                 the job's CVR Studio workspace (STUDIO_WORKSPACE)
//   studio -> <ROOT>/engine/studio     a link to the engine, never written
//   .studio/              this job's settings (empty: no keys are ever written here)
//   videos/reel/            the project: reel.json, script.txt, scenes/, build/, out/
//
// Steps: studio new → script.txt → (voice, when there is a voice and an ElevenLabs key) → Claude (preset studio) writes
// scenes/index.js from the template demo and looks at its stills → studio render --final → studio export → upload.
// The ElevenLabs key reaches only the voice step (ELEVENLABS_API_KEY), never Claude.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { runProcess, wrapperEnv, isExecutable } from '../env.mjs';
import { runClaude, JobError, addUsage } from '../claude.mjs';
import { mask } from '../mask.mjs';
import { cleanScript, cleanBrand, sanitizeTitle, finish, logoPlacement } from './render.mjs';
import { makeReelFiles } from '../encode.mjs';
import { MAX_LEN_SEC, lenTimeoutMs, lenTimeoutSec } from './common.mjs';
import { cleanKit, fetchKit, applyHostToReel, applyLogoToReel, kitPrompt, BRAND_GUIDE, MAX_KIT_CLIPS_USED } from './kit.mjs';
import { cleanCustomStyle, ensureCustomStyle, CUSTOM_ID } from './custom_style.mjs';
import { cleanVisuals, visualsPrompt, fromStudioScan } from './presence.mjs';
import { loadRegistry, resolveModules, isOn, filterKit, writeModulesMd, applyReelSwitches, modulesPromptLine, legacyVisualKeys, runChecks, presenceCheck, applyPencilHandToReel } from './modules.mjs';

const STYLE_ID = /^[a-z0-9][a-z0-9-]{0,63}$/;
const LANGS = { hinglish: 'hinglish', hi: 'hi', en: 'en' };
const NAME = 'reel';

export const studioDir = (P) => path.join(P.engineDir, 'studio');

/**
 * True when `style` is one of the CVR Studio templates installed on this Mac, or a custom template whose bundle comes
 * with the lease (`customStyle` {id, ...} with id === style; the engine must be installed).
 */
export function isStudioStyle(P, style, customStyle = null) {
  if (!P || typeof P.engineDir !== 'string' || typeof style !== 'string' || !STYLE_ID.test(style)) return false;
  if (customStyle && typeof customStyle === 'object' && customStyle.id === style && CUSTOM_ID.test(style)) {
    return fs.existsSync(path.join(studioDir(P), 'tools', 'studio.mjs'));
  }
  return fs.existsSync(path.join(studioDir(P), 'styles', style, 'style.json'));
}

// Blender HD 3D (templates with requires.blender, e.g. 3d-story). The same checks as `studio blender doctor`
// (engine studio/tools/blender.mjs blenderStatus), done with files only: no network, no Blender process.
// The engine installs everything in one per-user folder (`studio blender setup`, or `setup.sh install --with-3d`).
// Keep these lists in step with blender.mjs (PACKS, PH_TEX, PH_HDRI).
const B_PACKS = ['makehuman_system_assets', 'shoes01', 'faceunits01'];
const B_TEX = ['blue_plaster_weathered', 'wood_table_worn', 'worn_planks', 'fabric_pattern_07', 'brown_leather', 'dry_ground_01', 'distressed_painted_planks', 'blue_metal_plate'];
const B_HDRI = ['versveldpas'];
const bver = (s) => (String(s).match(/\d+/g) || []).map(Number).reduce((a, n, i) => a + n / 1000 ** i, 0);
const bSupported = (v) => !!v && bver(v) >= bver('4.2') && bver(v) < bver('5.0');
const hasFiles = (dir, n) => { try { return fs.readdirSync(dir).filter((f) => !f.endsWith('.part')).length >= n; } catch { return false; } };

/** The engine's 3D folder as a job sees it (job processes get no CVR_STUDIO_DATA: always the default). */
export const blenderDataRoot = (home = os.homedir()) => path.join(home, 'Library', 'Application Support', 'CVR Studio');

/** Is Blender HD 3D ready for the engine on this Mac? { ok, exe, ver, why }. Never throws. */
export function blenderStatus({ home = os.homedir() } = {}) {
  const data = blenderDataRoot(home);
  // the Blenders a job's engine can find (its PATH has no Blender): the managed 4.5 LTS first, then /Applications
  let found = null;
  for (const app of [path.join(data, 'Blender.app'), '/Applications/Blender.app']) {
    const exe = path.join(app, 'Contents', 'MacOS', 'Blender');
    if (!isExecutable(exe)) continue;
    let ver = null;
    try { ver = (/<key>CFBundleShortVersionString<\/key>\s*<string>(\d+\.\d+)/.exec(fs.readFileSync(path.join(app, 'Contents', 'Info.plist'), 'utf8')) || [])[1] || null; } catch { /* no plist */ }
    if (bSupported(ver)) { found = { exe, ver }; break; }
    found ??= { exe, ver };
  }
  if (!found) return { ok: false, why: 'Blender is not installed' };
  if (!bSupported(found.ver)) return { ok: false, ...found, why: `Blender ${found.ver || '?'} is not 4.2-4.x` };
  const portable = path.join(path.dirname(found.exe), 'portable');
  const base = fs.existsSync(portable) ? portable : path.join(home, 'Library', 'Application Support', 'Blender', found.ver);
  const miss = [];
  if (!fs.existsSync(path.join(base, 'extensions', 'blender_org', 'mpfb'))) miss.push('MPFB');
  const mdata = path.join(base, 'extensions', '.user', 'blender_org', 'mpfb', 'data');
  for (const k of B_PACKS) {
    if (fs.existsSync(path.join(mdata, 'packs', k + '.json'))) continue;
    if (k === 'makehuman_system_assets' && hasFiles(path.join(mdata, 'skins'), 5)) continue;
    miss.push(k);
  }
  const ph = path.join(data, 'blender-assets', 'polyhaven');
  if (!B_TEX.every((t) => hasFiles(path.join(ph, 'tex', t), 2))) miss.push('textures');
  if (!B_HDRI.every((t) => hasFiles(path.join(ph, 'hdri', t), 1))) miss.push('sky');
  return miss.length ? { ok: false, ...found, why: `missing: ${miss.join(', ')}` } : { ok: true, ...found, why: '' };
}

// 3d-story (Blender HD 3D): on. Set false to hide it everywhere (caps) and refuse its jobs.
export const STUDIO_3D_ENABLED = false;
const needsBlender = (st) => !!(st && st.requires && st.requires.blender);
// shots: Claude renders them fast (draft) to build the reel; the agent renders them again in HD before the final render
const SHOT_NAME = /^[a-z0-9][a-z0-9-]{0,40}$/;
const SHOT_TIMEOUT_MS = 90 * 60_000;

/** The environment for every studio command: our Node and ffmpeg, the shared Chromium, this job's workspace. */
export function studioEnv(P, ws, extra = {}) {
  return wrapperEnv({
    PATH: [P.nodeDir, path.dirname(P.ffmpeg), '/usr/bin', '/bin', '/usr/sbin', '/sbin'].join(':'),
    PLAYWRIGHT_BROWSERS_PATH: path.join(P.root, 'runtime', 'ms-playwright'), PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD: '1',
    STUDIO_WORKSPACE: ws, ...extra,
  });
}

/** Lease data → the checked values this job uses (the API validated already; argv and files see only these). */
export function studioArgs(d) {
  const bad = (m) => new JobError('invalid_request', m);
  if (typeof d.style !== 'string' || !STYLE_ID.test(d.style)) throw bad('unknown style');
  const lang = d.lang == null ? 'hinglish' : d.lang;
  if (!Object.hasOwn(LANGS, lang)) throw bad('lang must be hinglish, hi or en');
  const lenSec = d.lenSec == null ? 30 : d.lenSec;
  if (!Number.isInteger(lenSec) || lenSec < 10 || lenSec > MAX_LEN_SEC) throw bad(`lenSec must be an integer 10..${MAX_LEN_SEC}`);
  let voiceId = null;
  if (d.voiceId != null && d.voiceId !== '') {
    if (typeof d.voiceId !== 'string' || !/^[A-Za-z0-9]{1,64}$/.test(d.voiceId)) throw bad('invalid voiceId');
    voiceId = d.voiceId;
  }
  const model = d.model == null || d.model === '' ? 'opus' : d.model;
  if (!['opus', 'sonnet', 'haiku'].includes(model)) throw bad('model must be opus, sonnet or haiku');
  const theme = d.theme && typeof d.theme === 'object' && !Array.isArray(d.theme) && d.theme.base ? { base: d.theme.base } : null;
  return { style: d.style, lang: LANGS[lang], lenSec, voiceId, title: sanitizeTitle(d.title), brand: cleanBrand(d.brand), model, draft: d.draft === true, theme };
}

/** What Claude is asked to do. Everything it needs is in the workspace; the user is not there to answer. */
export function studioPrompt(a, { voiced, blender = false, styleRel = null, kit = '', modules = false }) {
  const S = styleRel || `studio/styles/${a.style}`;
  const P = `videos/${NAME}`;
  const B = `node studio/tools/studio.mjs blender`;
  const shots = !blender ? [] : [
    '',
    `This template is HD 3D: Blender is installed and ready (skip STYLE.md step 0: no doctor, setup or bench). Copy the shot scripts in ${S}/demo/shots/.`,
    `- Write one shot script per shot: ${P}/shots/<name>.py (name: lowercase letters, digits, dashes). 2-3.5 s per shot, at most 8 shots.`,
    `- Preview each shot: ${B} render ${P} ${P}/shots/<name>.py --still 1.5   and LOOK at the frame it prints. Fix and look again.`,
    `- Then render each shot FAST: ${B} render ${P} ${P}/shots/<name>.py --seconds <s> --at <start in the reel> --quality draft`,
    '  (one shot at a time, never in parallel or in the background; give the Bash tool a timeout of 600000 ms).',
    `- Write ${P}/shots/plan.json: [{"name": "<name>", "script": "shots/<name>.py", "seconds": <s>, "at": <start in the reel>}, ...].`,
    `  After you, the agent renders every shot in plan.json again in HD (${a.draft ? 'not this time: this reel is a draft' : 'about 10-60 minutes'}). Never render with --quality hd or ultra yourself.`,
    `- ${B} check ${P}   reports dark or missing frames: fix the shot and render it again.`,
  ];
  return [
    `Make one finished reel with the CVR Studio engine, in the template "${a.style}". You work alone: nobody can answer questions, so decide and go.`,
    '',
    'Read first, in this order:',
    '1. studio/SKILL.md (the workflow; skip the setup, style-picking, voice and export steps: they are done for you or done after you).',
    `2. ${S}/STYLE.md fully, and LOOK at ${S}/reference/sheet.jpg.`,
    `3. The template: ${S}/demo/scenes/index.js. Copy its structure, its kit calls and its look closely: this reel must look like the template.`,
    '4. studio/guides/engine.md and studio/guides/direction.md.',
    kit ? `5. ${BRAND_GUIDE} (this reel has a brand kit, listed below: follow that guide).` : '',
    modules ? `${kit ? 6 : 5}. ${modulesPromptLine(`videos/${NAME}/MODULES.md`)}` : '',
    '',
    `The project is videos/${NAME}/. Its script is videos/${NAME}/script.txt (the user's words: keep their meaning, language and order).`,
    voiced
      ? `There is a voice-over: videos/${NAME}/build/word_index.txt is your timeline. Cue every beat on its word ('w:N', '"word"').`
      : `There is no voice-over: time every beat in seconds, set "duration" in videos/${NAME}/reel.json to about ${a.lenSec} seconds, and show the script's words on screen (style captions stay off).`,
    `Language: ${a.lang === 'hinglish' ? 'Hinglish (Hindi in Roman letters)' : a.lang === 'hi' ? 'Hindi' : 'English (India)'}. Length: about ${a.lenSec} s.`,
    a.brand && a.brand.handle ? `End card: show the handle @${a.brand.handle}${a.brand.cta ? ` and the call to action "${a.brand.cta}"` : ''}.` : '',
    a.title ? `Title of the reel: ${a.title}.` : '',
    '',
    ...shots,
    ...(kit ? [kit, ''] : []),
    `Write videos/${NAME}/scenes/index.js (more files in videos/${NAME}/scenes/ are fine). Then:`,
    `- Run: node studio/tools/studio.mjs stills videos/${NAME} <6-10 times in seconds>   and LOOK at videos/${NAME}/stills/sheet.jpg.`,
    `- Fix what looks wrong (overlaps, text outside the safe area, empty frames, frozen beats) and look again. At most 3 rounds.`,
    `- Run: node studio/tools/studio.mjs check videos/${NAME}   and fix its errors.`,
    '- Bash allows only these studio commands, one per call: no && or ; chains, no cd, no other shell tools. Read files with the Read, Glob and Grep tools.',
    blender ? 'Do not render the reel, mix or export, and do not run any other studio command: the agent does that after you.'
      : 'Do not render, mix or export, and do not run any other studio command: the agent does that after you.',
    kit ? 'Never invent numbers, prices or results.' : 'Never invent numbers, prices or results. Use no real brand logos or real people.',
    'When the reel is ready, reply with one line: DONE and the beat count.',
  ].filter((l) => l !== '').join('\n');
}

/** The studio Claude step's timeoutSec: 30 min for a reel up to 60 s (Auto / 0 / missing too), then in proportion up
 *  to 1 h (a 2-3 min reel); a Blender 3D template always 1 h. Never under the 30 min base. */
export function studioTimeoutSec(lenSec, { blender = false } = {}) {
  return blender ? 3600 : lenTimeoutSec(1800, lenSec, 3600);
}

async function studio(ctx, ws, args, { extra = {}, timeoutMs, label } = {}) {
  const { P } = ctx;
  const r = await runProcess(path.join(P.nodeDir, 'node'), [path.join(ws, 'studio', 'tools', 'studio.mjs'), ...args], {
    cwd: ws, env: studioEnv(P, ws, { ...(ctx.studioExtra || {}), ...extra }), timeoutMs: timeoutMs ?? ctx.t.renderTimeoutMs, signal: ctx.signal, onSpawn: ctx.onSpawn,
  });
  if (r.aborted) throw new JobError('canceled', 'Canceled.');
  if (r.timedOut) throw new JobError('timeout', `${label || args[0]} timed out.`);
  if (r.code !== 0) {
    const tail = (r.stderr || r.stdout || '').trim().split('\n').slice(-3).join(' | ');
    throw new JobError('internal', mask(`${label || args[0]} failed: ${tail}`).split(ws).join('<ws>').slice(0, 500));
  }
  return r;
}

export async function run(ctx) {
  const { P, dir } = ctx;
  const d = ctx.data || {};
  const a = studioArgs(d);
  if (!isExecutable(path.join(P.nodeDir, 'node')) || !fs.existsSync(path.join(studioDir(P), 'tools', 'studio.mjs'))) {
    throw new JobError('unavailable', 'The CVR Studio engine is not installed on this Mac. Run the agent setup again.');
  }
  if (!fs.existsSync(path.join(studioDir(P), 'node_modules', 'playwright', 'package.json'))) {
    throw new JobError('unavailable', 'The CVR Studio engine has no render tools yet. Run the agent setup again.');
  }
  const reg = loadRegistry(P.engineDir);
  const kitAll = cleanKit(d.kit);
  const mods = resolveModules(d, reg, kitAll);   // data.modules (ON modules), else the legacy fields
  const kit = filterKit(kitAll, mods);           // modules mode: no file of an OFF module
  const custom = cleanCustomStyle(d.customStyle, a.style);
  const log = (kind, text) => { if (typeof ctx.log === 'function') ctx.log(kind, text); };
  // a custom template: its bundle is cached under <ROOT>/state/custom-styles and the engine finds it (STUDIO_EXTRA_STYLES)
  let styleDirPath = path.join(studioDir(P), 'styles', a.style);
  ctx.studioExtra = {};
  if (custom) {
    ctx.progress('new', 'Getting the custom template', 1);
    const c = await ensureCustomStyle(P, custom, { signal: ctx.signal, log });
    styleDirPath = c.dir;
    ctx.studioExtra = { STUDIO_EXTRA_STYLES: c.extra };
  }
  if (!fs.existsSync(path.join(styleDirPath, 'style.json'))) throw new JobError('invalid_request', 'unknown style');
  const st = JSON.parse(fs.readFileSync(path.join(styleDirPath, 'style.json'), 'utf8'));
  const blender = needsBlender(st);
  if (blender && !STUDIO_3D_ENABLED) throw new JobError('unavailable', `The template "${st.name}" is not available yet. Pick another template.`);
  if (blender) {
    const b = blenderStatus();
    if (!b.ok) throw new JobError('unavailable', `The template "${st.name}" needs Blender HD 3D, which is not ready on this Mac (${b.why}). Run the agent setup with --with-3d, or pick another template.`);
  }
  const script = cleanScript(d.scriptText);

  // the workspace
  const ws = path.join(dir, 'ws');
  fs.rmSync(ws, { recursive: true, force: true });
  fs.mkdirSync(path.join(ws, '.studio'), { recursive: true, mode: 0o700 });
  fs.symlinkSync(studioDir(P), path.join(ws, 'studio'));
  let styleRel = null;
  if (custom) {   // Claude reads the custom template at custom-styles/<id>/ (a link to the cached folder, never written)
    fs.mkdirSync(path.join(ws, 'custom-styles'));
    fs.symlinkSync(styleDirPath, path.join(ws, 'custom-styles', a.style));
    styleRel = `custom-styles/${a.style}`;
  }
  log('info', `CVR Studio: template ${a.style} (${st.name}), ${a.lenSec} s, ${a.lang}${a.voiceId ? ', ElevenLabs voice' : ''}${blender ? ', Blender HD 3D' : ''}`);

  ctx.progress('new', 'Preparing the template', 2);
  await studio(ctx, ws, ['new', NAME, '--style', a.style, '--lang', a.lang], { timeoutMs: 60_000, label: 'new' });
  const proj = path.join(ws, 'videos', NAME);
  fs.writeFileSync(path.join(proj, 'script.txt'), script, { mode: 0o600 });
  fs.rmSync(path.join(proj, 'scenes', '01-hook.js'), { force: true });   // the engine's starter scene: Claude writes index.js
  if (writeModulesMd(mods, proj, { engineDir: P.engineDir, reg })) {
    const sw = applyReelSwitches(proj, mods);
    log('info', `Modules on: ${mods.on.map((m) => m.id).join(', ') || 'none'}${sw.length ? ` (off in reel.json: ${sw.join(', ')})` : ''}`);
  }

  // the project kit: files into assets/kit/, the host look into reel.json, up to 3 clips as footage
  const footage = [];
  let logoMark = null;
  if (kit) {
    ctx.progress('new', 'Getting the project kit', 4);
    await fetchKit(kit, proj, { signal: ctx.signal });
    if (applyHostToReel(proj, kit.host)) log('info', 'Kit: host look set in reel.json');
    // the corner logo: the engine draws it at the module's position and size (modules mode, logo ON)
    if (mods.mode === 'modules' && isOn(mods, 'logo')) {
      logoMark = applyLogoToReel(proj, kit, logoPlacement(d));
      if (logoMark) log('info', `Kit: corner logo ${logoMark.position}, ${logoMark.size}`);
    }
    for (const f of kit.files.filter((x) => x.kind === 'clip').slice(0, MAX_KIT_CLIPS_USED)) {
      try {
        await studio(ctx, ws, ['footage', 'add', NAME, path.join(proj, f.rel), '--name', f.name, '--to', '15'], { timeoutMs: 5 * 60_000, label: `footage ${f.name}` });
        footage.push(f.name);
      } catch (e) { if (e.type === 'canceled') throw e; log('warn', `Kit clip ${f.name} could not be added: ${e.message}`); }
    }
    log('info', `Kit: ${kit.files.length} file(s)${kit.host ? ', host look' : ''}${footage.length ? `, ${footage.length} clip(s) as footage` : ''}`);
  }
  // the pencil hand (module pencil_hand ON): the engine draws the hand, the paper and the graphite (reel.json pencilHand)
  const pencil = applyPencilHandToReel(proj, mods, kit);
  if (pencil) log('info', `Pencil hand: ${pencil.hand === 'drawn' ? 'drawn hand' : 'photo hand'}, ${pencil.paper} paper, ${pencil.speed}${pencil.flip ? ', left hand' : ''}`);
  // voice (optional): the key goes to this one process only
  const key = ctx.secrets.elevenKey || '';
  let voiced = false;
  if (a.voiceId && key) {
    const rf = path.join(proj, 'reel.json'), reel = JSON.parse(fs.readFileSync(rf, 'utf8'));
    reel.voice = { ...(reel.voice || {}), voice_id: a.voiceId };
    fs.writeFileSync(rf, JSON.stringify(reel, null, 2) + '\n');
    ctx.progress('voice', 'Recording the voice-over', 6);
    await studio(ctx, ws, ['voice', NAME], { extra: { ELEVENLABS_API_KEY: key }, timeoutMs: lenTimeoutMs(10 * 60_000, a.lenSec), label: 'voice' });
    voiced = fs.existsSync(path.join(proj, 'build', 'words.json'));
  } else if (a.voiceId) log('warn', 'Voice requested but no ElevenLabs key on this Mac: the reel has music and on-screen text only.');

  // Claude writes the scenes from the template, and looks at them
  ctx.progress('compose', 'Claude is building the scenes from the template', 10);
  // a 3D template: Claude also writes, previews and draft-renders the Blender shots, so it gets the longer limit
  const modular = mods.mode === 'modules';
  const visuals = modular ? null : cleanVisuals(d.visuals, legacyVisualKeys(reg));   // legacy: what the reel shows
  const kitText = kitPrompt(kit, a.style, { footage, theme: a.theme, modules: modular, logoMark }) + visualsPrompt(visuals, 'studio/guides/modules/', legacyVisualKeys(reg));
  const spec = { preset: 'studio', model: a.model, prompt: studioPrompt(a, { voiced, blender, styleRel, kit: kitText, modules: modular }), system: STUDIO_SYSTEM, timeoutSec: studioTimeoutSec(a.lenSec, { blender }) };
  const claudeOpts = {
    P, jobDir: ws, env: ctx.studioExtra, signal: ctx.signal, onSpawn: ctx.onSpawn, authCheck: ctx.authCheck, ai: ctx.ai,
    onLog: (kind, text) => log(kind === 'tool' ? 'tool' : 'claude', String(text).split(ws).join('<ws>')),
  };
  const r = await runClaude(spec, claudeOpts);
  if (r.usage) ctx.claudeUsage = r.usage;
  const scenes = path.join(proj, 'scenes', 'index.js');
  const tpl = path.join(studioDir(P), 'engine', 'template', 'scenes', 'index.js');
  if (!fs.existsSync(scenes) || (fs.existsSync(tpl) && fs.readFileSync(scenes, 'utf8') === fs.readFileSync(tpl, 'utf8'))) {
    throw new JobError('bad_output', 'Claude did not write the scenes of the reel.');
  }
  // the checks of the ON modules (characters: the pose files in the scenes, then the level). Never fatal.
  const checks = await runChecks(checkEnv(ctx, ws, proj, kit, { spec, claudeOpts, log }), mods);
  const presenceCheck = checks.characters && checks.characters.level ? checks.characters : null;   // the legacy field

  // 3D: every shot again in HD (Claude rendered drafts), then the polish check (logged, never fatal)
  if (blender && !a.draft) {
    const plan = shotPlan(proj);
    if (!plan.length) throw new JobError('bad_output', 'Claude did not render the 3D shots of the reel.');
    for (const [i, sh] of plan.entries()) {
      ctx.progress('shots', `Rendering 3D shot ${i + 1} of ${plan.length} in HD`, 30 + Math.round(28 * i / plan.length));
      await studio(ctx, ws, ['blender', 'render', NAME, path.join(proj, sh.script), '--name', sh.name, '--seconds', String(sh.seconds),
        ...(sh.at != null ? ['--at', String(sh.at)] : []), '--quality', 'hd'], { timeoutMs: SHOT_TIMEOUT_MS, label: `3D shot ${sh.name}` });
    }
    try { await studio(ctx, ws, ['blender', 'check', NAME], { timeoutMs: 10 * 60_000, label: 'blender check' }); }
    catch (e) { if (e.type === 'canceled') throw e; log('warn', `3D check: ${e.message}`); }
  }

  // render, mix and export
  ctx.progress('render', 'Rendering', 60);
  const workers = ctx.t.renderWorkers ? ['--workers', String(ctx.t.renderWorkers)] : [];
  await studio(ctx, ws, ['render', NAME, ...(a.draft ? [] : ['--final']), ...workers], { timeoutMs: lenTimeoutMs(ctx.t.renderTimeoutMs, a.lenSec), label: 'render' });
  ctx.progress('export', 'Exporting', 92);
  await studio(ctx, ws, ['export', NAME], { timeoutMs: lenTimeoutMs(10 * 60_000, a.lenSec), label: 'export' });

  const out = path.join(proj, 'out');
  const files = fs.existsSync(out) ? fs.readdirSync(out) : [];
  const pick = (re) => { const f = files.find((x) => re.test(x)); return f ? path.join(out, f) : null; };
  const src = { video: pick(/^reel\.mp4$/) || pick(/\.mp4$/), srt: pick(/\.srt$/), cover: pick(/cover.*\.jpg$|\.jpg$/) };
  for (const [k, name] of [['video', 'render.mp4'], ['cover', 'cover.jpg'], ['srt', 'captions.srt']]) {
    if (!src[k]) continue;
    const dst = path.join(dir, name); fs.rmSync(dst, { force: true });
    try { fs.linkSync(src[k], dst); } catch { fs.copyFileSync(src[k], dst); }
  }
  if (!fs.existsSync(path.join(dir, 'render.mp4'))) throw new JobError('internal', 'The CVR Studio engine wrote no video file.');
  const enc = await makeReelFiles(ctx, path.join(dir, 'render.mp4'), dir);   // video.mp4 (Instagram) + preview.mp4 (panel)
  fs.rmSync(path.join(dir, 'render.mp4'), { force: true });
  const meta = { durationSec: await probeDuration(P, path.join(dir, 'video.mp4')), sizeBytes: enc.videoBytes,
    ...(enc.previewBytes ? { previewBytes: enc.previewBytes } : {}), width: 1080, height: 1920,
    ...(presenceCheck ? { presenceCheck } : {}), ...(Object.keys(checks).length ? { checks } : {}) };
  fs.writeFileSync(path.join(dir, 'result.json'), JSON.stringify(meta), { mode: 0o600 });
  log('result', `Rendered ${meta.durationSec != null ? `${meta.durationSec} s, ` : ''}${(meta.sizeBytes / 1048576).toFixed(1)} MB (${st.name})`);
  fs.rmSync(ws, { recursive: true, force: true });
  await finish(ctx, meta);
}

/** The text of the project's scene files (videos/reel/scenes/*.js), for the character check. */
export function sceneSources(proj) {
  const dir = path.join(proj, 'scenes');
  try { return fs.readdirSync(dir).filter((f) => /\.(m?js|css|html)$/.test(f)).map((f) => fs.readFileSync(path.join(dir, f), 'utf8')); } catch { return []; }
}

/** The pose files of each kit character: [{key, name, files}]. */
const presenceChars = (kit) => ((kit && kit.characters) || []).map((c) => ({ key: c.key, name: c.name, files: [...new Set(Object.values(c.poses))] }));

/** Scan the composed reel (studio presence) → the found scenes of the characters. */
export async function scanScenes(ctx, ws, chars) {
  const r = await studio(ctx, ws, ['presence', `videos/${NAME}`, '--files', chars.flatMap((c) => c.files).join(',')], { timeoutMs: 5 * 60_000, label: 'presence' });
  const scan = JSON.parse(String(r.stdout || '').trim().split('\n').filter((l) => l.startsWith('{')).pop() || 'null');
  if (!scan || !Array.isArray(scan.samples)) throw new Error('no scan');
  return fromStudioScan(scan, chars);
}

/** What the module checks (modules.mjs CHECKS) may use in a studio reel: the scene code, the scan, ONE AI call per fix. */
export function checkEnv(ctx, ws, proj, kit, { spec, claudeOpts, log }) {
  return {
    kit, log, project: `videos/${NAME}`, guide: 'studio/guides/modules/characters.md',
    progress: (text, pct) => ctx.progress('compose', text, pct),
    sources: () => sceneSources(proj),
    scan: (chars) => scanScenes(ctx, ws, chars),
    fixMissing: charactersFixPrompt,
    fix: async (prompt) => {   // never fatal: the reel without a fix is still a reel
      try {
        const fix = await runClaude({ ...spec, prompt, timeoutSec: Math.min(spec.timeoutSec, 900) }, claudeOpts);
        ctx.claudeUsage = addUsage(ctx.claudeUsage, fix.usage);
        return true;
      } catch (e) {
        if (e.type === 'canceled') throw e;
        if (e.usage) ctx.claudeUsage = addUsage(ctx.claudeUsage, e.usage);
        log('warn', `Characters: the fix failed: ${e.message}`);
        return false;
      }
    },
  };
}

/** The legacy character presence check (kit.presence): null when the level is none, or no presence or no character. */
export async function checkPresence(ctx, ws, proj, kit, { spec, claudeOpts, log }) {
  const p = kit && kit.presence;
  if (!p || p.level === 'none' || !(kit.characters || []).length) return null;
  const env = { ...checkEnv(ctx, ws, proj, kit, { spec, claudeOpts, log }), sources: null };
  try { return await presenceCheck(env, { id: 'characters', settings: { level: p.level, maxGapSec: p.maxGapSec } }); }
  catch (e) { if (e.type === 'canceled') throw e; log('warn', `Characters: the presence check could not run (${e.message})`); return null; }
}

/** The one follow-up request when the scenes leave out story characters (missingCharacters in kit.mjs). */
export function charactersFixPrompt(missing) {
  return [
    `The scenes in videos/${NAME}/scenes/ do not show these story characters of the brand kit (the characters module is on). Add each one:`,
    ...missing.map((c) => `- ${c.name}: ${c.files.map((f) => `assets/kit/${f}`).join(', ')}`),
    `Read ${BRAND_GUIDE} and studio/guides/modules/characters.md. Add each character with ui.img('<path>', {w, h, fit: 'contain'}) in the scene where it acts, in the pose that fits the beat. Keep everything else as it is.`,
    `Then run: node studio/tools/studio.mjs stills videos/${NAME} <the times of the changed scenes>   and LOOK at videos/${NAME}/stills/sheet.jpg. Fix overlaps.`,
    `Run: node studio/tools/studio.mjs check videos/${NAME}   and fix its errors.`,
    'Bash allows only these studio commands, one per call. Do not render, mix or export.',
    'When done, reply with one line: DONE.',
  ].join('\n');
}

/** The 3D shots to render in HD: videos/reel/shots/plan.json (Claude), else the footage Claude rendered. Checked values only. */
export function shotPlan(proj) {
  const read = (f) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return null; } };
  let rows = read(path.join(proj, 'shots', 'plan.json'));
  if (!Array.isArray(rows)) {
    const idx = read(path.join(proj, 'footage', 'index.json')) || {};
    rows = Object.entries(idx).filter(([, m]) => m && m.blender && m.src).map(([name, m]) => ({ name, script: `shots/${m.src}`, seconds: m.dur }));
  }
  const out = [], seen = new Set();
  for (const r of rows.slice(0, 12)) {
    if (!r || typeof r !== 'object' || typeof r.name !== 'string' || !SHOT_NAME.test(r.name) || seen.has(r.name)) continue;
    const script = typeof r.script === 'string' ? path.normalize(r.script) : '';
    if (!/^shots\/[a-z0-9][a-z0-9_-]{0,40}\.py$/i.test(script) || !fs.existsSync(path.join(proj, script))) continue;
    const seconds = +r.seconds;
    if (!Number.isFinite(seconds) || seconds < 0.5 || seconds > 15) continue;
    const at = r.at == null || r.at === '' ? null : +r.at;
    out.push({ name: r.name, script, seconds: Math.round(seconds * 100) / 100, at: Number.isFinite(at) && at >= 0 && at <= 120 ? Math.round(at * 100) / 100 : null });
    seen.add(r.name);
  }
  return out;
}

async function probeDuration(P, file) {
  try {
    const r = await runProcess(P.ffprobe, ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', file], { env: wrapperEnv(), timeoutMs: 30_000 });
    const v = parseFloat(r.stdout); return Number.isFinite(v) ? Math.round(v * 10) / 10 : null;
  } catch { return null; }
}

export const STUDIO_SYSTEM = 'You build short vertical reels with the CVR Studio engine for an Instagram creator. '
  + 'Work only inside the current folder. Read the guides, write the scenes, look at the stills, fix, and finish. '
  + 'Never print, open or write keys. Never ask questions: decide.';
