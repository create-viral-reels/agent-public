// render_import (contract §3.1, §7): upload ROOT/state/jobs/<id>/{video.mp4,cover.jpg,captions.srt} from the
// legacy render server, or fail not_found.
import fs from 'node:fs';
import path from 'node:path';
import { JobError } from '../claude.mjs';
import { OUTPUTS } from './render.mjs';

const ID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

export async function run(ctx) {
  if (!ID_RE.test(ctx.id)) throw new JobError('invalid_request', 'bad job id');
  const src = path.join(ctx.P.legacyJobsDir, ctx.id);
  const files = [];
  for (const [kind, name, contentType] of OUTPUTS) {
    const p = path.join(src, name);
    try {
      const st = fs.lstatSync(p);
      if (st.isFile()) files.push({ name, kind, path: p, contentType });
    } catch { /* missing */ }
  }
  if (!files.some((f) => f.name === 'video.mp4')) throw new JobError('not_found', 'The old render files are not on this Mac.');
  ctx.setStatus('uploading');
  ctx.progress('uploading', 'Uploading the reel', 50);
  await ctx.upload(files);
  await ctx.complete({ durationSec: null, sizeBytes: fs.statSync(path.join(src, 'video.mp4')).size });
}

export const resume = run;
