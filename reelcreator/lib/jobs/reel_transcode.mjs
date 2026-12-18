// reel_transcode (SaaS jobs/handlers/reel_transcode.py, migration 0015): "Make small copy" of an old reel.
// A reel made before the two-file change has only its original video.mp4. This job downloads it (data.input: a
// presigned GET), encodes it ONCE with lib/encode.mjs (the same settings as a new reel) into video.mp4 (the Instagram
// master) and preview.mp4 (the small panel copy), uploads them (kinds video, preview) and completes with {sizes}. The
// server moves them to the source reel and keeps the original as original.mp4.
// A master that is not smaller than the original is not uploaded: the server then keeps the original as the video.
// No Claude, no engine: the light slot (JOB_SLOT login), ffmpeg only.
import fs from 'node:fs';
import path from 'node:path';
import { JobError } from '../claude.mjs';
import { makeReelFiles } from '../encode.mjs';
import { download } from './inspire.mjs';

const ID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const log = (ctx, kind, text) => { if (typeof ctx.log === 'function') ctx.log(kind, text); };
const mb = (n) => `${(n / 1048576).toFixed(1)} MB`;

export async function run(ctx) {
  const d = ctx.data || {};
  if (!ID_RE.test(String(d.sourceJobId || ''))) throw new JobError('invalid_request', 'The reel of this small copy is missing.');
  const { dir, signal } = ctx;
  ctx.progress('download', 'Downloading the reel', 5);
  const src = await download({ ...(d.input || {}), name: 'input.mp4' }, dir, { signal });
  const srcBytes = fs.statSync(src).size;
  if (!srcBytes) throw new JobError('not_found', 'The reel video is empty.');
  log(ctx, 'info', `Downloaded the reel: ${mb(srcBytes)}`);
  ctx.progress('encode', 'Making the small copy', 30);
  const out = await makeReelFiles({ ...ctx, progress: (s, t) => ctx.progress('encode', t, 60) }, src, dir);
  if (!out.preview) throw new JobError('internal', 'ffmpeg could not make the small copy.', { retryable: true });
  const files = [{ name: 'preview.mp4', kind: 'preview', path: path.join(dir, 'preview.mp4'), contentType: 'video/mp4' }];
  const newMaster = out.videoBytes < srcBytes;   // a fallback copy (failed encode) or a bigger file: keep the original
  if (newMaster) files.unshift({ name: 'video.mp4', kind: 'video', path: path.join(dir, 'video.mp4'), contentType: 'video/mp4' });
  else log(ctx, 'info', `The Instagram file (${mb(out.videoBytes)}) is not smaller than the original: the original stays.`);
  fs.rmSync(src, { force: true });
  ctx.setStatus('uploading');
  ctx.progress('uploading', 'Uploading the small copy', 90);
  await ctx.upload(files);
  const sizes = { preview: out.previewBytes, ...(newMaster ? { video: out.videoBytes } : {}), original: srcBytes };
  log(ctx, 'result', `Small copy ${mb(out.previewBytes)}${newMaster ? `, Instagram file ${mb(out.videoBytes)}` : ''} (original ${mb(srcBytes)})`);
  await ctx.complete({ sizes });
  ctx.removeWorkDir();
}

// After a restart in `uploading`, the lease data is still here: do it again (the presigned link lives 3 h).
export const resume = run;
