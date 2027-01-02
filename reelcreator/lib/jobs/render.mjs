// render (contract §7, §7.3): `cvr-reel make …` in the job dir, progress mapped like serve.mjs overall(),
// upload video/cover/srt, then complete. The ElevenLabs key reaches only the child (CVR_ELEVENLABS_KEY).
import fs from 'node:fs';
import path from 'node:path';
import { runProcess, wrapperEnv, isExecutable } from '../env.mjs';
import { JobError } from '../claude.mjs';
import { mask } from '../mask.mjs';
import * as L from '../log.mjs';
import { cleanAsset, fetchAsset, IMAGE_EXT } from './assets.mjs';
import * as studioRender from './studio_render.mjs';
import { MAX_LEN_SEC, lenTimeoutMs } from './common.mjs';
import { keepJobCopy } from '../library.mjs';
import { makeReelFiles } from '../encode.mjs';
import { coreAudioArgs } from './modules.mjs';

const LANGS = { hinglish: 'hi', hi: 'hi', en: 'en' };
const MAX_SCRIPT = 8000;
// video.mp4 = the Instagram master, preview.mp4 = the small panel copy (lib/encode.mjs); both made from render.mp4
export const OUTPUTS = [['video', 'video.mp4', 'video/mp4'], ['preview', 'preview.mp4', 'video/mp4'], ['cover', 'cover.jpg', 'image/jpeg'], ['srt', 'captions.srt', 'application/x-subrip'],
  ['phone', 'phone.mp4', 'video/mp4']];   // phone: CVR Studio `export --phone` (only when the reel is over 30 MB)
/** The engine's reel → the job dir: video → render.mp4 (encoded into video.mp4 + preview.mp4), cover, srt. */
const ENGINE_OUT = [['video', 'render.mp4'], ['cover', 'cover.jpg'], ['srt', 'captions.srt']];
const STAGE_TEXT = { new: 'Preparing scenes', voice: 'Recording the voice-over', render: 'Rendering', export: 'Exporting' };

/** Copy of serve.mjs overall(): new 0-5, voice 5-15, render 15-92, export 92-99. */
export function overall(stage, pct) {
  const p = Math.max(0, Math.min(100, +pct || 0)) / 100;
  switch (stage) {
    case 'new': return Math.round(5 * p);
    case 'voice': return Math.round(5 + 10 * p);
    case 'render': return Math.round(15 + 77 * p);
    case 'export': return Math.round(92 + 7 * p);
    default: return null;
  }
}

/** Copy of serve.mjs sanitizeTitle. */
export function sanitizeTitle(t) {
  if (t == null || typeof t !== 'string') return undefined;
  const v = t.normalize('NFC').replace(/[\u0000-\u001f\u007f-\u009f\u2028\u2029\u202a-\u202e\u2066-\u2069]/g, ' ')
    .replace(/[<>`]/g, '').replace(/\s+/g, ' ').trim().replace(/^[-\s]+/, '').slice(0, 80).trim();
  return v || undefined;
}

/** Lease data → validated make arguments (the API validated already; the agent re-checks what reaches argv). */
export function makeArgs(d, { scriptFile, projDir, workers, overridesFile, logoFiles, brandFile }) {
  const bad = (m) => new JobError('invalid_request', m);
  if (typeof d.style !== 'string' || !/^[a-z0-9][a-z0-9-]{0,63}$/.test(d.style)) throw bad('unknown style');
  const lang = d.lang == null ? 'hinglish' : d.lang;
  if (!Object.hasOwn(LANGS, lang)) throw bad('lang must be hinglish, hi or en');
  const lenSec = d.lenSec == null ? 30 : d.lenSec;
  if (!Number.isInteger(lenSec) || lenSec < 10 || lenSec > MAX_LEN_SEC) throw bad(`lenSec must be an integer 10..${MAX_LEN_SEC}`);
  const args = ['make', '--style', d.style, '--script', scriptFile, '--lang', LANGS[lang], '--len', String(lenSec), '--out', projDir, '--name', 'reel'];
  const title = sanitizeTitle(d.title);
  if (title) args.push('--title', title);
  if (d.voiceId != null && d.voiceId !== '') {
    if (typeof d.voiceId !== 'string' || !/^[A-Za-z0-9]{1,64}$/.test(d.voiceId)) throw bad('invalid voiceId');
    args.push('--voice-id', d.voiceId);
  }
  if (d.music != null && d.music !== '') {
    if (typeof d.music !== 'string' || !/^[a-z]{1,24}$/.test(d.music)) throw bad('unknown music mood');
    args.push('--music', d.music);
  }
  // the core parts (data.modules): the music mood (when the reel has none) and level, the sound effects level
  args.push(...coreAudioArgs(d));
  if (d.draft === true) args.push('--draft');
  if (workers) args.push('--workers', String(workers));
  args.push(...themeArgs(d.theme));
  if (overridesFile && cleanOverrides(d.overrides)) args.push('--overrides', overridesFile);   // Enhance
  // the owner's logo as a small corner mark (BUILD-CONTRACT §16): the engine picks the variant for the palette bg
  if (logoFiles && logoFiles.dark) args.push('--logo-dark', logoFiles.dark);
  if (logoFiles && logoFiles.light) args.push('--logo-light', logoFiles.light);
  if (logoFiles && (logoFiles.dark || logoFiles.light)) {   // where and how big (module "logo"); an older engine ignores them
    const lp = logoPlacement(d);
    args.push('--logo-position', lp.position, '--logo-size', lp.size);
  }
  if (brandFile && cleanBrand(d.brand)) args.push('--brand', brandFile);   // handle / CTA on the end card
  return args;
}

/** A name in a reel or its caption has no "at" sign. An email address keeps it. */
export const noAt = (s) => s.replace(/(^|[^\p{L}\p{N}._%+-])@(?=[\p{L}\p{N}_])/gu, '$1');

/**
 * Lease `brand` {handle?, cta?} (the project's Instagram handle; API jobs/handlers/render.py) → the engine's
 * --brand file, or null. Re-checked here because it reaches the rendered video. An older engine ignores --brand.
 */
export function cleanBrand(b) {
  if (b == null) return null;
  const bad = (m) => new JobError('invalid_request', `brand: ${m}`);
  if (typeof b !== 'object' || Array.isArray(b)) throw bad('must be an object');
  const out = {};
  for (const [k, v] of Object.entries(b)) {
    if (v == null || v === '') continue;
    if (k === 'handle') {
      const h = typeof v === 'string' ? v.trim().replace(/^@/, '') : '';
      if (!/^[A-Za-z0-9._]{1,30}$/.test(h)) throw bad('bad handle');
      out.handle = h;
    } else if (k === 'cta') {
      const t = typeof v === 'string' ? noAt(v.normalize('NFC').replace(/\s+/g, ' ').trim()) : '';
      if (!t || t.length > 80 || /[\u0000-\u001f\u007f-\u009f<>`]/.test(t)) throw bad('bad cta');
      out.cta = t;
    } else throw bad(`unknown key ${k}`);
  }
  return Object.keys(out).length ? out : null;
}

/** The engine's reel check (result.check of `cvr-reel make`) → a small summary for complete(), or null. */
export function checkSummary(c) {
  if (!c || typeof c !== 'object' || typeof c.score !== 'number') return null;
  const lines = (a) => (Array.isArray(a) ? a : []).filter((x) => typeof x === 'string').slice(0, 10).map((x) => x.slice(0, 200));
  return { ok: c.ok === true, score: Math.max(0, Math.min(100, Math.round(c.score))), errors: lines(c.errors), warns: lines(c.warns) };
}

/* ── Enhance: lease `overrides` (styleOverrides fragment; API: reels_api/style_overrides.py) → --overrides <file> ──
   Re-checked here because it reaches the engine: only these keys, enum values, bounded numbers, font names. */
const OV_ENUMS = {
  captions: { look: ['box', 'outline', 'pill', 'plain', 'highlight'], case: ['upper', 'none'], position: ['band', 'high', 'center', 'top'], anim: ['pop', 'rise', 'fade', 'none'] },
  transition: { type: ['cut', 'fade', 'dip', 'flash', 'slide-up', 'slide-left', 'push-up', 'push-left', 'whip', 'wipe-right', 'wipe-up', 'wipe-diag', 'iris', 'zoom', 'blur', 'glitch', 'scale-up'] },
};
const OV_NUMS = { captions: { maxWords: [1, 4, true] }, motion: { dur: [0.15, 1.5], stagger: [0, 0.3] }, transition: { dur: [0.1, 1.2] } };
const OV_KEYS = { fonts: ['display', 'body', 'accent', 'mono'], captions: ['look', 'case', 'position', 'anim', 'maxWords'], motion: ['dur', 'stagger', 'ease'], transition: ['type', 'dur'] };
export function cleanOverrides(o) {
  if (o == null) return null;
  const bad = (m) => new JobError('invalid_request', `overrides: ${m}`);
  if (typeof o !== 'object' || Array.isArray(o)) throw bad('must be an object');
  const out = {};
  for (const [sec, v] of Object.entries(o)) {
    if (!Object.hasOwn(OV_KEYS, sec)) throw bad(`unknown key ${sec}`);
    if (v == null) continue;
    if (typeof v !== 'object' || Array.isArray(v)) throw bad(`${sec} must be an object`);
    const so = {};
    for (const [k, x] of Object.entries(v)) {
      if (!OV_KEYS[sec].includes(k)) throw bad(`unknown key ${sec}.${k}`);
      if (sec === 'fonts') { if (typeof x !== 'string' || !/^[A-Za-z0-9 ]{2,40}$/.test(x)) throw bad(`bad font ${k}`); so[k] = x; continue; }
      if (sec === 'motion' && k === 'ease') { if (typeof x !== 'string' || !/^[A-Za-z]{2,16}$/.test(x)) throw bad('bad ease'); so[k] = x; continue; }
      const en = OV_ENUMS[sec] && OV_ENUMS[sec][k];
      if (en) { if (!en.includes(x)) throw bad(`bad ${sec}.${k}`); so[k] = x; continue; }
      const nr = OV_NUMS[sec] && OV_NUMS[sec][k];
      if (!nr || typeof x !== 'number' || !Number.isFinite(x) || x < nr[0] || x > nr[1] || (nr[2] && !Number.isInteger(x))) throw bad(`bad ${sec}.${k}`);
      so[k] = x;
    }
    if (Object.keys(so).length) out[sec] = so;
  }
  return Object.keys(out).length ? out : null;
}

const HEX = /^#[0-9a-f]{6}$/i;
const THEME_ID = /^[a-z0-9][a-z0-9_-]{0,39}$/;
const BASE_KEYS = ['bg', 'ink', 'accent', 'accent2'];
/**
 * Lease `theme` (project styles) -> engine flags: {themeId} -> --theme <id>; {base:{bg,ink,accent,accent2?}} ->
 * --base '<json>'; absent -> [] (the style's own colours). The API validated it; re-checked here because it reaches argv.
 */
export function themeArgs(t) {
  if (t == null) return [];
  const bad = (m) => new JobError('invalid_request', m);
  if (typeof t !== 'object' || Array.isArray(t)) throw bad('theme must be an object');
  if (t.themeId != null) {
    if (typeof t.themeId !== 'string' || !THEME_ID.test(t.themeId) || t.base != null) throw bad('invalid theme id');
    return ['--theme', t.themeId];
  }
  if (t.base != null) {
    const b = t.base;
    if (typeof b !== 'object' || Array.isArray(b)) throw bad('theme.base must be an object');
    const out = {};
    for (const [k, v] of Object.entries(b)) {
      if (!BASE_KEYS.includes(k) || typeof v !== 'string' || !HEX.test(v)) throw bad(`invalid theme colour ${k}`);
      out[k] = v.toLowerCase();
    }
    if (!out.bg || !out.ink || !out.accent) throw bad('theme.base needs bg, ink and accent');
    return ['--base', JSON.stringify(out)];
  }
  return [];
}

/** Theme preview (job type theme_preview, sent as render with data.preview): one cover still, no voice/video. */
export function previewArgs(d, outFile) {
  if (typeof d.style !== 'string' || !/^[a-z0-9][a-z0-9-]{0,63}$/.test(d.style)) throw new JobError('invalid_request', 'unknown style');
  const t = themeArgs(d.theme);
  return ['theme', d.style, ...(t.length ? t : ['--base', '{}']), '--preview', outFile, '--json'];
}

async function runPreview(ctx) {
  const { P, dir } = ctx;
  const d = ctx.data || {};
  const out = path.join(dir, 'cover.jpg');
  const args = previewArgs(d, out);
  const log = (kind, text) => { if (typeof ctx.log === 'function') ctx.log(kind, text); };
  log('info', `Engine: theme preview of ${d.style}`);
  ctx.progress('render', 'Drawing the preview', 10);
  let result = null, engineErr = null;
  const r = await runProcess(P.cvrReel, args, {
    cwd: dir, env: wrapperEnv({}), timeoutMs: Math.min(ctx.t.renderTimeoutMs, 5 * 60_000), signal: ctx.signal, onSpawn: ctx.onSpawn,
    onLine: (line) => {
      let ev; try { ev = JSON.parse(line); } catch { return; }
      if (ev.event === 'result') result = ev;
      else if (ev.event === 'error') engineErr = String(ev.error || 'engine error');
    },
  });
  if (r.aborted) throw new JobError('canceled', 'Canceled.');
  if (r.timedOut) throw new JobError('timeout', 'The preview timed out.');
  if (!(result && result.ok && r.code === 0) || !fs.existsSync(out)) {
    throw new JobError('internal', mask(engineErr || `engine exited ${r.code ?? r.signal}`).split(dir).join('<job>').slice(0, 500));
  }
  ctx.setStatus('uploading');
  ctx.progress('uploading', 'Uploading the preview', 95);
  await ctx.upload([{ name: 'cover.jpg', kind: 'cover', path: out, contentType: 'image/jpeg' }]);
  await ctx.complete({ contrastOk: typeof result.contrastOk === 'boolean' ? result.contrastOk : null });
  ctx.removeWorkDir();
}

export const LOGO_POSITIONS = ['top-left', 'top-right', 'bottom-left', 'bottom-right', 'top-center'];
export const LOGO_SIZES = ['small', 'medium', 'large'];

/**
 * Where the corner logo sits and how big it is (module "logo" settings): data.logoPlacement {position, size}, else
 * data.logos.position/size, else the logo entry of data.modules. Unknown values → the defaults top-right, small.
 */
export function logoPlacement(d) {
  const mod = Array.isArray(d && d.modules) ? d.modules.find((m) => m && m.id === 'logo') : null;
  const srcs = [d && d.logoPlacement, d && d.logos, mod && mod.settings].filter((x) => x && typeof x === 'object' && !Array.isArray(x));
  const pick = (k, ok, def) => { for (const x of srcs) if (ok.includes(x[k])) return x[k]; return def; };
  return { position: pick('position', LOGO_POSITIONS, 'top-right'), size: pick('size', LOGO_SIZES, 'small') };
}

/**
 * data.logos {dark?, light?, position?, size?} ({id, file, kind, mime, size, sha256, url} each; dark = made for dark grounds) — or the
 * old data.logo (both slots): the owner's logos (only when they turned the mark on), fetched from the presigned URLs
 * only (lib/jobs/assets.mjs) into <job>/brand/ → make --logo-dark / --logo-light. Returns {dark?, light?} paths.
 */
export async function fetchLogos(d, brandDir, { signal } = {}) {
  let v = d.logos;
  if (v == null && d.logo != null) v = { dark: d.logo, light: d.logo };
  if (v == null) return {};
  if (typeof v !== 'object' || Array.isArray(v) || Object.keys(v).some((k) => !['dark', 'light', 'position', 'size'].includes(k))) throw new JobError('invalid_request', 'logos must be {dark?, light?}');
  const out = {}, got = new Map();
  for (const slot of ['dark', 'light']) {
    if (v[slot] == null) continue;
    const a = cleanAsset(v[slot], `logos.${slot}`);
    if (!IMAGE_EXT.has(a.ext)) throw new JobError('invalid_request', `logos.${slot} must be a png, jpg, webp or svg image`);
    if (!got.has(a.file)) got.set(a.file, await fetchAsset(a, brandDir, { signal }));
    out[slot] = got.get(a.file);
  }
  if (!out.dark && !out.light) throw new JobError('invalid_request', 'logos needs dark or light');
  return out;
}

export function cleanScript(s) {
  if (typeof s !== 'string') throw new JobError('invalid_request', 'scriptText must be a string');
  const t = s.replace(/\r\n?/g, '\n').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, '');
  if (!t.trim()) throw new JobError('invalid_request', 'scriptText is empty');
  if ([...t].length > MAX_SCRIPT) throw new JobError('invalid_request', `scriptText is longer than ${MAX_SCRIPT} characters`);
  return t;
}

export async function run(ctx) {
  const { P, dir } = ctx;
  const d = ctx.data || {};
  // a CVR Studio template: Claude builds the scenes from the template, the CVR Studio engine renders (studio_render.mjs)
  if (d.preview !== true && studioRender.isStudioStyle(P, d.style, d.customStyle)) return studioRender.run(ctx);
  if (d.narration) throw new JobError('invalid_request', 'This template makes its own voice, so it cannot use the voice that you heard. Pick another template.', { retryable: false });
  if (!isExecutable(P.cvrReel)) throw new JobError('unavailable', 'The reel engine is not installed on this Mac.');
  if (d.preview === true) return runPreview(ctx);
  const scriptFile = path.join(dir, 'script.txt');
  const projDir = path.join(dir, 'proj');
  const overridesFile = path.join(dir, 'overrides.json');
  const brandFile = path.join(dir, 'brand.json');
  makeArgs(d, { scriptFile, projDir, workers: ctx.t.renderWorkers, overridesFile, brandFile });   // validate before any download
  const logoFiles = await fetchLogos(d, path.join(dir, 'brand'), { signal: ctx.signal });
  const args = makeArgs(d, { scriptFile, projDir, workers: ctx.t.renderWorkers, overridesFile, logoFiles, brandFile });
  const brand = cleanBrand(d.brand);
  if (brand) fs.writeFileSync(brandFile, JSON.stringify(brand), { mode: 0o600 });
  fs.writeFileSync(scriptFile, cleanScript(d.scriptText), { mode: 0o600 });
  const ov = cleanOverrides(d.overrides);
  if (ov) fs.writeFileSync(overridesFile, JSON.stringify(ov), { mode: 0o600 });
  const key = ctx.secrets.elevenKey || '';
  const log = (kind, text) => { if (typeof ctx.log === 'function') ctx.log(kind, text); };
  const th = d.theme && d.theme.themeId ? `, theme ${d.theme.themeId}` : d.theme && d.theme.base ? `, colours ${Object.values(d.theme.base).join(' ')}` : '';
  const ovt = ov ? `, overrides ${Object.keys(ov).join('+')}${ov.fonts ? ` (${Object.values(ov.fonts).join('/')})` : ''}` : '';
  log('info', `Engine: style ${d.style}, ${args[args.indexOf('--len') + 1]} s, ${args[args.indexOf('--lang') + 1]}${d.voiceId ? ', ElevenLabs voice' : ''}${d.draft ? ', draft' : ''}${th}${ovt}`);
  ctx.progress('new', STAGE_TEXT.new, 0);
  let pct = 0, result = null, engineErr = null;
  const tmo = lenTimeoutMs(ctx.t.renderTimeoutMs, d.lenSec);   // longer reels (up to 3 min) get more time
  const r = await runProcess(P.cvrReel, args, {
    cwd: dir, env: wrapperEnv(key ? { CVR_ELEVENLABS_KEY: key } : {}), timeoutMs: tmo,
    signal: ctx.signal, onSpawn: ctx.onSpawn,
    onLine: (line) => {
      let ev; try { ev = JSON.parse(line); } catch { return; }
      if (ev.event === 'progress' && ev.stage) {
        const p = overall(ev.stage, ev.pct);
        if (p != null) { pct = Math.max(pct, p); ctx.progress(ev.stage, STAGE_TEXT[ev.stage] || 'Rendering', pct); }
      } else if (ev.event === 'result') result = ev;
      else if (ev.event === 'error') { engineErr = String(ev.error || 'engine error'); log('error', `Engine: ${engineErr.split(dir).join('<job>')}`); }
      else if (ev.event === 'warn') {
        L.info('engine warn', { jobId: ctx.id, message: String(ev.message || '').slice(0, 200) });
        log('warn', `Engine: ${String(ev.message || '').split(dir).join('<job>').slice(0, 500)}`);
      }
    },
  });
  if (r.aborted) throw new JobError('canceled', 'Canceled.');
  if (r.timedOut) throw new JobError('timeout', `The render timed out after ${Math.round(tmo / 60000)} min.`);
  if (!(result && result.ok && r.code === 0)) {
    const tail = r.stderr ? r.stderr.trim().split('\n').slice(-2).join(' | ') : '';
    const why = engineErr || `engine exited ${r.code ?? r.signal}${tail ? ': ' + tail : ''}`;
    throw new JobError('internal', mask(why).split(dir).join('<job>').slice(0, 500));
  }
  for (const [key2, name] of ENGINE_OUT) {
    const src = result[key2];
    if (!src || !fs.existsSync(src)) continue;
    const dst = path.join(dir, name);
    fs.rmSync(dst, { force: true });
    try { fs.linkSync(src, dst); } catch { fs.copyFileSync(src, dst); }
  }
  if (!fs.existsSync(path.join(dir, 'render.mp4'))) throw new JobError('internal', 'The engine reported success but wrote no video file.');
  fs.rmSync(path.join(projDir, 'build'), { recursive: true, force: true });
  const enc = await makeReelFiles(ctx, path.join(dir, 'render.mp4'), dir);
  fs.rmSync(path.join(dir, 'render.mp4'), { force: true });
  const meta = {
    durationSec: result.duration ?? null, sizeBytes: enc.videoBytes, ...(enc.previewBytes ? { previewBytes: enc.previewBytes } : {}),
    width: result.width ?? null, height: result.height ?? null,
  };
  const check = checkSummary(result.check);
  if (check) { meta.check = check; log(check.ok ? 'info' : 'warn', `Reel check: ${check.score}/100${check.errors.length ? ` · ${check.errors.length} error(s)` : ''}${check.warns.length ? ` · ${check.warns.length} warning(s)` : ''}`); }
  fs.writeFileSync(path.join(dir, 'result.json'), JSON.stringify(meta), { mode: 0o600 });
  log('result', `Rendered ${meta.durationSec != null ? `${meta.durationSec} s, ` : ''}${(meta.sizeBytes / 1048576).toFixed(1)} MB`);
  await finish(ctx, meta);
}

const EXTRA_KINDS = new Set(['strip', 'project', 'face_cut']);
const EXTRA_NAME = /^(strip-\d{2}\.jpg|project\.tgz|cut\.mp4)$/;

/** Upload phase (also used to resume a job left in `uploading` after a restart). */
export async function finish(ctx, meta) {
  const { dir } = ctx;
  const m = meta || JSON.parse(fs.readFileSync(path.join(dir, 'result.json'), 'utf8'));
  ctx.setStatus('uploading');
  ctx.progress('uploading', 'Uploading the reel', 99);
  // a held reel (it did not pass the quality check, lib/jobs/quality.mjs): the preview only, never the master or the phone copy
  const files = OUTPUTS.filter(([kind, name]) => fs.existsSync(path.join(dir, name)) && !(m.held && (kind === 'video' || kind === 'phone')))
    .map(([kind, name, contentType]) => ({ name, kind, path: path.join(dir, name), contentType }));
  // a CVR Studio reel's frame strip (strip-NN.jpg) and saved project (project.tgz) for a later edit (studio_render.saveForEdit)
  const extra = (Array.isArray(m.extra) ? m.extra : []).filter((f) => f && EXTRA_KINDS.has(f.kind) && EXTRA_NAME.test(String(f.name))
    && fs.existsSync(path.join(dir, f.name))).map((f) => ({ name: f.name, kind: f.kind, path: path.join(dir, f.name), contentType: f.contentType || 'application/octet-stream' }));
  await ctx.upload([...files, ...extra]);
  await ctx.complete({ durationSec: m.durationSec, sizeBytes: m.sizeBytes, ...(m.previewBytes ? { previewBytes: m.previewBytes } : {}),
    width: m.width, height: m.height, ...(m.check ? { check: m.check } : {}), ...(m.presenceCheck ? { presenceCheck: m.presenceCheck } : {}),
    ...(m.narration ? { narration: m.narration } : {}),   // a campaign reel: the hashes of the voice that the user heard
    ...(m.voice ? { voice: m.voice } : {}),   // the voice cost and the draft voice (studio_render.voiceSummary)
    ...(m.quality ? { quality: m.quality } : {}), ...(m.post ? { post: m.post } : {}), ...(m.cutsOff === true ? { cutsOff: true } : {}), ...(m.voiceCheck ? { voiceCheck: m.voiceCheck } : {}),
    ...(m.strip && extra.some((f) => f.kind === 'strip') ? { strip: m.strip } : {}), ...(m.edit ? { edit: m.edit } : {}) });
  if (!m.held) await keepJobCopy(ctx, files);   // the Mac's reel library (lib/library.mjs); never fails the job
  ctx.removeWorkDir();
}

export const resume = (ctx) => finish(ctx, null);
