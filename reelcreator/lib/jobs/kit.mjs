// The project kit (docs/KIT-AND-TEMPLATES-PLAN.md in the SaaS repo, "Studio renders use the kit"): a studio render
// lease may carry data.kit = {host:{skin,hair,hairStyle,top,top2,glasses,beard,lips}|null, files:[{name, kind, url, ext}],
// characters?:[{key, name, look, poses:{standing|pointing|thinking: "<file name>"}}]} (story characters, IDEA-WIZARD-PLAN.md
// "Server contract: characters": each pose file is one of the files).
// The files are presigned GET links to the server's own storage. They land in <proj>/assets/kit/<name>.<ext>; the
// Claude prompt gets a kit section (host look for the narrator templates, the file list for ui.img).
// kit_draw (lib/jobs/kit_draw.mjs) uses cleanHost too.
import fs from 'node:fs';
import path from 'node:path';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { JobError } from '../claude.mjs';

export const MAX_KIT_FILES = 80;
export const MAX_KIT_CHARACTERS = 6;
export const POSES = ['standing', 'pointing', 'thinking'];
export const MAX_KIT_IMAGE = 5 * 1024 * 1024;
export const MAX_KIT_CLIP = 50 * 1024 * 1024;
export const MAX_KIT_CLIPS_USED = 3;     // clips the agent turns into footage before Claude (first 15 s each)
export const KIT_NAME = /^[a-z0-9][a-z0-9-]{0,59}$/;
export const KIT_KINDS = ['logo', 'logo-dark', 'logo-light', 'character', 'prop', 'background', 'photo', 'clip', 'image'];
const IMAGE_EXTS = ['png', 'jpg', 'jpeg', 'webp', 'svg'];
const CLIP_EXTS = ['mp4', 'mov'];
const HEX = /^#[0-9a-fA-F]{6}$/;
const HAIR = ['crop', 'side', 'curly', 'long', 'bun', 'buzz', 'bob', 'scarf', 'beanie'];   // engine/characters.js HAIR
const TIMEOUT_MS = 3 * 60_000;

// The templates whose host is the engine's shared narrator (engine/characters.js) and how each takes the look.
export const NARRATOR_TEMPLATES = {
  'comic-pop': 'cp.hero(s, panel, {pose, look: HOST}) (look = the host options below)',
  'crayon-host': 'host(s, {...HOST, pose}) from the template kit',
  'myth-buster': 'doctor(s, {...HOST}) (the expert character)',
  'narrator-editorial': 'ne.narrator(s) (it reads "narrator" in reel.json, already set to HOST)',
  'blue-editorial': 'be.host(s) (it reads "narrator" in reel.json, already set to HOST)',
  'living-screencast': 'guide(s, {color: HOST.top}) (the mascot takes the host top colour)',
};

const bad = (m) => new JobError('invalid_request', m, { retryable: false });

/** Host look → only the narrator options, checked (null when absent or empty). Throws invalid_request. */
export function cleanHost(h, where = 'kit.host') {
  if (h == null) return null;
  if (typeof h !== 'object' || Array.isArray(h)) throw bad(`${where} must be an object`);
  const out = {};
  for (const [k, v] of Object.entries(h)) {
    if (v == null || k === 'assetId') continue;
    if (['skin', 'hair', 'top', 'top2', 'lips'].includes(k)) { if (typeof v !== 'string' || !HEX.test(v)) throw bad(`${where}.${k} must be a colour like #1F2A44`); out[k] = v; }
    else if (k === 'hairStyle') { if (!HAIR.includes(v)) throw bad(`${where}.hairStyle must be one of ${HAIR.join(', ')}`); out[k] = v; }
    else if (k === 'glasses') { if (![true, false, 'round', 'square'].includes(v)) throw bad(`${where}.glasses must be true, false, "round" or "square"`); out[k] = v; }
    else if (k === 'beard') { if (typeof v !== 'boolean') throw bad(`${where}.beard must be true or false`); out[k] = v; }
    // other keys (a newer panel) are ignored: they never reach the engine
  }
  return Object.keys(out).length ? out : null;
}

/** data.kit → {host, files:[{name, kind, url, ext, file}]} (checked), or null. Throws invalid_request. */
export function cleanKit(k) {
  if (k == null) return null;
  if (typeof k !== 'object' || Array.isArray(k)) throw bad('kit must be an object');
  const host = cleanHost(k.host);
  const list = k.files == null ? [] : k.files;
  if (!Array.isArray(list)) throw bad('kit.files must be a list');
  if (list.length > MAX_KIT_FILES) throw bad(`kit.files: at most ${MAX_KIT_FILES}`);
  const files = [], seen = new Set();
  for (const [i, f] of list.entries()) {
    const w = `kit.files[${i}]`;
    if (!f || typeof f !== 'object' || Array.isArray(f)) throw bad(`${w} must be an object`);
    if (typeof f.name !== 'string' || !KIT_NAME.test(f.name)) throw bad(`${w}.name must be lowercase letters, digits and dashes`);
    const ext = String(f.ext || '').toLowerCase().replace(/^\./, '');
    const kind = KIT_KINDS.includes(f.kind) ? f.kind : 'image';
    const okExt = kind === 'clip' ? CLIP_EXTS : IMAGE_EXTS;
    if (!okExt.includes(ext)) throw bad(`${w}.ext must be one of ${okExt.join(', ')}`);
    if (typeof f.url !== 'string' || !/^https?:\/\//.test(f.url)) throw bad(`${w}.url is missing`);
    const file = `${f.name}.${ext === 'jpeg' ? 'jpg' : ext}`;
    if (seen.has(file)) continue;
    seen.add(file);
    const note = typeof f.note === 'string' ? f.note.replace(/[\r\n]+/g, ' ').trim().slice(0, 200) : '';
    files.push({ name: f.name, kind, url: f.url, ext: ext === 'jpeg' ? 'jpg' : ext, file, note });
  }
  const characters = cleanCharacters(k.characters, seen);
  if (!host && !files.length) return null;
  return characters.length ? { host, files, characters } : { host, files };
}

/** data.kit.characters → [{key, name, look, poses:{pose: file}}]: only poses whose file is in the kit files. */
function cleanCharacters(list, files) {
  if (list == null) return [];
  if (!Array.isArray(list)) throw bad('kit.characters must be a list');
  const out = [];
  for (const [i, c] of list.slice(0, MAX_KIT_CHARACTERS).entries()) {
    const w = `kit.characters[${i}]`;
    if (!c || typeof c !== 'object' || Array.isArray(c)) throw bad(`${w} must be an object`);
    const name = typeof c.name === 'string' ? c.name.replace(/[\r\n"]+/g, ' ').trim().slice(0, 60) : '';
    if (!name) throw bad(`${w}.name is missing`);
    const poses = {};
    for (const p of POSES) {
      const f = c.poses && typeof c.poses === 'object' ? c.poses[p] : null;
      if (typeof f === 'string' && files.has(f)) poses[p] = f;
    }
    if (!Object.keys(poses).length) continue;
    const look = typeof c.look === 'string' ? c.look.replace(/[\r\n]+/g, ' ').trim().slice(0, 300) : '';
    out.push({ key: typeof c.key === 'string' ? c.key.slice(0, 40) : '', name, look, poses });
  }
  return out;
}

/** Download one kit file to dir/<file> (size-capped). Returns the path. */
export async function fetchKitFile(f, dir, { signal } = {}) {
  const dest = path.join(dir, f.file);
  if (!dest.startsWith(path.resolve(dir) + path.sep)) throw bad(`bad kit file name ${f.file}`);
  const cap = f.kind === 'clip' ? MAX_KIT_CLIP : MAX_KIT_IMAGE;
  fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
  let res;
  try { res = await fetch(f.url, { signal: AbortSignal.any([AbortSignal.timeout(TIMEOUT_MS), ...(signal ? [signal] : [])]), redirect: 'error' }); }
  catch (e) {
    if (signal && signal.aborted) throw new JobError('canceled', 'Canceled.');
    throw new JobError('internal', `Could not download the kit file "${f.file}": ${e.message}`);
  }
  if (res.status === 404 || res.status === 403) throw new JobError('not_found', `The kit file "${f.file}" is no longer available (HTTP ${res.status}).`, { retryable: false });
  if (!res.ok || !res.body) throw new JobError('internal', `Could not download the kit file "${f.file}" (HTTP ${res.status}).`);
  let n = 0;
  const limit = new TransformStream({
    transform(chunk, ctl) {
      n += chunk.byteLength;
      if (n > cap) ctl.error(new JobError('too_large', `The kit file "${f.file}" is larger than ${cap / 1048576} MB.`, { retryable: false }));
      else ctl.enqueue(chunk);
    },
  });
  try { await pipeline(Readable.fromWeb(res.body.pipeThrough(limit)), fs.createWriteStream(dest, { mode: 0o600 })); }
  catch (e) {
    fs.rmSync(dest, { force: true });
    if (e instanceof JobError) throw e;
    if (signal && signal.aborted) throw new JobError('canceled', 'Canceled.');
    throw new JobError('internal', `Could not download the kit file "${f.file}": ${e.message}`);
  }
  return dest;
}

/** All kit files into <proj>/assets/kit/. Returns the checked kit with `rel` (project-relative path) per file. */
export async function fetchKit(kit, proj, opts = {}) {
  if (!kit) return null;
  const dir = path.join(proj, 'assets', 'kit');
  for (const f of kit.files) {
    await fetchKitFile(f, dir, opts);
    f.rel = `assets/kit/${f.file}`;
  }
  return kit;
}

/** reel.json "narrator": the host look for the templates that read it (narrator-editorial, blue-editorial). */
export function applyHostToReel(proj, host) {
  if (!host) return false;
  const rf = path.join(proj, 'reel.json');
  const reel = JSON.parse(fs.readFileSync(rf, 'utf8'));
  reel.narrator = { ...(reel.narrator || {}), ...host };
  fs.writeFileSync(rf, JSON.stringify(reel, null, 2) + '\n');
  return true;
}

/** The kit section of the studio prompt ('' when there is no kit). `footage`: clip names added as footage. */
export function kitPrompt(kit, style, { footage = [] } = {}) {
  if (!kit) return '';
  const L = ['', "The project's kit (the creator's own look and files; use them, they make the reel theirs):"];
  if (kit.host) {
    const how = NARRATOR_TEMPLATES[style];
    L.push(`- Host character look: HOST = ${JSON.stringify(kit.host)}.`);
    L.push(how ? `  This template uses the shared narrator: ${how}. Keep the template's poses and placement.`
      : '  This template does not use the shared narrator: ignore the host look unless the template draws a narrator() character.');
  }
  const charFiles = new Set((kit.characters || []).flatMap((c) => Object.values(c.poses)));
  const imgs = kit.files.filter((f) => f.kind !== 'clip' && !charFiles.has(f.file));
  if (imgs.length) {
    L.push('- Images (paths from the project folder; show them with ui.img(\'<path>\', {w, h, fit}) or an <img src>):');
    for (const f of imgs) L.push(`  ${f.rel} (${f.kind})${f.note ? ` — "${f.note.replace(/"/g, "'")}"` : ''}`);
    L.push('  Logos are the creator\'s own: a small logo on the end card is fine. Photos and props are theirs: use the ones that fit the script.');
  }
  for (const c of kit.characters || []) {
    if (c === (kit.characters || [])[0]) L.push('- Story characters (drawn for this project, transparent PNGs; the same character in every pose):');
    const paths = POSES.filter((p) => c.poses[p]).map((p) => `${p}: assets/kit/${c.poses[p]}`).join(', ');
    L.push(`  Characters: ${c.name}${c.look ? ` (${c.look.replace(/"/g, "'")})` : ''} — images: ${paths}; show them with ui.img in the scenes where they act.`);
  }
  if ((kit.characters || []).length) L.push('  Use the pose that fits the beat (standing to introduce, pointing when the character explains, thinking for a question or a doubt). Never redraw these characters yourself and never change their look.');
  if (footage.length) L.push(`- Video clips added as footage (import { footage } from '/studio/engine/footage.js'; footage(s, '<name>', {...})): ${footage.join(', ')}.`);
  L.push("- Use no real brand logos or real people, except the creator's own logo and the creator's own photos in this kit.");
  return L.join('\n');
}
