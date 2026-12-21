// Modules: the MODULES.md builder, the legacy fallback, the module checks (lib/jobs/modules.mjs).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  loadRegistry, cleanModules, resolveModules, buildModulesMd, writeModulesMd, filterKit, applyReelSwitches,
  runChecks, CHECKS, neededCharacters, specWithModules, FALLBACK, legacyVisualKeys, settingsLines, logoBox,
  applyPencilHandToReel, pencilSettings, FALLBACK_CORE, CORE_IDS, isOn, isOff, templateMusicDb,
} from '../lib/jobs/modules.mjs';
import { cleanKit, kitPrompt, applyLogoToReel } from '../lib/jobs/kit.mjs';
import { studioArgs, studioPrompt } from '../lib/jobs/studio_render.mjs';
import { cleanVisuals } from '../lib/jobs/presence.mjs';

const OLD_VENDOR = new RegExp(['bl', 'iz', 'matt'].join(''), 'i');

/** A temp engine: <dir>/studio/modules.json + guides/modules/<id>.md (only when asked). */
function engine({ registry = true, guides = true } = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rc-mod-'));
  const g = path.join(dir, 'studio', 'guides', 'modules');
  fs.mkdirSync(g, { recursive: true });
  if (registry) {
    const core = [{ id: 'captions', name: 'Captions', settings: [] },
      { id: 'music', name: 'Music', default: { settings: { mood: 'auto', level: 'normal' } }, settings: [{ key: 'mood', options: ['auto', 'lofi', 'luxe', 'cinematic'] }, { key: 'level', options: ['soft', 'normal', 'loud'] }] },
      { id: 'sound_effects', name: 'Sound effects', default: { settings: { level: 'normal' } }, settings: [{ key: 'level', options: ['soft', 'normal', 'loud'] }] }];
    fs.writeFileSync(path.join(dir, 'studio', 'modules.json'), JSON.stringify({ v: 1, modules: FALLBACK.map((m) => ({ ...m, description: `About ${m.id}.` })), core }));
  }
  if (guides) {
    fs.writeFileSync(path.join(g, 'base.md'), '## Base rules (every reel)\n- Use only these modules.');
    for (const m of [...FALLBACK, ...FALLBACK_CORE]) fs.writeFileSync(path.join(g, `${m.id}.md`), `## ${m.name} (module \`${m.id}\`)\nHow CVR Studio makes ${m.id}.`);
  }
  return dir;
}

const kitWithChars = () => {
  const f = (name, kind) => ({ name, kind, url: `https://s/${name}`, ext: 'png' });
  const kit = cleanKit({ host: { top: '#112233' },
    files: [f('char-a-standing', 'character'), f('char-b-standing', 'character'), f('diya', 'prop'), f('mandir', 'background'), f('logo', 'logo-dark'), { name: 'talk', kind: 'clip', url: 'https://s/c', ext: 'mp4' }],
    characters: [{ key: 'a', name: 'Arjun', poses: { standing: 'char-a-standing.png' } }, { key: 'b', name: 'Bhim', poses: { standing: 'char-b-standing.png' } }],
    presence: { level: 'balanced', roles: { b: 'main' } } });
  for (const x of kit.files) x.rel = `assets/kit/${x.file}`;
  return kit;
};

test('registry: engine modules.json, else the fallback list; legacy visual keys come from it', () => {
  const dir = engine();
  try {
    const reg = loadRegistry(dir);
    assert.equal(reg.source, 'engine');
    assert.equal(reg.modules.length, 16);
    assert.deepEqual(reg.core.map((c) => c.id), ['captions', 'music', 'sound_effects']);
    assert.deepEqual(reg.core.find((c) => c.id === 'music').defaults, { mood: 'auto', level: 'normal' });
    assert.deepEqual(new Set(legacyVisualKeys(reg)), new Set(['props', 'backgrounds', 'textOnly', 'clips', 'charts', 'chat', 'map', 'effects']));
    assert.equal(reg.modules.find((m) => m.id === 'characters').check, 'presence');
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
  const fb = loadRegistry('/nope/never');
  assert.equal(fb.source, 'fallback');
  assert.equal(fb.modules.length, 16);
  assert.deepEqual(fb.core.map((c) => c.id), CORE_IDS);
  assert.deepEqual(cleanVisuals({ charts: true, textOnly: false, music: true }), { charts: true, textOnly: false });
});

test('MODULES.md: base rules, only the ON sections with settings and items, one "Do NOT use" line', () => {
  const dir = engine();
  try {
    const reg = loadRegistry(dir);
    const d = { modules: [
      { id: 'charts', settings: {} },
      { id: 'proof_numbers', settings: {}, stats: [{ number: '12,000', label: 'students', source: 'our app' }] },
      { id: 'comment_cta', settings: { word: 'GUIDE', gift: 'the free PDF' } },
      { id: 'nope' },                       // not in the registry: dropped
      { id: 'charts' },                     // twice: once
    ] };
    const mods = resolveModules(d, reg);
    assert.equal(mods.mode, 'modules');
    assert.deepEqual(mods.on.map((m) => m.id), ['charts', 'proof_numbers', 'comment_cta']);
    const md = buildModulesMd(mods, { guidesDir: path.join(dir, 'studio', 'guides'), reg });
    assert.match(md, /^# Modules of this reel\n\n## Base rules/);
    assert.match(md, /How CVR Studio makes charts\./);
    assert.match(md, /- 12,000 students \(source: our app\)/);
    assert.match(md, /End card text: Comment GUIDE and I send you the free PDF/);
    assert.doesNotMatch(md, /How CVR Studio makes characters/);
    const last = md.trim().split('\n').pop();
    assert.match(last, /^Do NOT use: Story characters \(`characters`\), .*My clips \(`my_clips`\)\.$/);
    assert.doesNotMatch(last, /Charts and numbers|Captions|Music|Sound effects/);
    // the core parts: one section, with their settings, never in "Do NOT use"
    assert.match(md, /# Always in every reel\n\nThese parts are in every reel\. They cannot be turned off\./);
    for (const id of CORE_IDS) assert.match(md, new RegExp(`How CVR Studio makes ${id}\\.`));
    assert.match(md, /Settings for this reel: mood the template mood, volume normal\./);
    assert.equal(md.match(/Do NOT use/g).length, 1);
    assert.doesNotMatch(md, OLD_VENDOR);
    // written into the project folder
    const proj = path.join(dir, 'proj');
    const file = writeModulesMd(mods, proj, { engineDir: dir, reg });
    assert.equal(file, path.join(proj, 'MODULES.md'));
    assert.equal(fs.readFileSync(file, 'utf8'), md);
    // characters on: level and gap settings
    const ch = resolveModules({ modules: [{ id: 'characters', settings: { level: 'light', maxGapSec: 0 } }] }, reg);
    assert.match(buildModulesMd(ch, { guidesDir: path.join(dir, 'studio', 'guides'), reg }), /Settings for this reel: level light, max gap no limit\./);
    // an empty list: every module off
    const none = buildModulesMd(resolveModules({ modules: [] }, reg), { guidesDir: path.join(dir, 'studio', 'guides'), reg });
    assert.match(none, /No module is on/);
    assert.match(none, /Do NOT use: Story characters/);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test('MODULES.md without engine guides: short fallback sections; no stats: no proof number', () => {
  const dir = engine({ registry: false, guides: false });
  try {
    const reg = loadRegistry(dir);
    const md = buildModulesMd(resolveModules({ modules: [{ id: 'map' }, { id: 'proof_numbers' }] }, reg), { guidesDir: path.join(dir, 'studio', 'guides'), reg });
    assert.match(md, /## Base rules \(every reel\)/);
    assert.match(md, /## Map \(module `map`\)/);
    assert.match(md, /No stats were given: show no proof number\./);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test('legacy: no data.modules → no MODULES.md, the old kit prompt, the characters check from kit.presence', () => {
  const dir = engine();
  try {
    const reg = loadRegistry(dir);
    const kit = kitWithChars();
    const mods = resolveModules({ kit: { characters: kit.characters, presence: kit.presence }, visuals: { charts: false } }, reg, kit);
    assert.equal(mods.mode, 'legacy');
    assert.deepEqual(mods.on.map((m) => [m.id, m.settings.level]), [['characters', 'balanced']]);
    assert.equal(writeModulesMd(mods, path.join(dir, 'p'), { engineDir: dir, reg }), null);
    assert.equal(filterKit(kit, mods), kit);
    assert.match(kitPrompt(kit, 'aurora-glass'), /REQUIRED: show each character/);
    // legacy presence none: no characters check
    assert.deepEqual(resolveModules({}, reg, { ...kit, presence: { level: 'none', maxGapSec: 0, roles: {} } }).on, []);
    // the spec of a tool-less step stays as it is
    const spec = { prompt: 'Write it.' };
    assert.equal(specWithModules({ data: {}, P: { engineDir: dir }, dir }, spec), spec);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test('modules mode: OFF modules leave the kit, the prompt and reel.json; the AI reads MODULES.md', () => {
  const dir = engine();
  try {
    const reg = loadRegistry(dir);
    const kit = kitWithChars();
    const mods = resolveModules({ modules: [{ id: 'props' }, { id: 'captions' }] }, reg, kit);
    const k = filterKit(kit, mods);
    assert.deepEqual(k.files.map((f) => f.file), ['diya.png']);
    assert.equal(k.characters, undefined);
    assert.equal(k.host, null);
    const p = kitPrompt(k, 'aurora-glass', { modules: true });
    assert.doesNotMatch(p, /REQUIRED|char-a|Story characters|Character presence|Logo/);
    assert.match(p, /MODULES\.md/);
    // all off but characters: the characters text without "REQUIRED"
    const onlyChars = filterKit(kit, resolveModules({ modules: [{ id: 'characters', settings: { level: 'heavy' } }] }, reg, kit));
    assert.deepEqual(onlyChars.files.map((f) => f.file), ['char-a-standing.png', 'char-b-standing.png']);
    const pc = kitPrompt(onlyChars, 'aurora-glass', { modules: true });
    assert.match(pc, /the characters module is on/);
    assert.doesNotMatch(pc, /REQUIRED/);
    // reel.json: the lease has no music or sound effects entry, yet they stay on (core parts); default settings: no change
    const proj = path.join(dir, 'proj');
    fs.mkdirSync(proj);
    fs.writeFileSync(path.join(proj, 'reel.json'), JSON.stringify({ captions: { mode: 'karaoke' }, music: { mood: 'calm' } }));
    assert.deepEqual(applyReelSwitches(proj, mods), []);
    const reel = JSON.parse(fs.readFileSync(path.join(proj, 'reel.json'), 'utf8'));
    assert.deepEqual([reel.captions.mode, reel.music.off, reel.sfxGain, reel.music.mood], ['karaoke', undefined, undefined, 'calm']);
    assert.ok(isOn(mods, 'music') && isOn(mods, 'sound_effects') && !isOff(mods, 'captions'));
    assert.deepEqual(applyReelSwitches(proj, resolveModules({}, reg)), []);   // legacy: untouched
    // the studio prompt
    const a = studioArgs({ style: 'aurora-glass' });
    assert.match(studioPrompt(a, { voiced: false, kit: p, modules: true }), /6\. Read videos\/reel\/MODULES\.md and follow it/);
    assert.match(studioPrompt(a, { voiced: false, modules: true }), /5\. Read videos\/reel\/MODULES\.md/);
    assert.doesNotMatch(studioPrompt(a, { voiced: false }), /MODULES\.md/);
    // a tool-less step (hf compose, inspire): MODULES.md text in the prompt, the file in the job folder
    const job = path.join(dir, 'job');
    const s2 = specWithModules({ data: { modules: [{ id: 'chat' }] }, P: { engineDir: dir }, dir: job }, { prompt: 'Write it.', model: 'opus' });
    assert.match(s2.prompt, /^Write it\.\n\n## MODULES\.md/);
    assert.match(s2.prompt, /How CVR Studio makes chat\./);
    assert.ok(fs.existsSync(path.join(job, 'MODULES.md')));
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

/** A check env with spies: counts the AI fix calls. */
function spyEnv(kit, { sources = [''], found = null } = {}) {
  const calls = { fix: 0, scan: 0 };
  return { calls, env: {
    kit, log() {}, progress() {}, project: 'videos/reel', guide: 'studio/guides/modules/characters.md',
    sources: () => sources, fixMissing: (m) => `add ${m.map((c) => c.name).join(',')}`,
    fix: async () => { calls.fix++; return true; },
    scan: async (chars) => { calls.scan++; return found || { duration: 10, unit: 'scenes', empty: [], scenes: [{ id: 's1', t0: 0, t1: 10, chars: new Set(chars.map((c) => c.name)) }] }; },
  } };
}

test('checks: only for ON modules with a check; characters OFF → no check, no AI call', async () => {
  const dir = engine();
  try {
    const reg = loadRegistry(dir);
    const kit = kitWithChars();
    assert.equal(CHECKS.presence.name, 'presenceCheck');
    // characters off (other modules on): nothing runs
    const off = resolveModules({ modules: [{ id: 'charts' }, { id: 'props' }] }, reg, kit);
    const s1 = spyEnv(filterKit(kit, off));
    assert.deepEqual(await runChecks(s1.env, off), {});
    assert.deepEqual(s1.calls, { fix: 0, scan: 0 });
    // even with the full kit in the env: the module is off, so no check
    const s1b = spyEnv(kit);
    assert.deepEqual(await runChecks(s1b.env, off), {});
    assert.equal(s1b.calls.fix, 0);
    // characters on, both named: the scan runs, no AI call
    const on = resolveModules({ modules: [{ id: 'characters', settings: { level: 'balanced', maxGapSec: 12 } }] }, reg, kit);
    const s2 = spyEnv(kit, { sources: ['char-a-standing.png char-b-standing.png'] });
    const r2 = await runChecks(s2.env, on);
    assert.equal(r2.characters.ok, true);
    assert.deepEqual(r2.characters.missing, []);
    assert.equal(r2.characters.level, 'balanced');
    assert.deepEqual(s2.calls, { fix: 0, scan: 1 });
    // a missing character: one AI call to add it (balanced: every character)
    const s3 = spyEnv(kit, { sources: ['char-b-standing.png'] });
    const r3 = await runChecks(s3.env, on);
    assert.equal(s3.calls.fix, 1);
    assert.deepEqual(r3.characters.missing, ['Arjun']);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test('checks: level light needs only the main character; a failing check never throws', async () => {
  const dir = engine();
  try {
    const reg = loadRegistry(dir);
    const kit = kitWithChars();   // roles: b (Bhim) main
    assert.deepEqual(neededCharacters(kit, 'light').map((c) => c.name), ['Bhim']);
    assert.deepEqual(neededCharacters(kit, 'heavy').map((c) => c.name), ['Arjun', 'Bhim']);
    const light = resolveModules({ modules: [{ id: 'characters', settings: { level: 'light' } }] }, reg, kit);
    const found = { duration: 10, unit: 'scenes', empty: [[5, 10]], scenes: [{ id: 's1', t0: 0, t1: 5, chars: new Set(['Bhim']) }, { id: 's2', t0: 5, t1: 10, chars: new Set() }] };
    const s = spyEnv(kit, { sources: ['char-b-standing.png'], found });
    const r = await runChecks(s.env, light);
    assert.deepEqual(r.characters.missing, []);
    assert.equal(r.characters.ok, true, r.characters.problems && r.characters.problems.join('\n'));
    assert.equal(s.calls.fix, 0);
    // a scan that throws: stored, never thrown
    const bad = spyEnv(kit, { sources: ['char-b-standing.png'] });
    bad.env.scan = async () => { throw new Error('no scan'); };
    const rb = await runChecks(bad.env, light);
    assert.equal(rb.characters.ok, null);
    assert.match(rb.characters.error, /no scan/);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test('cleanModules: absent → null (legacy); strings, settings and items are cleaned', () => {
  const reg = loadRegistry('/nope');
  assert.equal(cleanModules(undefined, reg), null);
  assert.equal(cleanModules({ id: 'charts' }, reg), null);
  const m = cleanModules(['map', { id: 'comment_cta', settings: { word: 'GO\nNOW', gift: 'x'.repeat(300) } }], reg);
  assert.deepEqual(m.map((x) => x.id), ['map', 'comment_cta']);
  assert.equal(m[1].settings.word, 'GO NOW');
  assert.equal(m[1].settings.gift.length, 200);
});

test('logo module: MODULES.md gives the box; the studio reel.json gets the engine mark; the prompt says do not add one', () => {
  assert.deepEqual(settingsLines({ id: 'logo', settings: { position: 'bottom-right', size: 'medium' }, items: {} }),
    ['Settings for this reel: position bottom-right, size medium (the box x 700, y 1410, 180 x 90 px in the 1080x1920 frame).']);
  assert.match(settingsLines({ id: 'logo', settings: {}, items: {} })[0], /position top-right, size small \(the box x 880, y 240, 120 x 60 px/);
  assert.deepEqual(logoBox('top-center', 'large'), { position: 'top-center', size: 'large', x: 420, y: 240, w: 240, h: 120 });
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rc-logo-'));
  try {
    fs.writeFileSync(path.join(dir, 'reel.json'), JSON.stringify({ style: 'aurora-glass' }));
    const kit = { files: [{ file: 'l.png', kind: 'logo-light', rel: 'assets/kit/l.png' }, { file: 'g.png', kind: 'logo', rel: 'assets/kit/g.png' }] };
    const mark = applyLogoToReel(dir, kit, { position: 'bottom-left', size: 'large' });
    assert.deepEqual(mark, { dark: 'assets/kit/g.png', light: 'assets/kit/l.png', position: 'bottom-left', size: 'large' });
    assert.deepEqual(JSON.parse(fs.readFileSync(path.join(dir, 'reel.json'), 'utf8')).logo, mark);
    assert.equal(applyLogoToReel(dir, { files: [{ file: 'p.png', kind: 'prop' }] }, { position: 'top-left', size: 'small' }), null);
    const p = kitPrompt(kit, 'aurora-glass', { modules: true, logoMark: mark });
    assert.match(p, /the engine already draws it as the corner mark \(bottom-left, large/);
    assert.match(p, /Do NOT add another corner logo/);
    assert.match(kitPrompt(kit, 'aurora-glass', { modules: true }), /small, on the end card or in a corner/);   // no mark: as before
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test('pencil_hand: reel.json pencilHand from the lease (drawn, photo, fallback), hand file kept only when ON, MODULES.md lines', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rc-ph-'));
  try {
    const reg = { v: 1, modules: [...FALLBACK, { id: 'pencil_hand', name: 'Pencil hand', description: '', guide: 'modules/pencil_hand.md', check: null, legacyVisualKey: null }], source: 'engine' };
    const kit = cleanKit({ files: [{ name: 'my-hand', kind: 'hand', url: 'https://s/h', ext: 'png' }, { name: 'diya', kind: 'prop', url: 'https://s/d', ext: 'png' }] });
    assert.equal(kit.files[0].kind, 'hand');
    for (const f of kit.files) f.rel = `assets/kit/${f.file}`;
    const write = () => fs.writeFileSync(path.join(dir, 'reel.json'), JSON.stringify({ name: 'x', style: 'paper-steps' }));
    const read = () => JSON.parse(fs.readFileSync(path.join(dir, 'reel.json'), 'utf8'));
    const hand = { key: 'my-hand', file: 'my-hand.png', tipX: 0.12, tipY: 0.3, axisDeg: 40, scale: 0.5, flip: true };
    // photo with its kit file
    write();
    let mods = resolveModules({ modules: [{ id: 'pencil_hand', settings: { hand: 'photo', paper: 'notebook', speed: 'fast', flip: true }, hand }, { id: 'props' }] }, reg);
    assert.deepEqual(applyPencilHandToReel(dir, mods, filterKit(kit, mods)), { hand: { src: 'assets/kit/my-hand.png', tipX: 0.12, tipY: 0.3, axisDeg: 40, scale: 0.5, flip: true }, paper: 'notebook', speed: 'fast', flip: true });
    assert.equal(read().pencilHand.hand.src, 'assets/kit/my-hand.png');
    assert.equal(read().name, 'x');
    // the hand file is not offered to the AI as an image
    assert.doesNotMatch(kitPrompt(filterKit(kit, mods), 'paper-steps', { modules: true }), /my-hand/);
    // MODULES.md: the settings, no JSON of the hand item
    const lines = settingsLines(mods.on[0]).join('\n');
    assert.match(lines, /hand photo, paper notebook, speed fast, left hand/);
    assert.doesNotMatch(lines, /tipX/);
    // photo but no hand item (or no hand file): the drawn hand; defaults
    write();
    mods = resolveModules({ modules: [{ id: 'pencil_hand', settings: { hand: 'photo' } }] }, reg);
    assert.deepEqual(applyPencilHandToReel(dir, mods, filterKit(kit, mods)), { hand: 'drawn', paper: 'white', speed: 'normal', flip: false });
    assert.match(settingsLines(mods.on[0]).join('\n'), /No hand photo was given: the engine uses its drawn hand\./);
    mods = resolveModules({ modules: [{ id: 'pencil_hand', settings: { hand: 'photo', speed: 'warp' }, hand }] }, reg);
    assert.deepEqual(pencilSettings(mods.on[0], { files: [] }), { hand: 'drawn', paper: 'white', speed: 'normal', flip: false });
    assert.equal(applyPencilHandToReel(dir, mods, null).hand, 'drawn');
    // OFF: no pencilHand, the hand file is dropped from the kit; legacy (no data.modules): nothing
    write();
    mods = resolveModules({ modules: [{ id: 'props' }] }, reg);
    assert.equal(applyPencilHandToReel(dir, mods, kit), null);
    assert.equal(read().pencilHand, undefined);
    assert.deepEqual(filterKit(kit, mods).files.map((f) => f.kind), ['prop']);
    assert.equal(applyPencilHandToReel(dir, resolveModules({}, reg), kit), null);
    assert.equal(read().pencilHand, undefined);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test('core parts: always on, mood and level into reel.json from our own library, a user track stays', () => {
  const dir = engine();
  try {
    const reg = loadRegistry(dir);
    const proj = path.join(dir, 'proj');
    fs.mkdirSync(proj);
    const write = (o) => fs.writeFileSync(path.join(proj, 'reel.json'), JSON.stringify(o));
    const read = () => JSON.parse(fs.readFileSync(path.join(proj, 'reel.json'), 'utf8'));
    // a lease WITHOUT core entries (an older server, or an empty list): the parts stay on, an old "off" goes
    const bare = resolveModules({ modules: [] }, reg);
    assert.deepEqual(bare.core.map((c) => c.id), CORE_IDS);
    assert.ok(CORE_IDS.every((id) => isOn(bare, id) && !isOff(bare, id)));
    write({ music: { mood: 'lofi', off: true }, sfxGain: 0 });
    assert.deepEqual(applyReelSwitches(proj, bare), ['music.on', 'sound_effects.on']);
    assert.deepEqual(read(), { music: { mood: 'lofi' } });
    // the server's core entries: mood luxe, music soft, sound effects loud
    const d = { modules: [{ id: 'charts' }, { id: 'captions', settings: {}, core: true },
      { id: 'music', settings: { mood: 'luxe', level: 'soft' }, core: true }, { id: 'sound_effects', settings: { level: 'loud' }, core: true }] };
    const mods = resolveModules(d, reg);
    assert.deepEqual(mods.on.map((m) => m.id), ['charts']);
    assert.ok(!mods.off.some((m) => CORE_IDS.includes(m.id)));
    const style = { audio: { music: { mood: 'warm-pulse', gainDb: -20 } } };
    write({ music: { mood: 'warm-pulse' } });
    assert.deepEqual(applyReelSwitches(proj, mods, { style, voiced: true }), ['music.mood', 'music.level', 'sound_effects.level']);
    assert.deepEqual(read(), { music: { mood: 'luxe', gainDb: -24 }, sfxGain: 0.8 });
    // no voice: the template's louder no-voice gain is the base; loud = +3 dB
    const loud = resolveModules({ modules: [{ id: 'music', settings: { level: 'loud' }, core: true }] }, reg);
    write({ music: { mood: 'warm-pulse' } });
    applyReelSwitches(proj, loud, { style, voiced: false });
    assert.equal(read().music.gainDb, -9);
    assert.equal(templateMusicDb({}, true), -18);
    assert.equal(templateMusicDb({ audio: { music: { gainDb: -16, gainDbNoVoice: -6 } } }, false), -6);
    // the reel's own mood wins over the core mood; "auto" keeps the template's; a user's track stays
    write({ music: { mood: 'warm-pulse' } });
    applyReelSwitches(proj, mods, { mood: 'cinematic', style });
    assert.equal(read().music.mood, 'cinematic');
    write({ music: { mood: 'warm-pulse', file: 'assets/my-track.mp3' } });
    applyReelSwitches(proj, mods, { style });
    assert.deepEqual(read().music, { mood: 'warm-pulse', file: 'assets/my-track.mp3', gainDb: -24 });
    const auto = resolveModules({ modules: [{ id: 'music', settings: { mood: 'auto' }, core: true }] }, reg);
    write({ music: { mood: 'warm-pulse' } });
    assert.deepEqual(applyReelSwitches(proj, auto), []);
    // a mood outside our library (a paid service, a typo) is ignored: the template's mood stays
    const bad = resolveModules({ modules: [{ id: 'music', settings: { mood: 'paid-api', level: 'max' }, core: true }] }, reg);
    assert.deepEqual(bad.core.find((c) => c.id === 'music').settings, { mood: 'auto', level: 'normal' });
    assert.deepEqual(applyReelSwitches(proj, bad, { mood: 'nope' }), []);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test('core parts: an older engine that lists them as modules moves them to core', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rc-mod-'));
  try {
    fs.mkdirSync(path.join(dir, 'studio'), { recursive: true });
    const old = [...FALLBACK, ...CORE_IDS.map((id) => ({ id, name: id }))];
    fs.writeFileSync(path.join(dir, 'studio', 'modules.json'), JSON.stringify({ v: 1, modules: old }));
    const reg = loadRegistry(dir);
    assert.equal(reg.modules.length, 16);
    assert.deepEqual(reg.core.map((c) => c.id), CORE_IDS);
    assert.deepEqual(reg.core.find((c) => c.id === 'sound_effects').defaults, { level: 'normal' });
    const md = buildModulesMd(resolveModules({ modules: [{ id: 'charts' }] }, reg), { guidesDir: path.join(dir, 'studio', 'guides'), reg });
    assert.doesNotMatch(md.trim().split('\n').pop(), /captions|music|sound_effects/);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test('no voice-over: no word captions and no script words on screen; the template text carries the message', () => {
  const a = studioArgs({ style: 'aurora-glass' });
  const silent = studioPrompt(a, { voiced: false, modules: true });
  assert.match(silent, /There are no word captions, and the script's words do not show on screen in place of captions/);
  assert.match(silent, /the template's own on-screen text .* carries the message\. Music and sound effects stay on\./);
  assert.doesNotMatch(silent, /show the script's words on screen|style captions stay off/);
  assert.doesNotMatch(studioPrompt(a, { voiced: true }), /no word captions/);
});

test('Blender: the studio needs Blender 5 or newer (4.x is not supported any more)', async () => {
  const { bSupported, blenderStatus } = await import('../lib/jobs/studio_render.mjs');
  assert.deepEqual(['4.2', '4.5', '4.5.3', '5.0', '5.1', '6.0', null, ''].map((v) => bSupported(v)), [false, false, false, true, true, true, false, false]);
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'rc-bl-'));
  const app = (ver) => {
    const a = path.join(home, 'Library', 'Application Support', 'CVR Studio', 'Blender.app', 'Contents');
    fs.mkdirSync(path.join(a, 'MacOS'), { recursive: true });
    fs.writeFileSync(path.join(a, 'MacOS', 'Blender'), '#!/bin/sh\n', { mode: 0o755 });
    fs.writeFileSync(path.join(a, 'Info.plist'), `<key>CFBundleShortVersionString</key>\n<string>${ver}</string>`);
  };
  try {
    app('5.0');
    const r = blenderStatus({ home });
    assert.equal(r.ver, '5.0');
    assert.match(r.why, /^missing: MPFB/);   // the version passes; the kit is not there
    app('4.5');
    const o = blenderStatus({ home });
    assert.equal(o.ok, false);
    assert.ok(o.ver !== '4.5' || /is not 5\.0 or newer/.test(o.why), o.why);   // (a Blender 5 in /Applications may be found instead)
  } finally { fs.rmSync(home, { recursive: true, force: true }); }
});
