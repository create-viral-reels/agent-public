// carousel_render (BUILD-CONTRACT §14): `cvr-reel carousel …` in the job dir → slide PNGs + contact sheet + zip,
// uploaded (slides + sheet as kind `cover`, the zip as kind `export`), then complete
// {slides:[names], zip, sheet, width, height}.
//
// Lease data: {spec, derived?, motionFiles?, assets?}
//   spec        {style, theme?: themeId | base?: {bg, ink, accent, accent2?}, size: "1080x1350"|"1080x1080",
//                handle?, slides:[{layout, …fields, motion?:{motionId, params, t}}]}   (already clean_spec'd)
//   derived     {baseStyle, base, fonts, layoutHints}   → the engine's --template
//   motionFiles {motionId: {slug?, files:{path: text | {b64}}, vendor?, needsGsap?}}   → the engine's --motion
//   assets      {assetId: {id, file, kind, mime, size, sha256, url}}   the owner's brand assets referenced by
//               spec.brand.logoDark / logoLight (logo = both) / slides[].image (BUILD-CONTRACT §16): downloaded from the presigned URLs only
//               (lib/jobs/assets.mjs: ≤ 5 MB, size + sha256 checked) into <job>/assets/, listed in
//               <job>/assets.json {id: {file (absolute), kind, mime}} → the engine's --assets
// The engine validates everything again (strict); a bad spec fails the job with the engine's first problem.
import fs from 'node:fs';
import path from 'node:path';
import { runProcess, wrapperEnv, isExecutable } from '../env.mjs';
import { JobError } from '../claude.mjs';
import { mask } from '../mask.mjs';
import { fetchAssetMap } from './assets.mjs';
import * as L from '../log.mjs';

const MAX_JSON = 4 * 1024 * 1024;           // spec + derived (text only)
const MAX_MOTION = 12 * 1024 * 1024;        // motion files map
const SLIDE_RE = /^slide-\d{2}\.(png|jpg|jpeg|webp)$/;
const CT = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp' };
const STAGE_TEXT = { prepare: 'Preparing the slides', motion: 'Drawing the motion still', slides: 'Rendering slides', sheet: 'Making the contact sheet', pdf: 'Writing the PDF', zip: 'Packing the zip' };

const bad = (m) => new JobError('invalid_request', m, { retryable: false });
const isObj = (x) => x != null && typeof x === 'object' && !Array.isArray(x);

/** Overall 0-98 % from the engine's stage events (prepare 0-5, motion 5-15, slides 15-90, sheet/pdf/zip 90-98). */
export function overall(ev) {
  const p = Math.max(0, Math.min(100, +ev.pct || 0)) / 100;
  switch (ev.stage) {
    case 'prepare': return Math.round(5 * p);
    case 'motion': return 5 + Math.round(10 * ((ev.slide && ev.of) ? (ev.slide - 1) / ev.of : p));
    case 'slides': return 15 + Math.round(75 * p);
    case 'sheet': return 90;
    case 'pdf': return 93;
    case 'zip': return 96;
    default: return null;
  }
}

/** Write the engine inputs into the job dir; returns the CLI args. Throws invalid_request on a malformed lease. */
export function prepareInputs(d, dir, { assetsFile } = {}) {
  if (!isObj(d.spec)) throw bad('carousel_render needs data.spec');
  if (!Array.isArray(d.spec.slides) || !d.spec.slides.length) throw bad('spec.slides must be a non-empty list');
  const specText = JSON.stringify(d.spec);
  if (specText.length > MAX_JSON) throw bad('spec is too large');
  const specFile = path.join(dir, 'carousel.json');
  const outDir = path.join(dir, 'out');
  fs.writeFileSync(specFile, specText, { mode: 0o600 });
  const args = ['carousel', specFile, '--out', outDir];
  if (d.derived != null) {
    if (!isObj(d.derived)) throw bad('derived must be an object');
    const t = JSON.stringify(d.derived);
    if (t.length > MAX_JSON) throw bad('derived is too large');
    const f = path.join(dir, 'template.json');
    fs.writeFileSync(f, t, { mode: 0o600 });
    args.push('--template', f);
  }
  if (d.motionFiles != null) {
    if (!isObj(d.motionFiles)) throw bad('motionFiles must be an object {motionId: {files}}');
    const map = {};
    for (const [id, m] of Object.entries(d.motionFiles)) {
      if (!/^[A-Za-z0-9][A-Za-z0-9_-]{0,79}$/.test(id) || !isObj(m) || !isObj(m.files)) throw bad(`motionFiles.${String(id).slice(0, 40)} must be {files:{path: text}}`);
      map[id] = { files: m.files, ...(Array.isArray(m.params) ? { params: m.params } : {}) };
    }
    const t = JSON.stringify(map);
    if (t.length > MAX_MOTION) throw bad('motionFiles is too large');
    if (Object.keys(map).length) {
      const f = path.join(dir, 'motion.json');
      fs.writeFileSync(f, t, { mode: 0o600 });
      args.push('--motion', f);
    }
  }
  if (assetsFile) args.push('--assets', assetsFile);
  if (d.pdf === true) args.push('--pdf');
  return { args, outDir };
}

/** Download the leased brand assets into <dir>/assets and write <dir>/assets.json; returns its path (or null). */
export async function prepareAssets(d, dir, { signal } = {}) {
  if (d.assets == null) return null;
  const map = await fetchAssetMap(d.assets, path.join(dir, 'assets'), { signal });
  if (!Object.keys(map).length) return null;
  const f = path.join(dir, 'assets.json');
  fs.writeFileSync(f, JSON.stringify(map), { mode: 0o600 });
  return f;
}

export async function run(ctx) {
  const { P, dir } = ctx;
  const d = ctx.data || {};
  if (!isExecutable(P.cvrReel)) throw new JobError('unavailable', 'The reel engine is not installed on this Mac.');
  const log = (kind, text) => { if (typeof ctx.log === 'function') ctx.log(kind, text); };
  prepareInputs(d, dir);   // validate the lease before downloading anything
  if (d.assets != null) ctx.progress('prepare', 'Fetching brand assets', 0);
  const assetsFile = await prepareAssets(d, dir, { signal: ctx.signal });
  if (assetsFile) log('info', `Brand assets: ${Object.keys(d.assets).length} file${Object.keys(d.assets).length === 1 ? '' : 's'}`);
  const { args, outDir } = prepareInputs(d, dir, { assetsFile });
  const s = d.spec;
  const look = d.derived ? `derived from ${d.derived.baseStyle}` : `style ${s.style}`;
  const th = s.theme ? `, theme ${s.theme}` : s.base ? `, colours ${Object.values(s.base).join(' ')}` : '';
  log('info', `Engine: carousel, ${s.slides.length} slide${s.slides.length === 1 ? '' : 's'}, ${s.size || '1080x1350'}, ${look}${th}`);
  ctx.progress('prepare', STAGE_TEXT.prepare, 0);
  let pct = 0, result = null, engineErr = null;
  const r = await runProcess(P.cvrReel, args, {
    cwd: dir, env: wrapperEnv({}), timeoutMs: ctx.t.renderTimeoutMs, signal: ctx.signal, onSpawn: ctx.onSpawn,
    onLine: (line) => {
      let ev; try { ev = JSON.parse(line); } catch { return; }
      if (ev.event === 'progress' && ev.stage) {
        const p = overall(ev);
        if (p == null) return;
        pct = Math.max(pct, p);
        const text = ev.stage === 'slides' && ev.slide ? `Rendering slide ${ev.slide} of ${ev.of}` : (STAGE_TEXT[ev.stage] || 'Rendering');
        ctx.progress(ev.stage, text, pct);
      } else if (ev.event === 'result') result = ev;
      else if (ev.event === 'error') {
        engineErr = [ev.error, ...(Array.isArray(ev.problems) ? ev.problems.slice(0, 3) : [])].filter(Boolean).join(' · ') || 'engine error';
        log('error', `Engine: ${engineErr.split(dir).join('<job>')}`);
      } else if (ev.event === 'warn') {
        L.info('engine warn', { jobId: ctx.id, message: String(ev.message || '').slice(0, 200) });
        log('warn', `Engine: ${String(ev.message || '').split(dir).join('<job>').slice(0, 500)}`);
      }
    },
  });
  if (r.aborted) throw new JobError('canceled', 'Canceled.');
  if (r.timedOut) throw new JobError('timeout', `The carousel render timed out after ${Math.round(ctx.t.renderTimeoutMs / 60000)} min.`);
  if (!(result && result.ok && r.code === 0)) {
    const tail = r.stderr ? r.stderr.trim().split('\n').slice(-2).join(' | ') : '';
    const why = engineErr || `engine exited ${r.code ?? r.signal}${tail ? ': ' + tail : ''}`;
    const invalid = /invalid|unknown|required|must be|too long|needs /i.test(engineErr || '');
    throw new JobError(invalid ? 'invalid_request' : 'internal', mask(why).split(dir).join('<job>').slice(0, 500), { retryable: !invalid });
  }
  const slides = (result.slides || []).map((x) => path.basename(String(x.file || ''))).filter((n) => SLIDE_RE.test(n) && fs.existsSync(path.join(outDir, n)));
  if (!slides.length) throw new JobError('internal', 'The engine reported success but wrote no slide images.');
  const meta = {
    slides,
    sheet: result.sheet && fs.existsSync(result.sheet) ? path.basename(result.sheet) : null,
    zip: result.zip && fs.existsSync(result.zip) ? path.basename(result.zip) : null,
    width: result.width ?? null, height: result.height ?? null,
    warnings: (result.warnings || []).length, contrastOk: result.contrastOk ?? null,
  };
  fs.writeFileSync(path.join(dir, 'result.json'), JSON.stringify(meta), { mode: 0o600 });
  log('result', `Rendered ${slides.length} slide${slides.length === 1 ? '' : 's'} at ${meta.width}×${meta.height}${meta.warnings ? `, ${meta.warnings} warning${meta.warnings === 1 ? '' : 's'}` : ''}`);
  await finish(ctx, meta);
}

/** Upload phase (also used to resume a job left in `uploading` after a restart). */
export async function finish(ctx, meta) {
  const { dir } = ctx;
  const m = meta || JSON.parse(fs.readFileSync(path.join(dir, 'result.json'), 'utf8'));
  const outDir = path.join(dir, 'out');
  ctx.setStatus('uploading');
  ctx.progress('uploading', 'Uploading the slides', 98);
  const files = m.slides.map((name) => ({ name, kind: 'cover', path: path.join(outDir, name), contentType: CT[name.split('.').pop()] }));
  if (m.sheet) files.push({ name: m.sheet, kind: 'cover', path: path.join(outDir, m.sheet), contentType: 'image/jpeg' });
  if (m.zip) files.push({ name: m.zip, kind: 'export', path: path.join(outDir, m.zip), contentType: 'application/zip' });
  await ctx.upload(files.filter((f) => fs.existsSync(f.path)));
  const res = { slides: m.slides, width: m.width, height: m.height };
  if (m.zip) res.zip = m.zip;
  if (m.sheet) res.sheet = m.sheet;
  await ctx.complete(res);
  ctx.removeWorkDir();
}

export const resume = (ctx) => finish(ctx, null);
