// The reel library (lib/library.mjs): names, collisions, draft suffix, off switch, failure tolerance.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { keepCopy, keepJobCopy, safeName, baseName, uniqueBase, MAX_NAME } from '../lib/library.mjs';
import { libraryDir } from '../lib/config.mjs';

const NOW = new Date(2026, 11, 18, 10, 30);   // local 2026-12-18
function tmp() { return fs.mkdtempSync(path.join(os.tmpdir(), 'rc-lib-')); }
function job(dir, kinds = ['video', 'cover', 'srt']) {
  const names = { video: 'video.mp4', preview: 'preview.mp4', cover: 'cover.jpg', srt: 'captions.srt' };
  return kinds.map((k) => { const p = path.join(dir, names[k]); fs.writeFileSync(p, `${k}-data`, { mode: 0o600 }); return { kind: k, path: p, name: names[k] }; });
}

test('safeName: removes / : and control characters, trims to 80', () => {
  assert.equal(safeName('a/b:c\u0007d\ne'), 'a-b-c d e');
  assert.equal(safeName('  ..hidden  '), 'hidden');
  assert.equal(safeName('', 'Reels'), 'Reels');
  assert.equal(safeName(null, 'X'), 'X');
  assert.equal([...safeName('x'.repeat(200))].length, MAX_NAME);
  assert.equal(safeName('ends with dot.'), 'ends with dot');
});

test('baseName: date + title, draft suffix kept inside 80 characters', () => {
  assert.equal(baseName({ title: 'SIP vs FD: kya better?', now: NOW }), '2026-12-18 SIP vs FD- kya better?');
  assert.equal(baseName({ title: 'Hook', draft: true, now: NOW }), '2026-12-18 Hook (draft)');
  assert.equal(baseName({ title: '', now: NOW }), '2026-12-18 Reel');
  const long = baseName({ title: 'y'.repeat(300), draft: true, now: NOW });
  assert.equal([...long].length, MAX_NAME);
  assert.ok(long.endsWith(' (draft)'));
});

test('keepCopy: files land in <root>/<project>/<date> <title>.{mp4,jpg,srt}, collisions get (2), (3)', async () => {
  const root = path.join(tmp(), 'lib'), src = tmp();
  const files = job(src);
  const a = await keepCopy({ projectName: 'Paisa/Wala', title: 'Hook', files, root, now: NOW });
  assert.equal(a, path.join(root, 'Paisa-Wala', '2026-12-18 Hook.mp4'));
  assert.equal(fs.readFileSync(a, 'utf8'), 'video-data');
  assert.equal(fs.readFileSync(path.join(root, 'Paisa-Wala', '2026-12-18 Hook.jpg'), 'utf8'), 'cover-data');
  assert.equal(fs.readFileSync(path.join(root, 'Paisa-Wala', '2026-12-18 Hook.srt'), 'utf8'), 'srt-data');
  assert.equal(fs.statSync(path.join(root, 'Paisa-Wala')).mode & 0o777, 0o755);
  assert.equal(fs.statSync(a).mode & 0o777, 0o644);
  const b = await keepCopy({ projectName: 'Paisa/Wala', title: 'Hook', files, root, now: NOW });
  assert.equal(path.basename(b), '2026-12-18 Hook (2).mp4');
  // a cover alone with the next name also counts as taken
  fs.writeFileSync(path.join(root, 'Paisa-Wala', '2026-12-18 Hook (3).jpg'), 'x');
  const c = await keepCopy({ projectName: 'Paisa/Wala', title: 'Hook', files: files.slice(0, 1), root, now: NOW });
  assert.equal(path.basename(c), '2026-12-18 Hook (4).mp4');
  assert.ok(!fs.existsSync(path.join(root, 'Paisa-Wala', '2026-12-18 Hook (4).jpg')));
  assert.equal(uniqueBase(path.join(root, 'Paisa-Wala'), '2026-12-18 New'), '2026-12-18 New');
});

test('keepCopy: draft suffix, missing project name, no video', async () => {
  const root = path.join(tmp(), 'lib'), src = tmp();
  const out = await keepCopy({ title: 'Try', draft: true, files: job(src, ['video']), root, now: NOW });
  assert.equal(out, path.join(root, 'Reels', '2026-12-18 Try (draft).mp4'));
  assert.equal(await keepCopy({ title: 'x', files: job(tmp(), ['cover']), root, now: NOW }), null);
});

test('keepCopy: off switch and libraryDir settings', async () => {
  const src = tmp(), state = tmp();
  assert.equal(await keepCopy({ title: 'x', files: job(src), root: null }), null);
  assert.equal(libraryDir({ RC_LIBRARY_DIR: 'off' }, state), null);
  assert.equal(libraryDir({ RC_LIBRARY_DIR: '~/Reels' }, state), path.join(os.homedir(), 'Reels'));
  assert.equal(libraryDir({}, state), path.join(os.homedir(), 'Movies', 'Create Viral Reels'));
  fs.writeFileSync(path.join(state, 'library-dir'), 'OFF\n');
  assert.equal(libraryDir({}, state), null);
  fs.writeFileSync(path.join(state, 'library-dir'), '/tmp/x y\n');
  assert.equal(libraryDir({}, state), '/tmp/x y');
  assert.equal(libraryDir({ RC_LIBRARY_DIR: '/a' }, state), '/a');   // the env var wins
  // keepJobCopy reads the setting from ctx.P.stateDir
  fs.writeFileSync(path.join(state, 'library-dir'), 'off');
  const logs = [];
  assert.equal(await keepJobCopy({ data: { title: 't', projectName: 'p' }, P: { stateDir: state }, log: (k, t) => logs.push([k, t]) }, job(src)), null);
  const lib = path.join(tmp(), 'L');
  fs.writeFileSync(path.join(state, 'library-dir'), lib);
  const out = await keepJobCopy({ data: { title: 'T', projectName: 'P', draft: true }, P: { stateDir: state }, log: (k, t) => logs.push([k, t]) }, job(src));
  assert.match(out, /\/L\/P\/\d{4}-\d\d-\d\d T \(draft\)\.mp4$/);
  assert.equal(logs.at(-1)[0], 'info');
});

test('keepCopy: never throws, logs a warning when the folder cannot be written', async () => {
  const base = tmp(), src = tmp();
  const ro = path.join(base, 'ro');
  fs.mkdirSync(ro, { mode: 0o500 });
  const logs = [];
  const out = await keepCopy({ projectName: 'P', title: 'T', files: job(src), root: path.join(ro, 'lib'), log: (k, t) => logs.push([k, t]) });
  assert.equal(out, null);
  assert.equal(logs[0][0], 'warn');
  // a file where the folder should be
  const f = path.join(base, 'file'); fs.writeFileSync(f, 'x');
  assert.equal(await keepCopy({ projectName: 'P', title: 'T', files: job(src), root: f }), null);
  // a throwing logger does not break it either
  assert.equal(await keepCopy({ title: 'T', files: job(src), root: f, log: () => { throw new Error('x'); } }), null);
  fs.chmodSync(ro, 0o700);
});

test('keepCopy: keeps the Instagram master only, never the panel preview', async () => {
  const root = path.join(tmp(), 'lib'), src = tmp();
  const files = job(src, ['preview', 'video', 'cover', 'srt']);   // the preview first: it must not win
  const a = await keepCopy({ projectName: 'P', title: 'Hook', files, root, now: NOW });
  assert.equal(fs.readFileSync(a, 'utf8'), 'video-data');
  assert.deepEqual(fs.readdirSync(path.join(root, 'P')).sort(), ['2026-12-18 Hook.jpg', '2026-12-18 Hook.mp4', '2026-12-18 Hook.srt']);
  assert.equal(await keepCopy({ projectName: 'P', title: 'Only preview', files: job(tmp(), ['preview']), root, now: NOW }), null);
});
