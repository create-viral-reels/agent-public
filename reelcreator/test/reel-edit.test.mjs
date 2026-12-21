// Reel edit (lib/jobs/reel_edit.mjs, reel_strip.mjs, the studio_edit preset): lease checks, the saved project
// bundle, the scene compare, the strip upload list, the prompts, the Claude argv, the frame strip of an old reel.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import http from 'node:http';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawnSync } from 'node:child_process';
import * as E from '../lib/jobs/reel_edit.mjs';
import { partsFrom, parseCuts, run as stripRun } from '../lib/jobs/reel_strip.mjs';
import { buildArgs, sanitizeSpec, studioEnvFor, PRESETS } from '../lib/claude.mjs';
import { guardText } from '../lib/minimax.mjs';
import { HANDLERS, reelKey } from '../lib/jobs/index.mjs';
import { JOB_SLOT } from '../lib/config.mjs';
import { studioPrompt } from '../lib/jobs/studio_render.mjs';
import { makeEnv } from './helpers.mjs';

const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'reel-edit-'));
const SHA = 'a'.repeat(64);
const lease = (o = {}) => ({
  mode: 'scenes', sourceJobId: '0d5e7c1a-2b3c-4d5e-8f90-a1b2c3d4e5f6', label: 'Edit · scenes 2-3', instructions: '  Make scene 2 warmer.  ',
  texts: ['Brand line', ' ', 7], allowVoice: false, sceneCount: 4, stripSource: 'scenes',
  scenes: [{ n: 2, id: 'losing<script>', t0: 2.4, t1: 4.9, text: 'Losing', said: 'you are losing' }, { n: 3, id: 'keep', t0: 4.9, t1: 7.2 }, { n: 0, t0: 1, t1: 2 }],
  attachments: [{ url: 'http://x/a', ext: 'png', size: 100, name: '../../evil.png' }],
  project: { url: 'http://x/p', size: 3000, sha256: SHA }, ...o,
});

test('cleanEdit: checked values, safe names, the project only in scenes mode', () => {
  const e = E.cleanEdit(lease());
  assert.equal(e.instructions, 'Make scene 2 warmer.');
  assert.deepEqual(e.texts, ['Brand line']);
  assert.deepEqual(e.scenes.map((s) => [s.n, s.id]), [[2, 'losingscript'], [3, 'keep']]);
  assert.equal(e.attachments[0].name, 'image-1.png');
  assert.equal(e.project.sha256, SHA);
  assert.equal(E.cleanEdit(null), null);
  assert.throws(() => E.cleanEdit(lease({ mode: 'x' })), /mode/);
  assert.throws(() => E.cleanEdit(lease({ instructions: ' ' })), /empty/);
  assert.throws(() => E.cleanEdit(lease({ project: null })), /saved project/);
  assert.throws(() => E.cleanEdit(lease({ attachments: [{ url: 'file:///etc/passwd', ext: 'png', size: 1 }] })), /attachment 1/);
  assert.throws(() => E.cleanEdit(lease({ attachments: [{ url: 'http://x', ext: 'gif', size: 1 }] })), /attachment 1/);
  assert.throws(() => E.cleanEdit(lease({ attachments: [{ url: 'http://x', ext: 'png', size: E.MAX_IMAGE_BYTES + 1 }] })), /too large/);
  const r = E.cleanEdit(lease({ mode: 'rebuild', project: null, frames: [{ n: 1, t: 1.5, url: 'http://x/f' }, { n: 'x', url: 'http://y' }] }));
  assert.equal(r.project, null);
  assert.deepEqual(r.frames, [{ n: 1, t: 1.5, url: 'http://x/f' }]);
});

test('projectFiles / packProject / unpackProject: no outputs, no frames; a round trip', () => {
  const proj = path.join(tmp(), 'reel');
  const w = (rel, s = 'x') => { fs.mkdirSync(path.dirname(path.join(proj, rel)), { recursive: true }); fs.writeFileSync(path.join(proj, rel), s); };
  for (const f of ['reel.json', 'script.txt', 'scenes/index.js', 'build/words.json', 'build/word_index.txt', 'audio/vo.mp3', 'assets/kit/logo.png',
    'footage/index.json', 'footage/take/00001.jpg', 'out/reel.mp4', 'stills/sheet.jpg', 'strip/scene-01.jpg', 'build/video.mp4',
    'build/_chunks/0.mp4', 'build/before/scene-01.jpg', 'build/mix.wav', 'MODULES.md', 'animation/production.json']) w(f, f === 'reel.json' ? '{"style":"x"}' : f);
  fs.symlinkSync('/etc/hosts', path.join(proj, 'assets', 'link'));
  assert.deepEqual(E.projectFiles(proj), ['MODULES.md', 'animation/production.json', 'assets/kit/logo.png', 'audio/vo.mp3', 'build/word_index.txt',
    'build/words.json', 'footage/index.json', 'reel.json', 'scenes/index.js', 'script.txt']);
  const tgz = path.join(tmp(), 'project.tgz');
  const p = E.packProject(proj, tgz);
  assert.ok(p.size > 0 && fs.existsSync(tgz));
  assert.equal(E.packProject(proj, path.join(tmp(), 'b.tgz'), { cap: 10 }), null);   // over the cap: not saved
  const back = path.join(tmp(), 'reel');
  assert.equal(E.unpackProject(tgz, back), 10);
  assert.equal(fs.readFileSync(path.join(back, 'scenes', 'index.js'), 'utf8'), 'scenes/index.js');
  assert.ok(fs.existsSync(path.join(back, 'out')) && fs.existsSync(path.join(back, 'stills')));
  // a bundle with ../ names is refused
  const evil = tmp();
  fs.mkdirSync(path.join(evil, 'a'));
  fs.writeFileSync(path.join(evil, 'x.txt'), 'x');
  const bad = path.join(tmp(), 'bad.tgz');
  spawnSync('/usr/bin/tar', ['-czf', bad, '-C', path.join(evil, 'a'), '../x.txt']);
  assert.throws(() => E.unpackProject(bad, path.join(tmp(), 'r')), /not safe/);
});

test('changedOther: only unpicked scenes, by signature and time; a different scene count counts all', () => {
  const sig = (v) => Buffer.alloc(448, v).toString('base64');
  const before = { scenes: [{ n: 1, t0: 0, t1: 2, sig: sig(10) }, { n: 2, t0: 2, t1: 4, sig: sig(50) }, { n: 3, t0: 4, t1: 6, sig: sig(90) }] };
  const same = { scenes: [{ n: 1, t0: 0, t1: 2, sig: sig(11) }, { n: 2, t0: 2, t1: 4, sig: sig(200) }, { n: 3, t0: 4, t1: 6, sig: sig(90) }] };
  assert.deepEqual(E.changedOther(before, same, [2]), []);
  const moved = { scenes: [{ n: 1, t0: 0, t1: 2, sig: sig(30) }, { n: 2, t0: 2, t1: 4, sig: sig(50) }, { n: 3, t0: 4.2, t1: 6, sig: sig(90) }] };
  assert.deepEqual(E.changedOther(before, moved, [2]), [1, 3]);
  assert.deepEqual(E.changedOther(before, { scenes: before.scenes.slice(0, 2) }, [2]), [1, 3]);
  assert.deepEqual(E.changedOther(null, same, [1]), []);
  assert.equal(E.sigDiff(sig(1), sig(4)), 3);
  assert.equal(E.sigDiff(sig(1), null), 255);
});

test('parseScenes and stripUploads: strip-NN.jpg in the job folder, inside the project only', () => {
  const proj = tmp(), dir = tmp();
  fs.mkdirSync(path.join(proj, 'strip'));
  fs.writeFileSync(path.join(proj, 'strip', 'scene-01.jpg'), 'a');
  fs.writeFileSync(path.join(proj, 'strip', 'scene-02.jpg'), 'b');
  const res = E.parseScenes(`noise\n{"duration":6,"scenes":[{"n":1,"id":"a","t0":0,"t1":3,"t":1.5,"still":"strip/scene-01.jpg","sig":"x","text":"Hi","said":"hi"},`
    + `{"n":2,"id":"b","t0":3,"t1":6,"t":4.5,"still":"strip/scene-02.jpg"},{"n":3,"still":"../../etc/hosts"}]}\n`);
  const up = E.stripUploads(proj, res, dir);
  assert.deepEqual(up.files.map((f) => [f.name, f.kind]), [['strip-01.jpg', 'strip'], ['strip-02.jpg', 'strip']]);
  assert.equal(fs.readFileSync(path.join(dir, 'strip-02.jpg'), 'utf8'), 'b');
  assert.deepEqual(up.strip.scenes[0], { n: 1, id: 'a', t0: 0, t1: 3, t: 1.5, still: 'strip-01.jpg', text: 'Hi', said: 'hi' });
  assert.equal(E.parseScenes('nothing'), null);
});

test('prompts: picked scenes only, the voice rule, pictures, rebuild lines', () => {
  const e = E.cleanEdit(lease());
  const inputs = { images: ['edit/image-1.png'], notes: 'edit/notes.txt', frames: [] };
  const p = E.editPrompt({ style: 'kinetic-minimal' }, e, inputs, { sceneList: [{ n: 1, id: 'a', t0: 0, t1: 2.4 }, ...e.scenes] });
  assert.match(p, /Change ONLY these scenes: 2 \(losingscript, 2\.40-4\.90 s\), 3 \(keep, 4\.90-7\.20 s\)/);
  assert.match(p, /Do not change videos\/reel\/script\.txt/);
  assert.match(p, /edit\/image-1\.png/);
  assert.match(p, /assets\/edit\//);
  assert.match(p, /edit\/notes\.txt/);
  assert.match(p, /Make scene 2 warmer\./);
  assert.match(p, /studio\.mjs scenes/);
  assert.doesNotMatch(p, /studio\.mjs render/);
  const v = E.editPrompt({ style: 'x' }, { ...e, allowVoice: true, scenes: [] }, { images: [], notes: null, frames: [] });
  assert.match(v, /whole reel/);
  assert.match(v, /edit videos\/reel\/script\.txt/);
  const r = E.rebuildLines({ ...e, scenes: [{ n: 2, t0: 4, t1: 9.6, text: '' }] }, { images: [], notes: null, frames: [{ n: 1, t: 2, rel: 'edit/old-01.jpg' }] });
  assert.ok(r.some((l) => /edit\/old-01\.jpg \(2\.00 s\)/.test(l)));
  assert.ok(r.some((l) => /2 \(4\.00-9\.60 s\)/.test(l)));
  const sp = studioPrompt({ style: 'x', lang: 'en', lenSec: 30 }, { voiced: true, extra: r });
  assert.ok(sp.indexOf('new version of an earlier reel') < sp.indexOf('Write videos/reel/scenes/index.js'));
  assert.match(E.restorePrompt([1, 4]), /1, 4/);
  assert.match(E.revoicePrompt(), /word_index/);
});

test('studio_edit preset: files in videos/ only, stills/check/scenes, no render; animation only when asked', () => {
  assert.ok(PRESETS.includes('studio_edit'));
  const s = sanitizeSpec({ preset: 'studio_edit', prompt: 'p', timeoutSec: 1 });
  assert.equal(s.timeoutSec, 300);   // the floor
  assert.equal(s.animation, false);
  const a = buildArgs(s, { jobDir: '/tmp/ws' });
  const i = a.indexOf('--allowedTools');
  const allowed = a.slice(i + 1, a.indexOf('--disallowedTools'));
  assert.ok(allowed.includes('Bash(node studio/tools/studio.mjs scenes:*)'));
  assert.ok(allowed.includes('Bash(node studio/tools/studio.mjs stills:*)'));
  assert.ok(allowed.some((x) => /^Edit\(.*\/videos\/\*\*\)$/.test(x)));
  assert.ok(!allowed.some((x) => /render|voice|export|blender|film|animation/.test(x)));
  const an = buildArgs(sanitizeSpec({ preset: 'studio_edit', prompt: 'p', animation: true }), { jobDir: '/tmp/ws' });
  assert.ok(an.includes('Bash(node studio/tools/studio.mjs animation render:*)'));
  assert.deepEqual(studioEnvFor(s, { jobDir: '/w', env: { STUDIO_EXTRA_STYLES: '/s', OTHER: 1 } }), { STUDIO_WORKSPACE: '/w', STUDIO_EXTRA_STYLES: '/s' });
  assert.match(guardText(s), /scenes/);
});

test('wiring: reel_strip handler and slot; an edit is never the same reel as its source', () => {
  assert.equal(typeof HANDLERS.reel_strip.run, 'function');
  assert.equal(JOB_SLOT.reel_strip, 'login');
  const base = { style: 'x', scriptText: 'hello' };
  assert.notEqual(reelKey(base), reelKey({ ...base, edit: { instructions: 'x' } }));
});

test('partsFrom / parseCuts: cuts, even parts, at most max', () => {
  assert.deepEqual(parseCuts('[Parsed_showinfo] n:0 pts:1 pts_time:2.5 x\npts_time:7.01'), [2.5, 7.01]);
  const p = partsFrom([2.5, 2.7, 7, 0.2], 10, 24);
  assert.deepEqual(p.map((x) => [x.t0, x.t1]), [[0, 2.5], [2.5, 7], [7, 10]]);
  assert.equal(p[1].t, 4.75);
  const even = partsFrom([], 12, 24);
  assert.equal(even.length, 4);
  assert.deepEqual(even.map((x) => x.t0), [0, 3, 6, 9]);
  const many = partsFrom(Array.from({ length: 50 }, (_, i) => i + 1), 60, 8);
  assert.equal(many.length, 8);
  assert.equal(many[0].t0, 0);
  assert.equal(many.at(-1).t1, 60);
  assert.deepEqual(partsFrom([], 0), []);
});

test('reel_strip run with real ffmpeg: strip-NN.jpg uploaded, strip in complete()', { timeout: 60_000 }, async (t) => {
  if (spawnSync('ffmpeg', ['-version']).status !== 0) { t.skip('no ffmpeg'); return; }
  const work = tmp(), vid = path.join(work, 'v.mp4');
  // 3 colour blocks of 2 s: two hard cuts
  const r = spawnSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', '-f', 'lavfi', '-i', 'color=c=red:s=270x480:d=2', '-f', 'lavfi', '-i', 'color=c=blue:s=270x480:d=2',
    '-f', 'lavfi', '-i', 'color=c=white:s=270x480:d=2', '-filter_complex', '[0][1][2]concat=n=3:v=1', '-pix_fmt', 'yuv420p', vid]);
  assert.equal(r.status, 0, String(r.stderr));
  const bytes = fs.readFileSync(vid);
  const srv = http.createServer((req, res) => { res.writeHead(200, { 'Content-Length': bytes.length }); res.end(bytes); });
  await new Promise((ok) => srv.listen(0, '127.0.0.1', ok));
  const Env = makeEnv({ ffmpeg: 'real' });
  const dir = path.join(Env.P.jobsDir, crypto.randomUUID());
  fs.mkdirSync(dir, { recursive: true });
  const seen = { uploads: [], complete: null };
  try {
    await stripRun({
      id: 'j', P: Env.P, t: Env.t, dir, secrets: {}, signal: new AbortController().signal, onSpawn() {}, log() {}, progress() {}, setStatus() {},
      data: { sourceJobId: '0d5e7c1a-2b3c-4d5e-8f90-a1b2c3d4e5f6', maxFrames: 24, input: { url: `http://127.0.0.1:${srv.address().port}/v.mp4`, size: bytes.length } },
      upload: async (files) => { for (const f of files) seen.uploads.push({ name: f.name, kind: f.kind, size: fs.statSync(f.path).size }); },
      complete: async (x) => { seen.complete = x; }, removeWorkDir: () => fs.rmSync(dir, { recursive: true, force: true }),
    });
  } finally { srv.close(); }
  assert.deepEqual(seen.uploads.map((u) => [u.name, u.kind]), [['strip-01.jpg', 'strip'], ['strip-02.jpg', 'strip'], ['strip-03.jpg', 'strip']]);
  assert.ok(seen.uploads.every((u) => u.size > 100));
  const s = seen.complete.strip;
  assert.equal(s.scenes.length, 3);
  assert.ok(Math.abs(s.scenes[1].t0 - 2) < 0.2 && Math.abs(s.scenes[2].t0 - 4) < 0.2);
  assert.ok(Math.abs(s.duration - 6) < 0.2);
});

test('fetchCapped: size, checksum and cap', async () => {
  const body = Buffer.from('hello world');
  const srv = http.createServer((req, res) => { res.writeHead(req.url === '/gone' ? 404 : 200); res.end(req.url === '/gone' ? '' : body); });
  await new Promise((ok) => srv.listen(0, '127.0.0.1', ok));
  const u = (p) => `http://127.0.0.1:${srv.address().port}${p}`, dir = tmp();
  try {
    const sha = crypto.createHash('sha256').update(body).digest('hex');
    assert.equal(fs.readFileSync(await E.fetchCapped(u('/a'), path.join(dir, 'a'), { cap: 100, size: body.length, sha256: sha }), 'utf8'), 'hello world');
    await assert.rejects(E.fetchCapped(u('/a'), path.join(dir, 'b'), { cap: 5 }), /larger/);
    await assert.rejects(E.fetchCapped(u('/a'), path.join(dir, 'c'), { cap: 100, sha256: SHA }), /checksum/);
    await assert.rejects(E.fetchCapped(u('/gone'), path.join(dir, 'd'), { cap: 100, retryMs: 1, sleep: async () => {} }), /no longer available/);
    assert.ok(!fs.existsSync(path.join(dir, 'c')));
  } finally { srv.close(); }
});

// ── HyperFrames reels (lib/jobs/hf_edit.mjs) ──────────────────────────────────────────────────────────────────
import * as H from '../lib/jobs/hf_edit.mjs';
import { partsGiven } from '../lib/jobs/reel_strip.mjs';

const HF = `<!doctype html><html><body><div id="main" data-composition-id="main" data-start="0" data-duration="9">
<section id="s1" class="clip" data-start="0" data-duration="3" data-track-index="1"><h1>Myth</h1></section>
<section id="s2" class="clip" data-start="3" data-duration="3" data-track-index="1"><h1>Sach</h1></section>
<div class="clip" data-start="0" data-duration="9" data-track-index="2">caption</div>
<section id="s3" class="clip" data-start="6" data-duration="3" data-track-index="1"><h1>Follow</h1></section>
</div><script src="assets/gsap.min.js"></script><script>const tl=gsap.timeline({paused:true});window.__timelines={main:tl};</script></body></html>`;

test('hf_edit: sections, picked ids, restore of unpicked sections', () => {
  const s = H.sections(HF);
  assert.deepEqual(s.map((x) => [x.n, x.id, x.t0, x.t1]), [[1, 's1', 0, 3], [2, 's2', 3, 6], [3, 's3', 6, 9]]);
  assert.deepEqual([...H.pickedIds(s, [{ n: 2, id: 'x', t0: 3, t1: 6 }])], ['s2']);
  const after = HF.replace('<h1>Sach</h1>', '<h1>SACH!</h1>').replace('<h1>Follow</h1>', '<h1>Changed</h1>');
  const r = H.restoreSections(HF, after, new Set(['s2']));
  assert.deepEqual(r.restored, ['s3']);
  assert.match(r.html, /SACH!/);
  assert.match(r.html, /<h1>Follow<\/h1>/);
});

test('hf_edit prompt: picked sections, same timing, pictures; rebuild uses the rules and frames', () => {
  const e = E.cleanEdit({ ...lease({ project: null }), engine: 'hf', scenes: [{ n: 2, id: 's2', t0: 3, t1: 6 }] });
  assert.equal(e.engine, 'hf');
  const p = H.hfEditPrompt(e, { images: ['edit/image-1.png'], notes: null, frames: [] }, { secs: H.sections(HF), duration: 9 });
  assert.match(p, /Change ONLY these scenes: 2 \(<section id="s2">, 3\.00-6\.00 s\)/);
  assert.match(p, /data-start and data-duration/);
  assert.match(p, /assets\/edit\/<name>/);
  const rb = E.cleanEdit({ ...lease({ project: null, mode: 'rebuild', frames: [{ n: 1, t: 1, url: 'http://x' }] }), engine: 'hf', rules: 'RULES-X', script: 'Myth vs sach' });
  const q = H.hfEditPrompt(rb, { images: [], notes: null, frames: [{ n: 1, t: 1, rel: 'edit/old-01.jpg' }] }, { hasHtml: false, duration: 9 });
  assert.match(q, /Write a NEW HyperFrames composition/);
  assert.match(q, /RULES-X/);
  assert.match(q, /edit\/old-01\.jpg/);
  assert.match(q, /Myth vs sach/);
});

test('hf_edit run: Claude edits edit/work/index.html; unpicked scenes come back; pictures join the files', async () => {
  const dir = tmp();
  const img = Buffer.from('\x89PNG\r\n\x1a\nxx', 'binary');
  const srv = http.createServer((req, res) => { res.writeHead(200, { 'Content-Length': img.length }); res.end(img); });
  await new Promise((ok) => srv.listen(0, '127.0.0.1', ok));
  const url = `http://127.0.0.1:${srv.address().port}/i`;
  const edit = E.cleanEdit({ mode: 'scenes', engine: 'hf', instructions: 'Make scene 2 louder', label: 'Edit · scene 2',
    scenes: [{ n: 2, id: 's2', t0: 3, t1: 6 }], attachments: [{ url, ext: 'png', size: img.length }] });
  let spec = null;
  const steps = [];
  const fake = async (s, c) => {   // "Claude": changes scene 2 and (wrongly) scene 3
    spec = s;
    const f = path.join(c.jobDir, 'edit', 'work', 'index.html');
    fs.writeFileSync(f, fs.readFileSync(f, 'utf8').replace('<h1>Sach</h1>', '<h1>SACH</h1><img src="assets/edit/image-1.png">').replace('<h1>Follow</h1>', '<h1>Oops</h1>'));
    return { text: 'Made scene 2 louder.', usage: { input: 1, output: 2, cacheWrite: 0, cacheRead: 0, total: 3 } };
  };
  try {
    const r = await H.runHfEdit({ dir, data: { composition: { files: { 'index.html': HF, 'style.css': 'x' } }, lenSec: 9 },
      progress() {}, log() {}, step: async (k, v) => steps.push([k, v.usage.total]), signal: new AbortController().signal }, edit, { run: fake });
    assert.equal(spec.preset, 'hf_edit');
    assert.match(r.files['index.html'], /SACH/);
    assert.match(r.files['index.html'], /<h1>Follow<\/h1>/);
    assert.equal(r.files['style.css'], 'x');
    assert.equal(Buffer.from(r.files['assets/edit/image-1.png'].b64, 'base64').length, img.length);
    assert.deepEqual(r.summary.restored, ['s3']);
    assert.deepEqual(steps, [['edit_result', 3]]);
    assert.ok(!fs.existsSync(path.join(dir, 'edit')));
    await assert.rejects(H.runHfEdit({ dir, data: { composition: { files: { 'index.html': HF } } }, progress() {}, log() {}, signal: new AbortController().signal },
      E.cleanEdit({ mode: 'scenes', engine: 'hf', instructions: 'x' }), { run: async (s, c) => { fs.writeFileSync(path.join(c.jobDir, 'edit', 'work', 'index.html'), 'nothing'); return { text: 'no' }; } }), /usable index\.html/);
  } finally { srv.close(); }
});

test('hf_edit preset: write only edit/work, no shell; reel_strip takes the composition scenes', () => {
  const a = buildArgs(sanitizeSpec({ preset: 'hf_edit', prompt: 'p' }), { jobDir: '/tmp/ws' });
  const allowed = a.slice(a.indexOf('--allowedTools') + 1, a.indexOf('--disallowedTools'));
  assert.ok(allowed.some((x) => /^Edit\(.*\/edit\/work\/\*\*\)$/.test(x)));
  assert.ok(!allowed.some((x) => x.startsWith('Bash')));
  assert.equal(a[a.indexOf('--tools') + 1], 'Read,Write,Edit,Glob,Grep');
  assert.match(guardText({ preset: 'hf_edit' }), /edit\/work/);
  const p = partsGiven([{ n: 1, id: 's1', t0: 0, t1: 3 }, { n: 2, id: 's<2>', t0: 3, t1: 6 }, { t0: 'x' }], 5.5);
  assert.deepEqual(p.map((x) => [x.n, x.id, x.t0, x.t1, x.t]), [[1, 's1', 0, 3, 1.2], [2, 's2', 3, 5.5, 4.2]]);
  assert.equal(partsGiven([], 5), null);
});
