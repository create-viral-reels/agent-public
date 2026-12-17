// HyperFrames renderer helpers (lib/jobs/hf_render.mjs) and the Enhance motion bursts (lib/jobs/inspire.mjs).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cleanName, decodeFiles, externalRefs, prepareIndex, readCheck } from '../lib/jobs/hf_render.mjs';
import { burstTimes } from '../lib/jobs/inspire.mjs';

const ROOT = '<div id="main" data-composition-id="main" data-start="0" data-duration="9" data-width="1080" data-height="1920">';

test('file names: relative, allowed types only', () => {
  assert.equal(cleanName('motion/ring/index.html'), 'motion/ring/index.html');
  for (const bad of ['../x.html', '/etc/passwd', 'a/./b.html', 'x.exe', 'x.sh']) assert.throws(() => cleanName(bad));
  const f = decodeFiles({ 'index.html': '<p>', 'a.png': { b64: 'AAEC' } }, '');
  assert.deepEqual(f.map(([n, b]) => [n, b.length]), [['index.html', 3], ['a.png', 3]]);
  assert.throws(() => decodeFiles({ 'index.html': 3 }));
});

test('offline guard finds remote references', () => {
  const refs = externalRefs('<img src="https://x.test/a.png"><style>@import url(//fonts.test/c.css)</style><script>fetch("/a")</script>');
  assert.deepEqual(refs.sort(), ['//fonts.test/c.css', 'fetch(', 'https://x.test/a.png'].sort());
  assert.deepEqual(externalRefs('<script src="assets/gsap.min.js"></script><img src="assets/a.png">'), []);
});

test('index.html gets local GSAP, fonts and the voice-over', () => {
  const html = `<!doctype html><html><head><script src="https://cdn.jsdelivr.net/npm/gsap@3/dist/gsap.min.js"></script></head><body>${ROOT}</div></body></html>`;
  const h = prepareIndex(html, { fontCss: '@font-face{}', audioName: 'voiceover.m4a', audioDur: 9.5 });
  assert.ok(!h.includes('cdn.jsdelivr') && h.includes('<script src="assets/gsap.min.js"></script>') && h.includes('<style id="cvr-fonts">'));
  assert.ok(h.includes('<audio id="cvr-voiceover" src="assets/voiceover.m4a" data-start="0" data-duration="9.500" data-track-index="20"'));
  const again = prepareIndex(h, { fontCss: '', audioName: 'voiceover.m4a', audioDur: 9.5 });
  assert.equal(again.match(/cvr-voiceover/g).length, 1);
});

test('check report → errors, warnings and a compact log without job paths', () => {
  const out = 'noise\n' + JSON.stringify({ ok: false, lint: { findings: [
    { severity: 'error', code: 'timeline_missing', message: 'no timeline in /job/proj/index.html', selector: '#main', fix: 'register it' },
    { severity: 'warning', code: 'slow', message: 'slow', time: 2 }] } });
  const r = readCheck(out, '/job/proj');
  assert.equal(r.ok, false);
  assert.equal(r.errors.length, 1);
  assert.equal(r.warnings.length, 1);
  assert.ok(r.log.startsWith('ERROR [lint] timeline_missing: no timeline in index.html (#main) Fix: register it'));
  assert.ok(!r.log.includes('/job/proj'));
  assert.equal(readCheck('garbage').ok, false);
  assert.equal(readCheck(JSON.stringify({ ok: true, lint: { findings: [] } })).ok, true);
});

test('motion bursts: the hook, spread cuts, filled when there are few', () => {
  assert.deepEqual(burstTimes([1.2, 2.5, 3, 7, 9, 11, 14, 20], 25), [0, 1.2, 3, 9, 11, 20]);
  assert.deepEqual(burstTimes([], 30), [0, 5, 10, 15, 20, 25]);
  assert.deepEqual(burstTimes([], 0), [0]);
});
