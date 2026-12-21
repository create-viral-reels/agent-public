// The user's own voice recording (saas reels_api/voice_recording.py): lease data.voiceRecording → the download into
// the reel's audio folder → the CVR Studio voice command (--provider file, --stt local, --allow-download only with the
// Project settings option) → the panel text when the speech model is missing.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { studioArgs, voicePlan, cleanVoiceOptions, cleanRecording, fetchRecording, offlineVoiceError, MODEL_SIZE } from '../lib/jobs/studio_render.mjs';
import { JobError } from '../lib/claude.mjs';

const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'rc-rec-'));

test('lease data → voice command: a browser recording (webm) in its own language', () => {
  const a = studioArgs({ style: 's', lang: 'en', voiceId: 'abc' });
  const rec = cleanRecording({ url: 'https://media.test/org/o/voice/f.webm?X-Amz-Signature=1', ext: 'webm', lang: 'hi' });
  assert.deepEqual(rec, { url: 'https://media.test/org/o/voice/f.webm?X-Amz-Signature=1', ext: 'webm', file: 'take.webm', lang: 'hi' });
  const off = voicePlan(a, { key: '', options: cleanVoiceOptions({}), recording: rec, audioFile: '/w/audio/take.webm' });
  assert.deepEqual(off.args, ['voice', 'reel', '--provider', 'file', '--audio', '/w/audio/take.webm', '--stt', 'local', '--lang', 'hi']);
  assert.equal(off.kind, 'file');
  assert.equal(off.offline, true);
  assert.deepEqual(off.env, {}, 'no key: nothing paid');
  const on = voicePlan(a, { key: '', options: cleanVoiceOptions({ offlineDownload: true }), recording: rec, audioFile: '/w/audio/take.webm' });
  assert.deepEqual(on.args.slice(-3), ['--lang', 'hi', '--allow-download']);
  const keyed = voicePlan(a, { key: 'k', options: cleanVoiceOptions({}), recording: rec, audioFile: '/w/audio/take.webm' });
  assert.deepEqual(keyed.args, ['voice', 'reel', '--provider', 'file', '--audio', '/w/audio/take.webm', '--lang', 'hi']);
  assert.equal(keyed.env.ELEVENLABS_API_KEY, 'k', 'ElevenLabs speech-to-text times the words');
  // no lang in the lease: the reel's language
  const plain = voicePlan(studioArgs({ style: 's', lang: 'hinglish' }), { recording: cleanRecording({ url: 'https://x/t.mp3', ext: 'mp3' }), audioFile: '/w/t.mp3' });
  assert.deepEqual(plain.args.slice(-2), ['--lang', 'hi']);
  // the recording never falls back to the AI voice, even with a voice id and a key
  assert.notEqual(keyed.kind, 'elevenlabs');
});

test('cleanRecording refuses a bad language, type or URL', () => {
  assert.throws(() => cleanRecording({ url: 'https://x/t.webm', ext: 'webm', lang: 'fr' }), /lang/);
  assert.throws(() => cleanRecording({ url: 'file:///etc/passwd', ext: 'wav' }), /url/);
  assert.throws(() => cleanRecording({ url: 'https://x/t.ogg', ext: 'ogg' }), /ext/);
  assert.throws(() => cleanRecording([]), /object/);
  for (const ext of ['mp3', 'm4a', 'wav', 'webm']) assert.equal(cleanRecording({ url: 'https://x/t', ext }).file, `take.${ext}`);
});

test('fetchRecording downloads into audio/take.<ext>; a gone file says "upload it again"', async (t) => {
  const body = Buffer.from('RIFF....WAVEfmt fake audio');
  const srv = http.createServer((req, res) => {
    if (req.url.startsWith('/ok')) { res.writeHead(200, { 'Content-Type': 'audio/wav' }); res.end(body); }
    else { res.writeHead(403); res.end('expired'); }
  });
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  t.after(() => srv.close());
  const base = `http://127.0.0.1:${srv.address().port}`;
  const dir = path.join(tmp(), 'audio');
  const f = await fetchRecording(cleanRecording({ url: `${base}/ok`, ext: 'wav' }), dir);
  assert.equal(f, path.join(dir, 'take.wav'));
  assert.deepEqual(fs.readFileSync(f), body);
  await assert.rejects(fetchRecording(cleanRecording({ url: `${base}/gone`, ext: 'wav' }), dir),   // an expired signed URL
    (e) => e.type === 'not_found' && /Upload it again/.test(e.message) && e.retryable === false);
  await assert.rejects(fetchRecording(cleanRecording({ url: `${base}/x`, ext: 'wav' }), dir, { fetchFile: async () => { throw new JobError('internal', 'socket hang up'); } }),
    (e) => e.type === 'internal' && /Could not download your voice recording: socket hang up/.test(e.message) && e.retryable === true);
});

test('speech model missing and the download off: the job error has the size and the setting name', () => {
  const e = offlineVoiceError(new Error('voice failed: offline word timing needs the speech model (about 470 MB, downloaded once to /m). Nothing was downloaded. To allow it: run the voice step again with --allow-download'));
  assert.ok(e instanceof JobError);
  assert.equal(e.retryable, false);
  assert.ok(e.message.includes(MODEL_SIZE));
  assert.ok(e.message.includes('"Allow offline speech model download (about 470 MB)" in Project settings'));
});
