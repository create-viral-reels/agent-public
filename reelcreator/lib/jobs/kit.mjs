// The project kit (docs/KIT-AND-TEMPLATES-PLAN.md in the SaaS repo, "Studio renders use the kit"): a studio render
// lease may carry data.kit = {host:{skin,hair,hairStyle,top,top2,glasses,beard,lips}|null, files:[{name, kind, url, ext}],
// characters?:[{key, name, look, poses:{<poseKey>: "<file name>"}, poseLabels?:{<poseKey>: label}}],
// fonts?:[{role: "heading"|"body", family, faces:[{file, weight, style, unicodeRange}]}]} (story characters with their
// own poses and the brand fonts, IDEA-WIZARD-PLAN.md "Server contract: Brand kit v2" §11 and §15: each pose file and
// font file is one of the files).
// The files are presigned GET links to the server's own storage. They land in <proj>/assets/kit/<name>.<ext>; the
// Claude prompt gets a kit section (host look for the narrator templates, the file list for ui.img).
// kit_draw (lib/jobs/kit_draw.mjs) uses cleanHost too.
import fs from 'node:fs';
import { cleanPresence, presencePrompt } from './presence.mjs';
import path from 'node:path';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { JobError } from '../claude.mjs';
import { fetchRetry } from '../retry.mjs';

export const MAX_KIT_FILES = 80;
export const MAX_KIT_CHARACTERS = 6;
export const POSES = ['standing', 'pointing', 'thinking'];   // the old fixed poses (a character may have any poses now)
export const POSE_KEY = /^[a-z0-9][a-z0-9-]{0,23}$/;
export const MAX_POSES = 6;
export const MAX_FONT_FACES = 16;
export const MAX_KIT_IMAGE = 5 * 1024 * 1024;
export const MAX_KIT_CLIP = 50 * 1024 * 1024;
export const MAX_KIT_CLIPS_USED = 3;     // clips the agent turns into footage before Claude (first 15 s each)
export const KIT_NAME = /^[a-z0-9][a-z0-9-]{0,59}$/;
export const KIT_KINDS = ['logo', 'logo-dark', 'logo-light', 'character', 'prop', 'background', 'photo', 'clip', 'image', 'font', 'hand'];
const IMAGE_EXTS = ['png', 'jpg', 'jpeg', 'webp', 'svg'];
const CLIP_EXTS = ['mp4', 'mov'];
const FONT_EXTS = ['woff2', 'ttf'];
const URANGE = /^[Uu0-9A-Fa-f+?,\- ]{1,600}$/;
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
  // CVR Animation: the agent draws the host's five expression faces for the take's speaker (`studio animation faces`)
  'cvr-animation': 'the speaker of the take wears the host face: the agent already ran `animation faces` (cast[].faces in animation/production.json, keep them)',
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
    const okExt = kind === 'clip' ? CLIP_EXTS : kind === 'font' ? FONT_EXTS : IMAGE_EXTS;
    if (!okExt.includes(ext)) throw bad(`${w}.ext must be one of ${okExt.join(', ')}`);
    if (typeof f.url !== 'string' || !/^https?:\/\//.test(f.url)) throw bad(`${w}.url is missing`);
    const file = `${f.name}.${ext === 'jpeg' ? 'jpg' : ext}`;
    if (seen.has(file)) continue;
    seen.add(file);
    const note = typeof f.note === 'string' ? f.note.replace(/[\r\n]+/g, ' ').trim().slice(0, 200) : '';
    files.push({ name: f.name, kind, url: f.url, ext: ext === 'jpeg' ? 'jpg' : ext, file, note });
  }
  const characters = cleanCharacters(k.characters, seen);
  const fonts = cleanFonts(k.fonts, seen);
  if (!host && !files.length) return null;
  const out = { host, files };
  if (characters.length) out.characters = characters;
  if (fonts.length) out.fonts = fonts;
  const presence = cleanPresence(k.presence);   // how often the characters show (presence.mjs)
  if (presence) out.presence = presence;
  return out;
}

/** data.kit.fonts → [{role, family, faces:[{file, weight, style, unicodeRange}]}]: only faces whose file is a kit file. */
function cleanFonts(list, files) {
  if (list == null) return [];
  if (!Array.isArray(list)) throw bad('kit.fonts must be a list');
  const out = [];
  for (const [i, f] of list.slice(0, 2).entries()) {
    const w = `kit.fonts[${i}]`;
    if (!f || typeof f !== 'object' || Array.isArray(f)) throw bad(`${w} must be an object`);
    const role = f.role === 'heading' || f.role === 'body' ? f.role : null;
    const family = typeof f.family === 'string' ? f.family.replace(/["'\\;{}<>\r\n]+/g, ' ').trim().slice(0, 60) : '';
    if (!role || !family) throw bad(`${w} needs a role (heading or body) and a family`);
    const faces = [];
    for (const x of Array.isArray(f.faces) ? f.faces.slice(0, MAX_FONT_FACES) : []) {
      if (!x || typeof x.file !== 'string' || !files.has(x.file)) continue;
      const weight = Number.isInteger(x.weight) && x.weight >= 100 && x.weight <= 900 ? x.weight : 400;
      const style = x.style === 'italic' ? 'italic' : 'normal';
      const unicodeRange = typeof x.unicodeRange === 'string' && URANGE.test(x.unicodeRange) ? x.unicodeRange : '';
      faces.push({ file: x.file, weight, style, unicodeRange });
    }
    if (faces.length) out.push({ role, family, faces });
  }
  return out;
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
    const poses = {}, labels = {};
    const src = c.poses && typeof c.poses === 'object' && !Array.isArray(c.poses) ? c.poses : {};
    const lab = c.poseLabels && typeof c.poseLabels === 'object' && !Array.isArray(c.poseLabels) ? c.poseLabels : {};
    for (const [p, f] of Object.entries(src)) {
      if (Object.keys(poses).length >= MAX_POSES) break;
      if (!POSE_KEY.test(p) || typeof f !== 'string' || !files.has(f)) continue;
      poses[p] = f;
      const l = typeof lab[p] === 'string' ? lab[p].replace(/[\r\n"]+/g, ' ').trim().slice(0, 60) : '';
      labels[p] = l || p.replace(/-/g, ' ');
    }
    if (!Object.keys(poses).length) continue;
    const look = typeof c.look === 'string' ? c.look.replace(/[\r\n]+/g, ' ').trim().slice(0, 300) : '';
    out.push({ key: typeof c.key === 'string' ? c.key.slice(0, 40) : '', name, look, poses, labels });
  }
  return out;
}

/** Download one kit file to dir/<file> (size-capped). A server restart is waited out. Returns the path.
 * opts: {signal, retryMs, sleep} (the last two for tests) */
export async function fetchKitFile(f, dir, { signal, retryMs, sleep } = {}) {
  const dest = path.join(dir, f.file);
  if (!dest.startsWith(path.resolve(dir) + path.sep)) throw bad(`bad kit file name ${f.file}`);
  const cap = f.kind === 'clip' ? MAX_KIT_CLIP : MAX_KIT_IMAGE;
  fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
  let res;
  try { res = await fetchRetry(f.url, { redirect: 'error' }, { signal, timeoutMs: TIMEOUT_MS, retryMs, sleep }); }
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

export const BRAND_GUIDE = 'studio/guides/brand-kit.md';
const LOGO_KINDS = ['logo', 'logo-dark', 'logo-light'];

/**
 * The engine-drawn corner logo (module "logo" ON, modules mode): reel.json logo {dark?, light?, position, size} from the
 * kit's logo files (logo-dark / logo-light, else logo for both). The CVR Studio engine draws the mark (engine/logo.js).
 * Returns the written object, or null when the kit has no logo file.
 */
export function applyLogoToReel(proj, kit, placement) {
  const files = (kit && kit.files) || [];
  const rel = (k) => { const f = files.find((x) => x.kind === k); return f ? (f.rel || `assets/kit/${f.file}`) : null; };
  const dark = rel('logo-dark') || rel('logo'), light = rel('logo-light') || rel('logo');
  if (!dark && !light) return null;
  const logo = { ...(dark ? { dark } : {}), ...(light ? { light } : {}), position: placement.position, size: placement.size };
  const rf = path.join(proj, 'reel.json');
  const reel = JSON.parse(fs.readFileSync(rf, 'utf8'));
  reel.logo = logo;
  fs.writeFileSync(rf, JSON.stringify(reel, null, 2) + '\n');
  return logo;
}

/** theme.base {bg, ink, accent, accent2?} of the lease (brand colours), checked, or null. */
export function brandColours(theme) {
  const b = theme && typeof theme === 'object' && !Array.isArray(theme) ? theme.base : null;
  if (!b || typeof b !== 'object' || Array.isArray(b)) return null;
  const out = {};
  for (const k of ['bg', 'ink', 'accent', 'accent2']) if (typeof b[k] === 'string' && HEX.test(b[k])) out[k] = b[k].toLowerCase();
  return out.bg && out.ink && out.accent ? out : null;
}

/** {name, files:[pose file]} of each story character (the legacy check: each one shows; modules.mjs neededCharacters). */
export function requiredCharacters(kit) {
  return ((kit && kit.characters) || []).map((c) => ({ name: c.name, files: Object.values(c.poses) }));
}

/** The characters whose pose files the scene code never names (sources: the text of scenes/*.js). */
export function missingCharacters(kit, sources) {
  const text = Array.isArray(sources) ? sources.join('\n') : String(sources || '');
  return requiredCharacters(kit).filter((c) => !c.files.some((f) => text.includes(f)));
}

/**
 * The brand kit section of the studio prompt ('' when there is no kit and no brand colours). `footage`: clip names
 * added as footage. `theme`: the lease theme (brand colours when it has a base).
 */
export function kitPrompt(kit, style, { footage = [], theme = null, modules = false, logoMark = null } = {}) {
  const colours = brandColours(theme);
  if (!kit && !colours) return '';
  const files = (kit && kit.files) || [];
  const chars = (kit && kit.characters) || [];
  const L = ['', "## The creator's brand kit (their own look and files: use them, they make the reel theirs)",
    modules ? `Read ${BRAND_GUIDE} and MODULES.md before you write the scenes. The kit below has only the files of the modules that are on.`
      : `Read ${BRAND_GUIDE} before you write the scenes. It says how to place the characters, props, backgrounds and the logo, and how to use the brand colours and fonts.`];
  if (kit && kit.host) {
    const how = NARRATOR_TEMPLATES[style];
    L.push(`- Host character look: HOST = ${JSON.stringify(kit.host)}.`);
    L.push(how ? `  This template uses the shared narrator: ${how}. Keep the template's poses and placement.`
      : '  This template does not use the shared narrator: ignore the host look unless the template draws a narrator() character.');
  }
  if (chars.length) {
    L.push(modules ? '- Story characters (the characters module is on: show them at the level of MODULES.md, with ui.img, in the scenes where they act; drawn for this project, transparent PNGs, the same character in every pose):'
      : '- Story characters (REQUIRED: show each character below at least once, with ui.img, in the scene where it acts; drawn for this project, transparent PNGs, the same character in every pose):');
    for (const c of chars) {
      const paths = Object.keys(c.poses).map((p) => `${(c.labels && c.labels[p]) || p}: assets/kit/${c.poses[p]}`).join(', ');
      L.push(`  Characters: ${c.name}${c.look ? ` (${c.look.replace(/"/g, "'")})` : ''} — images: ${paths}; show them with ui.img in the scenes where they act.`);
    }
    L.push('  Use the pose that fits the beat (each image is named by the action it shows). One character leads a scene. Never redraw these characters yourself, never stretch, recolour or crop them, and put no text on them.');
    L.push(modules ? '  After you, the agent checks the characters against the level of MODULES.md.' : '  After you, the agent checks that the scene code names a pose file of each character above.');
  }
  if (!modules && kit && kit.presence && (chars.length || kit.presence.level === 'none')) L.push(...presencePrompt(kit.presence, chars));
  const charFiles = new Set(chars.flatMap((c) => Object.values(c.poses)));
  const line = (f) => `  ${f.rel || `assets/kit/${f.file}`} (${f.kind})${f.note ? ` — "${f.note.replace(/"/g, "'")}"` : ''}`;
  const pics = files.filter((f) => f.kind !== 'clip' && f.kind !== 'font' && f.kind !== 'hand' && !charFiles.has(f.file));   // a hand photo: the engine draws it (pencil_hand)
  const props = pics.filter((f) => f.kind === 'prop');
  const bgs = pics.filter((f) => f.kind === 'background');
  const logos = pics.filter((f) => LOGO_KINDS.includes(f.kind));
  const other = pics.filter((f) => !props.includes(f) && !bgs.includes(f) && !logos.includes(f));
  if (props.length) {
    L.push("- Props (transparent objects drawn for this project; show them with ui.img('<path>', {w, h, fit}) or an <img src> where the script names the thing):");
    for (const f of props) L.push(line(f));
  }
  if (bgs.length) {
    L.push("- Backgrounds (full 1080x1920 scenes; ui.img('<path>', {w: 1080, h: 1920, fit: 'cover'}) behind a scene, dimmed when text sits on it):");
    for (const f of bgs) L.push(line(f));
  }
  if (other.length) {
    L.push("- Images (paths from the project folder; show them with ui.img('<path>', {w, h, fit}) or an <img src>):");
    for (const f of other) L.push(line(f));
    L.push('  Photos are theirs: use the ones that fit the script.');
  }
  if (logos.length && logoMark) {
    L.push(`- Logo: the engine already draws it as the corner mark (${logoMark.position}, ${logoMark.size}; reel.json logo). Do NOT add another corner logo in the scenes.`);
    L.push('  Keep text out of that corner when you can: the mark hides itself under text. On the end card you may show the logo bigger:');
    for (const f of logos) L.push(line(f));
  } else if (logos.length) {
    L.push('- Logo (the creator\'s own; small, on the end card or in a corner; logo-dark is for dark grounds, logo-light for light grounds):');
    for (const f of logos) L.push(line(f));
    L.push('  Logos are the creator\'s own: a small logo on the end card is fine.');
  }
  if (colours) {
    L.push(`- Brand colours (the creator set this template to brand colours): background ${colours.bg}, text ${colours.ink}, accent ${colours.accent}${colours.accent2 ? `, second accent ${colours.accent2}` : ''}.`);
    L.push(`  Keep the template's layout, type and motion, but recolour it with these colours (CSS variables in videos/reel/project.css or in the scene code). Keep text readable: ${BRAND_GUIDE} says how.`);
  }
  for (const f of (kit && kit.fonts) || []) {
    if (f === kit.fonts[0]) L.push("- Brand fonts (the creator's own, licensed; use them instead of the template fonts for the text they name):");
    const rel = (x) => (files.find((k) => k.file === x.file) || {}).rel || `assets/kit/${x.file}`;
    const faces = f.faces.map((x) => `@font-face { font-family: "${f.family}"; src: url("${rel(x)}"); font-weight: ${x.weight}; font-style: ${x.style};${x.unicodeRange ? ` unicode-range: ${x.unicodeRange};` : ''} }`);
    L.push(`  ${f.role === 'heading' ? 'Headings and big words' : 'Body text and captions'}: font-family "${f.family}". Add these rules once in the scene CSS:`);
    for (const x of faces) L.push(`    ${x}`);
  }
  if (footage.length) L.push(`- Video clips added as footage (import { footage } from '/studio/engine/footage.js'; footage(s, '<name>', {...})): ${footage.join(', ')}.`);
  L.push("- Use no real brand logos or real people, except the creator's own logo and the creator's own photos in this kit.");
  return L.join('\n');
}
