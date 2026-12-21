// hf_render and motion_preview: HyperFrames (HeyGen, Apache-2.0), the second renderer next to our engine.
// ROOT/bin/cvr-hf is the pinned CLI in its own environment (setup.sh install_hyperframes): telemetry, update
// checks and skill installs off, HOME/caches under ROOT/runtime/hyperframes, and `--offline` runs it under
// sandbox-exec with every outbound connection refused except localhost.
//
// hf_render data.mode:
//   "voice"    the System path's voice-over, unchanged: `cvr-reel new` + `voice` (ElevenLabs, same voice and
//              settings) + `mix` (its music bed ducked under the voice; no sfx: those sit on the System's cuts)
//              → uploads voiceover.m4a (kind video, audio/mp4) → complete {mode, durationSec, words, source}
//   "compose"  the claude_ask runner with the server's spec (Claude writes the composition) → step claude_result
//   "render"   (default) {composition:{files}, audio?:{url,name}, width, height, fps, lenSec, fonts?, motionItems?,
//              brandAssets?:[{id, file, kind, mime, size, sha256, url}]}
//              brandAssets: the owner's files the composition references (BUILD-CONTRACT §16), downloaded from the
//              presigned URLs only (lib/jobs/assets.mjs: ≤ 5 MB each, size + sha256 checked) to
//              proj/assets/brand/<file>, the exact paths Claude was told to use (<img src>, @font-face url()).
//              → a temp project (+ GSAP, fonts, the voice-over, motion item files) → `hyperframes check --json`
//              errors → a cheap fix for text_occluded (raise the text) and up to 2 AI repairs of index.html with the
//              check log (lib/jobs/hf_repair.mjs, the job's AI provider) → still errors: step check_failed {log,
//              repairs}; the server fails the job bad_output so Enhance can repair or fall back
//              → `hyperframes render` offline (progress from its @hf-progress lines) → video.mp4 + cover.jpg
// motion_preview: the same render of a composition the server built around one motion item (4 s, 1080×1920)
//              → preview.mp4 (kind video) + preview.jpg (kind cover); check findings only warn (data.checkStrict false).
import { cleanPresence, fromHtml, evaluate, summary as presenceSummary } from './presence.mjs';
import fs from 'node:fs';
import path from 'node:path';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { runProcess, wrapperEnv, isExecutable } from '../env.mjs';
import { JobError } from '../claude.mjs';
import { fetchRetry } from '../retry.mjs';
import { mask } from '../mask.mjs';
import { claudeLoop, stepUntil, lenTimeoutMs } from './common.mjs';
import { makeArgs, cleanScript } from './render.mjs';
import { fetchAssetList } from './assets.mjs';
import * as L from '../log.mjs';
import { keepJobCopy } from '../library.mjs';
import { makeReelFiles } from '../encode.mjs';
import { checkWithRepair, aiRepair, withRaise } from './hf_repair.mjs';
import { loadRegistry, resolveModules, runChecks, specWithModules } from './modules.mjs';
import { cleanEdit } from './reel_edit.mjs';
import { runHfEdit } from './hf_edit.mjs';

const say = (ctx, kind, text) => { if (typeof ctx.log === 'function') ctx.log(kind, text); };

export const MAX_FILES = 80;
export const MAX_TOTAL = 6 * 1024 * 1024;         // all composition + motion item files, decoded
const MAX_AUDIO = 60 * 1024 * 1024;
const MAX_SOURCE_VIDEO = 1024 * 1024 * 1024;   // an edit's voice-over taken from the reel video (audio.extract)
const MAX_EDIT_TOTAL = 72 * 1024 * 1024;       // an edit: the composition + up to 6 pictures of 10 MB
const NAME_RE = /^[A-Za-z0-9_][A-Za-z0-9._@-]{0,80}(\/[A-Za-z0-9_][A-Za-z0-9._@-]{0,80}){0,5}$/;
const TEXT_EXT = new Set(['html', 'htm', 'css', 'js', 'mjs', 'json', 'svg', 'txt', 'md', 'glsl', 'frag', 'vert', 'csv', 'yaml', 'yml']);
const BIN_EXT = new Set(['woff2', 'woff', 'ttf', 'otf', 'png', 'jpg', 'jpeg', 'webp', 'gif', 'mp3', 'm4a', 'wav', 'mp4', 'webm', 'lottie']);
const ITEM_ID_RE = /^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/;
const FONT_RE = /^[A-Za-z0-9 ]{2,40}$/;
const DEVANAGARI = '"Noto Sans Devanagari"';
const DEV_RANGE = 'U+0900-097F,U+1CD0-1CF9,U+200C-200D,U+20A8,U+20B9,U+20F0,U+25CC,U+A830-A839,U+A8E0-A8FF,U+11B00-11B09';
const LATIN_RANGE = 'U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+0304,U+0308,U+0329,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD';

function hfInstalled(P) {
  try {
    const b = fs.readFileSync(path.join(P.hfDir, 'browser-path'), 'utf8').trim();
    return isExecutable(P.cvrHf) && isExecutable(b) && fs.existsSync(path.join(P.hfDir, 'assets', 'gsap.min.js'));
  } catch { return false; }
}

/* ── composition files ─────────────────────────────────────────────────────────────────────────────────────── */

/** One file name of a composition (relative, no "..", known extension) or throw. */
export function cleanName(n) {
  if (typeof n !== 'string' || !NAME_RE.test(n) || n.split('/').some((p) => p === '..' || p === '.')) {
    throw new JobError('invalid_request', `bad file name in the composition: ${String(n).slice(0, 80)}`);
  }
  const ext = n.split('.').pop().toLowerCase();
  if (!TEXT_EXT.has(ext) && !BIN_EXT.has(ext)) throw new JobError('invalid_request', `file type not allowed: ${n}`);
  return n;
}

/** {name: "text" | {b64}} → [[name, Buffer]] with the size limits. */
export function decodeFiles(files, prefix = '') {
  if (!files || typeof files !== 'object' || Array.isArray(files)) throw new JobError('invalid_request', 'composition.files must be an object');
  const out = [];
  for (const [n, v] of Object.entries(files)) {
    const name = cleanName(prefix + n);
    let buf;
    if (typeof v === 'string') buf = Buffer.from(v, 'utf8');
    else if (v && typeof v === 'object' && typeof v.b64 === 'string') buf = Buffer.from(v.b64, 'base64');
    else throw new JobError('invalid_request', `file ${name} must be text or {b64}`);
    out.push([name, buf]);
  }
  return out;
}

/** Remote references the offline render could not load (src/href/url()/@import to http(s), fetch, XHR, WebSocket). */
export function externalRefs(text) {
  const found = new Set();
  const res = [
    /\b(?:src|href|poster|data-src)\s*=\s*["']?\s*((?:https?:)?\/\/[^"'\s>]+)/gi,
    /url\(\s*["']?\s*((?:https?:)?\/\/[^"')\s]+)/gi,
    /@import\s+(?:url\()?\s*["']?((?:https?:)?\/\/[^"')\s;]+)/gi,
  ];
  for (const re of res) for (const m of text.matchAll(re)) found.add(m[1].slice(0, 160));
  for (const m of text.matchAll(/\b(fetch\s*\(|XMLHttpRequest|new\s+WebSocket|navigator\.sendBeacon|importScripts\s*\()/g)) found.add(m[1].replace(/\s+/g, ''));
  return [...found];
}

/** The <style> with every @font-face the composition may use: Noto Sans Devanagari (woff2) + engine fonts asked for. */
export function fontFaceCss(engineFonts) {
  const rules = [
    `@font-face{font-family:${DEVANAGARI};src:url("assets/fonts/noto-sans-devanagari-devanagari.woff2") format("woff2");font-weight:100 900;font-style:normal;font-display:block;unicode-range:${DEV_RANGE}}`,
    `@font-face{font-family:${DEVANAGARI};src:url("assets/fonts/noto-sans-devanagari-latin.woff2") format("woff2");font-weight:100 900;font-style:normal;font-display:block;unicode-range:${LATIN_RANGE}}`,
  ];
  for (const f of engineFonts) {
    rules.push(`@font-face{font-family:"${f.family}";src:url("${f.url}") format("truetype");font-weight:${f.weight};font-style:${f.style};font-display:block}`);
  }
  return rules.join('\n');
}

/** Copy the engine fonts named in `families` (ROOT/engine/fonts/index.json) into assets/fonts/engine/. */
function engineFonts(P, families, projDir) {
  const out = [];
  if (!Array.isArray(families) || !families.length) return out;
  let idx = {};
  try { idx = JSON.parse(fs.readFileSync(path.join(P.engineDir, 'fonts', 'index.json'), 'utf8')).families || {}; } catch { return out; }
  const dst = path.join(projDir, 'assets', 'fonts', 'engine');
  for (const fam of [...new Set(families)].slice(0, 6)) {
    if (typeof fam !== 'string' || !FONT_RE.test(fam) || !Array.isArray(idx[fam])) continue;
    for (const v of idx[fam]) {
      const rel = String(v.file || '');
      if (!/^[a-z0-9]+\/[A-Za-z0-9_\-[\],.]+\.(ttf|otf|woff2?)$/.test(rel)) continue;
      const src = path.join(P.engineDir, 'fonts', rel);
      if (!fs.existsSync(src)) continue;
      const name = path.basename(rel).replace(/[^A-Za-z0-9._-]/g, '_');
      fs.mkdirSync(dst, { recursive: true });
      fs.copyFileSync(src, path.join(dst, name));
      out.push({ family: fam, url: `assets/fonts/engine/${name}`, weight: String(v.weight || '400').replace(/[^0-9 ]/g, '') || '400', style: v.style === 'italic' ? 'italic' : 'normal' });
    }
  }
  return out;
}

const ROOT_TAG = /<([a-z][a-z0-9]*)\b[^>]*\bdata-composition-id\s*=\s*["'][^"']+["'][^>]*>/i;

/**
 * index.html as rendered: local GSAP instead of any CDN copy, our @font-face style, the voice-over <audio>
 * (when the composition does not reference it already). Pure, for tests.
 */
export function prepareIndex(html, { fontCss, audioName, audioDur }) {
  let h = html.replace(/<script\b[^>]*\bsrc\s*=\s*["'](?:https?:)?\/\/[^"']*gsap[^"']*["'][^>]*>\s*<\/script>/gi, '');
  const inject = [];
  if (!/src\s*=\s*["']\.?\/?assets\/gsap\.min\.js["']/.test(h)) inject.push('<script src="assets/gsap.min.js"></script>');
  inject.push(`<style id="cvr-fonts">\n${fontCss}\n</style>`);
  if (/<head\b[^>]*>/i.test(h)) h = h.replace(/<head\b[^>]*>/i, (m) => `${m}\n${inject.join('\n')}`);
  else if (/<html\b[^>]*>/i.test(h)) h = h.replace(/<html\b[^>]*>/i, (m) => `${m}\n<head>${inject.join('\n')}</head>`);
  else h = `<!doctype html><html><head>${inject.join('\n')}</head><body>${h}</body></html>`;
  if (audioName && !h.includes(`assets/${audioName}`)) {
    const dur = Number.isFinite(audioDur) && audioDur > 0 ? ` data-duration="${audioDur.toFixed(3)}"` : '';
    const tag = `\n<audio id="cvr-voiceover" src="assets/${audioName}" data-start="0"${dur} data-track-index="20" data-volume="1"></audio>`;
    if (ROOT_TAG.test(h)) h = h.replace(ROOT_TAG, (m) => m + tag);
  }
  return h;
}

/* ── check ─────────────────────────────────────────────────────────────────────────────────────────────────── */

const SECTIONS = ['lint', 'runtime', 'layout', 'motion', 'contrast', 'craft', 'audio'];

/** `hyperframes check --json` stdout → {ok, errors:[…], warnings:[…], log} (log: compact lines for Claude). */
export function readCheck(stdout, strip = '') {
  let s = String(stdout || '');
  if (strip) s = s.split(strip + '/').join('').split(strip).join('.');
  const a = s.indexOf('{'), b = s.lastIndexOf('}');
  let rep = null;
  if (a >= 0 && b > a) { try { rep = JSON.parse(s.slice(a, b + 1)); } catch { rep = null; } }
  if (!rep || typeof rep !== 'object') return { ok: false, errors: [{ section: 'check', code: 'no_report', message: 'hyperframes check printed no JSON report' }], warnings: [], log: 'hyperframes check printed no JSON report.' };
  const errors = [], warnings = [];
  for (const sec of SECTIONS) {
    for (const f of ((rep[sec] || {}).findings || [])) {
      const x = {
        section: sec, code: String(f.code || ''), message: String(f.message || '').slice(0, 400),
        selector: f.selector ? String(f.selector).slice(0, 120) : '', over: f.containerSelector ? String(f.containerSelector).slice(0, 120) : '', time: Number.isFinite(f.time) ? f.time : null,
        file: f.sourceFile ? String(f.sourceFile).slice(0, 80) : '', fix: f.fix ? String(f.fix).slice(0, 300) : (f.hint ? String(f.hint).slice(0, 300) : ''),
      };
      if (f.severity === 'error') errors.push(x); else if (f.severity === 'warning') warnings.push(x);
    }
  }
  const ok = errors.length === 0 && rep.ok !== false;
  if (!ok && !errors.length) errors.push({ section: 'check', code: 'not_ok', message: 'hyperframes check reported a failure without findings' });
  const line = (x, sev) => `${sev} [${x.section}] ${x.code}: ${x.message}${x.selector ? ` (${x.selector})` : ''}${x.over && x.code === 'text_occluded' ? ` covered by ${x.over}` : ''}${x.time != null ? ` at ${x.time}s` : ''}${x.file ? ` in ${x.file}` : ''}${x.fix ? ` Fix: ${x.fix}` : ''}`;
  const log = [...errors.map((x) => line(x, 'ERROR')), ...warnings.slice(0, 25).map((x) => line(x, 'warning'))].join('\n').slice(0, 12000);
  return { ok, errors, warnings, log };
}

/* ── helpers ───────────────────────────────────────────────────────────────────────────────────────────────── */

async function download(url, dest, { signal, max }) {
  if (typeof url !== 'string' || !/^https?:\/\//.test(url)) throw new JobError('invalid_request', 'The voice-over link is missing.');
  let res;
  try { res = await fetchRetry(url, {}, { signal, timeoutMs: 5 * 60_000 }); } catch (e) {
    if (signal.aborted) throw new JobError('canceled', 'Canceled.');
    throw new JobError('internal', `Could not download the voice-over: ${e.message}`);
  }
  if (res.status === 404 || res.status === 403) throw new JobError('not_found', 'The voice-over file is no longer available.');
  if (!res.ok || !res.body) throw new JobError('internal', `Could not download the voice-over (HTTP ${res.status}).`);
  let n = 0;
  const limit = new TransformStream({ transform(c, ctl) { n += c.byteLength; if (n > max) ctl.error(new JobError('too_large', 'The voice-over is too large.')); else ctl.enqueue(c); } });
  await pipeline(Readable.fromWeb(res.body.pipeThrough(limit)), fs.createWriteStream(dest, { mode: 0o600 }));
}

async function probeMedia(P, file, signal) {
  const r = await runProcess(P.ffprobe, ['-v', 'error', '-print_format', 'json', '-show_format', '-show_streams', file],
    { env: wrapperEnv(), timeoutMs: 60_000, signal });
  let j = {}; try { j = JSON.parse(r.stdout || '{}'); } catch { /* bad */ }
  const v = (j.streams || []).find((s) => s.codec_type === 'video');
  const d = parseFloat((j.format || {}).duration);
  return { durationSec: Number.isFinite(d) ? Math.round(d * 100) / 100 : null, width: v ? v.width : null, height: v ? v.height : null,
    hasAudio: (j.streams || []).some((s) => s.codec_type === 'audio') };
}

function hfEnv() { return wrapperEnv({}); }

/* ── render (and motion_preview) ───────────────────────────────────────────────────────────────────────────── */

async function renderComposition(ctx, { videoName, coverName, coverKind = 'cover', label }) {
  const { P, dir } = ctx;
  const d = ctx.data || {};
  if (!hfInstalled(P)) throw new JobError('unavailable', 'HyperFrames is not installed on this Mac (run: agent/setup.sh hyperframes-install).');
  const W = Number.isInteger(d.width) && d.width >= 240 && d.width <= 2160 ? d.width : 1080;
  const H = Number.isInteger(d.height) && d.height >= 240 && d.height <= 3840 ? d.height : 1920;
  const fps = [24, 25, 30, 50, 60].includes(d.fps) ? d.fps : 30;
  const comp = d.composition && typeof d.composition === 'object' ? d.composition : null;
  if (!comp) throw new JobError('invalid_request', 'composition is missing');
  const files = decodeFiles(comp.files);
  for (const it of Array.isArray(d.motionItems) ? d.motionItems.slice(0, 12) : []) {
    if (!it || typeof it.id !== 'string' || !ITEM_ID_RE.test(it.id)) throw new JobError('invalid_request', 'bad motion item id');
    files.push(...decodeFiles(it.files || {}, `motion/${it.id}/`));
  }
  if (files.length > MAX_FILES) throw new JobError('invalid_request', `the composition has more than ${MAX_FILES} files`);
  if (files.reduce((n, [, b]) => n + b.length, 0) > (d.edit ? MAX_EDIT_TOTAL : MAX_TOTAL)) throw new JobError('too_large', `the composition is larger than ${d.edit ? 72 : 6} MB`);
  if (!files.some(([n]) => n === 'index.html')) throw new JobError('invalid_request', 'the composition has no index.html');

  const proj = path.join(dir, 'proj');
  fs.rmSync(proj, { recursive: true, force: true });
  fs.mkdirSync(path.join(proj, 'assets', 'fonts'), { recursive: true, mode: 0o700 });
  for (const [n, buf] of files) {
    const f = path.join(proj, n);
    if (!f.startsWith(proj + path.sep)) throw new JobError('invalid_request', `bad file name ${n}`);
    fs.mkdirSync(path.dirname(f), { recursive: true });
    fs.writeFileSync(f, buf, { mode: 0o600 });
  }
  // local GSAP + fonts (setup.sh copied them into ROOT/runtime/hyperframes/assets); never a CDN at render time
  const A = path.join(P.hfDir, 'assets');
  fs.copyFileSync(path.join(A, 'gsap.min.js'), path.join(proj, 'assets', 'gsap.min.js'));
  for (const f of fs.readdirSync(path.join(A, 'fonts')).filter((x) => x.endsWith('.woff2'))) fs.copyFileSync(path.join(A, 'fonts', f), path.join(proj, 'assets', 'fonts', f));
  const fonts = engineFonts(P, d.fonts, proj);
  // vendor/…: the local copies of the libraries motion items load (setup.sh: ROOT/runtime/hyperframes/vendor)
  const want = new Set();
  for (const [n, buf] of files) if (/\.(html?|js|mjs|css|svg)$/.test(n)) for (const m of buf.toString('utf8').matchAll(/vendor\/[A-Za-z0-9@._/-]+\.js/g)) want.add(m[0]);
  for (const v of want) {
    const src = path.join(P.hfDir, v);
    if (v.includes('..') || !fs.existsSync(src)) { say(ctx, 'warn', `no local copy of ${v}`); continue; }
    fs.mkdirSync(path.dirname(path.join(proj, v)), { recursive: true });
    fs.copyFileSync(src, path.join(proj, v));
  }
  if (!fs.existsSync(path.join(proj, 'hyperframes.json'))) fs.writeFileSync(path.join(proj, 'hyperframes.json'), '{}\n');

  // the owner's brand assets (only those the composition references; the server picked them)
  if (Array.isArray(d.brandAssets) && d.brandAssets.length) {
    ctx.progress('preparing', 'Fetching brand assets', 2);
    const got = await fetchAssetList(d.brandAssets, path.join(proj, 'assets', 'brand'), { signal: ctx.signal });
    say(ctx, 'info', `Brand assets: ${got.join(', ')}`);
  }

  let audioName = null, audioDur = null;
  if (d.audio && typeof d.audio === 'object' && d.audio.url) {
    audioName = /^[A-Za-z0-9_-]{1,40}\.(m4a|mp3|wav|aac)$/.test(String(d.audio.name || '')) ? d.audio.name : 'voiceover.m4a';
    ctx.progress('preparing', 'Fetching the voice-over', 3);
    if (d.audio.extract === true) {   // an edit whose voice file expired: the sound track of the reel video
      const src = path.join(dir, 'source-video.mp4');
      await download(d.audio.url, src, { signal: ctx.signal, max: MAX_SOURCE_VIDEO });
      const x = await runProcess(P.ffmpeg, ['-nostdin', '-hide_banner', '-y', '-v', 'error', '-i', src, '-vn', '-c:a', 'copy', path.join(proj, 'assets', audioName)],
        { env: wrapperEnv(), timeoutMs: 120_000, signal: ctx.signal, onSpawn: ctx.onSpawn, cwd: dir });
      fs.rmSync(src, { force: true });
      if (x.aborted) throw new JobError('canceled', 'Canceled.');
      if (x.code !== 0) throw new JobError('internal', 'ffmpeg could not take the voice-over out of the reel video.');
      say(ctx, 'info', 'Voice-over: the sound track of the earlier reel');
    } else await download(d.audio.url, path.join(proj, 'assets', audioName), { signal: ctx.signal, max: MAX_AUDIO });
    audioDur = (await probeMedia(P, path.join(proj, 'assets', audioName), ctx.signal)).durationSec;
  }
  const idx = path.join(proj, 'index.html');
  const fontCss = fontFaceCss(fonts);
  const raw = fs.readFileSync(idx, 'utf8');
  say(ctx, 'info', `HyperFrames ${label}: ${files.length} file${files.length === 1 ? '' : 's'}, ${W}×${H} @ ${fps} fps`
    + `${audioName ? `, voice-over ${audioDur ?? '?'} s` : ''}${fonts.length ? `, fonts ${[...new Set(fonts.map((f) => f.family))].join('/')}` : ''}`);

  // offline guard (the sandbox refuses the network anyway; this gives Claude a readable reason); index.html each round
  const extOther = [];
  for (const [n] of files) if (n !== 'index.html' && /\.(html|css|js|mjs|svg)$/.test(n)) for (const u of externalRefs(fs.readFileSync(path.join(proj, n), 'utf8'))) extOther.push(`${n}: ${u}`);
  const offlineLog = (ext) => ext.slice(0, 20).map((x) => `ERROR [offline] external_reference: ${x} (renders run with no network; use files under assets/ or inline them)`).join('\n');
  if (extOther.length) {   // other files than index.html: no AI repair can change them
    return checkFailed(ctx, { ok: false, errors: extOther.map((x) => ({ code: 'external_reference', message: x })), warnings: [], log: offlineLog(extOther) });
  }
  let lastProc = null;
  // one check of index.html (+ the raise script of the cheap text_occluded fix): writes the page that renders
  const check = async (html, raise) => {
    const page = withRaise(prepareIndex(html, { fontCss, audioName, audioDur }), raise);
    fs.writeFileSync(idx, page, { mode: 0o600 });
    const ext = externalRefs(page).map((u) => `index.html: ${u}`);
    if (ext.length) return { ok: false, errors: ext.map((x) => ({ code: 'external_reference', message: x })), warnings: [], log: offlineLog(ext) };
    ctx.progress('checking', 'Checking the composition (HyperFrames)', 8);
    const c = await runProcess(P.cvrHf, ['--offline', 'check', proj, '--json', '--no-cache', '--budget', '240s', '--samples', '9'], {
      cwd: dir, env: hfEnv(), timeoutMs: ctx.t.hfCheckTimeoutMs, signal: ctx.signal, onSpawn: ctx.onSpawn, maxOut: 16 * 1024 * 1024,
    });
    if (c.aborted) throw new JobError('canceled', 'Canceled.');
    if (c.timedOut) throw new JobError('timeout', 'hyperframes check timed out.');
    lastProc = c;
    return readCheck(c.stdout, proj);
  };

  // check; on errors the cheap fix and up to 2 AI repairs (lib/jobs/hf_repair.mjs), then fail with the log
  let chk, finalHtml = raw;
  if (d.checkStrict !== false) {
    const res = await checkWithRepair({ html: raw, check, log: (k, t) => say(ctx, k, t),
      repair: (html, log, round) => aiRepair(ctx, html, log, { duration: audioDur || d.lenSec, round }) });
    if (!res.ok) return checkFailed(ctx, res.chk, lastProc, res);
    chk = res.chk;
    finalHtml = res.html;
    if (res.repairs || res.raised) {
      say(ctx, 'info', `hyperframes check passed after ${[res.raised ? `raising ${res.raise.length} hidden text element${res.raise.length === 1 ? '' : 's'}` : '',
        res.repairs ? `${res.repairs} AI repair${res.repairs === 1 ? '' : 's'}` : ''].filter(Boolean).join(' and ')}`);
    }
  } else {
    chk = await check(raw, []);
    if (!chk.ok) for (const e of chk.errors.slice(0, 8)) say(ctx, 'warn', `check (not blocking): [${e.section}] ${e.code}: ${e.message}`);
  }
  // report only: legacy data.kit.presence, or the checks of the ON modules (data.modules)
  const checks = Array.isArray(d.modules) ? await hfChecks(ctx, d, finalHtml) : null;
  const presenceCheck = checks ? (checks.characters && checks.characters.level ? checks.characters : null) : hfPresence(d.kit, finalHtml);
  if (presenceCheck && !checks) say(ctx, presenceCheck.ok ? 'info' : 'warn', presenceSummary(presenceCheck));
  say(ctx, 'info', `hyperframes check passed${chk.warnings.length ? ` with ${chk.warnings.length} warning${chk.warnings.length === 1 ? '' : 's'}` : ''}`);
  for (const w of chk.warnings.slice(0, 8)) say(ctx, 'warn', `check: [${w.section}] ${w.code}: ${w.message}`);

  // render
  ctx.progress('render', 'Rendering (HyperFrames)', 15);
  const out = path.join(proj, 'out.mp4');
  const workers = ctx.t.renderWorkers ? String(ctx.t.renderWorkers) : 'auto';
  const hfTmo = lenTimeoutMs(ctx.t.renderTimeoutMs, audioDur || d.lenSec);   // a 3 min reel gets 3x the time
  let pct = 15;
  const r = await runProcess(P.cvrHf, ['--offline', 'render', proj, '-o', out, '--fps', String(fps), '--quality', d.quality === 'draft' ? 'draft' : 'looks',
    '--workers', workers, '--no-wait'], {
    cwd: dir, env: hfEnv(), timeoutMs: hfTmo, signal: ctx.signal, onSpawn: ctx.onSpawn,
    onLine: (line) => {
      const m = /^@hf-progress (\{.*\})\s*$/.exec(line);
      if (!m) return;
      let ev; try { ev = JSON.parse(m[1]); } catch { return; }
      const p = Math.round(15 + 0.8 * Math.max(0, Math.min(100, +ev.pct || 0)));
      if (p > pct) {
        pct = p;
        ctx.progress('render', ev.code === 'capture' && ev.total ? `Rendering frame ${ev.done}/${ev.total} (HyperFrames)` : 'Rendering (HyperFrames)', pct);
      }
    },
  });
  if (r.aborted) throw new JobError('canceled', 'Canceled.');
  if (r.timedOut) throw new JobError('timeout', `The HyperFrames render timed out after ${Math.round(hfTmo / 60000)} min.`);
  if (r.code !== 0 || !fs.existsSync(out)) {
    const tail = `${r.stderr || ''}\n${r.stdout || ''}`.trim().split('\n').filter((l) => l && !l.startsWith('@hf-progress') && !/[█░]/.test(l)).slice(-4).join(' | ');
    throw new JobError('internal', mask(`hyperframes render exited ${r.code ?? r.signal}: ${tail}`).split(dir).join('<job>').slice(0, 500));
  }
  const info = await probeMedia(P, out, ctx.signal);
  const video = path.join(dir, videoName);
  // a reel: video.mp4 (Instagram master) + preview.mp4 (panel), each encoded once from out.mp4 (lib/encode.mjs)
  const enc = videoName === 'video.mp4' ? await makeReelFiles(ctx, out, dir) : null;
  if (!enc) {
    fs.rmSync(video, { force: true });
    try { fs.linkSync(out, video); } catch { fs.copyFileSync(out, video); }
  }
  const t = Math.min(1.5, Math.max(0, (info.durationSec || 2) / 2));
  const cv = await runProcess(P.ffmpeg, ['-nostdin', '-hide_banner', '-y', '-v', 'error', '-ss', String(t), '-i', video, '-frames:v', '1', '-q:v', '3', path.join(dir, coverName)],
    { env: wrapperEnv(), timeoutMs: 60_000, signal: ctx.signal, onSpawn: ctx.onSpawn, cwd: dir });
  if (cv.code !== 0) say(ctx, 'warn', 'ffmpeg could not take the cover still');
  fs.rmSync(proj, { recursive: true, force: true });
  const meta = { mode: 'render', durationSec: info.durationSec, sizeBytes: fs.statSync(video).size, width: info.width, height: info.height,
    hasAudio: info.hasAudio, warnings: chk.warnings.length, ...(presenceCheck ? { presenceCheck } : {}), ...(checks && Object.keys(checks).length ? { checks } : {}), ...(enc && enc.previewBytes ? { previewBytes: enc.previewBytes } : {}),
    ...(ctx.editSummary ? { edit: ctx.editSummary } : {}),
    files: [[videoName, 'video', 'video/mp4'], ...(enc && enc.preview ? [[enc.preview, 'preview', 'video/mp4']] : []), [coverName, coverKind, 'image/jpeg']] };
  if (info.width !== W || info.height !== H) say(ctx, 'warn', `HyperFrames rendered ${info.width}×${info.height}, expected ${W}×${H}`);
  fs.writeFileSync(path.join(dir, 'result.json'), JSON.stringify(meta), { mode: 0o600 });
  say(ctx, 'result', `HyperFrames rendered ${meta.durationSec ?? '?'} s, ${(meta.sizeBytes / 1048576).toFixed(1)} MB, ${info.width}×${info.height}${info.hasAudio ? ', with sound' : ', silent'}`);
  return finish(ctx, meta);
}

/** Report the check's findings to the server (it fails the job bad_output and keeps the log for the repair pass). */
async function checkFailed(ctx, chk, proc, res = null) {
  chk.log = mask(chk.log).split(ctx.dir).join('<job>');
  say(ctx, 'error', `hyperframes check: ${chk.errors.length} error${chk.errors.length === 1 ? '' : 's'}`);
  for (const line of chk.log.split('\n').slice(0, 20)) say(ctx, 'error', line);
  if (proc && proc.code && !chk.errors.length) L.warn('hf check failed', { jobId: ctx.id, code: proc.code });
  const n = res ? res.repairs : 0;
  await stepUntil(ctx, 'check_failed', { log: chk.log, errors: chk.errors.length, warnings: chk.warnings.length,
    repairs: n, raised: res ? res.raised : 0, ...(ctx.claudeUsage ? { usage: ctx.claudeUsage } : {}) });
  throw new JobError('bad_output', `The HyperFrames composition did not pass hyperframes check${n ? ` after ${n} AI repair${n === 1 ? '' : 's'}` : ''}.`, { retryable: false });
}

/** Upload phase (also resumes a job left in `uploading`). */
/** The presence check of a composition (data.kit {characters:[{key, name, files}], presence}), or null. Never throws. */
export function hfPresence(kit, html) {
  try {
    const p = cleanPresence(kit && kit.presence);
    const chars = (Array.isArray(kit && kit.characters) ? kit.characters : []).slice(0, 12)
      .filter((c) => c && typeof c.name === 'string' && Array.isArray(c.files))
      .map((c) => ({ key: String(c.key || ''), name: c.name.slice(0, 60), files: c.files.filter((f) => typeof f === 'string' && f).slice(0, 12) }));
    if (!p || p.level === 'none' || !chars.length) return null;
    const found = fromHtml(html, chars);
    return found.scenes.length ? evaluate(found, p, chars) : null;
  } catch { return null; }
}

/** The module checks of a composition (modules mode): report only, no AI call. data.kit.characters [{key, name, files}]. */
export async function hfChecks(ctx, d, html) {
  try {
    const kit = d.kit && typeof d.kit === 'object' ? d.kit : {};
    const characters = (Array.isArray(kit.characters) ? kit.characters : []).slice(0, 12)
      .filter((c) => c && typeof c.name === 'string' && Array.isArray(c.files))
      .map((c) => ({ key: String(c.key || ''), name: c.name.slice(0, 60), poses: Object.fromEntries(c.files.filter((f) => typeof f === 'string' && f).slice(0, 12).map((f) => [f, f])) }));
    const mods = resolveModules(d, loadRegistry(ctx.P.engineDir), { characters });
    const env = { kit: { characters, presence: kit.presence }, log: (k, t) => say(ctx, k, t),
      scan: (chars) => { const f = fromHtml(html, chars); if (!f.scenes.length) throw new Error('no scenes'); return f; } };
    return await runChecks(env, mods);
  } catch { return {}; }
}

export async function finish(ctx, meta) {
  const { dir } = ctx;
  const m = meta || JSON.parse(fs.readFileSync(path.join(dir, 'result.json'), 'utf8'));
  ctx.setStatus('uploading');
  ctx.progress('uploading', m.mode === 'voice' ? 'Uploading the voice-over' : 'Uploading the video', 99);
  const files = (m.files || []).filter(([name]) => fs.existsSync(path.join(dir, name)))
    .map(([name, kind, contentType]) => ({ name, kind, path: path.join(dir, name), contentType }));
  await ctx.upload(files);
  const { files: _f, ...result } = m;
  await ctx.complete(result);
  // a HyperFrames reel (not the voice-over, not a motion preview) goes to the Mac's reel library too
  if (ctx.type === 'hf_render' && m.mode === 'render') await keepJobCopy(ctx, files, { draft: (ctx.data || {}).quality === 'draft' });
  ctx.removeWorkDir();
}

export const resume = (ctx) => finish(ctx, null);

/* ── voice: the System path's ElevenLabs voice-over + music bed ────────────────────────────────────────────── */

async function engineStep(ctx, args, env, label) {
  let result = null, err = null;
  const r = await runProcess(ctx.P.cvrReel, args, {
    cwd: ctx.dir, env: wrapperEnv(env), timeoutMs: 10 * 60_000, signal: ctx.signal, onSpawn: ctx.onSpawn,
    onLine: (line) => {
      let ev; try { ev = JSON.parse(line); } catch { return; }
      if (ev.event === 'result') result = ev;
      else if (ev.event === 'error') err = String(ev.error || 'engine error');
      else if (ev.event === 'warn') say(ctx, 'warn', `Engine: ${String(ev.message || '').split(ctx.dir).join('<job>').slice(0, 400)}`);
    },
  });
  if (r.aborted) throw new JobError('canceled', 'Canceled.');
  if (r.timedOut) throw new JobError('timeout', `${label} timed out.`);
  if (!(result && result.ok !== false && r.code === 0)) {
    throw new JobError('internal', mask(`${label}: ${err || `engine exited ${r.code ?? r.signal}`}`).split(ctx.dir).join('<job>').slice(0, 500));
  }
  return result;
}

async function runVoice(ctx) {
  const { P, dir } = ctx;
  const d = ctx.data || {};
  if (!isExecutable(P.cvrReel)) throw new JobError('unavailable', 'The reel engine is not installed on this Mac.');
  const scriptFile = path.join(dir, 'script.txt');
  const projDir = path.join(dir, 'vproj');
  const args = makeArgs({ ...d, draft: false, overrides: undefined }, { scriptFile, projDir });
  args[0] = 'new';
  fs.writeFileSync(scriptFile, cleanScript(d.scriptText), { mode: 0o600 });
  const key = ctx.secrets.elevenKey || '';
  const env = key ? { CVR_ELEVENLABS_KEY: key } : {};
  ctx.progress('voice', 'Preparing the voice-over', 5);
  await engineStep(ctx, args, env, 'cvr-reel new');
  const reelFile = path.join(projDir, 'reel.json');
  const reel = JSON.parse(fs.readFileSync(reelFile, 'utf8'));
  reel.music = { ...(reel.music || {}), sfx: false };   // sfx belong to the System's scene cuts
  fs.writeFileSync(reelFile, JSON.stringify(reel, null, 1));
  ctx.progress('voice', d.voiceId ? 'Recording the voice-over (ElevenLabs)' : 'Timing the script (no voice)', 20);
  const v = await engineStep(ctx, ['voice', projDir], env, 'cvr-reel voice');
  say(ctx, 'info', `Voice: ${v.mode || '?'} (${v.source || '?'}), ${v.words ?? 0} timed words`);
  ctx.progress('voice', 'Mixing the music bed under the voice', 60);
  const mix = await engineStep(ctx, ['mix', projDir], env, 'cvr-reel mix');
  const src = mix.file && fs.existsSync(mix.file) ? mix.file : path.join(projDir, 'audio', 'vo.mp3');
  if (!fs.existsSync(src)) throw new JobError('internal', 'The engine wrote no audio.');
  const out = path.join(dir, 'voiceover.m4a');
  const r = await runProcess(P.ffmpeg, ['-nostdin', '-hide_banner', '-y', '-v', 'error', '-i', src, '-vn', '-c:a', 'aac', '-b:a', '192k', '-ar', '48000', out],
    { env: wrapperEnv(), timeoutMs: 120_000, signal: ctx.signal, onSpawn: ctx.onSpawn, cwd: dir });
  if (r.aborted) throw new JobError('canceled', 'Canceled.');
  if (r.code !== 0 || !fs.existsSync(out)) throw new JobError('internal', 'ffmpeg could not encode the voice-over.');
  let words = [], source = v.source || null;
  try {
    const w = JSON.parse(fs.readFileSync(path.join(projDir, 'build', 'words.json'), 'utf8'));
    source = w.source || source;
    words = (w.words || []).filter((x) => x && typeof x.w === 'string' && Number.isFinite(x.t0) && Number.isFinite(x.t1)).slice(0, 2000)
      .map((x) => ({ w: x.w.slice(0, 60), t0: Math.round(x.t0 * 1000) / 1000, t1: Math.round(x.t1 * 1000) / 1000, ...(x.key ? { key: true } : {}) }));
  } catch { /* no timings: the composition spreads the beats */ }
  const info = await probeMedia(P, out, ctx.signal);
  fs.rmSync(projDir, { recursive: true, force: true });
  const meta = { mode: 'voice', durationSec: info.durationSec, sizeBytes: fs.statSync(out).size, source, music: mix.mood || null, words,
    audio: 'voiceover.m4a', files: [['voiceover.m4a', 'video', 'audio/mp4']] };
  fs.writeFileSync(path.join(dir, 'result.json'), JSON.stringify(meta), { mode: 0o600 });
  say(ctx, 'result', `Voice-over ${info.durationSec ?? '?'} s (${source}${mix.mood ? `, music ${mix.mood}` : ''}), ${words.length} words timed`);
  return finish(ctx, meta);
}

/* ── entry points ──────────────────────────────────────────────────────────────────────────────────────────── */

export async function run(ctx) {
  const d = ctx.data || {};
  if (d.mode === 'voice') return runVoice(ctx);
  if (d.mode === 'compose') {   // the claude_ask runner, with the server's compose (or repair) spec
    ctx.progress('composing', d.repair ? 'Claude is fixing the composition' : 'Claude is composing the video', 10);
    if (!d.claude || typeof d.claude !== 'object') throw new JobError('invalid_request', 'compose needs a Claude spec');
    await claudeLoop(ctx, specWithModules(ctx, d.claude), { preset: 'ask' });
    return undefined;
  }
  if (d.edit) {   // "Make it again" (lib/jobs/hf_edit.mjs): Claude changes the composition first
    const edit = cleanEdit(d.edit);
    if (!edit || edit.engine !== 'hf') throw new JobError('invalid_request', 'edit: not a HyperFrames edit', { retryable: false });
    const r = await runHfEdit(ctx, edit);
    d.composition = { files: r.files };
    ctx.editSummary = r.summary;
  }
  return renderComposition(ctx, { videoName: 'video.mp4', coverName: 'cover.jpg', label: d.edit ? 'edit' : 'render' });
}

export function runPreview(ctx) {
  return renderComposition(ctx, { videoName: 'preview.mp4', coverName: 'preview.jpg', label: 'motion preview' });
}
