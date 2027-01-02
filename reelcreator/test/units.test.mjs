// Unit tests: masking, Claude preset argv, error classification, trace, render args/progress, login URL parsing.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { mask, maskDeep, remember, forget, _resetForTests } from '../lib/mask.mjs';
import { buildArgs, sanitizeSpec, classify, Trace, DENY_RULES, ASK_SYSTEM } from '../lib/claude.mjs';
import { overall, makeArgs, sanitizeTitle, themeArgs, previewArgs, cleanBrand, checkSummary } from '../lib/jobs/render.mjs';
import { extractUrl, loginCommand } from '../lib/login.mjs';
import { capsHash } from '../lib/caps.mjs';
import { makeEnv } from './helpers.mjs';
import { lenTimeoutMs, lenTimeoutSec, lenForTimeout, MAX_LEN_SEC } from '../lib/jobs/common.mjs';

test('mask: bridge shapes, sk-ant, Bearer, rc_at_ and exact values', () => {
  _resetForTests();
  const s = mask('xi-api-key: abcdefghij1234567890 sk_1234567890abcdef sk-ant-api03-XyZ_1-2 Bearer rc_at_AAAABBBB '
    + '0123456789abcdef0123456789ABCDEF token rc_at_zzzzzzzzzz');
  assert.ok(!/abcdefghij1234567890|sk_1234567890abcdef|sk-ant-api03|rc_at_A|rc_at_z|0123456789abcdef0123456789ABCDEF/.test(s), s);
  assert.match(s, /xi-api-key: \*\*\*/);
  remember('my-eleven-key-value');
  remember('CODE#123');
  assert.equal(mask('a my-eleven-key-value b CODE#123'), 'a *** b ***');
  assert.deepEqual(maskDeep({ x: ['CODE#123'], y: 1 }), { x: ['***'], y: 1 });
  forget('my-eleven-key-value'); forget('CODE#123');
  assert.equal(mask('my-eleven-key-value'), 'my-eleven-key-value');
  assert.equal(mask('x', ['secret-extra']), 'x');
  assert.equal(mask('a secret-extra'), 'a secret-extra');
  assert.equal(mask('a secret-extra', ['secret-extra']), 'a ***');
});

test('presets produce the exact argv (contract §7.1)', () => {
  const base = ['--here', '-p', '--model', 'sonnet', '--no-session-persistence', '--strict-mcp-config'];
  assert.deepEqual(buildArgs(sanitizeSpec({ preset: 'ask', model: 'sonnet', prompt: 'hi', system: 'SYS' })),
    [...base, '--output-format', 'stream-json', '--verbose', '--tools', '', '--setting-sources', '', '--system-prompt', 'SYS',
      '--disallowedTools', 'WebSearch', 'WebFetch']);
  assert.deepEqual(buildArgs(sanitizeSpec({ preset: 'repair', model: 'sonnet', prompt: 'hi', system: 'R' })),
    [...base, '--output-format', 'stream-json', '--verbose', '--tools', '', '--setting-sources', '', '--append-system-prompt', 'R',
      '--disallowedTools', 'WebSearch', 'WebFetch']);
  assert.deepEqual(buildArgs(sanitizeSpec({ preset: 'research', model: 'sonnet', prompt: 'hi', system: 'RS' })),
    [...base, '--output-format', 'stream-json', '--verbose', '--include-partial-messages', '--setting-sources', '',
      '--append-system-prompt', 'RS', '--tools', 'WebSearch,WebFetch', '--allowedTools', 'WebSearch', 'WebFetch',
      '--disallowedTools', 'WebFetch(domain:instagram.com)', 'WebFetch(domain:instagr.am)', 'WebFetch(domain:cdninstagram.com)',
      'WebFetch(domain:ig.me)', 'WebFetch(domain:*.instagram.com)', 'WebFetch(domain:*.instagr.am)',
      'WebFetch(domain:*.cdninstagram.com)', 'WebFetch(domain:*.ig.me)']);
  assert.equal(DENY_RULES.length, 8);
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rc-preset-'));
  const insp = sanitizeSpec({ preset: 'inspire', model: 'sonnet', prompt: 'p', system: 'IS', frames: true });
  assert.deepEqual(buildArgs(insp, { jobDir: dir }),
    [...base, '--output-format', 'stream-json', '--verbose', '--setting-sources', 'user', '--append-system-prompt', 'IS', '--tools', 'Skill', '--allowedTools', 'Skill'],
    'frames:true but no frames dir -> Skill only');
  fs.mkdirSync(path.join(dir, 'frames'));
  assert.deepEqual(buildArgs(insp, { jobDir: dir }),
    [...base, '--output-format', 'stream-json', '--verbose', '--setting-sources', 'user', '--append-system-prompt', 'IS',
      '--tools', 'Read,Skill', '--allowedTools', 'Read', 'Skill', '--add-dir', path.join(dir, 'frames')]);
  assert.deepEqual(buildArgs({ ...insp, frames: false }, { jobDir: dir }).slice(-4), ['--tools', 'Skill', '--allowedTools', 'Skill']);
  fs.rmSync(dir, { recursive: true });
});

test('spec sanitising drops unknown fields and caps values', () => {
  const s = sanitizeSpec({ preset: 'ask', prompt: 'x', model: '', timeoutSec: 9999, flags: ['--dangerously-skip-permissions'], cwd: '/' });
  assert.deepEqual(Object.keys(s).sort(), ['frames', 'model', 'preset', 'prompt', 'system', 'timeoutSec']);
  assert.equal(s.model, 'opus');
  assert.equal(s.timeoutSec, 600);
  assert.equal(s.system, ASK_SYSTEM);
  assert.throws(() => sanitizeSpec({ preset: 'shell', prompt: 'x' }), /preset/);
  assert.throws(() => sanitizeSpec({ preset: 'ask', prompt: 'x', model: 'gpt' }), /model/);
  assert.throws(() => sanitizeSpec({ preset: 'ask', prompt: 'x'.repeat(200_001) }), /longer/);
});

test('error classification ports bridge.run_claude', () => {
  assert.equal(classify('Invalid API key · Please run /login'), 'auth');
  assert.equal(classify('OAuth token has expired'), 'auth');
  assert.equal(classify('Claude AI usage limit reached'), 'rate_limit');
  assert.equal(classify('HTTP 429 Too Many Requests'), 'rate_limit');
  assert.equal(classify('something broke'), 'internal');
});

test('Trace follows the bridge _Trace', () => {
  const t = new Trace();
  assert.deepEqual(t.stage(), ['searching', 'Searching the web', 10]);
  t.feed({ type: 'assistant', message: { content: [{ type: 'tool_use', id: 's1', name: 'WebSearch', input: {} }] } });
  assert.deepEqual(t.stage(), ['searching', 'Searching the web', 16]);
  t.feed({ type: 'assistant', message: { content: [{ type: 'tool_use', id: 'f1', name: 'WebFetch', input: { url: 'https://a.example/' } }] } });
  t.feed({ type: 'user', message: { content: [{ type: 'tool_result', tool_use_id: 'f1' }] } });
  assert.deepEqual(t.stage(), ['reading', 'Reading sources', 48]);
  t.feed({ type: 'stream_event', event: { type: 'content_block_delta', delta: { type: 'text_delta', text: 'y'.repeat(301) } } });
  assert.deepEqual(t.stage(), ['planning', 'Planning your project', 85]);
  assert.deepEqual(t.toJSON(), { searches: 1, fetches: [{ url: 'https://a.example/', ok: true }] });
});

test('render: overall() matches serve.mjs, args are validated', () => {
  assert.equal(overall('new', 100), 5);
  assert.equal(overall('voice', 50), 10);
  assert.equal(overall('render', 100), 92);
  assert.equal(overall('export', 100), 99);
  assert.equal(overall('mix', 10), null);
  const a = makeArgs({ style: 'headline-slam', lang: 'hinglish', lenSec: 15, draft: true, title: '--evil <b>Title</b>', voiceId: 'abc123', music: 'hype' },
    { scriptFile: '/j/script.txt', projDir: '/j/proj', workers: 2 });
  assert.deepEqual(a, ['make', '--style', 'headline-slam', '--script', '/j/script.txt', '--lang', 'hi', '--len', '15', '--out', '/j/proj',
    '--name', 'reel', '--title', 'evil bTitle/b', '--voice-id', 'abc123', '--music', 'hype', '--draft', '--workers', '2']);
  assert.throws(() => makeArgs({ style: '../x' }, {}), /style/);
  assert.throws(() => makeArgs({ style: 'a', lenSec: 5 }, {}), /lenSec/);
  assert.throws(() => makeArgs({ style: 'a', lenSec: 181 }, {}), /lenSec/);
  const long = makeArgs({ style: 'a', lenSec: 180 }, { scriptFile: 's', projDir: 'p' });   // 3 min, the longest reel
  assert.equal(long[long.indexOf('--len') + 1], '180');
  assert.throws(() => makeArgs({ style: 'a', voiceId: 'a b' }, {}), /voiceId/);
  assert.equal(sanitizeTitle('‮abc'), 'abc');
});

test('render theme -> engine flags (project styles)', () => {
  const o = { scriptFile: '/j/s.txt', projDir: '/j/p' };
  assert.deepEqual(makeArgs({ style: 'a', theme: { themeId: 'dark' } }, o).slice(-2), ['--theme', 'dark']);
  const b = makeArgs({ style: 'a', theme: { base: { bg: '#0B0B0F', ink: '#ffffff', accent: '#ff3d6e', accent2: '#22d3ee' } } }, o);
  assert.deepEqual(b.slice(-2), ['--base', '{"bg":"#0b0b0f","ink":"#ffffff","accent":"#ff3d6e","accent2":"#22d3ee"}']);
  assert.ok(!makeArgs({ style: 'a' }, o).includes('--theme') && !makeArgs({ style: 'a' }, o).includes('--base'));
  assert.deepEqual(themeArgs(null), []);
  assert.throws(() => themeArgs({ themeId: '--evil' }), /theme/);
  assert.throws(() => themeArgs({ base: { bg: 'red', ink: '#fff', accent: '#000' } }), /colour/);
  assert.throws(() => themeArgs({ base: { bg: '#000000', ink: '#ffffff' } }), /accent/);
  assert.throws(() => themeArgs({ base: { bg: '#000000', ink: '#ffffff', accent: '#ff0000', muted: '#777777' } }), /colour/);
  assert.deepEqual(previewArgs({ style: 'a', theme: { themeId: 'light' } }, '/j/cover.jpg'), ['theme', 'a', '--theme', 'light', '--preview', '/j/cover.jpg', '--json']);
});

test('login: URL extraction from the real CLI output (OSC 8 link + colour codes)', () => {
  const raw = 'Opening browser to sign in…\r\nIf the browser didn\'t open, visit:\r\n'
    + '\x1b]8;;https://claude.ai/oauth/authorize?z-abc\x07\x1b[94mhttps://claude.ai/oauth/authorize?z-abc\x1b[39m\x1b]8;;\x07\r\nPaste code here if prompted >';
  assert.equal(extractUrl(raw), 'https://claude.ai/oauth/authorize?z-abc');
  // a URL wrapped by the terminal is joined
  assert.equal(extractUrl('visit:\r\nhttps://claude.ai/oauth/auth\r\norize?x=1\r\n\r\nPaste code'), 'https://claude.ai/oauth/authorize?x=1');
  assert.equal(extractUrl('no link'), null);
});

test('login: never a browser on the Mac (wrapper passthrough or direct with shims)', () => {
  const e1 = makeEnv({ browserPassthrough: true });
  const c1 = loginCommand(e1.P);
  assert.equal(c1.mode, 'wrapper');
  assert.equal(c1.env.BROWSER, 'true');
  const e2 = makeEnv({ browserPassthrough: false });
  const c2 = loginCommand(e2.P);
  assert.equal(c2.mode, 'direct');
  assert.equal(c2.cmd, e2.P.claudeBin);
  assert.equal(c2.env.BROWSER, 'true');
  assert.equal(c2.env.CLAUDE_CONFIG_DIR, e2.P.claudeHome, 'isolated config dir, never ~/.claude');
  assert.ok(c2.env.PATH.startsWith(e2.P.shimDir + ':'));
  assert.equal(fs.readFileSync(path.join(e2.P.shimDir, 'open'), 'utf8'), '#!/bin/sh\nexit 0\n');
  e1.cleanup(); e2.cleanup();
});

test('caps hash ignores checkedAt and small disk changes', () => {
  const a = { engine: { version: '1' }, diskFreeGb: 50.2, claude: { loggedIn: true, email: 'e', subscriptionType: 'max', checkedAt: '1' }, jobs: [] };
  const b = { ...a, diskFreeGb: 50.7, claude: { ...a.claude, checkedAt: '2' }, jobs: [{ id: 'x' }] };
  assert.equal(capsHash(a), capsHash(b));
  assert.notEqual(capsHash(a), capsHash({ ...a, claude: { ...a.claude, loggedIn: false } }));
});

test('render: lease brand -> --brand file (handle/cta re-checked), check summary for complete', () => {
  const o = { scriptFile: '/j/s.txt', projDir: '/j/p', brandFile: '/j/brand.json' };
  assert.deepEqual(makeArgs({ style: 'a', brand: { handle: '@paisa.wala' } }, o).slice(-2), ['--brand', '/j/brand.json']);
  assert.ok(!makeArgs({ style: 'a' }, o).includes('--brand'));
  assert.ok(!makeArgs({ style: 'a', brand: { handle: '' } }, o).includes('--brand'));
  assert.deepEqual(cleanBrand({ handle: ' @abc_1 ', cta: ' Follow  karo ' }), { handle: 'abc_1', cta: 'Follow karo' });
  assert.equal(cleanBrand({ cta: 'Follow @abc_1 or write to me@abc.in' }).cta, 'Follow abc_1 or write to me@abc.in');
  assert.equal(cleanBrand(null), null);
  for (const b of [{ handle: 'a b' }, { cta: '<b>' }, { cta: 'x'.repeat(81) }, { website: 'https://x' }, ['a']])
    assert.throws(() => cleanBrand(b), /brand/, JSON.stringify(b));
  assert.deepEqual(checkSummary({ ok: false, score: 88.6, errors: ['e1', 5], warns: Array.from({ length: 12 }, (_, i) => `w${i}`) }),
    { ok: false, score: 89, errors: ['e1'], warns: Array.from({ length: 10 }, (_, i) => `w${i}`) });
  assert.equal(checkSummary(undefined), null);
  assert.equal(checkSummary({ score: 'x' }), null);
});

test('lenTimeoutMs: up to 60 s the base timeout, a 3 min reel gets 3x', () => {
  assert.equal(MAX_LEN_SEC, 180);
  assert.equal(lenTimeoutMs(30 * 60_000, 15), 30 * 60_000);
  assert.equal(lenTimeoutMs(30 * 60_000, 60), 30 * 60_000);
  assert.equal(lenTimeoutMs(30 * 60_000, 90), 45 * 60_000);
  assert.equal(lenTimeoutMs(30 * 60_000, 180), 90 * 60_000);
  assert.equal(lenTimeoutMs(10 * 60_000, undefined), 10 * 60_000);
});

test('timeouts for Auto and every length: 0, "auto", missing, 15, 60, 180', () => {
  const base = 30 * 60_000;
  for (const lenSec of [0, 'auto', undefined, null, '', 'x', -1, NaN]) {
    assert.equal(lenForTimeout(lenSec), 30, `lenSec ${String(lenSec)}`);
    assert.equal(lenTimeoutMs(base, lenSec), base);
    assert.equal(lenTimeoutMs(10 * 60_000, lenSec), 10 * 60_000);
    assert.equal(lenTimeoutSec(1800, lenSec), 1800);
  }
  assert.equal(lenTimeoutMs(base, 15), base);
  assert.equal(lenTimeoutMs(base, 60), base);
  assert.equal(lenTimeoutMs(base, 180), 3 * base);
  assert.equal(lenTimeoutMs(base, '90'), 1.5 * base);   // a numeric string counts
  assert.equal(lenTimeoutMs(base, 100000), 3 * base);   // never more than the longest reel
  assert.equal(lenTimeoutSec(1800, 15), 1800);
  assert.equal(lenTimeoutSec(1800, 60), 1800);
  assert.equal(lenTimeoutSec(1800, 180), 5400);
  assert.equal(lenTimeoutSec(1800, 180, 3600), 3600);
  assert.ok(lenTimeoutSec(1800, 0) >= 1800 && lenTimeoutSec(1800, 'auto') >= 1800);
});
