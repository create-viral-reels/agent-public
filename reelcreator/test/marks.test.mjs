// Region marks of a reel edit (lib/jobs/marks.mjs): the lease checks, the elements under a mark, the prompt lines,
// the marks in the studio and HyperFrames edit prompts, and the DOM probe of a small HTML composition in the
// HyperFrames runtime's Chrome (skipped when this Mac has no HyperFrames runtime).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import * as M from '../lib/jobs/marks.mjs';
import { cleanEdit, editPrompt, rebuildLines, fetchEditInputs } from '../lib/jobs/reel_edit.mjs';
import { hfEditPrompt, hfMarks } from '../lib/jobs/hf_edit.mjs';

const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'marks-'));
const MARKS = [
  { id: 'm1', n: 1, scene: 2, sceneId: 'beat-2', t: 4.1, t0: 3.2, t1: 6.4, shape: 'point', points: [[0.5, 0.25]], note: 'make this title bigger', images: [] },
  { id: 'm2', n: 2, scene: 2, sceneId: 'beat-2', t: 4.1, t0: 3.2, t1: 6.4, shape: 'box', rect: [0.1, 0.6, 0.5, 0.2], note: 'swap the logo', images: ['image-1.png', '../x.png'] },
  { id: 'm3', n: 3, scene: 3, t: 8, shape: 'path', points: [[0.2, 0.2], [0.4, 0.2], [0.3, 0.4]], note: '' },
];

test('cleanMarks: checked marks, bad ones dropped, safe names', () => {
  const c = M.cleanMarks([...MARKS, { id: 'x', scene: 1, shape: 'circle', points: [[0, 0]] }, { id: 'y', scene: 1, shape: 'point', points: [[2, 0]] },
    { id: 'z', scene: 1, shape: 'path', points: [[0, 0], [1, 1]] }, { id: 'w', scene: 1, shape: 'box', rect: [0, 0, 0, 1] }, null]);
  assert.deepEqual(c.map((m) => m.id), ['m1', 'm2', 'm3']);
  assert.deepEqual(c[1].images, ['image-1.png']);
  assert.equal(c[2].t, 8);
  assert.equal(M.cleanMarks(Array.from({ length: 30 }, (_, i) => ({ id: `a${i}`, scene: 1, t: 1, shape: 'point', points: [[0.1, 0.1]] }))).length, 20);
  assert.deepEqual(M.cleanMarkImages([{ scene: 2, url: 'http://s/x', size: 10 }, { scene: 2, url: 'file:///etc', size: 1 }]),
    [{ scene: 2, url: 'http://s/x', size: 10, name: 'server-scene-02.png' }]);
});

test('markRegion / markWhere: frame pixels', () => {
  assert.equal(M.markWhere(MARKS[0]), 'a point at (540, 480)');
  assert.equal(M.markWhere(MARKS[1]), 'a box x 108-648, y 1152-1536 (540×384)');
  assert.match(M.markWhere(MARKS[2]), /^a free shape inside x 216-432, y 384-768 \(3 points\)$/);
  assert.ok(M.inPoly(300, 450, M.markRegion(MARKS[2]).poly) && !M.inPoly(220, 760, M.markRegion(MARKS[2]).poly));
});

// the element list of a small page (what collectElements gives): a full-frame background, a scene, a title with two
// words, a logo in the lower part and a caption under it
const ELS = [
  { i: 0, parent: -1, sel: '#bg', tag: 'div', text: '', media: 'background-image', x: 0, y: 0, w: 1080, h: 1920 },
  { i: 1, parent: -1, sel: '#s2', tag: 'section', text: '', x: 0, y: 0, w: 1080, h: 1920, section: 's2' },
  { i: 2, parent: 1, sel: '#s2 > h1.title', tag: 'h1', text: 'Attention is money', x: 120, y: 400, w: 840, h: 200, section: 's2' },
  { i: 3, parent: 2, sel: '#s2 > h1.title > span:nth-of-type(2)', tag: 'span', text: 'money', x: 500, y: 420, w: 200, h: 120, section: 's2' },
  { i: 4, parent: 1, sel: '#s2 > div.logo-wrap', tag: 'div', text: '', x: 150, y: 1180, w: 420, h: 300, section: 's2' },
  { i: 5, parent: 4, sel: '#s2 > div.logo-wrap > img', tag: 'img', text: '', media: 'img', x: 200, y: 1200, w: 300, h: 250, section: 's2' },
  { i: 6, parent: 1, sel: '#s2 > p.cap', tag: 'p', text: 'Keep it', x: 120, y: 1700, w: 800, h: 80, section: 's2' },
];

test('pickElements: a point gives the innermost elements, a box the elements inside it, a free shape its area', () => {
  const p = M.pickElements(ELS, MARKS[0]);
  assert.deepEqual(p.map((e) => e.sel), ['#s2 > h1.title > span:nth-of-type(2)', '#s2 > h1.title']);   // no full-frame layers
  assert.equal(p[0].text, 'money');
  const b = M.pickElements(ELS, MARKS[1]);
  assert.deepEqual(b.map((e) => e.sel), ['#s2 > div.logo-wrap > img']);   // the wrapper with a listed child is left out
  assert.equal(b[0].inside, 1);
  const s = M.pickElements(ELS, { ...MARKS[2], points: [[0.1, 0.2], [0.9, 0.2], [0.9, 0.33], [0.1, 0.33]] });
  assert.ok(s.some((e) => e.sel === '#s2 > h1.title'));
  const none = M.pickElements(ELS, { shape: 'box', rect: [0.9, 0.02, 0.05, 0.02] });
  assert.deepEqual(none.map((e) => e.sel), ['#bg']);   // only the background is there: it counts
});

test('cleanEdit: marks, server pictures, and a request with only mark notes', () => {
  const base = { mode: 'scenes', instructions: '', label: 'Edit · scene 2 · 2 marks', project: { url: 'http://x/p', size: 10 },
    marks: MARKS, markImages: [{ scene: 2, url: 'http://s/a', size: 99 }] };
  const e = cleanEdit(base);
  assert.equal(e.marks.length, 3);
  assert.equal(e.markImages[0].name, 'server-scene-02.png');
  assert.equal(e.instructions, '');
  assert.throws(() => cleanEdit({ ...base, marks: [MARKS[2]] }), /empty/);   // no note and no instructions
  assert.deepEqual(cleanEdit({ ...base, instructions: 'x', marks: undefined }).marks, []);
});

test('fetchEditInputs: the server pictures of the marks go to edit/marks/', async () => {
  const ws = tmp();
  const e = cleanEdit({ mode: 'rebuild', instructions: 'x', marks: MARKS, markImages: [{ scene: 2, url: 'http://s/a', size: 3 }, { scene: 3, url: 'http://s/gone', size: 3 }] });
  const got = await fetchEditInputs(e, ws, { fetchFile: async (url, dest) => { if (url.endsWith('gone')) throw Object.assign(new Error('404'), { type: 'not_found' }); fs.mkdirSync(path.dirname(dest), { recursive: true }); fs.writeFileSync(dest, 'png'); return dest; } });
  assert.deepEqual(got.markImages, [{ scene: 2, rel: 'edit/marks/server-scene-02.png' }]);
  assert.ok(fs.existsSync(path.join(ws, 'edit', 'marks', 'server-scene-02.png')));
});

test('markLines: the pictures, the positions, the notes, the elements and the rule to change only them', () => {
  const marks = M.cleanMarks(MARKS);
  const probe = { frames: [{ scene: 2, t: 4.1, rel: 'edit/marks/scene-02-4.10s.png' }], elements: { m1: M.pickElements(ELS, marks[0]), m2: [] } };
  const t = M.markLines(marks, { probe, serverImages: [{ scene: 2, rel: 'edit/marks/server-scene-02.png' }, { scene: 3, rel: 'edit/marks/server-scene-03.png' }], engine: 'hf' }).join('\n');
  assert.match(t, /MARKED 3 parts/);
  assert.match(t, /edit\/marks\/scene-02-4\.10s\.png \(scene 2 at 4\.10 s\), edit\/marks\/server-scene-03\.png \(scene 3\)/);   // the exact frame wins over the server still
  assert.match(t, /Mark 1 · scene 2 \(beat-2, 3\.20-6\.40 s\) · at 4\.10 s · a point at \(540, 480\)/);
  assert.match(t, /"""make this title bigger"""/);
  assert.match(t, /- #s2 > h1\.title > span:nth-of-type\(2\) \[in #s2\] · "money" · 500,420,200,120/);
  assert.match(t, /Pictures for this mark: edit\/image-1\.png/);
  assert.match(t, /No element was found under this mark/);
  assert.match(t, /No note: the general request says what to do with it/);
  assert.match(t, /Change ONLY the elements under each mark/);
  assert.deepEqual(M.markLines([], {}), []);
});

test('the edit prompts carry the marks (studio scenes, studio rebuild, HyperFrames)', () => {
  const e = cleanEdit({ mode: 'scenes', instructions: '', marks: MARKS, project: { url: 'http://x/p', size: 10 }, scenes: [{ n: 2, id: 'beat-2', t0: 3.2, t1: 6.4 }] });
  const inputs = { images: ['edit/image-1.png'], notes: null, frames: [], markImages: [{ scene: 2, rel: 'edit/marks/server-scene-02.png' }] };
  const s = editPrompt({ style: 'kinetic-minimal' }, e, inputs, { sceneList: e.scenes });
  assert.match(s, /no general request: the marks below say what to change/);
  assert.match(s, /Mark 2 · scene 2 .* a box x 108-648/);
  assert.match(s, /Find the scene code that makes them/);
  assert.match(s, /Change ONLY these scenes: 2/);
  assert.match(rebuildLines({ ...e, mode: 'rebuild' }, inputs).join('\n'), /edit\/marks\/server-scene-02\.png/);
  const h = hfEditPrompt({ ...e, engine: 'hf' }, { ...inputs, marksProbe: { frames: [], elements: { m1: [{ sel: '#t', tag: 'h1', text: 'Hi', x: 1, y: 2, w: 3, h: 4 }] } } },
    { secs: [{ n: 2, id: 's2', t0: 3.2, t1: 6.4 }], duration: 9.6, hasHtml: true });
  assert.match(h, /CSS selector in index\.html/);
  assert.match(h, /- #t · "Hi" · 1,2,3,4/);
  assert.match(h, /<untrusted_request>\n\(no general request/);
});

test('caps: the agent reports reelEdit.marks (the server sends edits with marks only to such a Mac)', () => {
  const src = fs.readFileSync(new URL('../lib/caps.mjs', import.meta.url), 'utf8');
  assert.match(src, /reelEdit: \{ installed: [^\n]*hf: true, marks: true \}/);
});

// ── the DOM probe in a real browser (the HyperFrames runtime of this Mac) ──────────────────────────────────────
const HF_DIR = path.join(os.homedir(), 'Library', 'Application Support', 'CreateViralReels', 'runtime', 'hyperframes');
const B = M.hfBrowser({ hfDir: HF_DIR });

const FIXTURE = `<!doctype html><html><head><style>
  html,body{margin:0;background:#000}#main{position:relative;width:1080px;height:1920px;overflow:hidden;font-family:Arial}
  .clip{position:absolute;inset:0}#bg{position:absolute;inset:0;background:#123}
  h1{position:absolute;left:120px;top:400px;width:840px;height:200px;margin:0;color:#fff;font-size:90px}
  h1 span{position:absolute;left:300px;top:20px;width:300px;height:120px}
  .logo{position:absolute;left:200px;top:1200px;width:300px;height:250px;background:#f80}
  .cap{position:absolute;left:120px;top:1700px;width:800px;height:80px;margin:0;color:#ff0;font-size:60px}
</style></head><body>
<div id="main" data-composition-id="main" data-start="0" data-duration="8" data-width="1080" data-height="1920">
  <div id="bg"></div>
  <section id="s1" class="clip" data-start="0" data-duration="4" data-track-index="1"><h1>First scene</h1></section>
  <section id="s2" class="clip" data-start="4" data-duration="4" data-track-index="1"><h1 class="title">Attention is <span>money</span></h1>
    <div class="logo"></div><p class="cap">Keep it</p></section>
</div>
<script>window.__timelines={main:{t:0,pause(){},seek(t){this.t=t;document.body.dataset.t=t;}}};</script>
</body></html>`;

test('probe a small composition: the elements under each mark and the marked frame', { skip: B ? false : 'no HyperFrames runtime on this Mac', timeout: 120_000 }, async () => {
  const dir = tmp();
  const marks = M.cleanMarks([
    { id: 'm1', scene: 2, t: 5, shape: 'point', points: [[0.5, 0.25]], note: 'bigger' },
    { id: 'm2', scene: 2, t: 5, shape: 'box', rect: [0.15, 0.6, 0.35, 0.18], note: 'swap the logo' },
    { id: 'm3', scene: 1, t: 1, shape: 'box', rect: [0.1, 0.2, 0.8, 0.12], note: 'other scene' },
  ]);
  const ctx = { dir, P: { hfDir: HF_DIR }, signal: null };
  const logs = [];
  const r = await hfMarks(ctx, { 'index.html': FIXTURE }, marks, (k, t) => logs.push(`${k} ${t}`));
  assert.ok(r, logs.join('\n'));
  assert.deepEqual(r.frames.map((f) => [f.scene, f.t, f.rel]), [[1, 1, 'edit/marks/scene-01-1.00s.png'], [2, 5, 'edit/marks/scene-02-5.00s.png']]);
  for (const f of r.frames) assert.equal(fs.readFileSync(path.join(dir, f.rel)).subarray(1, 4).toString(), 'PNG');
  assert.equal(r.elements.m1[0].sel, '#s2 > h1.title > span');   // the word under the point, then its title
  assert.equal(r.elements.m1[0].text, 'money');
  assert.ok(r.elements.m1.some((e) => e.sel === '#s2 > h1.title'));
  assert.deepEqual(r.elements.m2.map((e) => e.sel), ['#s2 > div.logo']);
  assert.equal(r.elements.m3[0].sel, '#s1 > h1');   // scene 1 at 1 s: scene 2 is hidden
  assert.equal(r.elements.m3[0].text, 'First scene');
  assert.ok(!fs.existsSync(path.join(dir, 'edit', 'probe')));   // the probe folder is removed
  assert.match(logs.join('\n'), /Marks: 3 mark\(s\) on 2 frame\(s\)/);
});

test('hfMarks without a browser: null and a warning (the prompt keeps the server pictures)', async () => {
  const logs = [];
  assert.equal(await hfMarks({ dir: tmp(), P: null }, { 'index.html': FIXTURE }, M.cleanMarks(MARKS), (k, t) => logs.push(t), { browser: null }), null);
  assert.match(logs[0], /no browser/);
});
