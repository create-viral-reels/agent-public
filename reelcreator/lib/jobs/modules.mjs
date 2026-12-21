// Modules (docs/MODULES-PLAN.md in the SaaS repo): each building block of a reel (characters, props, effects, charts,
// captions, music ...) is a module that is on or off per project, and can change per reel.
// Registry: <engine>/studio/modules.json {v, modules:[{id, name, guide, check, legacyVisualKey, ...}]} (FALLBACK when
// an older engine has none). Lease: data.modules = [{id, settings, items?}] for the ON modules only. When
// data.modules is absent (an older server) the job keeps the legacy behaviour (data.kit.presence, data.visuals).
//
// Core parts (registry `core`, decision of 2026-12-21): captions, music and sound effects are in EVERY reel. They have
// no switch, only settings (music mood + level, sound effects level). The server sends them in data.modules with
// core: true; a lease without them (an older server) still keeps them on. They are never in "Do NOT use".
//
// One builder writes MODULES.md into the job project folder: the base rules + the guide section of each ON module
// (<engine>/studio/guides/modules/<id>.md) with its settings and items + a section "Always in every reel" with the
// core parts + one last line "Do NOT use: <OFF modules>".
// The prompts tell the AI to read MODULES.md. A module with a `check` (registry) runs its CHECKS entry after the AI
// step, only when the module is ON; a check never fails the job (result.checks[id]).
import fs from 'node:fs';
import path from 'node:path';
import { cleanPresence, evaluate, fixPrompt, summary as presenceSummary, LEVEL_GAP } from './presence.mjs';

// The v1 modules when the engine has no modules.json (keep in step with saas engine/studio/modules.json).
export const FALLBACK = [
  ['characters', 'Story characters', 'presence', null], ['mascot', 'Mascot host', null, null],
  ['props', 'Props and objects', null, 'props'], ['backgrounds', 'Backgrounds', null, 'backgrounds'],
  ['logo', 'Logo', null, null], ['effects', 'Animated effects', null, 'effects'], ['charts', 'Charts and numbers', null, 'charts'],
  ['tool_screens', 'Tool screens', null, null], ['steps', 'Numbered steps', null, null], ['progress_bar', 'Progress bar', null, null],
  ['proof_numbers', 'Proof numbers', null, null], ['comment_cta', 'Comment to get', null, null],
  ['text_motion', 'Text and motion', null, 'textOnly'], ['chat', 'Chat story', null, 'chat'], ['map', 'Map', null, 'map'],
  ['my_clips', 'My clips', null, 'clips'],
].map(([id, name, check, legacyVisualKey]) => ({ id, name, description: '', guide: `modules/${id}.md`, check, legacyVisualKey }));

// The music moods of our own library (engine studio/tools/audio.mjs MOODS: procedural beds, no paid service).
export const MUSIC_MOODS = ['warm-pulse', 'bright-tech', 'lofi', 'cinematic', 'chip', 'ambient', 'upbeat', 'tension', 'playful', 'luxe', 'synthwave', 'news'];
export const LEVELS = ['soft', 'normal', 'loud'];
// The core parts when the engine has no `core` list (keep in step with saas engine/studio/modules.json).
export const FALLBACK_CORE = [
  { id: 'captions', name: 'Captions', defaults: {}, options: {} },
  { id: 'music', name: 'Music', defaults: { mood: 'auto', level: 'normal' }, options: { mood: ['auto', ...MUSIC_MOODS], level: LEVELS } },
  { id: 'sound_effects', name: 'Sound effects', defaults: { level: 'normal' }, options: { level: LEVELS } },
].map((c) => ({ ...c, description: '', guide: `modules/${c.id}.md`, check: null, legacyVisualKey: null, core: true }));
export const CORE_IDS = FALLBACK_CORE.map((c) => c.id);

const ID = /^[a-z][a-z0-9_]{0,39}$/;
const BASE_FALLBACK = [
  '## Base rules (every reel)',
  '- This file lists the modules that are ON for this reel. Use only these modules.',
  '- A module in the last line "Do NOT use" must not show in the reel at all, even when the template demo uses it.',
  '- The template look comes first. Text stays on top: no picture or effect sits above text.',
  '- Never invent numbers, prices or results. Use no real brand logos or real people, except the creator\'s own kit files.',
].join('\n');

const regEntry = (m) => ({ id: m.id, name: typeof m.name === 'string' && m.name ? m.name : m.id, description: typeof m.description === 'string' ? m.description : '',
  guide: typeof m.guide === 'string' && /^modules\/[a-z0-9_]+\.md$/.test(m.guide) ? m.guide : `modules/${m.id}.md`,
  check: typeof m.check === 'string' && m.check ? m.check : null, legacyVisualKey: typeof m.legacyVisualKey === 'string' ? m.legacyVisualKey : null });

/** One registry core entry → {id, name, description, guide, defaults, options, core: true} (the FALLBACK_CORE values fill gaps). */
function coreEntry(c) {
  const fb = FALLBACK_CORE.find((x) => x.id === c.id) || { defaults: {}, options: {} };
  const options = { ...fb.options };
  for (const s of Array.isArray(c.settings) ? c.settings : []) {
    if (s && typeof s.key === 'string' && Array.isArray(s.options)) options[s.key] = s.options.filter((o) => typeof o === 'string');
  }
  const d = c.default && typeof c.default === 'object' && c.default.settings && typeof c.default.settings === 'object' ? c.default.settings : {};
  return { ...regEntry(c), defaults: { ...fb.defaults, ...cleanValue(d) }, options, core: true };
}

/**
 * The registry of the engine on this Mac: <engineDir>/studio/modules.json, or FALLBACK. Never throws.
 * {v, modules, core, source}: `core` lists the parts in every reel; an older engine that still lists captions, music or
 * sound effects as modules gets them moved to `core`.
 */
export function loadRegistry(engineDir) {
  try {
    const j = JSON.parse(fs.readFileSync(path.join(engineDir, 'studio', 'modules.json'), 'utf8'));
    const all = (Array.isArray(j.modules) ? j.modules : []).filter((m) => m && typeof m.id === 'string' && ID.test(m.id));
    const coreSrc = (Array.isArray(j.core) ? j.core : []).filter((m) => m && typeof m.id === 'string' && ID.test(m.id));
    for (const id of CORE_IDS) if (!coreSrc.some((c) => c.id === id)) coreSrc.push(all.find((m) => m.id === id) || { id, name: FALLBACK_CORE.find((c) => c.id === id).name });
    const mods = all.filter((m) => !coreSrc.some((c) => c.id === m.id)).map(regEntry);
    if (mods.length) return { v: j.v || 1, modules: mods, core: coreSrc.map(coreEntry), source: 'engine' };
  } catch { /* an older engine: no modules.json */ }
  return { v: 1, modules: FALLBACK, core: FALLBACK_CORE, source: 'fallback' };
}

const regCore = (reg) => (reg && Array.isArray(reg.core) ? reg.core : FALLBACK_CORE);

/** The visual keys of the legacy data.visuals (from the registry: no list of its own). */
export const legacyVisualKeys = (reg) => reg.modules.map((m) => m.legacyVisualKey).filter(Boolean);

const cleanStr = (v, n = 200) => String(v).replace(/[\r\n]+/g, ' ').replace(/`/g, "'").trim().slice(0, n);
function cleanValue(v, depth = 0) {
  if (v == null || typeof v === 'boolean') return v;
  if (typeof v === 'number') return Number.isFinite(v) ? v : null;
  if (typeof v === 'string') return cleanStr(v);
  if (depth >= 2) return null;
  if (Array.isArray(v)) return v.slice(0, 20).map((x) => cleanValue(x, depth + 1)).filter((x) => x != null);
  if (typeof v === 'object') {
    const o = {};
    for (const [k, x] of Object.entries(v).slice(0, 20)) if (/^[A-Za-z][A-Za-z0-9_]{0,39}$/.test(k)) { const c = cleanValue(x, depth + 1); if (c != null) o[k] = c; }
    return o;
  }
  return null;
}

/**
 * data.modules → [{id, name, check, settings, items}] (registry modules only, checked values), or null when the lease
 * has no data.modules (an older server: legacy behaviour). An empty list means: every module is off.
 */
export function cleanModules(list, reg) {
  if (!Array.isArray(list)) return null;
  const byId = new Map([...reg.modules, ...regCore(reg)].map((m) => [m.id, m]));
  const out = [], seen = new Set();
  for (const e of list.slice(0, 60)) {
    const id = typeof e === 'string' ? e : e && typeof e === 'object' ? e.id : null;
    if (typeof id !== 'string' || !byId.has(id) || seen.has(id)) continue;
    seen.add(id);
    const r = byId.get(id), src = e && typeof e === 'object' ? e : {};
    const settings = src.settings && typeof src.settings === 'object' && !Array.isArray(src.settings) ? cleanValue(src.settings) : {};
    // items data: `items`, or a named key of the lease (stats, cta, ...)
    const items = {};
    for (const [k, v] of Object.entries(src)) if (!['id', 'settings', 'name', 'check', 'core'].includes(k)) { const c = cleanValue(v); if (c != null) items[k] = c; }
    out.push({ id, name: r.name, check: r.check, guide: r.guide, settings, items, ...(r.core ? { core: true } : {}) });
  }
  return out;
}

/** The core parts of a job: each registry core part, with the lease's settings (checked) over the registry defaults. */
export function coreParts(cleaned, reg) {
  return regCore(reg).map((c) => {
    const got = (cleaned || []).find((m) => m.id === c.id), s = { ...(c.defaults || {}) };
    for (const [k, v] of Object.entries((got && got.settings) || {})) {
      if (Object.hasOwn(c.defaults || {}, k) && (!c.options || !c.options[k] || c.options[k].includes(v))) s[k] = v;
    }
    return { id: c.id, name: c.name, check: null, guide: c.guide, settings: s, items: {}, core: true };
  });
}

/**
 * The modules of one job: {mode: 'modules'|'legacy', on: [{id, name, check, settings, items}], off: [{id, name}],
 * core: [{id, name, guide, settings, core: true}]}. The core parts are always there (also when the lease leaves them
 * out) and never in `on` or `off`.
 * legacy (no data.modules): only the characters check of today (kit characters, kit.presence), nothing else changes.
 */
export function resolveModules(d, reg, kit = d && d.kit) {
  const all = cleanModules(d && d.modules, reg);
  if (all) {
    const on = all.filter((m) => !m.core), ids = new Set(on.map((m) => m.id));
    return { mode: 'modules', on, off: reg.modules.filter((m) => !ids.has(m.id)).map((m) => ({ id: m.id, name: m.name })), core: coreParts(all, reg) };
  }
  const chars = kit && Array.isArray(kit.characters) ? kit.characters : [];
  const p = cleanPresence(kit && kit.presence);
  const legacyOn = [];
  if (chars.length && !(p && p.level === 'none')) {
    const r = reg.modules.find((m) => m.id === 'characters') || FALLBACK[0];
    legacyOn.push({ id: 'characters', name: r.name, check: r.check || 'presence', settings: p ? { level: p.level, maxGapSec: p.maxGapSec } : {}, items: {}, legacy: true });
  }
  return { mode: 'legacy', on: legacyOn, off: [], core: coreParts(null, reg) };
}

export const isCore = (id) => CORE_IDS.includes(id);
export const isOn = (mods, id) => !!(mods && (mods.on.some((m) => m.id === id) || isCore(id) || (mods.core || []).some((m) => m.id === id)));
export const isOff = (mods, id) => !!(mods && mods.mode === 'modules' && !isOn(mods, id));

// The corner logo boxes (module "logo"): keep in step with the engine (studio/engine/logo.js, runtime/core.js).
const LOGO_POS = ['top-left', 'top-right', 'bottom-left', 'bottom-right', 'top-center'];
const LOGO_BOX = { small: [120, 60], medium: [180, 90], large: [240, 120] };
export function logoBox(position, size) {
  const p = LOGO_POS.includes(position) ? position : 'top-right', z = LOGO_BOX[size] ? size : 'small', [w, h] = LOGO_BOX[z];
  const x = p.endsWith('left') ? 80 : p === 'top-center' ? Math.round((1080 - w) / 2) : 1080 - (p === 'bottom-right' ? 200 : 80) - w;
  return { position: p, size: z, x, y: p.startsWith('top') ? 240 : 1500 - h, w, h };
}

/** The "Settings for this reel" lines of one module. */
export function settingsLines(m) {
  const s = m.settings || {}, L = [];
  if (m.id === 'characters') {
    if (s.level) {
      const gap = s.maxGapSec == null || s.maxGapSec === '' ? `the ${s.level} default (${LEVEL_GAP[s.level] ? `${LEVEL_GAP[s.level]} s` : 'no limit'})` : +s.maxGapSec ? `${s.maxGapSec} s` : 'no limit';
      L.push(`Settings for this reel: level ${s.level}, max gap ${gap}.`);
    }
  } else if (m.id === 'comment_cta') {
    const cta = m.items.cta && typeof m.items.cta === 'object' ? m.items.cta : {};
    const word = s.word || cta.word, gift = s.gift || cta.gift;
    if (word) L.push(`Settings for this reel: word "${word}"${gift ? `, gift "${gift}"` : ''}.`, `End card text: Comment ${word}${gift ? ` and I send you ${gift}` : ''} (in the reel language).`);
  } else if (m.id === 'logo') {
    const b = logoBox(s.position, s.size);
    L.push(`Settings for this reel: position ${b.position}, size ${b.size} (the box x ${b.x}, y ${b.y}, ${b.w} x ${b.h} px in the 1080x1920 frame).`);
  } else if (m.id === 'music' && m.core) {
    const mood = s.mood && s.mood !== 'auto' ? s.mood : 'the template mood';
    L.push(`Settings for this reel: mood ${mood}, volume ${LEVELS.includes(s.level) ? s.level : 'normal'}. The agent mixes it: do not choose or change the music yourself.`);
  } else if (m.id === 'sound_effects' && m.core) {
    L.push(`Settings for this reel: volume ${LEVELS.includes(s.level) ? s.level : 'normal'}.`);
  } else if (m.id === 'pencil_hand') {
    const p = pencilSettings(m);
    L.push(`Settings for this reel: hand ${p.hand}, paper ${p.paper}, speed ${p.speed}, ${p.flip ? 'left hand (from the bottom left)' : 'right hand (from the bottom right)'}.`);
    if (s.hand === 'photo' && p.hand === 'drawn') L.push('No hand photo was given: the engine uses its drawn hand.');
  } else {
    const kv = Object.entries(s).filter(([, v]) => v !== '' && v != null).map(([k, v]) => `${k} ${typeof v === 'object' ? JSON.stringify(v) : v}`);
    if (kv.length) L.push(`Settings for this reel: ${kv.join(', ')}.`);
  }
  if (m.id === 'proof_numbers') {
    const stats = (Array.isArray(m.items.stats) ? m.items.stats : Array.isArray(m.items.items) ? m.items.items : []).filter((x) => x && x.number != null);
    if (stats.length) {
      L.push('Stats (use exactly these, never other numbers):');
      for (const x of stats.slice(0, 6)) L.push(`- ${x.number}${x.label ? ` ${x.label}` : ''}${x.source ? ` (source: ${x.source})` : ''}`);
    } else L.push('No stats were given: show no proof number.');
  } else if (m.id !== 'pencil_hand') {   // pencil_hand: its hand item is for the engine (reel.json), not the AI
    for (const [k, v] of Object.entries(m.items)) if (k !== 'cta') L.push(`${k}: ${JSON.stringify(v).slice(0, 600)}`);
  }
  return L;
}

// ── Pencil hand (module "pencil_hand", engine studio/engine/pencil-hand.js) ──
const PENCIL = { hand: ['drawn', 'photo'], paper: ['white', 'cream', 'notebook'], speed: ['slow', 'normal', 'fast'] };
const unit = (v, d, a, b) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(b, Math.max(a, v)) : d);

/** The checked settings of the pencil_hand module: {hand: 'drawn'|'photo', paper, speed, flip} (photo only with a hand item). */
export function pencilSettings(m, kit) {
  const s = (m && m.settings) || {}, pick = (k) => (PENCIL[k].includes(s[k]) ? s[k] : PENCIL[k][k === 'speed' ? 1 : 0]);
  const photo = pick('hand') === 'photo' && !!(m.items && m.items.hand && typeof m.items.hand === 'object') && (!kit || !!handFile(m, kit));
  return { hand: photo ? 'photo' : 'drawn', paper: pick('paper'), speed: pick('speed'), flip: s.flip === true };
}

/** The kit file of the hand photo: data.modules[].hand.file (or .key = the file name), else the first kind "hand" file. */
function handFile(m, kit) {
  const files = ((kit && kit.files) || []).filter((f) => f.kind === 'hand' && /^(png|webp)$/.test(f.ext));
  const h = (m.items && m.items.hand) || {};
  return files.find((f) => f.file === h.file || f.name === h.file) || files.find((f) => f.name === h.key) || files[0] || null;
}

/**
 * reel.json "pencilHand" (pencil_hand ON, modules mode): {hand: "drawn" | {src, tipX, tipY, axisDeg, scale, flip}, paper,
 * speed, flip}. A photo hand needs its kit file (already downloaded: f.rel), else the drawn hand. Returns the object, or null.
 */
export function applyPencilHandToReel(proj, mods, kit) {
  if (!mods || mods.mode !== 'modules') return null;
  const m = mods.on.find((x) => x.id === 'pencil_hand');
  if (!m) return null;
  const p = pencilSettings(m, kit || { files: [] });   // no kit: no hand file, the drawn hand
  let hand = 'drawn';
  if (p.hand === 'photo') {
    const f = handFile(m, kit), h = m.items.hand;
    hand = { src: f.rel || `assets/kit/${f.file}`, tipX: unit(h.tipX, 0.1, 0, 1), tipY: unit(h.tipY, 0.1, 0, 1), axisDeg: unit(h.axisDeg, 45, -360, 360), scale: unit(h.scale, 0.45, 0.1, 3), flip: h.flip === true };
  }
  const out = { hand, paper: p.paper, speed: p.speed, flip: p.flip };
  const rf = path.join(proj, 'reel.json');
  let reel;
  try { reel = JSON.parse(fs.readFileSync(rf, 'utf8')); } catch { return null; }
  reel.pencilHand = out;
  fs.writeFileSync(rf, JSON.stringify(reel, null, 2) + '\n');
  return out;
}

/** The guide text of one module (engine guides/<guide>), or a short fallback. */
function moduleGuide(guidesDir, m, reg) {
  try { return fs.readFileSync(path.join(guidesDir, m.guide || `modules/${m.id}.md`), 'utf8').trim(); }
  catch {
    const r = reg.modules.find((x) => x.id === m.id) || {};
    return `## ${m.name} (module \`${m.id}\`)\n${r.description || ''}`.trim();
  }
}

/** The text of MODULES.md (modules mode only). guidesDir: <engine>/studio/guides. */
export function buildModulesMd(mods, { guidesDir, reg }) {
  let base;
  try { base = fs.readFileSync(path.join(guidesDir, 'modules', 'base.md'), 'utf8').trim(); } catch { base = BASE_FALLBACK; }
  const out = ['# Modules of this reel', '', base, ''];
  if (!mods.on.length) out.push('No module is on: the reel is the template with the script words only.', '');
  for (const m of mods.on) {
    out.push(moduleGuide(guidesDir, m, reg));
    const s = settingsLines(m);
    if (s.length) out.push('', ...s);
    out.push('');
  }
  const core = mods.core || coreParts(null, reg);
  if (core.length) {
    out.push('# Always in every reel', '', 'These parts are in every reel. They cannot be turned off. Never leave them out.', '');
    for (const m of core) {
      out.push(moduleGuide(guidesDir, m, { ...reg, modules: [...reg.modules, ...regCore(reg)] }));
      const s = settingsLines(m);
      if (s.length) out.push('', ...s);
      out.push('');
    }
  }
  const off = mods.off.filter((m) => !isCore(m.id));
  out.push(`Do NOT use: ${off.length ? off.map((m) => `${m.name} (\`${m.id}\`)`).join(', ') : 'nothing (every module is on)'}.`);
  return out.join('\n') + '\n';
}

/** Write MODULES.md into `dir` (modules mode only). Returns its path, or null. */
export function writeModulesMd(mods, dir, { engineDir, reg }) {
  if (!mods || mods.mode !== 'modules') return null;
  const file = path.join(dir, 'MODULES.md');
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(file, buildModulesMd(mods, { guidesDir: path.join(engineDir, 'studio', 'guides'), reg }), { mode: 0o600 });
  return file;
}

/** The one prompt line that sends the AI to MODULES.md (rel: the path from the AI's folder). */
export const modulesPromptLine = (rel) => `Read ${rel} and follow it: it lists the modules that are ON for this reel (with their settings) and, in its last line, the modules you must NOT use. Nothing of a module that is not on may show in the reel.`;

/** The kit without the files of OFF modules (modules mode): no character, prop, background, logo, clip or host. */
export function filterKit(kit, mods) {
  if (!kit || !mods || mods.mode !== 'modules') return kit;
  const off = (id) => !isOn(mods, id);
  const out = { ...kit };
  const drop = new Set();
  if (off('characters')) {
    for (const c of kit.characters || []) for (const f of Object.values(c.poses)) drop.add(f);
    delete out.characters; delete out.presence;
    for (const f of kit.files) if (f.kind === 'character') drop.add(f.file);
  }
  const kinds = [['props', ['prop']], ['backgrounds', ['background']], ['logo', ['logo', 'logo-dark', 'logo-light']], ['my_clips', ['clip']], ['pencil_hand', ['hand']]];
  for (const [id, ks] of kinds) if (off(id)) for (const f of kit.files) if (ks.includes(f.kind)) drop.add(f.file);
  if (off('mascot')) out.host = null;
  out.files = kit.files.filter((f) => !drop.has(f.file));
  return out.host || out.files.length ? out : null;
}

// music level → dB over the template's own music gain; sound effects level → reel.json sfxGain (normal: the template's)
export const MUSIC_LEVEL_DB = { soft: -4, normal: 0, loud: 3 };
export const SFX_LEVEL_GAIN = { soft: 0.35, normal: 0.55, loud: 0.8 };

/** The template's music gain in dB, as the engine mixer picks it (tools/audio.mjs mix): with or without a voice. */
export function templateMusicDb(style, voiced) {
  const m = (style && style.audio && style.audio.music) || {}, base = Number.isFinite(m.gainDb) ? m.gainDb : -18;
  return voiced ? base : Number.isFinite(m.gainDbNoVoice) ? m.gainDbNoVoice : base + 8;
}

/**
 * The core parts in reel.json (modules mode). Music and sound effects are never turned off (an old "off" goes away);
 * captions keep the template's own caption look (style.json). Music: the reel's own mood (opts.mood, a mood of our library) wins, else the core mood ("auto" keeps the
 * template's); a user's own track (music.file) stays. music.level soft / loud sets music.gainDb to the template value
 * -4 / +3 dB (opts.style: style.json, opts.voiced). sound_effects.level soft / loud sets sfxGain 0.35 / 0.8; normal
 * keeps the template's. Returns what changed (["music.mood", "music.level", "sound_effects.level", ...]).
 */
export function applyReelSwitches(proj, mods, { mood = null, style = null, voiced = true } = {}) {
  if (!mods || mods.mode !== 'modules') return [];
  const rf = path.join(proj, 'reel.json');
  let reel;
  try { reel = JSON.parse(fs.readFileSync(rf, 'utf8')); } catch { return []; }
  const done = [], core = mods.core || [], set = (id) => (core.find((c) => c.id === id) || {}).settings || {};
  if (reel.music && reel.music.off) { reel.music = { ...reel.music }; delete reel.music.off; done.push('music.on'); }
  if (reel.sfxGain === 0) { delete reel.sfxGain; done.push('sound_effects.on'); }
  const ms = set('music'), own = !!(reel.music && reel.music.file);
  const want = MUSIC_MOODS.includes(mood) ? mood : ms.mood && ms.mood !== 'auto' && MUSIC_MOODS.includes(ms.mood) ? ms.mood : null;
  if (want && !own && (reel.music || {}).mood !== want) { reel.music = { ...(reel.music || {}), mood: want }; done.push('music.mood'); }
  if (ms.level === 'soft' || ms.level === 'loud') {
    reel.music = { ...(reel.music || {}), gainDb: templateMusicDb(style, voiced) + MUSIC_LEVEL_DB[ms.level] };
    done.push('music.level');
  }
  const fx = set('sound_effects').level;
  if (fx === 'soft' || fx === 'loud') { reel.sfxGain = SFX_LEVEL_GAIN[fx]; done.push('sound_effects.level'); }
  if (done.length) fs.writeFileSync(rf, JSON.stringify(reel, null, 2) + '\n');
  return done;
}

// ── Core audio on the classic and HyperFrames paths (`cvr-reel make|new`) ─────────────────────────────────────

// Our studio library moods → the classic engine's moods (saas engine/lib/synth.mjs MOODS; --music takes [a-z] only).
export const CLASSIC_MOOD = {
  'warm-pulse': 'calm', 'bright-tech': 'corporate', lofi: 'lofi', cinematic: 'epic', chip: 'playful', ambient: 'calm',
  upbeat: 'upbeat', tension: 'tense', playful: 'playful', luxe: 'calm', synthwave: 'hype', news: 'corporate',
};

/**
 * The core music and sound effects settings straight from the lease (data.modules, core or not): {mood, musicLevel,
 * sfxLevel}. mood is a studio library mood or null ("auto" = the template's); a level is soft|normal|loud or null.
 * Used where there is no studio registry (the classic engine, the HyperFrames voice step).
 */
export function coreAudio(d) {
  const list = Array.isArray(d && d.modules) ? d.modules : [];
  const set = (id) => { const m = list.find((x) => x && x.id === id); return m && m.settings && typeof m.settings === 'object' ? m.settings : {}; };
  const ms = set('music'), fx = set('sound_effects');
  return {
    mood: MUSIC_MOODS.includes(ms.mood) ? ms.mood : null,
    musicLevel: LEVELS.includes(ms.level) ? ms.level : null,
    sfxLevel: LEVELS.includes(fx.level) ? fx.level : null,
  };
}

/** `cvr-reel make|new` arguments for the core audio: --music (only when the reel has no mood of its own),
 *  --music-level, --sfx-level (normal = the template's: no flag). An older engine ignores the level flags. */
export function coreAudioArgs(d) {
  const c = coreAudio(d), out = [];
  if ((d.music == null || d.music === '') && c.mood && CLASSIC_MOOD[c.mood]) out.push('--music', CLASSIC_MOOD[c.mood]);
  if (c.musicLevel && c.musicLevel !== 'normal') out.push('--music-level', c.musicLevel);
  if (c.sfxLevel && c.sfxLevel !== 'normal') out.push('--sfx-level', c.sfxLevel);
  return out;
}

// ── Dialogue voices (module characters, setting "voices") ───────────────────────────────────────────────────────

const SPEAKER = /^[\p{L}\p{N}][\p{L}\p{N} ._-]{0,23}$/u;
const VOICE_ID = /^[A-Za-z0-9]{1,64}$/;
export const MAX_SPEAKERS = 6;

/** The characters setting "voices" ("Riya=abc123, Ravi=def456") → {Riya: {voice_id, name}, ...}; bad pairs are skipped. */
export function parseSpeakers(text) {
  const out = {};
  if (typeof text !== 'string') return out;
  for (const part of text.split(/[,;\n]+/)) {
    const m = /^\s*([^=:]+?)\s*[=:]\s*([A-Za-z0-9]+)\s*$/.exec(part);
    if (!m || !SPEAKER.test(m[1]) || !VOICE_ID.test(m[2]) || /[\[\]]/.test(m[1])) continue;
    if (Object.keys(out).some((k) => k.toLowerCase() === m[1].toLowerCase())) continue;
    out[m[1]] = { voice_id: m[2], name: m[1] };
    if (Object.keys(out).length >= MAX_SPEAKERS) break;
  }
  return out;
}

/**
 * Dialogue (engine guides/voice.md "Dialogue voices"): when the characters module is ON with "voices" set, write
 * reel.json voice.speakers. Script lines that start with [Name] then use that voice. Returns the speaker names.
 */
export function applyDialogueToReel(proj, mods) {
  if (!mods || mods.mode !== 'modules') return [];
  const ch = mods.on.find((m) => m.id === 'characters');
  const speakers = parseSpeakers(ch && ch.settings && ch.settings.voices);
  if (!Object.keys(speakers).length) return [];
  const rf = path.join(proj, 'reel.json');
  let reel;
  try { reel = JSON.parse(fs.readFileSync(rf, 'utf8')); } catch { return []; }
  reel.voice = { ...(reel.voice || {}), speakers };
  fs.writeFileSync(rf, JSON.stringify(reel, null, 2) + '\n');
  return Object.keys(speakers);
}

// ── Checks ─────────────────────────────────────────────────────────────────────────────────────────────────────

/** The characters that must show: at level light only the main character (role main, else the first one). */
export function neededCharacters(kit, level) {
  const chars = ((kit && kit.characters) || []).map((c) => ({ key: c.key, name: c.name, files: [...new Set(Object.values(c.poses || {}))] }));
  if (level !== 'light' || chars.length < 2) return chars;
  const roles = (kit.presence && kit.presence.roles) || {};
  return [chars.find((c) => roles[c.key] === 'main') || chars[0]];
}

/**
 * The characters module check ("presence"). env: {kit, log, progress?, sources?() → [scene text], scan?(chars) →
 * found (fromStudioScan / fromHtml shape), fix?(prompt) → runs ONE AI call, fixMissing?(missing) → prompt, project,
 * guide}. Step 1 (sources + fix): a needed character that no scene names gets one AI call. Step 2 (scan): the level,
 * roles and max gap; one AI fix call on a failure (when env.fix). Returns the result, or null when there is nothing
 * to check.
 */
export async function presenceCheck(env, mod) {
  const kit = env.kit, all = ((kit && kit.characters) || []);
  if (!all.length) return null;
  const s = mod.settings || {};
  const presence = s.level ? cleanPresence({ level: s.level, maxGapSec: s.maxGapSec == null ? undefined : +s.maxGapSec, roles: (kit.presence && kit.presence.roles) || {} }) : null;
  const log = env.log || (() => {});
  const need = neededCharacters(kit, presence && presence.level);
  const named = () => { const t = env.sources().join('\n'); return need.filter((c) => !c.files.some((f) => t.includes(f))); };
  const result = {};
  if (env.sources) {
    let missing = named();
    if (missing.length && env.fix && env.fixMissing) {
      log('warn', `Kit: the scenes do not show ${missing.map((c) => c.name).join(', ')}: asking the AI to add them`);
      if (env.progress) env.progress('Claude is adding the story characters', 50);
      if (await env.fix(env.fixMissing(missing))) missing = named();
      if (missing.length) log('warn', `Kit: the reel still does not show ${missing.map((c) => c.name).join(', ')}`);
    }
    log('info', `Kit: ${need.length - missing.length} of ${need.length} story character(s) in the scenes`);
    result.missing = missing.map((c) => c.name);
  }
  if (presence && presence.level !== 'none' && env.scan) {
    const chars = all.map((c) => ({ key: c.key, name: c.name, files: [...new Set(Object.values(c.poses || {}))] }));
    let check = evaluate(await env.scan(chars), presence, chars);
    log(check.ok ? 'info' : 'warn', presenceSummary(check));
    if (!check.ok && env.fix) {
      if (env.progress) env.progress('Claude is fixing how often the characters show', 52);
      if (await env.fix(fixPrompt(check, presence, chars, { project: env.project, guide: env.guide }))) {
        try { check = { ...evaluate(await env.scan(chars), presence, chars), fixed: true }; log(check.ok ? 'info' : 'warn', `${presenceSummary(check)} (after one fix)`); }
        catch (e) { if (e && e.type === 'canceled') throw e; check = { ...check, fixed: true }; }
      }
    }
    Object.assign(result, check);
  }
  if (!Object.keys(result).length) return null;
  if (result.ok == null) result.ok = !(result.missing || []).length;
  return result;
}

/** check name (registry `check`) → fn(env, module). */
export const CHECKS = { presence: presenceCheck };

/** Run the check of each ON module that has one. Never throws (except cancel): {[id]: result}. */
export async function runChecks(env, mods) {
  const out = {};
  for (const m of (mods && mods.on) || []) {
    const fn = m.check && CHECKS[m.check];
    if (!fn) continue;
    try { const r = await fn(env, m); if (r) out[m.id] = r; }
    catch (e) {
      if (e && e.type === 'canceled') throw e;
      if (env.log) env.log('warn', `Check ${m.id} could not run (${e.message})`);
      out[m.id] = { ok: null, error: String(e.message).slice(0, 200) };
    }
  }
  return out;
}

/**
 * A server spec for a tool-less AI step (hf_render compose, inspire): in modules mode, MODULES.md goes into the job
 * folder and its text is added to the prompt (those presets cannot read files). Legacy: the spec as it is.
 */
export function specWithModules(ctx, spec) {
  const d = ctx.data || {};
  if (!spec || typeof spec !== 'object' || typeof spec.prompt !== 'string' || !Array.isArray(d.modules) || !ctx.P || !ctx.P.engineDir) return spec;
  try {
    const reg = loadRegistry(ctx.P.engineDir);
    const mods = resolveModules(d, reg);
    const file = writeModulesMd(mods, ctx.dir, { engineDir: ctx.P.engineDir, reg });
    if (!file) return spec;
    const text = fs.readFileSync(file, 'utf8');
    return { ...spec, prompt: `${spec.prompt}\n\n## MODULES.md (the modules of this reel: follow it; nothing of a module that is not on may show)\n\n${text}` };
  } catch { return spec; }
}
