// Brand assets (BUILD-CONTRACT §16; lib/jobs/assets.mjs): leased files are fetched from the lease URLs only, capped,
// size + sha256 checked, and handed to the engine (carousel --assets, make --logo) or the HyperFrames project.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { cleanAsset, fetchAsset, fetchAssetList } from '../lib/jobs/assets.mjs';
import { prepareAssets, prepareInputs } from '../lib/jobs/carousel_render.mjs';
import { makeArgs, fetchLogos, logoPlacement, run as runRender } from '../lib/jobs/render.mjs';
import { externalRefs } from '../lib/jobs/hf_render.mjs';

const FIX = path.join(path.dirname(fileURLToPath(import.meta.url)), 'fixtures');
const LOGO = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="20" height="10"><rect width="20" height="10"/></svg>');
const BOARD = Buffer.from('\x89PNG\r\n\x1a\n' + 'x'.repeat(300), 'latin1');
const sha = (b) => crypto.createHash('sha256').update(b).digest('hex');
const ID1 = '3f2a9c1e-0000-4000-8000-00000000a001', ID2 = '3f2a9c1e-0000-4000-8000-00000000a002';
let server, base;
const hits = [];

before(async () => {
  server = http.createServer((req, res) => {
    hits.push(req.url);
    const body = { '/logo': LOGO, '/board': BOARD, '/big': Buffer.alloc(6 * 1024 * 1024, 1) }[req.url.split('?')[0]];
    if (!body) { res.writeHead(404); res.end('no'); return; }
    res.writeHead(200, { 'content-type': 'application/octet-stream', 'content-length': body.length });
    res.end(body);
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  base = `http://127.0.0.1:${server.address().port}`;
});
after(() => server.close());

const asset = (over) => ({ id: ID1, file: 'brand-logo-3f2a9c1e.svg', kind: 'logo', mime: 'image/svg+xml', size: LOGO.length, sha256: sha(LOGO), url: `${base}/logo?X-Amz-Signature=x`, ...over });
const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'rc-assets-'));

test('lease shape: safe names, sizes, ids only', () => {
  assert.equal(cleanAsset(asset()).ext, 'svg');
  for (const bad of [{ file: '../x.svg' }, { file: 'X.svg' }, { file: 'a.exe' }, { id: '../a' }, { url: 'file:///etc/passwd' }, { size: 6 * 1024 * 1024 }, { size: 0 }, { sha256: 'zz' }]) {
    assert.throws(() => cleanAsset(asset(bad)), (e) => e.type === 'invalid_request', JSON.stringify(bad));
  }
});

test('carousel_render: downloads into <job>/assets, writes assets.json and passes --assets', async () => {
  const dir = tmp();
  const d = { spec: { style: 'clean-slate', brand: { logo: ID1 }, slides: [{ layout: 'cover', title: 'x', image: ID2 }] },
    assets: { [ID1]: asset(), [ID2]: asset({ id: ID2, file: 'board-3f2a9c1e.png', kind: 'board', mime: 'image/png', size: BOARD.length, sha256: sha(BOARD), url: `${base}/board` }) } };
  const f = await prepareAssets(d, dir);
  assert.equal(f, path.join(dir, 'assets.json'));
  const map = JSON.parse(fs.readFileSync(f, 'utf8'));
  assert.deepEqual(Object.keys(map), [ID1, ID2]);
  assert.equal(map[ID1].file, path.join(dir, 'assets', 'brand-logo-3f2a9c1e.svg'));
  assert.equal(map[ID2].kind, 'board');
  assert.deepEqual(fs.readFileSync(map[ID2].file), BOARD);
  const { args } = prepareInputs(d, dir, { assetsFile: f });
  assert.deepEqual(args.slice(args.indexOf('--assets'), args.indexOf('--assets') + 2), ['--assets', f]);
  assert.ok(!prepareInputs({ spec: d.spec }, dir).args.includes('--assets'));
  assert.equal(await prepareAssets({ spec: d.spec }, dir), null);
  await assert.rejects(prepareAssets({ assets: { [ID1]: asset({ id: ID2 }) } }, dir), /does not match/);
  fs.rmSync(dir, { recursive: true, force: true });
});

test('verification: wrong sha256, wrong size, too large and 404 fail clearly', async () => {
  const dir = tmp();
  await assert.rejects(fetchAsset(cleanAsset(asset({ sha256: sha(Buffer.from('other')) })), dir), (e) => e.type === 'internal' && /checksum/.test(e.message));
  await assert.rejects(fetchAsset(cleanAsset(asset({ size: LOGO.length + 5 })), dir), (e) => /expected/.test(e.message));
  await assert.rejects(fetchAsset(cleanAsset(asset({ size: LOGO.length - 5, sha256: null })), dir), (e) => e.type === 'too_large');
  await assert.rejects(fetchAsset(cleanAsset(asset({ url: `${base}/gone` })), dir), (e) => e.type === 'not_found' && e.retryable === false);
  await assert.rejects(fetchAsset(cleanAsset(asset({ url: `${base}/big`, size: 5 * 1024 * 1024 })), dir), (e) => e.type === 'too_large');
  assert.ok(!fs.existsSync(path.join(dir, 'brand-logo-3f2a9c1e.svg')), 'nothing is written on a failed check');
  fs.rmSync(dir, { recursive: true, force: true });
});

test('hf_render: brandAssets land in proj/assets/brand and their paths pass the offline guard', async () => {
  const dir = tmp();
  const brand = path.join(dir, 'proj', 'assets', 'brand');
  assert.deepEqual(await fetchAssetList([asset()], brand), ['brand-logo-3f2a9c1e.svg']);
  assert.deepEqual(fs.readFileSync(path.join(brand, 'brand-logo-3f2a9c1e.svg')), LOGO);
  assert.deepEqual(externalRefs('<img src="assets/brand/brand-logo-3f2a9c1e.svg"><style>@font-face{src:url("assets/brand/f-1.woff2")}</style>'), []);
  await assert.rejects(fetchAssetList({}, brand), /list/);
  fs.rmSync(dir, { recursive: true, force: true });
});

test('render: logos {dark, light} → --logo-dark / --logo-light; the old data.logo fills both slots', async () => {
  const o = { scriptFile: '/j/s.txt', projDir: '/j/proj' };
  assert.ok(!makeArgs({ style: 'a' }, o).some((a) => a.startsWith('--logo')));
  assert.deepEqual(makeArgs({ style: 'a' }, { ...o, logoFiles: { dark: '/j/brand/d.svg', light: '/j/brand/l.png' } }).slice(-8), ['--logo-dark', '/j/brand/d.svg', '--logo-light', '/j/brand/l.png', '--logo-position', 'top-right', '--logo-size', 'small']);
  assert.deepEqual(makeArgs({ style: 'a' }, { ...o, logoFiles: { light: '/j/brand/l.png' } }).slice(-6, -4), ['--logo-light', '/j/brand/l.png']);
  // where and how big: data.logoPlacement, else data.logos.position/size, else the logo module settings; bad → defaults
  assert.deepEqual(makeArgs({ style: 'a', logoPlacement: { position: 'bottom-left', size: 'large' } }, { ...o, logoFiles: { light: '/l.png' } }).slice(-4), ['--logo-position', 'bottom-left', '--logo-size', 'large']);
  assert.deepEqual(logoPlacement({ modules: [{ id: 'logo', settings: { position: 'top-center', size: 'medium' } }] }), { position: 'top-center', size: 'medium' });
  assert.deepEqual(logoPlacement({ logos: { position: 'bottom-right' }, modules: [{ id: 'logo', settings: { size: 'large' } }] }), { position: 'bottom-right', size: 'large' });
  assert.deepEqual(logoPlacement({ logoPlacement: { position: 'middle; rm -rf', size: 9 } }), { position: 'top-right', size: 'small' });
  const bd = path.join(tmp(), 'brand');
  const light = asset({ id: ID2, file: 'light-3f2a9c1e.png', kind: 'logo-light', mime: 'image/png', size: BOARD.length, sha256: sha(BOARD), url: `${base}/board` });
  const both = await fetchLogos({ logos: { dark: asset({ kind: 'logo-dark' }), light } }, bd);
  assert.deepEqual(both, { dark: path.join(bd, 'brand-logo-3f2a9c1e.svg'), light: path.join(bd, 'light-3f2a9c1e.png') });
  assert.deepEqual(fs.readFileSync(both.light), BOARD);
  assert.deepEqual(await fetchLogos({ logos: { light } }, bd), { light: path.join(bd, 'light-3f2a9c1e.png') });
  const n = hits.length;
  assert.deepEqual(await fetchLogos({ logo: asset() }, bd), { dark: path.join(bd, 'brand-logo-3f2a9c1e.svg'), light: path.join(bd, 'brand-logo-3f2a9c1e.svg') });
  assert.equal(hits.length - n, 1, 'one download for a logo used in both slots');
  assert.deepEqual(await fetchLogos({}, bd), {});
  await assert.rejects(fetchLogos({ logos: {} }, bd), /dark or light/);
  await assert.rejects(fetchLogos({ logos: { both: asset() } }, bd), /dark\?, light\?/);
  assert.deepEqual(await fetchLogos({ logos: { light, position: 'top-left', size: 'small' } }, bd), { light: path.join(bd, 'light-3f2a9c1e.png') });

  const dir = tmp();
  const fake = path.join(dir, 'fake'); fs.mkdirSync(fake);
  const bin = path.join(dir, 'cvr-reel');
  fs.writeFileSync(bin, `#!/bin/bash\nexport FAKE_DIR="${fake}"\nexec "${process.execPath}" "${path.join(FIX, 'fake-cvr-reel.mjs')}" "$@"\n`, { mode: 0o755 });
  const job = path.join(dir, 'job'); fs.mkdirSync(job);
  let done = null;
  const ctx = { id: 't', dir: job, P: { cvrReel: bin }, t: { renderTimeoutMs: 60_000 }, secrets: {}, signal: new AbortController().signal,
    data: { style: 'clean-slate', scriptText: 'Ek fork.\n\nSave karo.', lang: 'hinglish', lenSec: 15, logos: { dark: asset() } },
    onSpawn() {}, log() {}, setStatus() {}, progress() {}, removeWorkDir() {}, upload: async () => {}, complete: async (r) => { done = r; } };
  await runRender(ctx);
  assert.ok(done);
  const call = JSON.parse(fs.readFileSync(path.join(fake, 'reel-calls.jsonl'), 'utf8').trim().split('\n')[0]);
  const lf = call.args[call.args.indexOf('--logo-dark') + 1];
  assert.equal(lf, path.join(job, 'brand', 'brand-logo-3f2a9c1e.svg'));
  assert.ok(!call.args.includes('--logo-light'));
  assert.deepEqual(fs.readFileSync(lf), LOGO);
  // a font is never a reel logo
  await assert.rejects(runRender({ ...ctx, data: { ...ctx.data, logos: { light: asset({ file: 'f-3f2a9c1e.woff2' }) } } }), (e) => e.type === 'invalid_request');
  fs.rmSync(dir, { recursive: true, force: true });
});
