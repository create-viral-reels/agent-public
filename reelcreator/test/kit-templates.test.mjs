// Project kit, custom templates, kit_draw and template_create (docs/KIT-AND-TEMPLATES-PLAN.md in the SaaS repo).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { cleanKit, cleanHost, fetchKit, fetchKitFile, kitPrompt, applyHostToReel, NARRATOR_TEMPLATES, MAX_KIT_IMAGE, brandColours, missingCharacters, BRAND_GUIDE } from '../lib/jobs/kit.mjs';
import { cleanCustomStyle, ensureCustomStyle, cachePaths, unpackBundle, packStyle } from '../lib/jobs/custom_style.mjs';
import { isStudioStyle, studioPrompt, studioArgs, charactersFixPrompt, sceneSources } from '../lib/jobs/studio_render.mjs';
import { drawArgs, drawCommand, extractSvg, run as kitDrawRun } from '../lib/jobs/kit_draw.mjs';
import { templateArgs, templateFooter, templateBrief, templateSpec, fixIds, parseCheck, makeWorkspace, TEMPLATE_SYSTEM, STYLE_GUIDE } from '../lib/jobs/template_create.mjs';
import { buildArgs, sanitizeSpec, studioEnvFor } from '../lib/claude.mjs';
import { HANDLERS } from '../lib/jobs/index.mjs';
import { JOB_SLOT } from '../lib/config.mjs';
import { makeEnv } from './helpers.mjs';

const OLD_VENDOR = new RegExp(['bli', 'zmatt'].join('') + '|' + ['b', 'lz'].join(''), 'i');
const tmpdir = (p) => fs.mkdtempSync(path.join(os.tmpdir(), p));
const sha = (b) => crypto.createHash('sha256').update(b).digest('hex');

/** A local file server: routes {path: Buffer | {status}}. */
async function serveFiles(routes) {
  const srv = http.createServer((req, res) => {
    const r = routes[req.url];
    if (!r) { res.writeHead(404); return res.end(); }
    if (r.status) { res.writeHead(r.status); return res.end(); }
    res.writeHead(200, { 'content-length': r.length }); res.end(r);
  });
  await new Promise((ok) => srv.listen(0, '127.0.0.1', ok));
  return { url: `http://127.0.0.1:${srv.address().port}`, close: () => srv.close() };
}

// ── kit ──────────────────────────────────────────────────────────────────────────────────────────────────────────

test('cleanKit / cleanHost: checked values only', () => {
  assert.equal(cleanKit(null), null);
  assert.equal(cleanKit({ host: null, files: [] }), null);
  const k = cleanKit({ host: { skin: '#C68863', hairStyle: 'bun', glasses: 'square', beard: false, assetId: 'x', future: 1 },
    files: [{ name: 'logo-dark', kind: 'logo-dark', url: 'https://s/x', ext: 'PNG' }, { name: 'shop', kind: 'photo', url: 'https://s/y', ext: 'jpeg' },
      { name: 'talk', kind: 'clip', url: 'https://s/z', ext: 'mp4' }, { name: 'shop', kind: 'photo', url: 'https://s/y2', ext: 'jpg' }] });
  assert.deepEqual(k.host, { skin: '#C68863', hairStyle: 'bun', glasses: 'square', beard: false });
  assert.deepEqual(k.files.map((f) => f.file), ['logo-dark.png', 'shop.jpg', 'talk.mp4']);
  const bad = (kit) => assert.throws(() => cleanKit(kit), (e) => e.type === 'invalid_request');
  bad({ files: [{ name: '../x', kind: 'photo', url: 'https://s', ext: 'png' }] });
  bad({ files: [{ name: 'x', kind: 'photo', url: 'https://s', ext: 'exe' }] });
  bad({ files: [{ name: 'x', kind: 'clip', url: 'https://s', ext: 'png' }] });
  bad({ files: [{ name: 'x', kind: 'photo', url: 'file:///etc/passwd', ext: 'png' }] });
  bad({ files: Array.from({ length: 81 }, (_, i) => ({ name: `f${i}`, url: 'https://s', ext: 'png' })) });
  bad({ host: { skin: 'red' } });
  bad({ host: { hairStyle: 'mohawk' } });
  bad([]);
  assert.equal(cleanHost({}), null);
});

test('fetchKit: files land in assets/kit/, oversize files fail; host goes into reel.json', async () => {
  const png = Buffer.from('89504e470d0a1a0a', 'hex');
  const srv = await serveFiles({ '/a.png': png, '/big.png': Buffer.alloc(MAX_KIT_IMAGE + 10), '/gone.png': { status: 404 } });
  const proj = tmpdir('rc-kit-');
  try {
    fs.writeFileSync(path.join(proj, 'reel.json'), JSON.stringify({ style: 'blue-editorial', narrator: { x: 1 } }));
    const kit = cleanKit({ host: { top: '#112233' }, files: [{ name: 'logo', kind: 'logo', url: `${srv.url}/a.png`, ext: 'png' }] });
    await fetchKit(kit, proj);
    assert.deepEqual(fs.readFileSync(path.join(proj, 'assets', 'kit', 'logo.png')), png);
    assert.equal(kit.files[0].rel, 'assets/kit/logo.png');
    assert.equal(applyHostToReel(proj, kit.host), true);
    assert.deepEqual(JSON.parse(fs.readFileSync(path.join(proj, 'reel.json'), 'utf8')).narrator, { x: 1, top: '#112233' });
    assert.equal(applyHostToReel(proj, null), false);
    await assert.rejects(fetchKit(cleanKit({ files: [{ name: 'big', url: `${srv.url}/big.png`, ext: 'png' }] }), proj), (e) => e.type === 'too_large');
    assert.equal(fs.existsSync(path.join(proj, 'assets', 'kit', 'big.png')), false);
    await assert.rejects(fetchKit(cleanKit({ files: [{ name: 'gone', url: `${srv.url}/gone.png`, ext: 'png' }] }), proj), (e) => e.type === 'not_found');
  } finally { srv.close(); fs.rmSync(proj, { recursive: true, force: true }); }
});

test('fetchKitFile: a restarting server (503 a few times, then 200) is waited out; 403/404 fail at once', async () => {
  const png = Buffer.from('89504e470d0a1a0a', 'hex');
  const hits = {};
  let down = 3;
  const srv = http.createServer((req, res) => {
    hits[req.url] = (hits[req.url] || 0) + 1;
    if (req.url === '/flaky.png' && down-- > 0) { res.writeHead(503, { 'content-type': 'text/plain' }); return res.end('The server is starting'); }
    if (req.url === '/flaky.png') { res.writeHead(200, { 'content-length': png.length }); return res.end(png); }
    if (req.url === '/down.png') { res.writeHead(503); return res.end(); }
    if (req.url === '/denied.png') { res.writeHead(403); return res.end(); }
    res.writeHead(404); res.end();
  });
  await new Promise((ok) => srv.listen(0, '127.0.0.1', ok));
  const url = `http://127.0.0.1:${srv.address().port}`;
  const dir = tmpdir('rc-kit-retry-');
  const waits = [];
  const sleep = (ms) => { waits.push(ms); return Promise.resolve(); };
  try {
    const dest = await fetchKitFile({ file: 'desk.png', kind: 'background', url: `${url}/flaky.png` }, dir, { sleep, retryMs: 60_000 });
    assert.deepEqual(fs.readFileSync(dest), png);
    assert.equal(hits['/flaky.png'], 4);
    assert.deepEqual(waits, [1000, 2000, 4000]);   // backoff 1, 2, 4 ... 30 s
    // the window ends: the job fails with the server's status
    await assert.rejects(fetchKitFile({ file: 'x.png', kind: 'photo', url: `${url}/down.png` }, dir, { sleep: () => new Promise((r) => setTimeout(r, 20)), retryMs: 100 }),
      (e) => e.type === 'internal' && /HTTP 503/.test(e.message));
    assert.ok(hits['/down.png'] >= 2);
    // auth errors and 404: no retry
    await assert.rejects(fetchKitFile({ file: 'y.png', kind: 'photo', url: `${url}/denied.png` }, dir, { sleep, retryMs: 60_000 }), (e) => e.type === 'not_found');
    await assert.rejects(fetchKitFile({ file: 'z.png', kind: 'photo', url: `${url}/gone.png` }, dir, { sleep, retryMs: 60_000 }), (e) => e.type === 'not_found');
    assert.equal(hits['/denied.png'], 1);
    assert.equal(hits['/gone.png'], 1);
    // connection refused (server not up yet) is waited out too
    const port = srv.address().port;
    srv.close();
    await new Promise((r) => setTimeout(r, 50));
    let tries = 0;
    const srv2 = http.createServer((req, res) => { res.writeHead(200, { 'content-length': png.length }); res.end(png); });
    const dest2 = await fetchKitFile({ file: 'late.png', kind: 'photo', url: `http://127.0.0.1:${port}/late.png` }, dir, {
      retryMs: 60_000,
      sleep: async () => { if (++tries === 2) await new Promise((ok) => srv2.listen(port, '127.0.0.1', ok)); },
    });
    assert.deepEqual(fs.readFileSync(dest2), png);
    assert.ok(tries >= 2);
    srv2.close();
  } finally { srv.close(); fs.rmSync(dir, { recursive: true, force: true }); }
});

test('kitPrompt: host options for narrator templates, files for ui.img, the logo / real people rule', () => {
  const kit = cleanKit({ host: { skin: '#C68863', top: '#2A8C7C' }, files: [{ name: 'logo', kind: 'logo', url: 'https://s/1', ext: 'png' }, { name: 'desk', kind: 'background', url: 'https://s/2', ext: 'png' }] });
  for (const f of kit.files) f.rel = `assets/kit/${f.file}`;
  for (const id of ['comic-pop', 'crayon-host', 'myth-buster', 'narrator-editorial', 'blue-editorial', 'living-screencast']) assert.ok(NARRATOR_TEMPLATES[id], id);
  const p = kitPrompt(kit, 'comic-pop', { footage: ['talk'] });
  assert.match(p, /HOST = \{"skin":"#C68863","top":"#2A8C7C"\}/);
  assert.match(p, /cp\.hero/);
  assert.match(p, /assets\/kit\/logo\.png \(logo\)/);
  assert.match(p, /ui\.img/);
  assert.match(p, /footage\(s, '<name>'/);
  assert.match(p, /no real brand logos or real people, except the creator's own logo and the creator's own photos/);
  assert.match(kitPrompt(kit, 'aurora-glass'), /does not use the shared narrator/);
  assert.equal(kitPrompt(null, 'comic-pop'), '');
  // in the studio prompt: the kit section replaces the plain rule, never drops it
  const a = studioArgs({ style: 'comic-pop' });
  const withKit = studioPrompt(a, { voiced: false, kit: p });
  assert.ok(withKit.includes(p));
  assert.equal((withKit.match(/real people/g) || []).length, 1);
  assert.match(studioPrompt(a, { voiced: false }), /Use no real brand logos or real people\./);
  assert.match(studioPrompt(studioArgs({ style: 'c-abcdefgh' }), { voiced: false, styleRel: 'custom-styles/c-abcdefgh' }), /custom-styles\/c-abcdefgh\/STYLE\.md/);
  assert.doesNotMatch(withKit, OLD_VENDOR);
});

// ── custom templates ─────────────────────────────────────────────────────────────────────────────────────────────

/** A bundle.tar.gz with one folder <id>/ (style.json, kit.js) made the way template_create makes it. */
async function makeBundle(id, { styleId = id, extra } = {}) {
  const root = tmpdir('rc-bundle-');
  const styles = path.join(root, 'styles');
  fs.mkdirSync(path.join(styles, id, 'demo', 'stills'), { recursive: true });
  fs.writeFileSync(path.join(styles, id, 'style.json'), JSON.stringify({ id: styleId, number: 1001, name: 'Mine' }));
  fs.writeFileSync(path.join(styles, id, 'kit.js'), 'export const x = 1;\n');
  fs.writeFileSync(path.join(styles, id, 'demo', 'stills', 'sheet.jpg'), 'x');
  if (extra) extra(styles);
  const out = path.join(root, 'bundle.tar.gz');
  await packStyle(styles, id, out);
  return { file: out, buf: fs.readFileSync(out), root };
}

test('cleanCustomStyle: id, url, sha256 and the style must match', () => {
  const ok = { id: 'c-abcd2345', url: 'https://s/b', sha256: 'A'.repeat(64) };
  assert.deepEqual(cleanCustomStyle(ok, 'c-abcd2345'), { ...ok, sha256: 'a'.repeat(64) });
  assert.equal(cleanCustomStyle(null, 'x'), null);
  for (const [c, st] of [[{ ...ok, id: 'comic-pop' }, 'comic-pop'], [ok, 'c-zzzz2345'], [{ ...ok, sha256: 'x' }, ok.id], [{ ...ok, url: 'ftp://x' }, ok.id], [{ ...ok, id: 'c-ABCD2345' }, 'c-ABCD2345']]) {
    assert.throws(() => cleanCustomStyle(c, st), (e) => e.type === 'invalid_request');
  }
});

test('isStudioStyle accepts a custom id only with its customStyle (engine installed)', () => {
  const engineDir = tmpdir('rc-eng-');
  try {
    const P = { engineDir };
    const cs = { id: 'c-abcd2345', url: 'https://s', sha256: 'a'.repeat(64) };
    assert.equal(isStudioStyle(P, 'c-abcd2345', cs), false);   // no engine yet
    fs.mkdirSync(path.join(engineDir, 'studio', 'tools'), { recursive: true });
    fs.writeFileSync(path.join(engineDir, 'studio', 'tools', 'studio.mjs'), '');
    assert.equal(isStudioStyle(P, 'c-abcd2345', cs), true);
    assert.equal(isStudioStyle(P, 'c-abcd2345'), false);
    assert.equal(isStudioStyle(P, 'c-abcd2345', { ...cs, id: 'c-zzzz2345' }), false);
    assert.equal(isStudioStyle(P, 'comic-pop', { ...cs, id: 'comic-pop' }), false);
  } finally { fs.rmSync(engineDir, { recursive: true, force: true }); }
});

test('ensureCustomStyle: download, sha256 check, unpack into state/custom-styles/<id>/<sha>/<id>/, cached after', async () => {
  const id = 'c-abcd2345';
  const b = await makeBundle(id);
  const tarList = execFileSync('/usr/bin/tar', ['-tzf', b.file], { encoding: 'utf8' });
  assert.doesNotMatch(tarList, /stills/);   // scratch stills are not bundled
  const root = tmpdir('rc-root-');
  let hits = 0;
  const srv = await serveFiles({ '/b': b.buf });
  const orig = srv.url;
  try {
    const P = { root };
    const cs = { id, url: `${orig}/b`, sha256: sha(b.buf) };
    const got = await ensureCustomStyle(P, cs);
    hits++;
    const want = cachePaths(P, cs);
    assert.equal(got.dir, path.join(root, 'state', 'custom-styles', id, cs.sha256, id));
    assert.equal(got.extra, want.base);
    assert.equal(got.cached, false);
    assert.equal(JSON.parse(fs.readFileSync(path.join(got.dir, 'style.json'), 'utf8')).id, id);
    assert.equal((await ensureCustomStyle(P, { ...cs, url: `${orig}/missing` })).cached, true);   // no download the second time
    // a wrong checksum is refused and leaves nothing behind
    const bad = { ...cs, sha256: 'b'.repeat(64) };
    await assert.rejects(ensureCustomStyle(P, bad), /checksum/);
    assert.equal(fs.existsSync(cachePaths(P, bad).base), false);
    assert.ok(hits);
  } finally { srv.close(); fs.rmSync(root, { recursive: true, force: true }); fs.rmSync(b.root, { recursive: true, force: true }); }
});

test('unpackBundle: refuses files outside <id>/, links and a style.json for another id', async () => {
  const id = 'c-abcd2345';
  const dest = () => path.join(tmpdir('rc-unpack-'), 'x');
  // another top folder
  const other = tmpdir('rc-other-');
  fs.mkdirSync(path.join(other, id)); fs.mkdirSync(path.join(other, 'evil'));
  fs.writeFileSync(path.join(other, id, 'style.json'), JSON.stringify({ id })); fs.writeFileSync(path.join(other, 'evil', 'a'), 'x');
  const t1 = path.join(other, 't1.tgz');
  execFileSync('/usr/bin/tar', ['-czf', t1, '-C', other, id, 'evil']);
  await assert.rejects(unpackBundle(t1, dest(), id), /outside the folder/);
  // a link inside the folder
  fs.symlinkSync('/etc/hosts', path.join(other, id, 'hosts'));
  const t2 = path.join(other, 't2.tgz');
  execFileSync('/usr/bin/tar', ['-czf', t2, '-C', other, id]);
  await assert.rejects(unpackBundle(t2, dest(), id), /link/);
  // a style.json of another id
  const b = await makeBundle(id, { styleId: 'comic-pop' });
  await assert.rejects(unpackBundle(b.file, dest(), id), /no style\.json/);
  fs.rmSync(other, { recursive: true, force: true }); fs.rmSync(b.root, { recursive: true, force: true });
});

// ── Claude preset 'template' ─────────────────────────────────────────────────────────────────────────────────────

test("claude preset 'template': one style folder writable, only check/stills/styles/icons, no web, ~40 min", () => {
  const s = sanitizeSpec({ preset: 'template', prompt: 'x', styleId: 'c-abcd2345' });
  assert.equal(s.timeoutSec, 2400);
  assert.equal(sanitizeSpec({ preset: 'template', prompt: 'x', styleId: 'c-abcd2345', timeoutSec: 99999 }).timeoutSec, 2700);
  assert.throws(() => sanitizeSpec({ preset: 'template', prompt: 'x' }), /styleId/);
  assert.throws(() => sanitizeSpec({ preset: 'template', prompt: 'x', styleId: '../x' }), /styleId/);
  const a = buildArgs(s);
  const allowed = a.slice(a.indexOf('--allowedTools') + 1, a.indexOf('--disallowedTools'));
  assert.deepEqual(allowed, ['Read', 'Glob', 'Grep', 'Edit(./out/c-abcd2345/**)',
    'Bash(node studio/tools/studio.mjs check:*)', 'Bash(node studio/tools/studio.mjs stills:*)',
    'Bash(node studio/tools/studio.mjs styles:*)', 'Bash(node studio/tools/studio.mjs icons:*)']);
  assert.deepEqual(a.slice(a.indexOf('--disallowedTools')), ['--disallowedTools', 'WebSearch', 'WebFetch']);
  // with the job folder: an absolute rule, so a `cd` in Claude's shell does not move the writable folder
  const b = buildArgs(s, { jobDir: '/no/such/job dir' });
  assert.ok(b.includes('Edit(//no/such/job dir/out/c-abcd2345/**)'));
  assert.ok(!b.some((x) => /^(Write|Edit)\(\.\//.test(x)));
  assert.equal(a[a.indexOf('--setting-sources') + 1], '');
  assert.ok(!a.some((x) => /^Bash\((?!node studio\/tools\/studio\.mjs)/.test(x)));
  // the extra style folders reach studio / template runs only
  assert.deepEqual(studioEnvFor(s, { jobDir: '/w', env: { STUDIO_EXTRA_STYLES: '/x', SECRET: 'k' } }), { STUDIO_WORKSPACE: '/w', STUDIO_EXTRA_STYLES: '/x' });
  assert.deepEqual(studioEnvFor({ preset: 'ask' }, { jobDir: '/w', env: { STUDIO_EXTRA_STYLES: '/x' } }), {});
});

// ── kit_draw ─────────────────────────────────────────────────────────────────────────────────────────────────────

/** A fake engine whose `studio draw` writes a small PNG and records its arguments. */
function fakeEngine(P) {
  const studio = path.join(P.engineDir, 'studio');
  fs.mkdirSync(path.join(studio, 'tools'), { recursive: true });
  fs.mkdirSync(path.join(studio, 'node_modules', 'playwright'), { recursive: true });
  fs.writeFileSync(path.join(studio, 'node_modules', 'playwright', 'package.json'), '{}');
  fs.writeFileSync(path.join(studio, 'tools', 'draw.mjs'), '');
  fs.writeFileSync(path.join(studio, 'tools', 'studio.mjs'), `import fs from 'node:fs';
const a = process.argv.slice(2); fs.appendFileSync(${JSON.stringify(path.join(P.root, 'draw-calls.jsonl'))}, JSON.stringify({ a, extra: process.env.STUDIO_EXTRA_STYLES || null }) + '\\n');
const o = a[a.indexOf('--out') + 1]; fs.writeFileSync(o, Buffer.from('89504e470d0a1a0a', 'hex')); console.log('ok');\n`);
  fs.mkdirSync(P.nodeDir, { recursive: true });
  try { fs.symlinkSync(process.execPath, path.join(P.nodeDir, 'node')); } catch { /* there */ }
  return () => fs.readFileSync(path.join(P.root, 'draw-calls.jsonl'), 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l));
}

function fakeCtx(E, data, { replies = {} } = {}) {
  const dir = path.join(E.P.jobsDir, crypto.randomUUID());
  fs.mkdirSync(dir, { recursive: true });
  const seen = { steps: [], uploads: [], complete: null, logs: [] };
  return {
    seen, ctx: {
      id: 'j', P: E.P, t: E.t, dir, data, secrets: {}, signal: new AbortController().signal,
      progress() {}, log: (k, t) => seen.logs.push([k, t]), setStatus() {}, onSpawn() {}, sleep: async () => {}, authCheck: null,
      step: async (step, d) => { seen.steps.push([step, d]); const r = replies[step]; return typeof r === 'function' ? r(d) : r; },
      upload: async (files) => { for (const f of files) seen.uploads.push({ ...f, bytes: fs.readFileSync(f.path) }); },
      complete: async (r) => { seen.complete = r; },
      removeWorkDir: () => fs.rmSync(dir, { recursive: true, force: true }),
    },
  };
}

test('story characters: cleanKit keeps poses whose file is in the kit, kitPrompt lists them for ui.img', () => {
  const f = (name) => ({ name, kind: 'character', url: `https://s/${name}`, ext: 'png' });
  const kit = cleanKit({ host: null, files: [f('char-hanuman-standing'), f('char-hanuman-thinking'), { name: 'diya', kind: 'prop', url: 'https://s/d', ext: 'png' }],
    characters: [
      { key: 'hanuman', name: 'Hanuman', look: 'orange-red fur; golden crown; gada', poses: { standing: 'char-hanuman-standing.png', thinking: 'char-hanuman-thinking.png', pointing: 'char-hanuman-pointing.png' } },
      { key: 'shiv', name: 'Shiv', look: '', poses: { standing: 'not-in-kit.png' } },   // no file → left out
    ] });
  assert.deepEqual(kit.characters, [{ key: 'hanuman', name: 'Hanuman', look: 'orange-red fur; golden crown; gada', poses: { standing: 'char-hanuman-standing.png', thinking: 'char-hanuman-thinking.png' }, labels: { standing: 'standing', thinking: 'thinking' } }]);
  for (const x of kit.files) x.rel = `assets/kit/${x.file}`;
  const p = kitPrompt(kit, 'aurora-glass');
  assert.match(p, /Characters: Hanuman \(orange-red fur; golden crown; gada\) — images: standing: assets\/kit\/char-hanuman-standing\.png, thinking: assets\/kit\/char-hanuman-thinking\.png; show them with ui\.img in the scenes where they act\./);
  assert.match(p, /assets\/kit\/diya\.png \(prop\)/);
  assert.equal((p.match(/char-hanuman-standing\.png/g) || []).length, 1);   // not listed again under Images
  assert.equal(cleanKit({ files: [f('a')] }).characters, undefined);
  assert.throws(() => cleanKit({ files: [f('a')], characters: 'x' }), (e) => e.type === 'invalid_request');
  assert.throws(() => cleanKit({ files: [f('a')], characters: [{ poses: {} }] }), (e) => e.type === 'invalid_request');
  // kit_draw draws a character pose like a prop: one SVG, 1024x1024
  assert.deepEqual(drawArgs({ what: 'character', key: 'hanuman', pose: 'standing' }), { what: 'character', host: null });
  assert.deepEqual(drawCommand('character', { svgFile: 'k.svg', out: 'k.png' }), ['draw', 'svg', 'k.svg', '--out', 'k.png', '--size', '1024x1024']);
});

test('Brand kit v2: any pose keys with labels, brand fonts as @font-face rules', () => {
  const f = (name, kind = 'character', ext = 'png') => ({ name, kind, url: `https://s/${name}`, ext });
  const kit = cleanKit({ host: null,
    files: [f('char-karna-giving-armour'), f('char-karna-standing'), f('poppins-400-latin-ab12cd34', 'font', 'woff2'), f('bad-font', 'font', 'woff2')],
    characters: [{ key: 'karna', name: 'Karna', look: 'gold armour', poses: { 'giving-armour': 'char-karna-giving-armour.png', standing: 'char-karna-standing.png', 'Bad Key': 'char-karna-standing.png' },
      poseLabels: { 'giving-armour': 'Giving his armour' } }],
    fonts: [{ role: 'heading', family: 'Poppins', faces: [{ file: 'poppins-400-latin-ab12cd34.woff2', weight: 400, style: 'normal', unicodeRange: 'U+0000-00FF, U+0131' }, { file: 'missing.woff2', weight: 700 }] }] });
  assert.deepEqual(kit.characters[0].poses, { 'giving-armour': 'char-karna-giving-armour.png', standing: 'char-karna-standing.png' });
  assert.deepEqual(kit.characters[0].labels, { 'giving-armour': 'Giving his armour', standing: 'standing' });
  assert.deepEqual(kit.fonts, [{ role: 'heading', family: 'Poppins', faces: [{ file: 'poppins-400-latin-ab12cd34.woff2', weight: 400, style: 'normal', unicodeRange: 'U+0000-00FF, U+0131' }] }]);
  for (const x of kit.files) x.rel = `assets/kit/${x.file}`;
  const p = kitPrompt(kit, 'aurora-glass');
  assert.match(p, /images: Giving his armour: assets\/kit\/char-karna-giving-armour\.png, standing: assets\/kit\/char-karna-standing\.png/);
  assert.match(p, /@font-face \{ font-family: "Poppins"; src: url\("assets\/kit\/poppins-400-latin-ab12cd34\.woff2"\); font-weight: 400; font-style: normal; unicode-range: U\+0000-00FF, U\+0131; \}/);
  assert.doesNotMatch(p, /poppins-400-latin-ab12cd34\.woff2 \(font\)/);   // fonts are not listed as images
  assert.throws(() => cleanKit({ files: [f('x', 'font', 'png')] }), (e) => e.type === 'invalid_request');
  assert.throws(() => cleanKit({ files: [f('a')], fonts: [{ role: 'title', family: 'X', faces: [] }] }), (e) => e.type === 'invalid_request');
});

test('brand kit: required characters, props / backgrounds / logo sections, brand colours, the guide, the character check', () => {
  const f = (name, kind = 'character') => ({ name, kind, url: `https://s/${name}`, ext: 'png' });
  const kit = cleanKit({ host: null,
    files: [f('char-hanuman-standing'), f('char-hanuman-pointing'), f('char-pujari-standing'), f('diya', 'prop'), f('mandir', 'background'), f('logo', 'logo-dark')],
    characters: [{ key: 'hanuman', name: 'Hanuman Ji', poses: { standing: 'char-hanuman-standing.png', pointing: 'char-hanuman-pointing.png' } },
      { key: 'pujari', name: 'Pujari Ji', poses: { standing: 'char-pujari-standing.png' } }] });
  for (const x of kit.files) x.rel = `assets/kit/${x.file}`;
  const theme = { base: { bg: '#291A38', ink: '#f7e8d0', accent: '#efc159', accent2: '#b96b42' } };
  const p = kitPrompt(kit, 'lantern-glow', { theme });
  assert.ok(p.includes(`Read ${BRAND_GUIDE}`));
  assert.match(p, /REQUIRED: show each character below at least once, with ui\.img, in the scene where it acts/);
  assert.match(p, /- Props [^\n]*\n  assets\/kit\/diya\.png \(prop\)/);
  assert.match(p, /- Backgrounds [^\n]*\n  assets\/kit\/mandir\.png \(background\)/);
  assert.match(p, /- Logo [^\n]*\n  assets\/kit\/logo\.png \(logo-dark\)/);
  assert.match(p, /Brand colours \(the creator set this template to brand colours\): background #291a38, text #f7e8d0, accent #efc159, second accent #b96b42/);
  assert.doesNotMatch(p, OLD_VENDOR);
  // brand colours alone still make a section; a theme without a base, or a bad colour, makes none
  assert.match(kitPrompt(null, 'lantern-glow', { theme }), /Brand colours/);
  assert.equal(kitPrompt(null, 'lantern-glow', { theme: { themeId: 'x' } }), '');
  assert.equal(brandColours({ base: { bg: 'red', ink: '#000000', accent: '#ffffff' } }), null);
  assert.deepEqual(studioArgs({ style: 'aurora-glass', theme }).theme, theme);
  assert.equal(studioArgs({ style: 'aurora-glass', theme: { themeId: 'x' } }).theme, null);
  // the studio prompt sends Claude to the guide only with a kit
  const a = studioArgs({ style: 'lantern-glow' });
  assert.ok(studioPrompt(a, { voiced: false, kit: p }).includes(`5. ${BRAND_GUIDE}`));
  assert.ok(!studioPrompt(a, { voiced: false }).includes(BRAND_GUIDE));
  // the check after Claude: a character counts when any of its pose files is named in the scenes
  const code = "ui.img('assets/kit/char-hanuman-pointing.png', {w: 520})";
  assert.deepEqual(missingCharacters(kit, [code]).map((c) => c.name), ['Pujari Ji']);
  assert.deepEqual(missingCharacters(kit, [code, 'char-pujari-standing.png']), []);
  assert.deepEqual(missingCharacters(null, ['']), []);
  const fix = charactersFixPrompt(missingCharacters(kit, [code]));
  assert.match(fix, /Pujari Ji: assets\/kit\/char-pujari-standing\.png/);
  assert.ok(fix.includes(BRAND_GUIDE) && !/render --final/.test(fix));
  const proj = fs.mkdtempSync(path.join(os.tmpdir(), 'scn-'));
  try {
    fs.mkdirSync(path.join(proj, 'scenes'));
    fs.writeFileSync(path.join(proj, 'scenes', 'index.js'), code);
    fs.writeFileSync(path.join(proj, 'scenes', 'notes.txt'), 'char-pujari-standing.png');   // not scene code
    assert.deepEqual(missingCharacters(kit, sceneSources(proj)).map((c) => c.name), ['Pujari Ji']);
  } finally { fs.rmSync(proj, { recursive: true, force: true }); }
});

test('kit_draw: registered like other jobs, checked input, engine command lines', () => {
  assert.equal(typeof HANDLERS.kit_draw.run, 'function');
  assert.equal(typeof HANDLERS.template_create.run, 'function');
  assert.equal(JOB_SLOT.kit_draw, 'claude');
  assert.equal(JOB_SLOT.template_create, 'render');
  assert.deepEqual(drawArgs({ what: 'host', host: { skin: '#C68863' } }), { what: 'host', host: { skin: '#C68863' } });
  assert.deepEqual(drawArgs({ what: 'prop' }), { what: 'prop', host: null });
  assert.throws(() => drawArgs({ what: 'photo' }), (e) => e.type === 'invalid_request');
  assert.throws(() => drawArgs({ what: 'host', host: { skin: 'x' } }), (e) => e.type === 'invalid_request');
  assert.deepEqual(drawCommand('host', { host: { top: '#000000' }, out: 'k.png' }), ['draw', 'host', '--opts', '{"top":"#000000"}', '--out', 'k.png', '--size', '1024x1024']);
  assert.deepEqual(drawCommand('background', { svgFile: 'k.svg', out: 'k.png' }), ['draw', 'svg', 'k.svg', '--out', 'k.png', '--size', '1080x1920', '--fit', 'cover']);
  assert.equal(extractSvg('Here:\n```svg\n<svg viewBox="0 0 1 1"><rect/></svg>\n```'), '<svg viewBox="0 0 1 1"><rect/></svg>');
  assert.equal(extractSvg('no drawing'), null);
});

test('kit_draw run: host → engine draw host → upload kit_image → complete (no Claude)', async () => {
  const E = makeEnv();
  try {
    const calls = fakeEngine(E.P);
    const { ctx, seen } = fakeCtx(E, { what: 'host', host: { skin: '#C68863', hairStyle: 'bun' } });
    await kitDrawRun(ctx);
    assert.deepEqual(calls()[0].a.slice(0, 3), ['draw', 'host', '--opts']);
    assert.deepEqual(JSON.parse(calls()[0].a[3]), { skin: '#C68863', hairStyle: 'bun' });
    assert.deepEqual(seen.uploads.map((u) => [u.name, u.kind, u.contentType]), [['kit.png', 'kit_image', 'image/png']]);
    assert.equal(seen.complete.what, 'host');
    assert.equal(seen.complete.width, 1024);
    assert.match(seen.complete.sha256, /^[0-9a-f]{64}$/);
    assert.equal(seen.steps.length, 0);
    assert.equal(E.calls().filter((c) => c.kind === 'run').length, 0);
  } finally { E.cleanup(); }
});

test('kit_draw run: prop → step prepared → Claude (tool-less) → claude_result → server svg → draw svg', async () => {
  const E = makeEnv();
  try {
    const calls = fakeEngine(E.P);
    E.config({ replies: [{ text: '<svg viewBox="0 0 10 10"><circle r="4"/></svg>' }] });
    const { ctx, seen } = fakeCtx(E, { what: 'prop', name: 'coin', note: 'a rupee coin' }, {
      replies: {
        prepared: { claude: { preset: 'studio', prompt: 'Draw a coin as one SVG.' } },   // a tool preset is turned into ask
        claude_result: (d) => ({ render: { svg: d.text.replace('<circle', '<circle fill="#ffd43b"'), width: 1024, height: 1024 } }),
      },
    });
    await kitDrawRun(ctx);
    assert.deepEqual(seen.steps.map((s) => s[0]), ['prepared', 'claude_result']);
    assert.deepEqual(seen.steps[0][1], { what: 'prop' });
    const run = E.calls().find((c) => c.kind === 'run');
    assert.equal(run.args[run.args.indexOf('--tools') + 1], '');   // preset ask: no tools
    const c = calls()[0].a;
    assert.deepEqual(c.slice(0, 2), ['draw', 'svg']);
    assert.ok(c.includes('1024x1024'));
    assert.equal(seen.uploads[0].kind, 'kit_image');
    assert.equal(seen.complete.what, 'prop');
  } finally { E.cleanup(); }
});

test('kit_draw run: the server fails the drawing → the job fails with its error', async () => {
  const E = makeEnv();
  try {
    fakeEngine(E.P);
    E.config({ replies: [{ text: 'no svg here' }] });
    const { ctx } = fakeCtx(E, { what: 'background', name: 'desk' }, {
      replies: { prepared: { claude: { prompt: 'Draw.' } }, claude_result: { fail: { type: 'bad_output', message: 'No SVG.' } } },
    });
    await assert.rejects(kitDrawRun(ctx), (e) => e.type === 'bad_output' && /No SVG/.test(e.message));
  } finally { E.cleanup(); }
});

// ── template_create helpers ──────────────────────────────────────────────────────────────────────────────────────

test('template_create: input checks, prompt rules, spec limits, id fixes, check summary', () => {
  assert.throws(() => templateArgs({ templateId: 'comic-pop', input: {} }), (e) => e.type === 'invalid_request');
  assert.throws(() => templateArgs({ templateId: 'c-abcd2345' }), (e) => e.type === 'invalid_request');
  const a = templateArgs({ templateId: 'c-abcd2345', number: 1004, input: { url: 'https://s' }, name: 'My <b>look</b>' });
  assert.equal(a.id, 'c-abcd2345');
  assert.equal(a.number, 1004);
  assert.equal(a.name, 'My b look /b');
  assert.equal(templateArgs({ templateId: 'c-abcd2345', number: 7, input: {} }).number, 1000);
  const brief = templateBrief(a, { durationSec: 12, sceneCount: 5, colors: { bg: '#000000', text: '#ffffff', accent: '#ff0000' } });
  assert.match(brief, /Never copy logos, faces, real people, watermarks, artwork/);
  assert.match(brief, /out\/c-abcd2345\//);
  const foot = templateFooter(a);
  assert.match(foot, /styles fork <base id> c-abcd2345 --into out/);
  assert.match(foot, /Write only inside out\/c-abcd2345\//);
  for (const t of [brief, foot, TEMPLATE_SYSTEM, STYLE_GUIDE]) assert.doesNotMatch(t, OLD_VENDOR);
  // the server's prompt is used as the brief; the agent adds its tools and keeps at least ~40 minutes
  const sp = templateSpec(a, { preset: 'template', prompt: 'SERVER BRIEF', system: 'SYS', timeoutSec: 600, model: 'sonnet' }, {});
  assert.ok(sp.prompt.startsWith('SERVER BRIEF\n'));
  assert.ok(sp.prompt.includes('Tools on this Mac'));
  assert.equal(sp.system, 'SYS');
  assert.equal(sp.timeoutSec, 2400);
  assert.equal(sp.styleId, 'c-abcd2345');
  assert.equal(sp.preset, 'template');
  assert.equal(templateSpec(a, { prompt: 'x', timeoutSec: 600 }, {}, { repair: true }).timeoutSec, 1200);
  assert.equal(templateSpec(a, { prompt: 'x', timeoutSec: 99999 }, {}).timeoutSec, 2700);
  assert.match(templateSpec(a, null, { durationSec: 3 }).prompt, /design language of a source reel/);

  const dir = tmpdir('rc-fix-');
  try {
    fs.mkdirSync(path.join(dir, 'demo', 'scenes'), { recursive: true });
    fs.writeFileSync(path.join(dir, 'style.json'), JSON.stringify({ id: 'comic-pop', number: 29, name: 'X' }));
    fs.writeFileSync(path.join(dir, 'demo', 'reel.json'), JSON.stringify({ style: 'comic-pop' }));
    for (const f of ['style.css', 'kit.js', 'STYLE.md', 'demo/demo.json', 'demo/scenes/index.js']) fs.writeFileSync(path.join(dir, f), '');
    const st = fixIds(dir, 'c-abcd2345', 1004);
    assert.equal(st.id, 'c-abcd2345');
    assert.equal(st.number, 1004);
    assert.equal(JSON.parse(fs.readFileSync(path.join(dir, 'demo', 'reel.json'), 'utf8')).style, 'c-abcd2345');
    fs.rmSync(path.join(dir, 'demo', 'scenes', 'index.js'));
    assert.throws(() => fixIds(dir, 'c-abcd2345'), (e) => e.type === 'bad_output' && /demo\/scenes\/index\.js/.test(e.message));
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
  const out = 'Score 76/100: fix the warnings first. 1 error(s), 2 warning(s). Sampled 9 frames\n\n- ✗ 1.00 s "BIG": is cut off\n- ! 2.00 s "x": low contrast\n- ! y\n- · info';
  assert.deepEqual(parseCheck(out), { score: 76, errors: 1, warns: 2, errorLines: ['1.00 s "BIG": is cut off'], warnLines: ['2.00 s "x": low contrast', 'y'] });
  assert.equal(parseCheck('nothing'), null);
});

test('template_create: the job folder becomes the workspace (frames, styles, guide, out)', () => {
  const root = tmpdir('rc-ws-');
  try {
    const P = { engineDir: path.join(root, 'engine') };
    fs.mkdirSync(path.join(P.engineDir, 'studio', 'styles', 'comic-pop'), { recursive: true });
    fs.mkdirSync(path.join(P.engineDir, 'studio', 'guides'), { recursive: true });
    fs.writeFileSync(path.join(P.engineDir, 'studio', 'guides', 'engine.md'), '# engine');
    const dir = path.join(root, 'job');
    fs.mkdirSync(path.join(dir, 'frames'), { recursive: true });
    const w = makeWorkspace(P, dir, 'c-abcd2345');
    assert.equal(w.extra.STUDIO_EXTRA_STYLES, path.join(dir, 'out'));
    assert.equal(w.sdir, path.join(dir, 'out', 'c-abcd2345'));
    assert.ok(fs.existsSync(path.join(dir, 'styles', 'comic-pop')));
    assert.ok(fs.existsSync(path.join(dir, 'studio', 'guides', 'engine.md')));
    assert.equal(fs.readFileSync(path.join(dir, 'guide', 'engine.md'), 'utf8'), '# engine');
    assert.match(fs.readFileSync(path.join(dir, 'guide', 'STYLE-GUIDE.md'), 'utf8'), /template folder/);
    makeWorkspace(P, dir, 'c-abcd2345');   // twice is fine (a repeated lease)
  } finally { fs.rmSync(root, { recursive: true, force: true }); }
});

test('sameAsBase: an unchanged fork is caught, a changed one is not', async () => {
  const { sameAsBase } = await import('../lib/jobs/template_create.mjs');
  const os = await import('node:os'); const fs = await import('node:fs'); const path = await import('node:path');
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'same-'));
  const mk = (dir, id, extra = '') => {
    fs.mkdirSync(path.join(dir, 'demo', 'scenes'), { recursive: true });
    fs.writeFileSync(path.join(dir, 'kit.js'), `import x from '/studio/styles/${id}/a.js';`);
    fs.writeFileSync(path.join(dir, 'style.css'), `.${id} { color: red }${extra}`);
    fs.writeFileSync(path.join(dir, 'demo', 'scenes', 'index.js'), `// ${id}`);
  };
  mk(path.join(root, 'base'), 'neon-glow'); mk(path.join(root, 'new'), 'c-abcd2345');
  assert.equal(sameAsBase(path.join(root, 'new'), 'c-abcd2345', path.join(root, 'base'), 'neon-glow'), true);
  fs.appendFileSync(path.join(root, 'new', 'style.css'), ' .tube { color: blue }');
  assert.equal(sameAsBase(path.join(root, 'new'), 'c-abcd2345', path.join(root, 'base'), 'neon-glow'), false);
  assert.equal(sameAsBase(path.join(root, 'new'), 'c-abcd2345', path.join(root, 'nope'), 'nope'), false);
  fs.rmSync(root, { recursive: true, force: true });
});
