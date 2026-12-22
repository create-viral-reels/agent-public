// "Change style" and "Correct it" (docs/FACE-VIDEO-CONTRACT.md in the SaaS repo): a new version of a finished CVR Studio
// reel from its saved project. Both keep the voice file, the words and their times. No speech request is possible: the
// lease has no voice and no key, and the voice step does not run.
//   data.restyle {sourceJobId, fromStyle, project}          a new project in another template, with the old voice
//   data.correct {sourceJobId, fromStyle, project, items}   the old project, and a new repair of the saved problems
// studio_render.mjs runs them. The sha256 of audio/vo.mp3 before and after must be equal, or the job fails.
import fs from 'node:fs';
import path from 'node:path';
import { JobError } from '../claude.mjs';
import { MAX_PROJECT_BYTES, fetchCapped, unpackProject } from './reel_edit.mjs';
import { cleanFile } from './face_common.mjs';
import { cleanItems, cloneFile, cloneTree, sha256File } from './quality.mjs';

export const VOICE_TEXT = 'The voice of this reel changed during the work, so the new version was stopped. Try again.';

/** Lease data.restyle | data.correct → {kind, project, items}, or null. */
export function cleanVersion(d) {
  const kind = ['restyle', 'correct'].find((k) => d && d[k] && typeof d[k] === 'object' && !Array.isArray(d[k]));
  if (!kind) return null;
  const project = cleanFile(d[kind].project, 'the saved project');
  if (project.size > MAX_PROJECT_BYTES) throw new JobError('invalid_request', 'The saved project of this reel is too large.', { retryable: false });
  return { kind, project, items: kind === 'correct' ? cleanItems(d[kind].items) : [] };
}

/** Get the saved project and open it in `to`. Returns the sha256 of its voice file (null: a reel without a voice). */
export async function openProject(ctx, version, to) {
  const tgz = path.join(ctx.dir, 'project.in.tgz');
  await fetchCapped(version.project.url, tgz, { cap: MAX_PROJECT_BYTES, size: version.project.size, sha256: version.project.sha256, label: 'saved project of the reel', signal: ctx.signal, retryMs: ctx.t.serverRetryMs });
  try { unpackProject(tgz, to); } finally { fs.rmSync(tgz, { force: true }); }
  return sha256File(path.join(to, 'audio', 'vo.mp3'));
}

// The files of the voice: the sound, the words and their times.
const VOICE_FILES = ['script.txt', 'build/words.json', 'build/word_index.txt', 'build/alignment.json', 'build/voice.json'];
/** The voice of the old project into the new project. Returns true when the reel has a voice. */
export function keepVoice(old, proj) {
  cloneTree(path.join(old, 'audio'), path.join(proj, 'audio'));
  for (const f of VOICE_FILES) if (fs.existsSync(path.join(old, f))) cloneFile(path.join(old, f), path.join(proj, f));
  const read = (d) => JSON.parse(fs.readFileSync(path.join(d, 'reel.json'), 'utf8')), was = read(old), now = read(proj);
  for (const k of ['language', 'voice', 'duration']) if (was[k] !== undefined) now[k] = was[k];
  fs.writeFileSync(path.join(proj, 'reel.json'), JSON.stringify(now, null, 2) + '\n');
  return fs.existsSync(path.join(proj, 'build', 'words.json'));
}

/** The voice before and after. Two different values stop the job. Null: this reel has no voice file. */
export function checkVoice(before, proj) {
  const after = sha256File(path.join(proj, 'audio', 'vo.mp3'));
  if (!before && !after) return null;
  if (before !== after) throw new JobError('bad_output', VOICE_TEXT, { retryable: false });
  return { before, after };
}
