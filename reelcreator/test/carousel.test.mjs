// carousel_render (lib/jobs/carousel_render.mjs): lease → engine `carousel` → uploads + complete (BUILD-CONTRACT §14).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { run, overall, prepareInputs } from '../lib/jobs/carousel_render.mjs';
import { JOB_SLOT } from '../lib/config.mjs';
import { HANDLERS } from '../lib/jobs/index.mjs';

const ENGINE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../../engine');
const NODE = process.execPath;
const SPEC = {
  style: 'clean-slate', size: '1080x1080', handle: '@sehat.notes',
  slides: [
    { layout: 'cover', title: 'Periods ke time sex = safe? Nahi!', subtitle: 'Chance kam hai, zero nahi.' },
    { layout: 'diagram', title: 'Cycle ka flow', nodes: ['Period', 'Ovulation', 'Luteal'] },
    { layout: 'cta', title: 'Save karo', body: 'Dost ko bhejo.', action: "Comment 'CYCLE'" },
  ],
};

test('registered on the render slot', () => {
  assert.equal(JOB_SLOT.carousel_render, 'render');
  assert.equal(typeof HANDLERS.carousel_render.run, 'function');
  assert.equal(typeof HANDLERS.carousel_render.resume, 'function');
});

test('progress mapping and input files', () => {
  assert.equal(overall({ stage: 'prepare', pct: 100 }), 5);
  assert.equal(overall({ stage: 'slides', pct: 50 }), 53);
  assert.equal(overall({ stage: 'zip', pct: 0 }), 96);
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'car-'));
  const { args } = prepareInputs({ spec: SPEC, derived: { baseStyle: 'clean-slate', base: { bg: '#101010', ink: '#f0f0f0', accent: '#ff3355' } },
    motionFiles: { flowchart: { slug: 'flowchart', files: { 'index.html': '<p>' }, vendor: [], needsGsap: false } } }, dir);
  assert.deepEqual(args.filter((a) => a.startsWith('--')), ['--out', '--template', '--motion']);
  assert.deepEqual(Object.keys(JSON.parse(fs.readFileSync(path.join(dir, 'motion.json'), 'utf8')).flowchart), ['files']);
  assert.throws(() => prepareInputs({}, dir), /needs data.spec/);
  assert.throws(() => prepareInputs({ spec: SPEC, motionFiles: { '../x': { files: {} } } }, dir), /motionFiles/);
  fs.rmSync(dir, { recursive: true, force: true });
});

test('end to end with the dev engine: uploads slides/sheet as cover, zip as export', { skip: !fs.existsSync(path.join(ENGINE, 'lib/carousel-render.mjs')) }, async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'car-'));
  const bin = path.join(dir, 'cvr-reel');
  fs.writeFileSync(bin, `#!/bin/bash\nexec "${NODE}" "${ENGINE}/cli.mjs" "$@"\n`, { mode: 0o755 });
  const job = path.join(dir, 'job'); fs.mkdirSync(job);
  const uploads = [], progress = [];
  let result = null;
  const ctx = {
    id: 'test', data: { spec: SPEC }, dir: job, P: { cvrReel: bin }, t: { renderTimeoutMs: 120_000 }, signal: new AbortController().signal,
    onSpawn() {}, log() {}, setStatus() {}, removeWorkDir() {},
    progress: (stage, text, pct) => progress.push([stage, text, pct]),
    upload: async (files) => { for (const f of files) { assert.ok(fs.existsSync(f.path), f.name); uploads.push([f.name, f.kind, f.contentType]); } },
    complete: async (r) => { result = r; },
  };
  await run(ctx);
  assert.deepEqual(result, { slides: ['slide-01.png', 'slide-02.png', 'slide-03.png'], width: 1080, height: 1080, zip: 'carousel.zip', sheet: 'contact-sheet.jpg' });
  assert.deepEqual(uploads, [
    ['slide-01.png', 'cover', 'image/png'], ['slide-02.png', 'cover', 'image/png'], ['slide-03.png', 'cover', 'image/png'],
    ['contact-sheet.jpg', 'cover', 'image/jpeg'], ['carousel.zip', 'export', 'application/zip']]);
  assert.ok(progress.some(([s, t]) => s === 'slides' && /slide 3 of 3/.test(t)));
  fs.rmSync(dir, { recursive: true, force: true });
});

test('a bad spec fails as invalid_request with the engine problem', { skip: !fs.existsSync(path.join(ENGINE, 'lib/carousel-render.mjs')) }, async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'car-'));
  const bin = path.join(dir, 'cvr-reel');
  fs.writeFileSync(bin, `#!/bin/bash\nexec "${NODE}" "${ENGINE}/cli.mjs" "$@"\n`, { mode: 0o755 });
  const ctx = { id: 't', data: { spec: { style: 'clean-slate', slides: [{ layout: 'point', titel: 'x' }] } }, dir, P: { cvrReel: bin }, t: { renderTimeoutMs: 60_000 },
    signal: new AbortController().signal, onSpawn() {}, log() {}, setStatus() {}, progress() {}, removeWorkDir() {} };
  await assert.rejects(run(ctx), (e) => e.type === 'invalid_request' && /titel/.test(e.message));
  fs.rmSync(dir, { recursive: true, force: true });
});
