// lib/encode.mjs: the ffmpeg arguments of the Instagram master and the panel preview, and the fallbacks.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { masterArgs, previewArgs, fpsOf, makeReelFiles } from '../lib/encode.mjs';
import { makeEnv } from './helpers.mjs';

const val = (a, k) => a[a.indexOf(k) + 1];

test('fpsOf: ffprobe rates', () => {
  assert.equal(fpsOf('30/1'), 30);
  assert.equal(Math.round(fpsOf('30000/1001') * 100), 2997);
  assert.equal(fpsOf('0/0'), null);
  assert.equal(fpsOf(''), null);
  assert.equal(fpsOf(60), 60);
});

test('masterArgs: H.264 High 4.1, 9M VBR (12M/16M), yuv420p BT.709, AAC 48 kHz stereo 128k, faststart, no upscale', () => {
  const a = masterArgs('in.mp4', 'out.mp4', { fps: '30/1' });
  assert.deepEqual(a.slice(0, 7), ['-nostdin', '-hide_banner', '-y', '-v', 'error', '-i', 'in.mp4']);
  assert.equal(a.at(-1), 'out.mp4');
  for (const [k, v] of [['-c:v', 'libx264'], ['-profile:v', 'high'], ['-level:v', '4.1'], ['-b:v', '9M'], ['-maxrate', '12M'],
    ['-bufsize', '16M'], ['-g', '60'], ['-color_primaries', 'bt709'], ['-color_trc', 'bt709'], ['-colorspace', 'bt709'],
    ['-color_range', 'tv'], ['-c:a', 'aac'], ['-b:a', '128k'], ['-ar', '48000'], ['-ac', '2'], ['-movflags', '+faststart']]) {
    assert.equal(val(a, k), v, k);
  }
  assert.ok(!a.includes('-crf'));
  const vf = val(a, '-vf');
  assert.match(vf, /^scale=w='min\(1080,iw\)':h=-2:/, 'never wider than the source');
  assert.match(vf, /out_range=tv:out_color_matrix=bt709/);
  assert.match(vf, /format=yuv420p/);
  assert.ok(!vf.includes('fps='), 'a 30 fps render keeps its frames');
  assert.deepEqual(a.filter((x) => x.startsWith('0:')), ['0:v:0', '0:a:0?'], 'a silent render still encodes');
});

test('masterArgs: a 60 fps render becomes 30 fps, a 25 fps render stays 25 fps (never more frames)', () => {
  const a60 = masterArgs('i', 'o', { fps: '60/1' });
  assert.match(val(a60, '-vf'), /^fps=30,scale=/);
  assert.equal(val(a60, '-g'), '60');
  const a25 = masterArgs('i', 'o', { fps: '25/1' });
  assert.ok(!val(a25, '-vf').includes('fps='));
  assert.equal(val(a25, '-g'), '50');
});

test('previewArgs: 720 px max, H.264 Main CRF 26 capped at 2M, AAC 96k, faststart', () => {
  const a = previewArgs('in.mp4', 'p.mp4', { fps: 30 });
  for (const [k, v] of [['-profile:v', 'main'], ['-crf', '26'], ['-maxrate', '2M'], ['-bufsize', '4M'], ['-b:a', '96k'],
    ['-movflags', '+faststart'], ['-colorspace', 'bt709']]) assert.equal(val(a, k), v, k);
  assert.ok(!a.includes('-b:v') && !a.includes('-level:v'));
  assert.match(val(a, '-vf'), /^scale=w='min\(720,iw\)':h=-2:/);
  assert.equal(a.at(-1), 'p.mp4');
});

test('makeReelFiles: both files from the render; a failed encode falls back to the render and drops the preview', async (t) => {
  const E = makeEnv();
  t.after(() => E.cleanup());
  const dir = path.join(E.root, 'job');
  fs.mkdirSync(dir, { recursive: true });
  const src = path.join(dir, 'render.mp4');
  fs.writeFileSync(src, Buffer.alloc(1000, 1));
  const logs = [];
  const ctx = { P: E.P, dir, id: 'j', log: (k, x) => logs.push(`${k}|${x}`) };
  const r = await makeReelFiles(ctx, src, dir);
  assert.deepEqual(r, { video: 'video.mp4', preview: 'preview.mp4', videoBytes: 500, previewBytes: 100 });
  assert.ok(!fs.readdirSync(dir).some((f) => f.includes('.part.')));
  E.config({ encodeFail: true });
  const f = await makeReelFiles(ctx, src, dir);
  assert.deepEqual(f, { video: 'video.mp4', preview: null, videoBytes: 1000, previewBytes: null });
  assert.ok(!fs.existsSync(path.join(dir, 'preview.mp4')));
  assert.ok(logs.some((l) => l.startsWith('warn|ffmpeg could not make the Instagram file')));
  // no ffmpeg at all (no path, or a missing file): the same fallback, never a crash of the job
  for (const ffmpeg of [undefined, path.join(E.root, 'no-such-ffmpeg')]) {
    const g = await makeReelFiles({ ...ctx, P: { ...E.P, ffmpeg } }, src, dir);
    assert.deepEqual(g, { video: 'video.mp4', preview: null, videoBytes: 1000, previewBytes: null });
  }
});
