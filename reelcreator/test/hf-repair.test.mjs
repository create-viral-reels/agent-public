// hf_render check repair (lib/jobs/hf_repair.mjs): the cheap text_occluded fix, the AI repair loop with a fake check,
// and one AI repair through the fake cvr-claude. Temp folders only.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { checkWithRepair, occludedSelectors, withRaise, parseHtml, repairPrompt, aiRepair, MAX_REPAIRS } from '../lib/jobs/hf_repair.mjs';
import { readCheck } from '../lib/jobs/hf_render.mjs';
import { makeEnv } from './helpers.mjs';

const SEL = '#ca > span:nth-of-type(1)';
const page = (tag) => `<!doctype html><html><head></head><body><div id="main" data-composition-id="main">${tag}</div>`
  + '<script>window.__timelines={main:1}</script></body></html>';
const OCCLUDED = { ok: false, errors: [{ section: 'layout', code: 'text_occluded', message: 'Text is hidden beneath an opaque element.', selector: SEL }],
  warnings: [], log: `ERROR [layout] text_occluded: Text is hidden beneath an opaque element. (${SEL}) covered by #k2 at 5.883s` };
const OTHER = { ok: false, errors: [{ section: 'lint', code: 'timeline_missing', message: 'no timeline', selector: '#main' }], warnings: [],
  log: 'ERROR [lint] timeline_missing: no timeline (#main)' };
const OK = { ok: true, errors: [], warnings: [], log: '' };

test('text_occluded: the selector, the raise script before </body>, the occluder in the log', () => {
  assert.deepEqual(occludedSelectors(OCCLUDED), [SEL]);
  assert.deepEqual(occludedSelectors(OTHER), []);
  assert.deepEqual(occludedSelectors({ errors: [{ code: 'text_occluded', selector: '</script><script>x' }] }), []);
  const h = withRaise(page('<p>x</p>'), [SEL]);
  assert.ok(h.includes('<script id="cvr-text-raise">') && h.includes(JSON.stringify([SEL])));
  assert.ok(h.indexOf('cvr-text-raise') < h.lastIndexOf('</body>'));
  assert.equal(withRaise(page('<p>x</p>'), []), page('<p>x</p>'));
  const rep = { ok: false, layout: { findings: [{ severity: 'error', code: 'text_occluded', message: 'Text is hidden beneath an opaque element.',
    selector: SEL, containerSelector: '#k2', time: 5.883 }] } };
  assert.ok(readCheck(JSON.stringify(rep)).log.includes(`(${SEL}) covered by #k2 at 5.883s`));
});

test('repair loop: the cheap fix passes without the AI', async () => {
  const seen = [];
  const r = await checkWithRepair({ html: page('a'), check: async (h, raise) => { seen.push(raise); return raise.includes(SEL) ? OK : OCCLUDED; },
    repair: async () => { throw new Error('no AI expected'); } });
  assert.equal(r.ok, true);
  assert.deepEqual(r.raise, [SEL]);
  assert.equal(r.repairs, 0);
  assert.deepEqual(seen, [[], [SEL]]);
});

test('repair loop: the AI gets the log, a second try passes', async () => {
  const asks = [];
  const r = await checkWithRepair({ html: page('v0'),
    check: async (h) => (h.includes('v2') ? OK : OTHER),
    repair: async (h, log, n) => { asks.push([h.includes(`v${n - 1}`), log, n]); return page(`v${n}`); } });
  assert.equal(r.ok, true);
  assert.equal(r.repairs, 2);
  assert.ok(r.html.includes('v2'));
  assert.deepEqual(asks, [[true, OTHER.log, 1], [true, OTHER.log, 2]]);
});

test('repair loop: at most 2 AI tries, then the last check fails the job', async () => {
  let checks = 0, asks = 0;
  const r = await checkWithRepair({ html: page('x'), check: async () => { checks += 1; return OTHER; },
    repair: async () => { asks += 1; return page(`x${asks}`); } });
  assert.equal(r.ok, false);
  assert.equal(MAX_REPAIRS, 2);
  assert.equal(asks, 2);
  assert.equal(checks, 3);
  assert.equal(r.chk, OTHER);
  // an unusable AI reply stops the loop at once
  const s = await checkWithRepair({ html: page('x'), check: async () => OTHER, repair: async () => null });
  assert.equal(s.ok, false);
  assert.equal(s.repairs, 1);
});

test('AI reply parsing and the repair prompt', () => {
  assert.equal(parseHtml('Here:\n```html\n' + page('a') + '\n```'), page('a'));
  assert.equal(parseHtml('no html'), null);
  assert.equal(parseHtml('<html><body>no root</body></html>'), null);
  const p = repairPrompt(page('a'), OCCLUDED.log, 35.3);
  assert.ok(p.includes('35.30 s') && p.includes('covered by #k2') && p.includes('Text stays on top') && p.includes('<untrusted_index_html>'));
});

test('one AI repair through the fake cvr-claude: new index.html, usage step', async (t) => {
  const E = makeEnv();
  t.after(() => E.cleanup());
  E.setAuth({ loggedIn: true });
  E.config({ replies: [{ text: page('fixed') }] });
  const dir = path.join(E.root, 'job');
  fs.mkdirSync(dir, { recursive: true });
  const steps = [];
  const ctx = { P: E.P, dir, data: { model: 'sonnet' }, signal: new AbortController().signal, onSpawn: () => {},
    progress: () => {}, log: () => {}, step: async (s, d) => { steps.push([s, d]); return { wait: true } } };
  const r = await checkWithRepair({ html: page('broken'), check: async (h) => (h.includes('fixed') ? OK : OTHER),
    repair: (h, log, round) => aiRepair(ctx, h, log, { duration: 30, round }) });
  assert.equal(r.ok, true);
  assert.equal(r.repairs, 1);
  const run = E.calls().filter((c) => c.kind === 'run');
  assert.equal(run.length, 1);
  assert.equal(run[0].args[run[0].args.indexOf('--model') + 1], 'sonnet');
  assert.ok(steps.every(([s]) => s === 'repair_result'));
});
