// Character presence check: the check of the characters module (guide studio/guides/modules/characters.md;
// lib/jobs/modules.mjs CHECKS.presence runs it, only when the characters module is on).
// presence = {level: none|light|balanced|heavy, maxGapSec: 0|5|8|12, roles: {characterKey: main|supporting|cameo}}
// (from the module settings, or the legacy data.kit.presence; "none": no characters, no check; saas presence.py).
// After the composition the agent finds the scenes (and time ranges) where each character's pose files show, and
// compares them with the level:
//   - a time range longer than maxGapSec without any story character fails (0 = no limit);
//   - a "main" character shows in at least 40% (balanced) or 70% (heavy) of the scenes;
//   - balanced / heavy: each character shows at least once;
//   - light: only the main character is necessary, in the opening or the closing scene.
// One AI call may fix a failure (fixPrompt). The check never fails the job (result.checks.characters).
import { FALLBACK } from './modules.mjs';

export const LEVELS = ['none', 'light', 'balanced', 'heavy'];
export const ROLES = ['auto', 'main', 'supporting', 'cameo'];
export const LEVEL_GAP = { none: 0, light: 0, balanced: 12, heavy: 8 };
export const MAIN_SHARE = { none: 0, light: 0, balanced: 0.4, heavy: 0.7 };
const LEVEL_TEXT = {
  none: 'no story characters: do not show any',
  light: 'light: the characters show only in the opening and the closing scenes',
  balanced: 'balanced: a story character in about every second scene',
  heavy: 'more characters: a story character in almost every scene, they carry the story',
};
const ROLE_TEXT = { main: 'main (the narrator or hero: in most scenes)', supporting: 'supporting (in some scenes)', cameo: 'cameo (one scene only)' };
const r1 = (n) => Math.round(n * 10) / 10;

/** data.kit.presence → {level, maxGapSec, roles} (bad parts dropped), or null. */
export function cleanPresence(p) {
  if (!p || typeof p !== 'object' || Array.isArray(p) || !LEVELS.includes(p.level)) return null;
  const gap = [0, 5, 8, 12].includes(p.maxGapSec) ? p.maxGapSec : LEVEL_GAP[p.level];
  const roles = {};
  if (p.roles && typeof p.roles === 'object' && !Array.isArray(p.roles)) {
    for (const [k, v] of Object.entries(p.roles).slice(0, 12)) if (/^[a-z0-9][a-z0-9-]{0,39}$/.test(k) && ROLES.includes(v) && v !== 'auto') roles[k] = v;
  }
  return { level: p.level, maxGapSec: gap, roles };
}

/** The presence lines of the studio prompt. chars: [{key, name}]. */
export function presencePrompt(p, chars = []) {
  if (!p) return [];
  const L = [`- Character presence: ${LEVEL_TEXT[p.level]}.`];
  if (p.level === 'none') return L;
  L.push(p.maxGapSec ? `  Max gap: at most ${p.maxGapSec} s of the reel without a story character on screen.` : '  Max gap: no limit.');
  const set = chars.filter((c) => p.roles[c.key]);
  for (const c of set) L.push(`  Role of ${c.name}: ${ROLE_TEXT[p.roles[c.key]]}.`);
  if (set.length < chars.length) L.push('  Roles: pick from the idea the role of each other character (main, supporting or cameo).');
  L.push('  After you, the agent counts the scenes where each character shows and checks this.');
  return L;
}

// ── What the reel shows (legacy data.visuals, saas presence.py) ──────────────────────────────────────────────────
// The keys come from the module registry (modules.json legacyVisualKey; FALLBACK of modules.mjs when it is missing).
const visualKeys = (keys) => (Array.isArray(keys) && keys.length ? keys : FALLBACK.map((m) => m.legacyVisualKey).filter(Boolean));
const VISUAL_TEXT = {
  characters: 'story characters (the kit characters)',
  props: 'props and objects (kit props, simple drawn objects)',
  backgrounds: 'backgrounds (kit backgrounds, full-frame scenes)',
  textOnly: 'text and motion only (kinetic type, shapes, no pictures needed)',
  clips: "the creator's own video clips (footage)",
  charts: 'charts and numbers (bars, lines, counters, big numbers)',
  chat: 'a chat story (messages that pop up one by one)',
  map: 'a map (places, routes, a country or a city)',
  effects: 'effects (Lottie animations: sparkles, confetti, arrows)',
};

/** data.visuals → {characters: level, props, ..., effects} (only valid values), or null. */
export function cleanVisuals(v, keys) {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return null;
  const out = {};
  if (LEVELS.includes(v.characters)) out.characters = v.characters;
  for (const k of visualKeys(keys)) if (typeof v[k] === 'boolean') out[k] = v[k];
  return Object.keys(out).length ? out : null;
}

/** The "What to show" section of the studio prompt ('' without visuals). */
export function visualsPrompt(v, guide = 'studio/guides/modules/', keys) {
  if (!v) return '';
  const on = [], off = [];
  if (v.characters) (v.characters === 'none' ? off : on).push(VISUAL_TEXT.characters);
  for (const k of visualKeys(keys)) if (k in v && VISUAL_TEXT[k]) (v[k] ? on : off).push(VISUAL_TEXT[k]);
  if (!on.length && !off.length) return '';
  return ['', `## What to show (the creator ticked these for this reel; the module guides in ${guide} say how to make each one)`,
    ...(on.length ? [`- Use: ${on.join('; ')}.`, '  Mix the ticked types across the scenes: each scene leads with one of them.'] : []),
    ...(off.length ? [`- Do NOT use: ${off.join('; ')}.`] : [])].join('\n');
}

/** The scan of a studio reel (`studio presence` JSON) → {duration, scenes:[{id, t0, t1, chars:Set<name>}], empty:[[t0, t1]]}.
 *  chars: [{name, files:[file name]}]. A scene has a character when one of its files shows at a sample in the scene. */
export function fromStudioScan(scan, chars) {
  const D = +scan.duration || 0, step = +scan.step || 0.5;
  const who = (files) => new Set(chars.filter((c) => c.files.some((f) => files.includes(f))).map((c) => c.name));
  const samples = (scan.samples || []).map((s) => ({ t: +s.t, chars: who(s.files || []) }));
  const scenes = (scan.scenes || []).map((s) => ({ id: String(s.id), t0: +s.t0, t1: +s.t1, chars: new Set() }));
  for (const s of samples) for (const sc of scenes) if (s.t >= sc.t0 && s.t < sc.t1) s.chars.forEach((n) => sc.chars.add(n));
  // empty time ranges: runs of samples with no character (each sample stands for step seconds), the reel's edges included
  const empty = [];
  let from = null;
  for (const s of samples) {
    if (!s.chars.size) { if (from == null) from = Math.max(0, s.t - step / 2); }
    else if (from != null) { empty.push([r1(from), r1(Math.max(from, s.t - step / 2))]); from = null; }
  }
  if (from != null) empty.push([r1(from), r1(D || from)]);
  return { duration: D, scenes, empty, unit: 'scenes' };
}

/** A HyperFrames composition → the same shape. Scenes: the timed .clip children of the root (track 1 sections). A
 *  character is in a scene when its file is inside the scene's tag, or a timed element showing it overlaps the scene. */
export function fromHtml(html, chars, duration) {
  const text = String(html || '');
  const tagRe = /<\/?([a-zA-Z][a-zA-Z0-9-]*)\b([^>]*)>/g, voids = new Set(['img', 'br', 'hr', 'meta', 'link', 'input', 'source', 'image', 'use', 'path', 'circle', 'rect']);
  const attr = (a, k) => { const m = new RegExp(`\\b${k}\\s*=\\s*["']([^"']*)["']`).exec(a); return m ? m[1] : null; };
  const stack = [], scenes = [], hits = [];
  let m, rootDepth = -1;
  while ((m = tagRe.exec(text))) {
    const [all, tagRaw, a] = m, tag = tagRaw.toLowerCase();
    if (all.startsWith('</')) { while (stack.length && stack.pop().tag !== tag) { /* unclosed tags */ } continue; }
    const st = attr(a, 'data-start'), du = attr(a, 'data-duration');
    const node = { tag, t0: st != null ? +st : null, t1: st != null && du != null ? +st + +du : null, scene: null };
    if (rootDepth < 0 && attr(a, 'data-composition-id') != null && node.t0 != null) rootDepth = stack.length;
    else if (rootDepth >= 0 && stack.length === rootDepth + 1 && node.t0 != null && Number.isFinite(node.t1)) {
      const tr = attr(a, 'data-track-index');
      if (tr == null || tr === '1') { node.scene = scenes.length; scenes.push({ id: attr(a, 'id') || `s${scenes.length + 1}`, t0: node.t0, t1: node.t1, chars: new Set() }); }
    }
    for (const c of chars) {
      if (c.files.some((f) => a.includes(f))) {
        const inScene = [...stack, node].reverse().find((x) => x.scene != null);
        const timed = [...stack, node].reverse().find((x) => x.t0 != null && Number.isFinite(x.t1) && x.scene == null);
        hits.push({ name: c.name, scene: inScene ? inScene.scene : null, t0: timed ? timed.t0 : null, t1: timed ? timed.t1 : null });
      }
    }
    if (!voids.has(tag) && !/\/\s*$/.test(a)) stack.push(node);
  }
  for (const h of hits) {
    if (h.scene != null) scenes[h.scene].chars.add(h.name);
    else if (h.t0 != null) scenes.forEach((s) => { if (h.t0 < s.t1 && h.t1 > s.t0) s.chars.add(h.name); });
  }
  scenes.sort((x, y) => x.t0 - y.t0);
  const D = +duration || (scenes.length ? Math.max(...scenes.map((s) => s.t1)) : 0);
  const empty = [];
  let from = null, last = 0;
  for (const s of scenes) {
    if (!s.chars.size) { if (from == null) from = s.t0; }
    else if (from != null) { empty.push([r1(from), r1(s.t0)]); from = null; }
    last = s.t1;
  }
  if (from != null) empty.push([r1(from), r1(Math.max(last, D))]);
  return { duration: D, scenes, empty, unit: 'scenes' };
}

/** The check: {level, maxGapSec, unit, total, ok, fixed, longestGapSec, characters:[{name, role, scenes, ok}], problems}. */
export function evaluate(found, presence, chars) {
  const p = presence, n = found.scenes.length;
  const problems = [], out = [];
  const main = chars.find((c) => p.roles[c.key] === 'main') || chars[0];
  for (const c of chars) {
    const role = p.roles[c.key] || 'auto';
    const k = found.scenes.filter((s) => s.chars.has(c.name)).length;
    let ok = k >= 1 || (p.level === 'light' && c !== main);   // light: only the main character is necessary
    if (!ok) problems.push(`${c.name} shows in no scene (${role === 'cameo' ? 'a cameo shows once' : 'each character shows at least once'}).`);
    if (role === 'main' && MAIN_SHARE[p.level] && n) {
      const need = Math.ceil(MAIN_SHARE[p.level] * n);
      if (k < need) { ok = false; problems.push(`${c.name} is the main character: ${k} of ${n} scenes, needs at least ${need} (${Math.round(MAIN_SHARE[p.level] * 100)}% for ${p.level}).`); }
    }
    out.push({ name: c.name, role, scenes: k, ok });
  }
  if (p.level === 'light' && n && chars.length && !found.scenes[0].chars.size && !found.scenes[n - 1].chars.size) {
    problems.push('Light: no character in the opening scene or the closing scene.');
  }
  const longest = found.empty.reduce((m, [a, b]) => Math.max(m, b - a), 0);
  if (p.maxGapSec > 0) {
    for (const [a, b] of found.empty) if (b - a > p.maxGapSec + 0.25) problems.push(`No story character from ${a} s to ${b} s (${r1(b - a)} s, the limit is ${p.maxGapSec} s).`);
  }
  return { level: p.level, maxGapSec: p.maxGapSec, unit: found.unit || 'scenes', total: n, ok: !problems.length, fixed: false,
    longestGapSec: r1(longest), characters: out, problems: problems.slice(0, 8) };
}

/** The one Claude request to fix a failed check (studio reels). */
export function fixPrompt(check, presence, chars, { project = 'videos/reel', guide = 'studio/guides/modules/characters.md' } = {}) {
  const roles = chars.map((c) => `- ${c.name} (${presence.roles[c.key] || 'auto'}): ${c.files.map((f) => `assets/kit/${f}`).join(', ')}`);
  return [
    `The scenes in ${project}/scenes/ do not follow the Character presence of this reel (the characters module). Read ${guide} (the level table and the roles).`,
    `Presence: ${presence.level}${presence.maxGapSec ? `, at most ${presence.maxGapSec} s without a story character` : ', no gap limit'}.`,
    'Characters (role: files):', ...roles,
    'What is wrong now:', ...check.problems.map((x) => `- ${x}`),
    `Fix only this: add the characters with ui.img('<path>', {w, h, fit: 'contain'}) in the scenes that need them, in the pose that fits the beat. Keep the rest as it is.`,
    `Then run: node studio/tools/studio.mjs stills ${project} <the times of the changed scenes>   and LOOK at ${project}/stills/sheet.jpg. Fix overlaps.`,
    `Run: node studio/tools/studio.mjs check ${project}   and fix its errors.`,
    'Bash allows only these studio commands, one per call. Do not render, mix or export.',
    'When done, reply with one line: DONE.',
  ].join('\n');
}

/** One log line: "Characters: balanced · Hanuman Ji 5/9 scenes · max gap 7 s". */
export function summary(check) {
  return [`Characters: ${check.level}`, ...check.characters.map((c) => `${c.name} ${c.scenes}/${check.total} scenes`),
    `max gap ${check.longestGapSec} s`, check.ok ? 'ok' : `not ok (${check.problems.length} problem${check.problems.length === 1 ? '' : 's'})`].join(' · ');
}
