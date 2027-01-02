// CVR Studio reel templates: argument checks, style detection, the Claude prompt, the 'studio' preset, and /hello styles.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { studioArgs, isStudioStyle, studioPrompt, studioDir, STUDIO_SYSTEM, studioTimeoutSec } from '../lib/jobs/studio_render.mjs';
import { buildArgs, sanitizeSpec } from '../lib/claude.mjs';
import { engineInfo } from '../lib/caps.mjs';

// the old third-party engine name, built in parts so that the name itself never appears in this repo
const OLD_VENDOR = new RegExp(['bli', 'zmatt'].join('') + '|' + ['b', 'lz'].join(''), 'i');

/** A temp engine dir: classic styles, CVR Studio styles (id → style.json object), with or without playwright. */
function makeEngine({ classic = [], studio = {}, playwright = true } = {}) {
  const engineDir = fs.mkdtempSync(path.join(os.tmpdir(), 'rc-studio-'));
  for (const id of classic) {
    fs.mkdirSync(path.join(engineDir, 'styles', id), { recursive: true });
    fs.writeFileSync(path.join(engineDir, 'styles', id, 'style.json'), '{}');
  }
  for (const [id, st] of Object.entries(studio)) {
    fs.mkdirSync(path.join(engineDir, 'studio', 'styles', id), { recursive: true });
    if (st !== null) fs.writeFileSync(path.join(engineDir, 'studio', 'styles', id, 'style.json'), typeof st === 'string' ? st : JSON.stringify(st));
  }
  if (playwright) {
    fs.mkdirSync(path.join(engineDir, 'studio', 'node_modules', 'playwright'), { recursive: true });
    fs.writeFileSync(path.join(engineDir, 'studio', 'node_modules', 'playwright', 'package.json'), '{"name":"playwright"}');
  }
  return engineDir;
}

test('studioArgs: defaults', () => {
  const a = studioArgs({ style: 'aurora-glass' });
  assert.equal(a.style, 'aurora-glass');
  assert.equal(a.lang, 'hinglish');
  assert.equal(a.lenSec, 30);
  assert.equal(a.voiceId, null);
  assert.equal(a.model, 'opus');
  assert.equal(a.draft, false);
  assert.equal(studioArgs({ style: 'x', voiceId: '', model: '' }).voiceId, null);
  assert.equal(studioArgs({ style: 'x', model: '' }).model, 'opus');
  assert.equal(studioArgs({ style: 'x', draft: true }).draft, true);
  assert.equal(studioArgs({ style: 'x', draft: 'yes' }).draft, false);
});

test('studioArgs: bad style, lang, lenSec, voiceId and model are invalid_request', () => {
  const bad = (d, re) => assert.throws(() => studioArgs(d), (e) => e.type === 'invalid_request' && re.test(e.message));
  for (const style of [undefined, '', 'Aurora', '../x', '-x', 'a b', 'a'.repeat(65), 5]) bad({ style }, /style/);
  for (const lang of ['fr', 'HI', '', 1]) bad({ style: 'x', lang }, /lang/);
  for (const lang of ['hinglish', 'hi', 'en']) assert.equal(studioArgs({ style: 'x', lang }).lang, lang);
  for (const lenSec of [9, 181, 30.5, '30', 0, -10]) bad({ style: 'x', lenSec }, /lenSec/);
  assert.equal(studioArgs({ style: 'x', lenSec: 10 }).lenSec, 10);
  assert.equal(studioArgs({ style: 'x', lenSec: 90 }).lenSec, 90);
  assert.equal(studioArgs({ style: 'x', lenSec: 180 }).lenSec, 180);   // 3 min, the longest reel
  for (const voiceId of ['a-b', 'a b', 'x'.repeat(65), 12, '../k']) bad({ style: 'x', voiceId }, /voiceId/);
  assert.equal(studioArgs({ style: 'x', voiceId: 'AbC123' }).voiceId, 'AbC123');
  for (const model of ['gpt', 'Opus', 'claude-opus']) bad({ style: 'x', model }, /model/);
  for (const model of ['opus', 'sonnet', 'haiku']) assert.equal(studioArgs({ style: 'x', model }).model, model);
});

test('isStudioStyle: present, absent, bad id, no engineDir', () => {
  const engineDir = makeEngine({ studio: { 'aurora-glass': { name: 'Aurora Glass' }, 'no-json': null } });
  try {
    const P = { engineDir };
    assert.equal(studioDir(P), path.join(engineDir, 'studio'));
    assert.equal(isStudioStyle(P, 'aurora-glass'), true);
    assert.equal(isStudioStyle(P, 'missing'), false);
    assert.equal(isStudioStyle(P, 'no-json'), false);
    for (const s of ['../studio', 'Aurora-Glass', '', null, undefined, 3]) assert.equal(isStudioStyle(P, s), false);
    assert.equal(isStudioStyle({}, 'aurora-glass'), false);
    assert.equal(isStudioStyle({ root: '/x' }, 'aurora-glass'), false);
    assert.equal(isStudioStyle(null, 'aurora-glass'), false);
    assert.equal(isStudioStyle(undefined, 'aurora-glass'), false);
  } finally { fs.rmSync(engineDir, { recursive: true, force: true }); }
});

test('studioPrompt: template files, project folder, handle, timing, no vendor name', () => {
  const a = studioArgs({ style: 'aurora-glass', lenSec: 45, lang: 'en', title: 'My Reel', brand: { handle: 'mycreator', cta: 'Follow for more' } });
  const voiced = studioPrompt(a, { voiced: true });
  const silent = studioPrompt(a, { voiced: false });
  for (const p of [voiced, silent]) {
    assert.match(p, /styles\/aurora-glass\/STYLE\.md/);
    assert.match(p, /styles\/aurora-glass\/demo\/scenes\/index\.js/);
    assert.match(p, /videos\/reel/);
    assert.match(p, /show the name mycreator/); assert.doesNotMatch(p, /@/);
    assert.match(p, /stills videos\/reel/);
    assert.doesNotMatch(p, OLD_VENDOR);
  }
  assert.match(voiced, /word_index\.txt/);
  assert.doesNotMatch(voiced, /no voice-over/);
  assert.match(silent, /There is no voice-over/);
  assert.match(silent, /"duration" in videos\/reel\/reel\.json to about 45 seconds/);
  const plain = studioPrompt(studioArgs({ style: 'aurora-glass' }), { voiced: false });
  assert.doesNotMatch(plain, /End card|@/);
  assert.match(plain, /about 30 seconds/);
  assert.doesNotMatch(STUDIO_SYSTEM, OLD_VENDOR);
  assert.doesNotMatch(plain, /studio\.mjs animation/);
  const anim = studioPrompt(studioArgs({ style: 'cvr-animation' }), { voiced: false });
  for (const sub of ['new', 'check', 'stills', 'render']) assert.match(anim, new RegExp(`studio\\.mjs animation ${sub} videos/reel`));
  assert.doesNotMatch(anim, /studio\.mjs film/);
});

test("claude preset 'studio': timeout default 1800, cap 3600, file and command limits, no web", () => {
  const s = sanitizeSpec({ preset: 'studio', model: 'opus', prompt: 'p', system: 'S' });
  assert.equal(s.preset, 'studio');
  assert.equal(s.timeoutSec, 1800);
  assert.equal(sanitizeSpec({ preset: 'studio', prompt: 'p', timeoutSec: 9999 }).timeoutSec, 3600);
  assert.equal(sanitizeSpec({ preset: 'studio', prompt: 'p', timeoutSec: 2000 }).timeoutSec, 2000);
  assert.equal(sanitizeSpec({ preset: 'ask', prompt: 'p', timeoutSec: 2000 }).timeoutSec, 600);   // other presets keep the 600 s cap
  const args = buildArgs(s, { jobDir: '/tmp/ws' });
  const at = args.indexOf('--allowedTools');
  assert.ok(at > 0);
  const allowed = args.slice(at + 1, args.findIndex((x, i) => i > at && x.startsWith('--')) >>> 0);
  assert.ok(allowed.includes(`Edit(/${fs.existsSync('/tmp/ws') ? fs.realpathSync('/tmp/ws') : '/tmp/ws'}/videos/**)`));
  assert.ok(allowed.some((x) => x === 'Bash(node studio/tools/studio.mjs stills:*)'));
  for (const sub of ['new', 'check', 'stills', 'render']) assert.ok(allowed.includes(`Bash(node studio/tools/studio.mjs animation ${sub}:*)`), `animation ${sub}`);
  assert.ok(!allowed.some((x) => /animation (brief|html)|animation:\*|studio\.mjs film/.test(x)), 'no animation brief/html, no film');
  assert.ok(!allowed.some((x) => /^Bash\((?!node studio\/tools\/studio\.mjs )/.test(x)), 'only studio commands in Bash rules');
  assert.ok(!allowed.some((x) => /^(Write|Edit)\((?!\/\/.*\/videos\/\*\*\))/.test(x)), 'Edit only in videos/');
  const tools = args[args.indexOf('--tools') + 1];
  assert.doesNotMatch(tools, /WebSearch|WebFetch/);
  assert.ok(!allowed.includes('WebSearch') && !allowed.includes('WebFetch'));
  assert.ok(args.includes('--append-system-prompt'));
  assert.equal(args[args.indexOf('--append-system-prompt') + 1], 'S');
});

test('engineInfo: lists CVR Studio styles with playwright, Blender ones only when 3D is ready, none without playwright', () => {
  const studio = {
    'aurora-glass': { name: 'Aurora Glass' },
    '3d-story': { name: '3D Story', requires: { blender: true } },
    'broken': '{ not json',
    'Bad_Id': { name: 'x' },
    'no-json': null,
    'shared': { name: 'Shared' },
  };
  const P = (engineDir) => ({ engineDir, cvrReel: path.join(engineDir, 'nope') });
  const withPw = makeEngine({ classic: ['shared', 'classic-a'], studio });
  const noPw = makeEngine({ classic: ['classic-a'], studio, playwright: false });
  try {
    const no3d = { blender3d: () => false }, with3d = { blender3d: () => true };
    const st = engineInfo(P(withPw), no3d).styles;
    assert.deepEqual(st, ['aurora-glass', 'classic-a', 'shared']);
    assert.deepEqual(engineInfo(P(withPw), with3d).styles, ['3d-story', 'aurora-glass', 'classic-a', 'shared']);
    assert.deepEqual(engineInfo(P(noPw), with3d).styles, ['classic-a'], 'no playwright: no CVR Studio styles, 3D or not');
    assert.equal(new Set(st).size, st.length, 'no duplicate ids');
    assert.deepEqual(engineInfo(P(noPw), no3d).styles, ['classic-a']);
    const bare = fs.mkdtempSync(path.join(os.tmpdir(), 'rc-studio-'));
    try { assert.deepEqual(engineInfo(P(bare), with3d).styles, []); } finally { fs.rmSync(bare, { recursive: true, force: true }); }
  } finally {
    fs.rmSync(withPw, { recursive: true, force: true });
    fs.rmSync(noPw, { recursive: true, force: true });
  }
});

test('studio Claude timeout: never under 30 min; Auto / 0 / missing / "auto" get the base; 3 min gets 1 h', () => {
  for (const lenSec of [0, 'auto', undefined, null, '', NaN, -5, 15, 30, 60]) {
    assert.equal(studioTimeoutSec(lenSec), 1800, `lenSec ${String(lenSec)}`);
    assert.equal(sanitizeSpec({ preset: 'studio', prompt: 'p', timeoutSec: studioTimeoutSec(lenSec) }).timeoutSec, 1800);
  }
  assert.equal(studioTimeoutSec(90), 2700);
  assert.equal(studioTimeoutSec(120), 3600);
  assert.equal(studioTimeoutSec(180), 3600);   // capped at the studio preset's 1 h
  assert.equal(studioTimeoutSec(9999), 3600);
  for (const lenSec of [0, 'auto', undefined, 15, 60, 180]) assert.equal(studioTimeoutSec(lenSec, { blender: true }), 3600);
  // the floor: a too-short studio spec (the old 1.8 s unit slip) still gets the 30 min base
  assert.equal(sanitizeSpec({ preset: 'studio', prompt: 'p', timeoutSec: 1.8 }).timeoutSec, 1800);
  assert.equal(sanitizeSpec({ preset: 'ask', prompt: 'p', timeoutSec: 1.8 }).timeoutSec, 30);
  assert.equal(sanitizeSpec({ preset: 'ask', prompt: 'p', timeoutSec: 60 }).timeoutSec, 60);
});
