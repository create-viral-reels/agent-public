// The reel library: after a reel job uploads, the Mac keeps a copy in a normal folder the owner can open:
//   <libraryDir>/<Project name>/<YYYY-MM-DD> <Post title>[ (draft)][ (2)].mp4  (+ same name .jpg cover, .srt captions)
// libraryDir comes from lib/config.mjs (default ~/Movies/Create Viral Reels; "off" turns it off; setup.sh
// library-dir). A hard link when the folder is on the same volume as the job folder, else a copy. It never fails the
// job: any error is a warning in the log only.
import fs from 'node:fs';
import path from 'node:path';
import { libraryDir } from './config.mjs';
import * as L from './log.mjs';

export const MAX_NAME = 80;
const EXT = { video: '.mp4', cover: '.jpg', srt: '.srt' };

/** A name that is safe as one file or folder name on macOS: no / : or control characters, max 80 characters. */
export function safeName(s, fallback = '') {
  const v = String(s ?? '').normalize('NFC')
    .replace(/[\u0000-\u001f\u007f-\u009f\u2028\u2029\u202a-\u202e\u2066-\u2069]/g, ' ')
    .replace(/[/:\\]/g, '-')
    .replace(/\s+/g, ' ').trim()
    .replace(/^[.\s-]+/, '');            // no hidden file, no leading dash
  const cut = [...v].slice(0, MAX_NAME).join('').trim().replace(/[.\s]+$/, '');
  return cut || fallback;
}

const pad = (n) => String(n).padStart(2, '0');
/** Local date YYYY-MM-DD. */
export function dayOf(d = new Date()) {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** "<YYYY-MM-DD> <title>[ (draft)]" (no extension, not yet unique). */
export function baseName({ title, draft, now }) {
  const day = dayOf(now), tail = draft ? ' (draft)' : '';
  const t = [...safeName(title, 'Reel')].slice(0, MAX_NAME - day.length - 1 - tail.length).join('').trim();
  return `${day} ${t || 'Reel'}${tail}`;
}

/** The first of base, "base (2)", "base (3)" … that no file with one of the extensions uses in folder. */
export function uniqueBase(folder, base, exts = Object.values(EXT)) {
  for (let i = 1; i < 1000; i++) {
    const b = i === 1 ? base : `${base} (${i})`;
    if (!exts.some((e) => fs.existsSync(path.join(folder, b + e)))) return b;
  }
  return `${base} (${Date.now()})`;
}

async function linkOrCopy(src, dst) {
  try { await fs.promises.link(src, dst); } catch (e) {
    if (e.code === 'EEXIST') throw e;
    await fs.promises.copyFile(src, dst, fs.constants.COPYFILE_EXCL);
  }
  try { await fs.promises.chmod(dst, 0o644); } catch { /* not ours: keep its mode */ }
}

/**
 * Keep a copy of a finished reel. files: [{kind: video|cover|srt, path}] (other kinds are ignored).
 * Returns the video's library path, or null (off, no video, or an error: logged as a warning, never thrown).
 */
export async function keepCopy({ projectName, title, draft, files, root, now, log } = {}) {
  const say = (kind, text) => { try { if (typeof log === 'function') log(kind, text); } catch { /* ignore */ } };
  try {
    const top = root === undefined ? libraryDir() : root;
    if (!top) return null;
    const pick = {};
    for (const f of files || []) {
      if (f && EXT[f.kind] && f.path && !pick[f.kind] && fs.existsSync(f.path)) pick[f.kind] = f.path;
    }
    if (!pick.video) return null;
    const folder = path.join(top, safeName(projectName, 'Reels'));
    const fresh = [top, folder].filter((d) => !fs.existsSync(d));
    fs.mkdirSync(folder, { recursive: true, mode: 0o755 });
    for (const d of fresh) { try { fs.chmodSync(d, 0o755); } catch { /* not ours */ } }   // the launchd umask is 077; never touch an existing folder
    const base = uniqueBase(folder, baseName({ title, draft, now }));
    const out = path.join(folder, base + EXT.video);
    await linkOrCopy(pick.video, out);
    for (const k of ['cover', 'srt']) {
      if (!pick[k]) continue;
      try { await linkOrCopy(pick[k], path.join(folder, base + EXT[k])); }
      catch (e) { L.warn('library: extra file not kept', { kind: k, error: e.message }); }
    }
    L.info('library: kept a copy', { file: out });
    say('info', `Saved a copy on this Mac: ${out}`);
    return out;
  } catch (e) {
    L.warn('library: could not keep a copy', { error: e && e.message });
    say('warn', `Could not save a copy on this Mac: ${String(e && e.message).slice(0, 200)}`);
    return null;
  }
}

/** keepCopy for a job ctx: project name and title from the lease data (API jobs/handlers/render.py). */
export async function keepJobCopy(ctx, files, { draft } = {}) {
  if (!ctx || !ctx.P || !ctx.P.stateDir) return null;   // a hand-made ctx (tests): the job runner always gives P.stateDir
  const d = ctx.data || {};
  return keepCopy({
    projectName: typeof d.projectName === 'string' ? d.projectName : '',
    title: typeof d.title === 'string' ? d.title : '',
    draft: draft ?? d.draft === true,
    files,
    root: libraryDir(process.env, ctx.P.stateDir),
    log: ctx.log,
  });
}
