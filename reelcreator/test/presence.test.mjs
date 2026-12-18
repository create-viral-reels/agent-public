// Character presence check (lib/jobs/presence.mjs): the scan → scenes and empty time ranges → the check.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cleanPresence, fromStudioScan, fromHtml, evaluate, fixPrompt, summary } from '../lib/jobs/presence.mjs';

const CH = [{ key: 'hanuman-ji', name: 'Hanuman Ji', files: ['char-hanuman-ji-standing.png', 'char-hanuman-ji-blessing.png'] },
  { key: 'karna', name: 'Karna', files: ['char-karna-standing.png'] }];

test('cleanPresence: level defaults, bad parts dropped', () => {
  assert.equal(cleanPresence(null), null);
  assert.equal(cleanPresence({ level: 'loud' }), null);
  assert.deepEqual(cleanPresence({ level: 'heavy' }), { level: 'heavy', maxGapSec: 8, roles: {} });
  assert.deepEqual(cleanPresence({ level: 'balanced' }), { level: 'balanced', maxGapSec: 12, roles: {} });
  assert.deepEqual(cleanPresence({ level: 'light', maxGapSec: 7, roles: { karna: 'cameo', 'Bad Key': 'main', x: 'boss', y: 'auto' } }),
    { level: 'light', maxGapSec: 0, roles: { karna: 'cameo' } });
});

// 6 scenes of 5 s, a sample every 0.5 s; Hanuman in scenes 1, 2, 4, 6, Karna in scene 3 only
function scan(inScene) {
  const scenes = Array.from({ length: 6 }, (_, i) => ({ id: `s${i + 1}`, t0: i * 5, t1: i * 5 + 5 }));
  const samples = [];
  for (let t = 0.25; t < 30; t += 0.5) {
    const i = Math.floor(t / 5);
    samples.push({ t, files: inScene[i] || [] });
  }
  return { duration: 30, step: 0.5, scenes, samples };
}
const H = ['char-hanuman-ji-standing.png'], K = ['char-karna-standing.png'];

test('studio scan: scenes per character, empty ranges, balanced passes, heavy fails with the gaps', () => {
  const f = fromStudioScan(scan([H, H, K, H, [], H]), CH);
  assert.deepEqual(f.scenes.map((s) => [...s.chars]), [['Hanuman Ji'], ['Hanuman Ji'], ['Karna'], ['Hanuman Ji'], [], ['Hanuman Ji']]);
  assert.deepEqual(f.empty, [[20, 25]]);
  const ok = evaluate(f, cleanPresence({ level: 'balanced', roles: { 'hanuman-ji': 'main', karna: 'cameo' } }), CH);
  assert.equal(ok.ok, true, ok.problems.join(' '));
  assert.deepEqual(ok.characters, [{ name: 'Hanuman Ji', role: 'main', scenes: 4, ok: true }, { name: 'Karna', role: 'cameo', scenes: 1, ok: true }]);
  assert.equal(ok.total, 6);
  assert.equal(ok.longestGapSec, 5);
  assert.match(summary(ok), /Characters: balanced · Hanuman Ji 4\/6 scenes · Karna 1\/6 scenes · max gap 5 s · ok/);
  // heavy: main needs 70% (5 of 6) and the gap limit is 8 s; with maxGapSec 5 the 5 s gap is still fine
  const bad = evaluate(f, cleanPresence({ level: 'heavy', maxGapSec: 5, roles: { 'hanuman-ji': 'main' } }), CH);
  assert.equal(bad.ok, false);
  assert.equal(bad.problems.length, 1);
  assert.match(bad.problems[0], /4 of 6 scenes, needs at least 5/);
});

test('gaps longer than maxGapSec fail; a cameo that never shows fails; the reel edges count', () => {
  const f = fromStudioScan(scan([[], H, [], [], H, []]), CH);
  assert.deepEqual(f.empty, [[0, 5], [10, 20], [25, 30]]);
  const c = evaluate(f, cleanPresence({ level: 'balanced', maxGapSec: 8, roles: { karna: 'cameo' } }), CH);
  assert.equal(c.ok, false);
  assert.ok(c.problems.some((p) => /from 10 s to 20 s \(10 s, the limit is 8 s\)/.test(p)), c.problems.join('\n'));
  assert.ok(c.problems.some((p) => /Karna shows in no scene \(a cameo shows once\)/.test(p)));
  assert.equal(c.longestGapSec, 10);
  // light: no gap limit, but a character must open or close the reel
  const light = evaluate(f, cleanPresence({ level: 'light', roles: { karna: 'supporting' } }), [CH[0]]);
  assert.equal(light.ok, false);
  assert.match(light.problems.join(' '), /opening scene or the closing scene/);
  const p = fixPrompt(c, cleanPresence({ level: 'balanced', maxGapSec: 8, roles: { karna: 'cameo' } }), CH);
  assert.match(p, /Character presence/);
  assert.match(p, /- Karna \(cameo\): assets\/kit\/char-karna-standing.png/);
  assert.match(p, /from 10 s to 20 s/);
  assert.match(p, /Do not render, mix or export/);
});

test('HyperFrames composition: scenes are the track-1 clips of the root, overlays map by time', () => {
  const html = `<div id="main" data-composition-id="main" data-start="0" data-duration="24">
    <section id="s1" class="clip" data-start="0" data-duration="6" data-track-index="1"><img src="assets/brand/char-hanuman-ji-standing.png"></section>
    <section id="s2" class="clip" data-start="6" data-duration="6" data-track-index="1"><h1>Text</h1></section>
    <section id="s3" class="clip" data-start="12" data-duration="6" data-track-index="1"><div><img src="assets/brand/char-karna-standing.png"/></div></section>
    <section id="s4" class="clip" data-start="18" data-duration="6" data-track-index="1"><p>End</p></section>
    <img class="clip" data-start="19" data-duration="3" data-track-index="2" src="assets/brand/char-hanuman-ji-blessing.png">
  </div>`;
  const f = fromHtml(html, CH, 24);
  assert.deepEqual(f.scenes.map((s) => s.id), ['s1', 's2', 's3', 's4']);
  assert.deepEqual(f.scenes.map((s) => [...s.chars]), [['Hanuman Ji'], [], ['Karna'], ['Hanuman Ji']]);
  assert.deepEqual(f.empty, [[6, 12]]);
  const c = evaluate(f, cleanPresence({ level: 'heavy', roles: { 'hanuman-ji': 'main' } }), CH);
  assert.equal(c.ok, false);   // main 2 of 4 < 3
  assert.equal(c.characters[0].scenes, 2);
});

test('none level, visuals and the prompt lines', async () => {
  const P = await import('../lib/jobs/presence.mjs');
  const { cleanKit, kitPrompt } = await import('../lib/jobs/kit.mjs');
  assert.deepEqual(P.cleanPresence({ level: 'none' }), { level: 'none', maxGapSec: 0, roles: {} });
  assert.equal(P.cleanPresence({ level: 'lots' }), null);
  assert.deepEqual(P.cleanVisuals({ characters: 'none', charts: true, map: 'yes', music: true }), { characters: 'none', charts: true });
  assert.equal(P.cleanVisuals({}), null);
  const vt = P.visualsPrompt({ characters: 'heavy', props: true, charts: true, chat: false, clips: false });
  assert.match(vt, /## What to show/);
  assert.match(vt.split('Do NOT use')[0], /charts and numbers/);
  assert.match(vt.split('Do NOT use')[1], /chat story/);
  assert.match(P.visualsPrompt({ characters: 'none' }), /Do NOT use: story characters/);
  assert.equal(P.visualsPrompt(null), '');
  const kit = cleanKit({
    files: [{ name: 'char-hanuman-standing', kind: 'character', ext: 'png', url: 'https://x/a.png' }],
    characters: [{ key: 'hanuman-ji', name: 'Hanuman Ji', poses: { standing: 'char-hanuman-standing.png' } }],
    presence: { level: 'heavy', maxGapSec: 5, roles: { 'hanuman-ji': 'main', bad: 'boss' } },
  });
  assert.deepEqual(kit.presence, { level: 'heavy', maxGapSec: 5, roles: { 'hanuman-ji': 'main' } });
  const t = kitPrompt(kit, 'blizmatt-sketch');
  assert.match(t, /Character presence: more characters/);
  assert.match(t, /at most 5 s/);
  assert.match(t, /Role of Hanuman Ji: main/);
});

test('hyperframes report and no check for none', async () => {
  const { hfPresence } = await import('../lib/jobs/hf_render.mjs');
  const { checkPresence } = await import('../lib/jobs/studio_render.mjs');
  const html = `<div id="main" data-composition-id="m" data-start="0" data-duration="12">
    <section class="clip" data-start="0" data-duration="4" data-track-index="1"><img src="assets/kit/h.png"></section>
    <section class="clip" data-start="4" data-duration="4" data-track-index="1"><h1>Text</h1></section>
    <section class="clip" data-start="8" data-duration="4" data-track-index="1"><img src="assets/kit/h.png"></section></div>`;
  const kit = { characters: [{ key: 'h', name: 'Hanuman Ji', files: ['h.png'] }], presence: { level: 'heavy', maxGapSec: 5, roles: { h: 'main' } } };
  const c = hfPresence(kit, html);
  assert.equal(c.total, 3);
  assert.equal(c.characters[0].scenes, 2);
  assert.equal(c.ok, false);   // 2 of 3 < 70 %
  assert.equal(hfPresence({ ...kit, presence: { level: 'none' } }, html), null);
  assert.equal(hfPresence(null, html), null);
  let called = false;
  const ctx = { progress() { called = true; } };
  const none = await checkPresence(ctx, '/nope', '/nope', { characters: [{ name: 'X', poses: { a: 'x.png' } }], presence: { level: 'none', maxGapSec: 0, roles: {} } }, { log() {} });
  assert.equal(none, null);
  assert.equal(called, false);
});
