// Reel edit (SaaS reels_api/reel_edit.py, migration 0021; docs/REEL-EDIT-PLAN.md in the SaaS repo).
// "Make it again" with instructions: the user writes what to change, can attach images and paste text, and can pick
// scenes in the frame strip. The server sends it as a `render` job with data.edit:
//   {mode: scenes | rebuild, sourceJobId, label, instructions, texts[], allowVoice, scenes:[{n, id, t0, t1, text,
//    said}], sceneCount, stripSource, attachments:[{url, name, ext, size}], project?: {url, size, sha256},
//    frames?: [{n, t, url}]}
// mode scenes: the saved project (project.tgz) of the reel comes back; Claude changes only the picked scenes; the
//   voice stays; the agent compares a grey signature of every other scene before and after (engine `studio scenes`).
// mode rebuild: an old reel without a saved project; the usual studio flow with the request in the prompt.
// This file holds the pure parts (checks, prompts, the project bundle, the scene compare, the strip upload list);
// studio_render.mjs runs them.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { execFileSync } from 'node:child_process';
import { JobError } from '../claude.mjs';
import { fetchRetry } from '../retry.mjs';
import { cleanMarks, cleanMarkImages, markLines } from './marks.mjs';

export const MAX_PROJECT_BYTES = 150 * 1024 * 1024;   // a larger project is not saved (the next edit rebuilds)
export const MAX_IMAGE_BYTES = 10 * 1024 * 1024;
export const MAX_IMAGES = 6;
export const MAX_TEXTS = 5;
export const MAX_TEXT = 5000;
export const MAX_INSTRUCTIONS = 4000;
export const MAX_FRAMES = 24;
export const SIG_THRESHOLD = 3;   // mean grey difference (0-255) above which a scene counts as changed
const IMG_EXT = new Set(['png', 'jpg', 'webp']);
const NAME = 'reel';
const bad = (m) => new JobError('invalid_request', `edit: ${m}`, { retryable: false });
const httpUrl = (u) => typeof u === 'string' && /^https?:\/\//.test(u);
const oneLine = (s, n) => String(s || '').replace(/\s+/g, ' ').trim().slice(0, n);
const num = (v) => (typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= 3600 ? Math.round(v * 100) / 100 : null);

/** Lease data.edit → the checked edit, or null when there is none. Throws JobError invalid_request. */
export function cleanEdit(e) {
  if (e == null) return null;
  if (typeof e !== 'object' || Array.isArray(e)) throw bad('must be an object');
  const mode = e.mode === 'scenes' || e.mode === 'rebuild' ? e.mode : null;
  if (!mode) throw bad('mode must be scenes or rebuild');
  const instructions = typeof e.instructions === 'string' ? e.instructions.replace(/\r\n/g, '\n').trim().slice(0, MAX_INSTRUCTIONS) : '';
  const marks = cleanMarks(e.marks);   // region marks of the frame editor (lib/jobs/marks.mjs)
  if (!instructions && !marks.some((m) => m.note)) throw bad('the instructions are empty');
  const texts = (Array.isArray(e.texts) ? e.texts : []).filter((x) => typeof x === 'string' && x.trim()).slice(0, MAX_TEXTS).map((x) => x.trim().slice(0, MAX_TEXT));
  const scenes = [];
  for (const s of Array.isArray(e.scenes) ? e.scenes.slice(0, 60) : []) {
    if (!s || typeof s !== 'object' || !Number.isInteger(s.n) || s.n < 1 || s.n > 60) continue;
    const t0 = num(s.t0), t1 = num(s.t1);
    if (t0 == null || t1 == null || t1 < t0) continue;
    scenes.push({ n: s.n, id: oneLine(s.id, 60).replace(/[^\p{L}\p{N} ._:-]/gu, '') || `scene-${s.n}`, t0, t1, text: oneLine(s.text, 400), said: oneLine(s.said, 1000) });
  }
  const attachments = [];
  for (const [i, a] of (Array.isArray(e.attachments) ? e.attachments : []).slice(0, MAX_IMAGES).entries()) {
    const ext = String((a && a.ext) || '').toLowerCase();
    if (!a || !httpUrl(a.url) || !IMG_EXT.has(ext)) throw bad(`attachment ${i + 1} is not valid`);
    if (!Number.isInteger(a.size) || a.size <= 0 || a.size > MAX_IMAGE_BYTES) throw bad(`attachment ${i + 1} is too large`);
    attachments.push({ url: a.url, ext, size: a.size, name: `image-${i + 1}.${ext}` });
  }
  const engine = e.engine === 'hf' ? 'hf' : 'studio';   // hf: a HyperFrames reel (lib/jobs/hf_edit.mjs), no saved project
  const hfScenes = [];
  for (const s of engine === 'hf' && Array.isArray(e.hfScenes) ? e.hfScenes.slice(0, 40) : []) {
    const t0 = s && num(s.t0), t1 = s && num(s.t1);
    if (Number.isInteger(s && s.n) && t0 != null && t1 != null && t1 > t0) hfScenes.push({ n: s.n, id: oneLine(s.id, 60), t0, t1, text: oneLine(s.text, 400) });
  }
  let project = null;
  if (mode === 'scenes' && engine !== 'hf') {
    const p = e.project;
    if (!p || !httpUrl(p.url) || !Number.isInteger(p.size) || p.size <= 0 || p.size > MAX_PROJECT_BYTES) throw bad('the saved project is missing');
    project = { url: p.url, size: p.size, sha256: typeof p.sha256 === 'string' && /^[0-9a-f]{64}$/.test(p.sha256) ? p.sha256 : null };
  }
  const frames = [];
  for (const f of (Array.isArray(e.frames) ? e.frames : []).slice(0, MAX_FRAMES)) {
    if (f && Number.isInteger(f.n) && f.n > 0 && httpUrl(f.url)) frames.push({ n: f.n, t: num(f.t), url: f.url });
  }
  return {
    mode, instructions, texts, scenes, attachments, project, frames, marks, markImages: cleanMarkImages(e.markImages),
    allowVoice: e.allowVoice === true, label: oneLine(e.label, 80) || 'Edit',
    sceneCount: Number.isInteger(e.sceneCount) && e.sceneCount >= 0 ? e.sceneCount : scenes.length,
    stripSource: ['scenes', 'video', 'composition'].includes(e.stripSource) ? e.stripSource : null,
    engine, hfScenes, script: engine === 'hf' ? String(e.script || '').slice(0, 20000) : '',
    duration: num(e.duration), rules: engine === 'hf' && typeof e.rules === 'string' ? e.rules.slice(0, 60000) : '',
    sourceJobId: typeof e.sourceJobId === 'string' ? e.sourceJobId.slice(0, 40) : '',
  };
}

/** Download one file (no redirect, a size cap, the announced size and sha256 when given). Returns dest. */
export async function fetchCapped(url, dest, { cap, size = null, sha256 = null, label = 'file', signal, retryMs, sleep } = {}) {
  fs.mkdirSync(path.dirname(dest), { recursive: true, mode: 0o700 });
  let res;
  try { res = await fetchRetry(url, { redirect: 'error' }, { signal, timeoutMs: 15 * 60_000, retryMs, sleep }); }
  catch (e) {
    if (signal && signal.aborted) throw new JobError('canceled', 'Canceled.');
    throw new JobError('internal', `Could not download the ${label}: ${e.message}`);
  }
  if (res.status === 404 || res.status === 403) throw new JobError('not_found', `The ${label} is no longer available (HTTP ${res.status}).`, { retryable: false });
  if (!res.ok || !res.body) throw new JobError('internal', `Could not download the ${label} (HTTP ${res.status}).`);
  let n = 0;
  const hash = crypto.createHash('sha256');
  const limit = new TransformStream({
    transform(chunk, ctl) {
      n += chunk.byteLength;
      if (n > cap || (size != null && n > size)) ctl.error(new JobError('too_large', `The ${label} is larger than allowed.`, { retryable: false }));
      else { hash.update(chunk); ctl.enqueue(chunk); }
    },
  });
  try { await pipeline(Readable.fromWeb(res.body.pipeThrough(limit)), fs.createWriteStream(dest, { mode: 0o600 })); }
  catch (e) {
    fs.rmSync(dest, { force: true });
    if (e instanceof JobError) throw e;
    if (signal && signal.aborted) throw new JobError('canceled', 'Canceled.');
    throw new JobError('internal', `Could not download the ${label}: ${e.message}`);
  }
  if (size != null && n !== size) { fs.rmSync(dest, { force: true }); throw new JobError('internal', `The ${label} arrived with ${n} bytes, expected ${size}.`); }
  if (sha256 && hash.digest('hex') !== sha256) { fs.rmSync(dest, { force: true }); throw new JobError('internal', `The ${label} did not match its checksum.`); }
  return dest;
}

/** The images, the pasted text and the earlier reel's frames into <ws>/edit/. Returns {images, notes, frames} (ws-relative). */
export async function fetchEditInputs(edit, ws, { proj = null, signal, fetchFile = fetchCapped } = {}) {
  const dir = path.join(ws, 'edit');
  fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
  const images = [];
  for (const a of edit.attachments) {
    await fetchFile(a.url, path.join(dir, a.name), { cap: MAX_IMAGE_BYTES, size: a.size, label: `attached image ${a.name}`, signal });
    images.push(`edit/${a.name}`);
    if (proj) {   // the reel page can show it: <proj>/assets/edit/<name>
      fs.mkdirSync(path.join(proj, 'assets', 'edit'), { recursive: true });
      fs.copyFileSync(path.join(dir, a.name), path.join(proj, 'assets', 'edit', a.name));
    }
  }
  let notes = null;
  if (edit.texts.length) {
    fs.writeFileSync(path.join(dir, 'notes.txt'), edit.texts.map((t, i) => `--- Text ${i + 1} ---\n${t}`).join('\n\n') + '\n', { mode: 0o600 });
    notes = 'edit/notes.txt';
  }
  const frames = [];
  for (const f of edit.frames) {
    const name = `old-${String(f.n).padStart(2, '0')}.jpg`;
    try { await fetchFile(f.url, path.join(dir, name), { cap: 8 * 1024 * 1024, label: `frame ${f.n} of the earlier reel`, signal }); frames.push({ n: f.n, t: f.t, rel: `edit/${name}` }); }
    catch (e) { if (e.type === 'canceled') throw e; }   // a missing old frame only makes the prompt shorter
  }
  // the scene stills with the marks drawn on them (the server's; the agent draws the exact frames when it can)
  const markImages = [];
  for (const m of edit.markImages || []) {
    try { await fetchFile(m.url, path.join(dir, 'marks', m.name), { cap: 8 * 1024 * 1024, size: m.size, label: `marked frame of scene ${m.scene}`, signal }); markImages.push({ scene: m.scene, rel: `edit/marks/${m.name}` }); }
    catch (e) { if (e.type === 'canceled') throw e; }   // a missing picture: the prompt still has the positions
  }
  return { images, notes, frames, markImages };
}

// ── the saved project (project.tgz) ─────────────────────────────────────────────────────────────────────────────
// Left out: the outputs, the stills, the build videos and chunks, the mix, the edit compare stills, and the frame
// folders of footage/ (kit clips are added again from the kit; a CVR Animation take is rendered again).
// cut.mp4 (a face reel) is its own upload (kind face_cut), so it is not in the project a second time.
const SKIP_TOP = new Set(['out', 'stills', 'strip', 'node_modules', '.git', 'cut.mp4']);
const SKIP_BUILD = /^(_chunks|before|after|marks|_sheet\.html|.*\.mp4|mix\.wav|render-errors\.txt)$/;

/** The files of a project to save, relative to it (sorted). */
export function projectFiles(proj) {
  const out = [];
  const walk = (rel) => {
    for (const e of fs.readdirSync(path.join(proj, rel), { withFileTypes: true })) {
      const r = rel ? `${rel}/${e.name}` : e.name;
      if (e.name === '.DS_Store' || e.isSymbolicLink()) continue;
      if (!rel && SKIP_TOP.has(e.name)) continue;
      if (rel === 'build' && SKIP_BUILD.test(e.name)) continue;
      if (rel === 'footage' && e.isDirectory()) continue;   // frames: made again
      if (e.isDirectory()) walk(r);
      else if (e.isFile()) out.push(r);
    }
  };
  walk('');
  return out.sort();
}

/** Pack the project into <dest> (tar.gz). Returns {path, size} or null when it is larger than the cap. */
export function packProject(proj, dest, { cap = MAX_PROJECT_BYTES, tar = '/usr/bin/tar' } = {}) {
  const files = projectFiles(proj);
  const list = `${dest}.list`;
  fs.writeFileSync(list, files.join('\n') + '\n');
  try { execFileSync(tar, ['-czf', dest, '-C', proj, '-T', list], { stdio: 'pipe', timeout: 5 * 60_000 }); }
  finally { fs.rmSync(list, { force: true }); }
  const size = fs.statSync(dest).size;
  if (size > cap) { fs.rmSync(dest, { force: true }); return null; }
  return { path: dest, size };
}

/** Unpack a saved project into <proj> (made empty first). Refuses absolute or ../ names; drops links. */
export function unpackProject(tgz, proj, { tar = '/usr/bin/tar' } = {}) {
  const names = execFileSync(tar, ['-tzf', tgz], { encoding: 'utf8', timeout: 2 * 60_000, maxBuffer: 64 << 20 }).split('\n').filter(Boolean);
  for (const n of names) {
    if (n.startsWith('/') || n.split('/').includes('..')) throw new JobError('invalid_request', 'The saved project of this reel is not safe to open.', { retryable: false });
  }
  fs.rmSync(proj, { recursive: true, force: true });
  fs.mkdirSync(proj, { recursive: true });
  execFileSync(tar, ['-xzf', tgz, '-C', proj], { stdio: 'pipe', timeout: 5 * 60_000 });
  const drop = (dir) => {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      const f = path.join(dir, e.name);
      if (e.isSymbolicLink()) fs.rmSync(f, { force: true });
      else if (e.isDirectory()) drop(f);
    }
  };
  drop(proj);
  if (!fs.existsSync(path.join(proj, 'reel.json'))) throw new JobError('invalid_request', 'The saved project of this reel has no reel.json.', { retryable: false });
  for (const d of ['build', 'audio', 'assets', 'out', 'stills']) fs.mkdirSync(path.join(proj, d), { recursive: true });
  return names.length;
}

// ── scenes (engine `studio scenes`) ─────────────────────────────────────────────────────────────────────────────

/** The JSON line of `studio scenes` stdout, or null. */
export function parseScenes(stdout) {
  const line = String(stdout || '').trim().split('\n').filter((l) => l.startsWith('{')).pop();
  try { const j = JSON.parse(line || 'null'); return j && Array.isArray(j.scenes) ? j : null; } catch { return null; }
}

/** Mean grey difference of two signatures (base64), 255 when one is missing. Same as engine scenes.mjs sigDiff. */
export function sigDiff(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string') return 255;
  const x = Buffer.from(a, 'base64'), y = Buffer.from(b, 'base64');
  if (!x.length || x.length !== y.length) return 255;
  let s = 0; for (let i = 0; i < x.length; i++) s += Math.abs(x[i] - y[i]);
  return s / x.length;
}

/** The scenes the user did NOT pick that changed between two `scenes` runs: [n]. Every scene counts when the
 *  number of scenes changed. */
export function changedOther(before, after, picked, { threshold = SIG_THRESHOLD } = {}) {
  if (!before || !after) return [];
  const pick = new Set(picked);
  const a = before.scenes || [], b = after.scenes || [];
  if (a.length !== b.length) return a.map((s) => s.n).filter((n) => !pick.has(n));
  const out = [];
  for (const [i, s] of a.entries()) {
    if (pick.has(s.n)) continue;
    const t = b[i];
    if (Math.abs((s.t0 || 0) - (t.t0 || 0)) > 0.05 || Math.abs((s.t1 || 0) - (t.t1 || 0)) > 0.05 || sigDiff(s.sig, t.sig) > threshold) out.push(s.n);
  }
  return out;
}

/** The strip of a finished reel from `scenes --stills --out strip` → {files (upload list), strip (for complete())}. */
export function stripUploads(proj, res, dir) {
  const files = [], scenes = [];
  for (const s of (res && res.scenes) || []) {
    if (!s || typeof s.still !== 'string' || !Number.isInteger(s.n)) continue;
    const src = path.resolve(proj, s.still);
    if (!src.startsWith(path.resolve(proj) + path.sep) || !fs.existsSync(src)) continue;
    const name = `strip-${String(s.n).padStart(2, '0')}.jpg`, dst = path.join(dir, name);
    fs.rmSync(dst, { force: true });
    fs.copyFileSync(src, dst);
    files.push({ name, kind: 'strip', path: dst, contentType: 'image/jpeg' });
    scenes.push({ n: s.n, id: s.id, t0: s.t0, t1: s.t1, t: s.t, still: name, text: s.text || '', said: s.said || '' });
  }
  return { files, strip: scenes.length ? { duration: res.duration, scenes } : null };
}

// ── prompts ─────────────────────────────────────────────────────────────────────────────────────────────────────
const q = (s) => String(s || '').replace(/"""/g, '"');
const fmt = (t) => (typeof t === 'number' ? t.toFixed(2) : '?');

function requestLines(edit, inputs) {
  return [
    'The user\'s request (follow it exactly; it may be in any language):',
    '"""', q(edit.instructions || '(no general request: the marks below say what to change)'), '"""',
    inputs.notes ? `The user also pasted text for this change: ${inputs.notes} (read it).` : '',
    inputs.images.length ? `The user attached pictures. LOOK at each one with the Read tool: ${inputs.images.join(', ')}. Use them as the request says (a reference for the look, a layout to copy, or a picture to show). The same files are in videos/${NAME}/assets/edit/: to show one in the reel, use ui.img('assets/edit/<name>', {w, h, fit: 'contain'}), only when the request asks to show it.` : '',
    ...markLines(edit.marks || [], { probe: inputs.marksProbe || null, serverImages: inputs.markImages || [], engine: 'studio' }),
  ].filter(Boolean);
}

/** The Claude request of a scenes-mode edit (the saved project is in videos/reel/). */
export function editPrompt(a, edit, inputs, { styleRel = null, voiced = true, sceneList = [] } = {}) {
  const S = styleRel || `studio/styles/${a.style}`;
  const P = `videos/${NAME}`;
  const picked = edit.scenes;
  const all = sceneList.length ? sceneList : picked;
  return [
    `Edit a finished reel made with the CVR Studio engine, in the template "${a.style}". You work alone: nobody can answer questions, so decide and go.`,
    '',
    `The project is ${P}/. It is the finished reel: the scene code is in ${P}/scenes/, the script in ${P}/script.txt${voiced ? `, the voice-over and its word times in ${P}/build/ (${P}/build/word_index.txt)` : ''}.`,
    `A copy of the scene code before your change is in edit/original-scenes/ (read only).`,
    `Read first: studio/guides/engine.md, ${S}/STYLE.md, and all of the scene code in ${P}/scenes/.`,
    '',
    ...requestLines(edit, inputs),
    '',
    all.length ? 'The scenes of the reel (number · id · start-end):' : '',
    ...all.map((s) => `  ${s.n} · ${s.id} · ${fmt(s.t0)}-${fmt(s.t1)} s${s.text ? ` · on screen: "${q(s.text).slice(0, 160)}"` : ''}`),
    picked.length
      ? `Change ONLY these scenes: ${picked.map((s) => `${s.n} (${s.id}, ${fmt(s.t0)}-${fmt(s.t1)} s)`).join(', ')}. Each scene is one scene('<id>', ...) call in the scene code.`
      : 'The request is for the whole reel. Change what it asks for, and keep everything it does not mention.',
    picked.length ? 'Do not change any other scene: not its code, its timing, its text or its look. Keep every scene id and the scene order. Shared code (helpers, the theme) that other scenes use stays as it is: put a change for a picked scene inside that scene.' : 'Keep the scene ids, the scene order and the timing unless the request asks to change them.',
    edit.allowVoice
      ? `Spoken words: only when the request changes what is SAID, edit ${P}/script.txt (only the lines of ${picked.length ? 'the picked scenes' : 'the parts the request names'}). The agent then records the voice again and asks you to fit the scenes to the new word times. Otherwise do not touch ${P}/script.txt.`
      : `Do not change ${P}/script.txt: the voice-over stays exactly as it is. Only what shows on screen can change; keep every cue on its word.`,
    '',
    'Then:',
    `- Run: node studio/tools/studio.mjs stills ${P} <the middle times of the changed scenes>   and LOOK at ${P}/stills/sheet.jpg. Fix and look again. At most 3 rounds.`,
    `- Run: node studio/tools/studio.mjs check ${P}   and fix its errors.`,
    `- node studio/tools/studio.mjs scenes ${P}   lists the scenes with their times when you need them.`,
    a.style === 'cvr-animation' ? `- CVR Animation: a change to the take (${P}/animation/production.json) needs node studio/tools/studio.mjs animation render ${P} (Bash timeout 600000 ms).` : '',
    '- Bash allows only these studio commands, one per call: no && or ; chains, no cd, no other shell tools. Read files with the Read, Glob and Grep tools.',
    '- Do not render, mix, export or record a voice: the agent does that after you.',
    'Never invent numbers, prices or results.',
    'When the reel is ready, reply with one line: DONE and the numbers of the scenes you changed.',
  ].filter((l) => l !== '').join('\n');
}

/** Extra lines for the studio prompt of a rebuild-mode edit (an old reel without a saved project). */
export function rebuildLines(edit, inputs) {
  const picked = edit.scenes;
  return [
    '',
    'This reel is a new version of an earlier reel of the user. Make it from the script as usual, and follow this request:',
    ...requestLines(edit, inputs),
    inputs.frames.length ? `Frames of the earlier reel (LOOK at them with the Read tool): ${inputs.frames.map((f) => `${f.rel}${f.t != null ? ` (${fmt(f.t)} s)` : ''}`).join(', ')}. Make the new reel look like the earlier one, except what the request changes.` : '',
    picked.length ? `The request is about these moments of the earlier reel: ${picked.map((s) => `${s.n} (${fmt(s.t0)}-${fmt(s.t1)} s${s.text ? `, on screen: "${q(s.text).slice(0, 120)}"` : ''})`).join(', ')}. Change those parts; keep the rest like the earlier reel.` : '',
    '',
  ].filter((l) => l !== '');
}

/** One request to put back the scenes the user did not pick. */
export function restorePrompt(changed) {
  return [
    `You changed scenes the user did not pick: ${changed.join(', ')}. The user asked to keep them exactly as they were.`,
    `Put each of them back as it was: the scene code before your change is in edit/original-scenes/. Keep your change of the picked scenes.`,
    `Then run: node studio/tools/studio.mjs check videos/${NAME}   and fix its errors.`,
    'Bash allows only the studio commands, one per call. Do not render, mix or export.',
    'When done, reply with one line: DONE.',
  ].join('\n');
}

/** After a new voice-over: fit the cues to the new word times. */
export function revoicePrompt() {
  return [
    `The voice-over was recorded again from the new videos/${NAME}/script.txt, so the word times changed: videos/${NAME}/build/word_index.txt.`,
    `Check every cue in the scene code ('w:N', '"word"', seconds) against the new word index and fix the ones that moved. Change nothing else.`,
    `Then run: node studio/tools/studio.mjs stills videos/${NAME} <4-6 times>   and LOOK at videos/${NAME}/stills/sheet.jpg, and node studio/tools/studio.mjs check videos/${NAME}   and fix its errors.`,
    'Bash allows only the studio commands, one per call. Do not render, mix or export.',
    'When done, reply with one line: DONE.',
  ].join('\n');
}
