// The quality check (lib/jobs/quality.mjs): the repair limit, the best version, the guard on the voice, an honest result,
// and the finished file. The engine and Claude are functions here.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { MAX_ITEMS, better, cleanItems, forClaude, gateMode, guardList, qualityResult, readCheck, repairLoop, repairPrompt, restoreGuarded, roundsOf, saveVersion, sha256File, verifyFile } from '../lib/jobs/quality.mjs';
import { makeEnv } from './helpers.mjs';

const E1 = { kind: 'empty', level: 'error', t: 1, end: 2, text: 'an empty area' }, W1 = { kind: 'overlap', level: 'warn', t: 0.5, end: null, text: 'two texts' };
const OK = { score: 97, items: [W1] }, BAD = { score: 82, items: [E1, W1, W1] };

/** A project folder and fake ops. checks: one for each run (null = the check crashed). */
function setup(t, { checks, repairs = [], claude = () => true, face = false, ...o } = {}) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'rc-q-')), proj = path.join(root, 'p');
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const put = (f, v) => { fs.mkdirSync(path.dirname(path.join(proj, f)), { recursive: true }); fs.writeFileSync(path.join(proj, f), v); };
  const read = (f) => fs.readFileSync(path.join(proj, f), 'utf8');
  put('scenes/index.js', 'v0'); put('reel.json', '{}'); put('audio/vo.mp3', 'voice'); put('build/words.json', '[]');
  const log = [], seen = { check: 0, repair: 0, claude: [], build: 0 };
  const ops = {
    log: (k, x) => log.push(`${k}: ${x}`), progress: () => {}, ...o,
    studio: async (args) => {
      if (args[0] === 'check' || args[1] === 'check') {
        const c = checks[Math.min(seen.check++, checks.length - 1)];
        assert.equal(fs.existsSync(path.join(proj, 'build/check.json')), false, 'an old result is never there when a check starts');
        if (!c) return { code: 1 };
        const errors = c.items.filter((x) => x.level === 'error').length, passed = c.score >= 85 && !errors;
        put('build/check.json', JSON.stringify({ v: 1, score: c.score, errors, warnings: c.items.length - errors, passed, items: c.items }));
        return { code: passed ? 0 : face ? 4 : 0 };
      }
      if (args[1] === 'repair') { const r = repairs[seen.repair++] || { fixed: [] }; if (r.do) r.do(put); put('build/face-repair.json', JSON.stringify({ fixed: r.fixed, layoutChanged: !!r.layoutChanged })); return { code: r.code || 0 }; }
      if (args[1] === 'build') { seen.build++; return { code: 0 }; }
      throw new Error(`unexpected ${args}`);
    },
    claude: async (list, round, x) => { seen.claude.push({ list, round, ...x }); return claude(put, round); },
  };
  return { proj, put, read, log, seen, run: (x = {}) => repairLoop(ops, proj, { face, tmp: path.join(root, 'v'), ...x }) };
}

test('a reel that passes: one check, no repair and no Claude round', async (t) => {
  const q = setup(t, { checks: [OK] }), r = await q.run();
  assert.equal(q.seen.check, 1); assert.equal(q.seen.claude.length, 0);
  const x = qualityResult(r, []);
  assert.deepEqual([x.passed, x.score, x.first, x.rounds], [true, 97, 97, 0]);
});

test('three weak checks give 2 Claude rounds and a stop, not more', async (t) => {
  const q = setup(t, { checks: [BAD, BAD, BAD, BAD, BAD] }), r = await q.run();
  assert.equal(q.seen.claude.length, 2); assert.equal(q.seen.check, 3);
  const x = qualityResult(r, []);
  assert.deepEqual([x.passed, x.score, x.rounds], [false, 82, 2]);
  assert.ok(x.items.some((i) => i.kind === 'empty' && i.level === 'error'));
});

test('a face reel: automatic repairs one time in each round, before Claude', async (t) => {
  const fix = { fixed: [{ kind: 'over-face', level: 'error', t: 3, text: 'x', repair: 'the caption is at y 1300' }], layoutChanged: true };
  const q = setup(t, { face: true, checks: [BAD, BAD, OK], repairs: [fix] }), r = await q.run();
  assert.equal(q.seen.repair, 1); assert.equal(q.seen.claude.length, 1); assert.equal(q.seen.claude[0].layoutChanged, true);
  const x = qualityResult(r, []);
  assert.equal(x.passed, true); assert.equal(x.first, 82);
  assert.ok(x.items.some((i) => i.level === 'fixed' && i.kind === 'over-face')); assert.ok(x.items.some((i) => i.level === 'fixed' && i.kind === 'empty'));
  const y = setup(t, { face: true, checks: [BAD] }); await y.run();
  assert.equal(y.seen.claude.length, 2); assert.equal(y.seen.repair, 3);
});

test('the best version stays: fewest errors, then the best score', async (t) => {
  assert.equal(better({ errors: 0, score: 70 }, { errors: 1, score: 88 }), true);
  assert.equal(better({ errors: 1, score: 80 }, { errors: 1, score: 80 }), false);
  const worse = { score: 60, items: [E1, E1, E1] };
  const q = setup(t, { checks: [BAD, worse, worse], claude: (put, n) => { put('scenes/index.js', `v${n}`); return true; } }), r = await q.run();
  assert.equal(q.read('scenes/index.js'), 'v0'); assert.equal(r.check.score, 82);
});

test('the best version has its own project.css: Claude can edit that file, so it goes back too', async (t) => {
  const worse = { score: 60, items: [E1, E1, E1] };
  const q = setup(t, { checks: [BAD, worse, worse], claude: (put) => { put('project.css', '.a{color:red}'); return true; } });
  q.put('project.css', '.a{color:blue}'); await q.run();
  assert.equal(q.read('project.css'), '.a{color:blue}');
  const y = setup(t, { checks: [BAD, worse, worse], claude: (put) => { put('project.css', '.a{color:red}'); return true; } }); await y.run();   // no file before
  assert.equal(fs.existsSync(path.join(y.proj, 'project.css')), false);
});

test('Claude cannot change the voice or the words: the agent puts them back', async (t) => {
  const q = setup(t, { checks: [BAD, OK], claude: (put) => { put('audio/vo.mp3', 'other'); put('build/words.json', '[1]'); put('scenes/index.js', 'new'); return true; } });
  await q.run();
  assert.equal(q.read('audio/vo.mp3'), 'voice'); assert.equal(q.read('build/words.json'), '[]'); assert.equal(q.read('scenes/index.js'), 'new');
  assert.ok(q.log.some((l) => /put the file\(s\) back/.test(l)));
});

test('guardList follows build/face-lock.json, and restoreGuarded names the changed files', (t) => {
  const q = setup(t, { checks: [OK] });
  q.put('layout.json', '{"a":1}'); q.put('cut.mp4', 'cut'); q.put('build/face-lock.json', JSON.stringify({ 'layout.json': 'x', 'cut.mp4': 'x', '../../etc/passwd': 'x' }));
  const list = guardList(q.proj), keep = saveVersion(q.proj, path.join(q.proj, '..', 'keep'));
  assert.deepEqual(Object.keys(list).sort(), ['audio/vo.mp3', 'build/face-lock.json', 'build/words.json', 'cut.mp4', 'layout.json']);
  q.put('layout.json', '{}'); fs.rmSync(path.join(q.proj, 'cut.mp4'));
  assert.deepEqual(restoreGuarded(q.proj, keep, list).sort(), ['cut.mp4', 'layout.json']);
  assert.equal(q.read('layout.json'), '{"a":1}');
});

test('keepVoice: an automatic repair that changes the voice is not used', async (t) => {
  const q = setup(t, { face: true, keepVoice: true, checks: [BAD, BAD, BAD], repairs: [{ fixed: [{ kind: 'cut-meaning', level: 'error' }], do: (put) => put('audio/vo.mp3', 'new cut') }], claude: () => false });
  await q.run();
  assert.equal(q.read('audio/vo.mp3'), 'voice'); assert.ok(q.log.some((l) => /changed the voice/.test(l)));
});

test('a check that did not run is never a pass', async (t) => {
  const q = setup(t, { checks: [null, null] });
  q.put('build/check.json', JSON.stringify({ score: 100, errors: 0, passed: true, items: [] }));   // an old file
  const r = await q.run(), x = qualityResult(r, []);
  assert.equal(q.seen.check, 2, 'one more try'); assert.equal(q.seen.claude.length, 0);
  assert.deepEqual([x.passed, x.score, x.first], [false, 0, null]); assert.equal(x.items[0].kind, 'no-check');
  const y = setup(t, { checks: [OK] }), z = qualityResult(await y.run(), null);   // the finished file was not examined
  assert.equal(z.passed, false);
  // the engine says "passed", but its list has an error
  y.put('build/check.json', JSON.stringify({ score: 95, errors: 0, passed: true, items: [E1] }));
  assert.equal(readCheck(y.proj).passed, false);
});

test('a check that crashes after a Claude round: the last checked version stays', async (t) => {
  const q = setup(t, { checks: [BAD, null, null], claude: (put) => { put('scenes/index.js', 'broken'); return true; } }), r = await q.run();
  assert.equal(q.read('scenes/index.js'), 'v0'); assert.equal(r.check.score, 82); assert.equal(qualityResult(r, []).passed, false);
});

test('"Correct it" (force): the saved warnings of a reel that passes get one round', async (t) => {
  const q = setup(t, { checks: [OK, { score: 100, items: [] }] }), r = await q.run({ force: true });
  assert.equal(q.seen.claude.length, 1); assert.equal(r.check.score, 100);
  const y = setup(t, { checks: [{ score: 100, items: [] }] }); await y.run({ force: true });
  assert.equal(y.seen.claude.length, 0);
});

test('Claude gets only what it can repair, and an edit only its own scenes', async (t) => {
  const words = { kind: 'words', level: 'error', text: '5 words' };
  const q = setup(t, { checks: [{ score: 88, items: [words] }] }); await q.run();
  assert.equal(q.seen.claude.length, 0);
  assert.deepEqual(forClaude([E1, W1, words, { ...E1, level: 'fixed' }], (x) => x.t >= 1), [E1]);
  const p = repairPrompt([E1], { face: true, layoutChanged: true });
  assert.match(p, /face check videos\/reel/); assert.match(p, /layout\.json: read it again/); assert.match(p, /1\.00-2\.00 s/);
  assert.match(repairPrompt([E1], { only: '2 (hook)' }), /only these scenes: 2 \(hook\)/);
});

test('gate, rounds and the item limits', () => {
  assert.deepEqual(['enforce', 'block', 'off', 'warn', undefined, 'x'].map(gateMode), ['enforce', 'enforce', 'off', 'warn', 'warn', 'warn']);
  assert.deepEqual([undefined, 0, 1, 2, 9, '2'].map(roundsOf), [2, 0, 1, 2, 2, 2]);
  const many = cleanItems([...Array(40).fill({ kind: 'overlap', level: 'warn', text: 'a'.repeat(500) }), E1, { kind: 'BAD kind', level: 'warn' }, { kind: 'x', level: 'info' }]);
  assert.equal(many.length, MAX_ITEMS); assert.equal(many[0].kind, 'empty'); assert.equal(many[1].text.length, 200);
});

test('verifyFile: length, sound, loudness, peaks and silence of the finished file', async (t) => {
  const E = makeEnv({ claude: false, engine: false }); t.after(() => E.cleanup());
  const f = path.join(E.root, 'x.mp4'), kinds = async (v, want = { dur: 3, fps: 30 }) => { fs.writeFileSync(f, JSON.stringify(v)); return (await verifyFile(E.P, f, want)).map((x) => `${x.level} ${x.kind}`); };
  assert.deepEqual(await kinds({ frames: 90 }), []);
  assert.deepEqual(await kinds({ frames: 120 }), ['error length']);
  assert.deepEqual(await kinds({ frames: 90, silent: true }), ['error sound-missing']);
  assert.deepEqual(await kinds({ frames: 90, lufs: -20, tp: 0.4 }), ['warn loudness', 'warn peaks']);
  assert.deepEqual(await kinds({ frames: 90, gap: true }), ['warn dead-air']);
  assert.deepEqual(await kinds({ frames: 90, lufs: '-inf' }), ['error sound-missing']);
  assert.equal(sha256File(path.join(E.root, 'nothing')), null);
});
