// The words of a voice note on this Mac (lib/jobs/note_text.mjs): the wiring, a fake whisper-cli that writes the
// words, a local server for the audio, a quiet note, a bad link, a missing program, a cancel and the files of the note.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import { makeEnv } from './helpers.mjs';
import * as NT from '../lib/jobs/note_text.mjs';
import { HANDLERS } from '../lib/jobs/index.mjs';
import { JOB_SLOT } from '../lib/config.mjs';
import { noteTextInfo } from '../lib/caps.mjs';

const REAL_FF = path.join(os.homedir(), 'Library', 'Application Support', 'CreateViralReels', 'runtime', 'ffmpeg', 'ffmpeg');
const HAVE_FF = fs.existsSync(REAL_FF);
const MODEL_FILE = 'ggml-large-v3-turbo-q5_0.bin';

function wav(sec = 1.2, rate = 16000, quiet = false) {   // a 16-bit mono sine tone (or silence)
  const n = Math.round(sec * rate), b = Buffer.alloc(44 + n * 2);
  b.write('RIFF', 0); b.writeUInt32LE(36 + n * 2, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20);
  b.writeUInt16LE(1, 22); b.writeUInt32LE(rate, 24); b.writeUInt32LE(rate * 2, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34);
  b.write('data', 36); b.writeUInt32LE(n * 2, 40);
  for (let i = 0; i < n; i++) b.writeInt16LE(quiet ? 0 : Math.round(8000 * Math.sin(i / rate * 2 * Math.PI * 440)), 44 + i * 2);
  return b;
}

/** The local server of the audio (127.0.0.1 only). */
function audioServer(bytes, ext = 'wav') {
  const server = http.createServer((req, res) => {
    res.writeHead(200, { 'content-type': 'audio/wav', 'content-length': bytes.length });
    res.end(bytes);
  });
  return new Promise((r) => server.listen(0, '127.0.0.1', () => r({ server, url: `http://127.0.0.1:${server.address().port}/note.${ext}` })));
}

/** A fake whisper-cli: it writes the words of the program (out.json) and remembers its arguments. */
function fakeWhisper(E, { byLang, code = 0 }) {
  const script = path.join(E.root, 'fake-whisper.mjs'), calls = path.join(E.root, 'whisper-calls.jsonl');
  fs.writeFileSync(script, `import fs from 'node:fs';
const a = process.argv.slice(2);
const of = a[a.indexOf('-of') + 1], lang = a[a.indexOf('-l') + 1];
fs.appendFileSync(${JSON.stringify(calls)}, JSON.stringify(a) + '\\n');
if (${code} !== 0) { process.stderr.write('the fake program failed\\n'); process.exit(${code}); }
const pick = ${JSON.stringify(byLang)}[lang];
if (!pick) { process.stderr.write('no words for ' + lang + '\\n'); process.exit(1); }
fs.writeFileSync(of + '.json', JSON.stringify({ result: { language: pick.language }, transcription: [{ text: pick.text }] }));
`);
  fs.mkdirSync(path.dirname(E.P.whisperBin), { recursive: true });
  fs.writeFileSync(E.P.whisperBin, `#!/bin/sh\nexec '${process.execPath}' '${script}' "$@"\n`, { mode: 0o755 });
  return { calls: () => { try { return fs.readFileSync(calls, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l)); } catch { return []; } } };
}

/** The speech model of this Mac is here: no download in a test. */
function withModel(E) {
  fs.mkdirSync(E.P.modelsDir, { recursive: true });
  const body = Buffer.alloc(64, 7);
  fs.writeFileSync(path.join(E.P.modelsDir, MODEL_FILE), body);
  return { turbo: { file: MODEL_FILE, size: body.length, sha256: 'a'.repeat(64), url: 'http://127.0.0.1:9/model' } };
}

function fakeCtx(E, data, extra = {}) {
  const dir = fs.mkdtempSync(path.join(E.root, 'job-'));
  const c = { progress: [], logs: [], result: null, removed: false };
  const ctx = {
    id: 'j1', type: 'note_text', data, dir, P: E.P, t: { ...E.t, speechModels: withModel(E) },
    signal: new AbortController().signal, sleep: async () => {},
    progress: (stage, text, pct) => c.progress.push({ stage, text, pct }),
    log: (kind, text) => c.logs.push({ kind, text }),
    setStatus: () => {}, upload: async () => {},
    complete: async (r) => { c.result = r; },
    removeWorkDir: () => { c.removed = true; },
    ...extra,
  };
  return { ctx, c };
}

/** The files of the note are gone (the audio, the wav, the words). */
const noFiles = (dir) => assert.deepEqual(fs.readdirSync(dir).filter((f) => /^note\./.test(f) || /^out\./.test(f)), []);

// ── the wiring and the capability ────────────────────────────────────────────────────────────────────────────
test('note text: the wiring (the slot login, the handler and its resume)', () => {
  assert.equal(JOB_SLOT.note_text, 'login');
  assert.equal(typeof HANDLERS.note_text.run, 'function');
  assert.equal(typeof HANDLERS.note_text.resume, 'function');
  assert.equal(HANDLERS.note_text.resume, HANDLERS.note_text.run);
});

test('note text: the capability is on with ffmpeg and the program, off without them', () => {
  const E = makeEnv({ ffmpeg: 'fake' });
  try {
    assert.deepEqual(noteTextInfo(E.P), { installed: false, v: 1, model: 'whisper large-v3-turbo-q5_0' });
    fs.mkdirSync(path.dirname(E.P.whisperBin), { recursive: true });
    fs.writeFileSync(E.P.whisperBin, '#!/bin/sh\nexit 0\n', { mode: 0o755 });
    assert.deepEqual(noteTextInfo(E.P), { installed: true, v: 1, model: 'whisper large-v3-turbo-q5_0' });
  } finally { E.cleanup(); }
});

// ── the text of the program ─────────────────────────────────────────────────────────────────────────────────
test('note text: the text is cleaned (the marks, the spaces, the loops, the length)', () => {
  assert.equal(NT.cleanText('  नमस्ते   दुनिया  '), 'नमस्ते दुनिया');
  assert.equal(NT.cleanText('[music] नमस्ते (music)'), 'नमस्ते');
  assert.equal(NT.cleanText('नमस्ते [BLANK_AUDIO] दुनिया'), 'नमस्ते दुनिया');
  assert.equal(NT.cleanText('[BLANK_AUDIO]'), '');
  assert.equal(NT.cleanText('♪♪♪'), '');
  assert.equal(NT.cleanText('नमस्ते\u0000 दुनिया'), 'नमस्ते दुनिया');
  assert.equal(NT.cleanText('मैं मैं मैं मैं मैं'), 'मैं');            // a whisper loop
  assert.equal(NT.cleanText('ठीक है ठीक है ठीक है ठीक है'), 'ठीक है');
  assert.equal(NT.cleanText('one two three four five six seven eight'), 'one two three four five six seven eight');
  assert.equal(NT.cleanText('a'.repeat(2500)).length, NT.MAX_TEXT);
});

// ── a note with words ─────────────────────────────────────────────────────────────────────────────────────
test('note text: a Hindi note becomes its text, the files are gone and the text stays out of the logs', { skip: !HAVE_FF && 'no ffmpeg on this Mac' }, async () => {
  const E = makeEnv({ ffmpeg: 'real' }), api = await audioServer(wav(1.2));
  const wh = fakeWhisper(E, { byLang: { auto: { language: 'hi', text: ' नमस्ते दुनिया' } } });
  try {
    const { ctx, c } = fakeCtx(E, { audio: { url: api.url, ext: 'wav' }, maxSeconds: 60, langs: ['hi', 'gu', 'en'] });
    await NT.run(ctx);
    assert.equal(c.result.text, 'नमस्ते दुनिया');
    assert.equal(c.result.language, 'hi');
    assert.ok(c.result.seconds > 1 && c.result.seconds < 2, `the length: ${c.result.seconds}`);
    assert.equal(c.result.model, 'turbo');
    assert.ok(c.removed, 'the work folder is removed');
    noFiles(ctx.dir);
    const said = JSON.stringify(c.logs) + JSON.stringify(c.progress);
    assert.ok(!said.includes('नमस्ते'), 'the text is not in the logs');
    assert.ok(!said.includes(api.url), 'the link is not in the logs');
    assert.ok(c.logs.some((l) => /Voice note: 1\.\d s, language hi, \d+ characters/.test(l.text)), `the log: ${JSON.stringify(c.logs)}`);
    assert.equal(wh.calls().length, 1);
    assert.equal(wh.calls()[0][wh.calls()[0].indexOf('-l') + 1], 'auto');
  } finally { api.server.close(); E.cleanup(); }
});

test('note text: the Gujarati letters stay in the text', { skip: !HAVE_FF && 'no ffmpeg on this Mac' }, async () => {
  const E = makeEnv({ ffmpeg: 'real' }), api = await audioServer(wav(1.0));
  fakeWhisper(E, { byLang: { auto: { language: 'gu', text: ' નમસ્તે દુનિયા' } } });
  try {
    const { ctx, c } = fakeCtx(E, { audio: { url: api.url, ext: 'wav' }, maxSeconds: 60, langs: ['hi', 'gu', 'en'] });
    await NT.run(ctx);
    assert.equal(c.result.text, 'નમસ્તે દુનિયા');
    assert.equal(c.result.language, 'gu');
    noFiles(ctx.dir);
  } finally { api.server.close(); E.cleanup(); }
});

test('note text: a language that is not in the list is written again in Hindi', { skip: !HAVE_FF && 'no ffmpeg on this Mac' }, async () => {
  const E = makeEnv({ ffmpeg: 'real' }), api = await audioServer(wav(1.4));
  const wh = fakeWhisper(E, { byLang: {
    auto: { language: 'ur', text: ' یہ ایک آزمائش ہے' },
    hi: { language: 'hi', text: ' यह एक परीक्षण है' },
  } });
  try {
    const { ctx, c } = fakeCtx(E, { audio: { url: api.url, ext: 'wav' }, maxSeconds: 60, langs: ['hi', 'gu', 'en'] });
    await NT.run(ctx);
    assert.equal(c.result.text, 'यह एक परीक्षण है');
    assert.equal(c.result.language, 'hi');
    const langs = wh.calls().map((a) => a[a.indexOf('-l') + 1]);
    assert.deepEqual(langs, ['auto', 'hi']);
    noFiles(ctx.dir);
  } finally { api.server.close(); E.cleanup(); }
});

// ── a note without words ───────────────────────────────────────────────────────────────────────────────────
test('note text: a quiet note is empty words, and no program runs', { skip: !HAVE_FF && 'no ffmpeg on this Mac' }, async () => {
  const E = makeEnv({ ffmpeg: 'real' }), api = await audioServer(wav(1.2, 16000, true));
  const wh = fakeWhisper(E, { byLang: { auto: { language: 'hi', text: ' कुछ नहीं' } } });
  try {
    const { ctx, c } = fakeCtx(E, { audio: { url: api.url, ext: 'wav' }, maxSeconds: 60, langs: ['hi', 'gu', 'en'] });
    await NT.run(ctx);
    assert.equal(c.result.text, '');
    assert.equal(c.result.language, '');
    assert.ok(c.result.seconds > 1);
    assert.equal(c.result.model, 'turbo');
    assert.equal(wh.calls().length, 0, 'the program does not run for a quiet note');
    noFiles(ctx.dir);
  } finally { api.server.close(); E.cleanup(); }
});

test('note text: a note shorter than 0.4 s has no words', { skip: !HAVE_FF && 'no ffmpeg on this Mac' }, async () => {
  const E = makeEnv({ ffmpeg: 'real' }), api = await audioServer(wav(0.2));
  const wh = fakeWhisper(E, { byLang: { auto: { language: 'hi', text: ' छोटा' } } });
  try {
    const { ctx, c } = fakeCtx(E, { audio: { url: api.url, ext: 'wav' }, maxSeconds: 60, langs: ['hi'] });
    await NT.run(ctx);
    assert.equal(c.result.text, '');
    assert.equal(wh.calls().length, 0);
    noFiles(ctx.dir);
  } finally { api.server.close(); E.cleanup(); }
});

// ── the bad requests and the missing program ──────────────────────────────────────────────────────────────
test('note text: a bad link or a bad kind of file is refused, and nothing is written', async () => {
  const E = makeEnv({ ffmpeg: 'fake' });
  try {
    for (const data of [
      { audio: { url: 'ftp://127.0.0.1/note.mp3', ext: 'mp3' } },
      { audio: { ext: 'mp3' } },
      { audio: { url: 'http://127.0.0.1/note.txt', ext: 'txt' } },
      { audio: { url: 'http://127.0.0.1/note.mp3', ext: 'exe' } },
    ]) {
      const { ctx, c } = fakeCtx(E, data);
      await assert.rejects(NT.run(ctx), (e) => e.type === 'invalid_request' && e.retryable === false, JSON.stringify(data));
      assert.equal(c.result, null);
      noFiles(ctx.dir);
    }
  } finally { E.cleanup(); }
});

test('note text: without the speech program the job says so and does not try again', async () => {
  const E = makeEnv({ ffmpeg: 'fake' }), api = await audioServer(wav(1.0));
  try {
    const { ctx, c } = fakeCtx(E, { audio: { url: api.url, ext: 'wav' }, maxSeconds: 60, langs: ['hi'] });
    await assert.rejects(NT.run(ctx), (e) => e.type === 'unavailable' && e.retryable === false && /speech program/.test(e.message));
    assert.equal(c.result, null);
    assert.ok(!c.removed, 'the work folder stays for the next try');
    noFiles(ctx.dir);
  } finally { api.server.close(); E.cleanup(); }
});

test('note text: a program that fails does not leave the files of the note behind', { skip: !HAVE_FF && 'no ffmpeg on this Mac' }, async () => {
  const E = makeEnv({ ffmpeg: 'real' }), api = await audioServer(wav(1.0));
  fakeWhisper(E, { byLang: { auto: { language: 'hi', text: ' कुछ' } }, code: 1 });
  try {
    const { ctx, c } = fakeCtx(E, { audio: { url: api.url, ext: 'wav' }, maxSeconds: 60, langs: ['hi'] });
    await assert.rejects(NT.run(ctx), (e) => e.type === 'internal');
    assert.equal(c.result, null);
    noFiles(ctx.dir);
  } finally { api.server.close(); E.cleanup(); }
});

// ── the cancel ─────────────────────────────────────────────────────────────────────────────────────────────
test('note text: a cancel stops the job and the files of the note are gone', { skip: !HAVE_FF && 'no ffmpeg on this Mac' }, async () => {
  const E = makeEnv({ ffmpeg: 'real' }), api = await audioServer(wav(1.2));
  const ctrl = new AbortController();
  const engine = { name: 'fake', model: 'fake', transcribe: async () => { ctrl.abort(); return { text: 'कुछ', language: 'hi', p: 1 }; } };
  try {
    const { ctx, c } = fakeCtx(E, { audio: { url: api.url, ext: 'wav' }, maxSeconds: 60, langs: ['hi'] },
      { signal: ctrl.signal, noteEngine: engine });
    await assert.rejects(NT.run(ctx), (e) => e.type === 'canceled' && e.message === 'Canceled.');
    assert.equal(c.result, null);
    noFiles(ctx.dir);
  } finally { api.server.close(); E.cleanup(); }
});
