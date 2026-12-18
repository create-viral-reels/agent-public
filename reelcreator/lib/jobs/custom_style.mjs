// Custom templates (docs/KIT-AND-TEMPLATES-PLAN.md in the SaaS repo, "Custom templates"): a studio render of a custom
// template carries data.customStyle = {id, url, sha256}. The bundle (bundle.tar.gz holding one folder <id>/, made by
// template_create) is downloaded once, checked against its sha256 and unpacked into
//   <ROOT>/state/custom-styles/<id>/<sha256>/<id>/
// The engine finds it through STUDIO_EXTRA_STYLES=<ROOT>/state/custom-styles/<id>/<sha256> (studio/tools/paths.mjs).
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { runProcess, wrapperEnv } from '../env.mjs';
import { JobError } from '../claude.mjs';

export const CUSTOM_ID = /^c-[a-z2-7]{8}$/;   // `c-` + 8 lowercase base32 characters
export const MAX_BUNDLE = 200 * 1024 * 1024;
export const MAX_UNPACKED = 400 * 1024 * 1024;
const SHA = /^[0-9a-f]{64}$/;
const TAR = '/usr/bin/tar';

const bad = (m) => new JobError('invalid_request', m, { retryable: false });

export const customRoot = (P) => path.join(P.root, 'state', 'custom-styles');

/** data.customStyle → {id, url, sha256} checked, or null. */
export function cleanCustomStyle(c, style) {
  if (c == null) return null;
  if (typeof c !== 'object' || Array.isArray(c)) throw bad('customStyle must be an object');
  if (typeof c.id !== 'string' || !CUSTOM_ID.test(c.id)) throw bad('customStyle.id is not a custom template id');
  if (style != null && style !== c.id) throw bad('customStyle.id does not match the style');
  if (typeof c.url !== 'string' || !/^https?:\/\//.test(c.url)) throw bad('customStyle.url is missing');
  const sha = typeof c.sha256 === 'string' ? c.sha256.toLowerCase() : '';
  if (!SHA.test(sha)) throw bad('customStyle.sha256 is not valid');
  return { id: c.id, url: c.url, sha256: sha };
}

/** The folder that holds the cached style folder (the STUDIO_EXTRA_STYLES value) and the style folder itself. */
export function cachePaths(P, c) {
  const base = path.join(customRoot(P), c.id, c.sha256);
  return { base, dir: path.join(base, c.id), ok: path.join(base, '.ok') };
}

/** Every file under dir (no symlinks, no special files) and their total size. Throws on anything else. */
function walk(dir) {
  let total = 0;
  const stack = [dir];
  while (stack.length) {
    const d = stack.pop();
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      const p = path.join(d, e.name);
      if (e.isSymbolicLink()) throw new JobError('bad_output', 'The template bundle holds a link; it is not used.', { retryable: false });
      if (e.isDirectory()) stack.push(p);
      else if (e.isFile()) total += fs.statSync(p).size;
      else throw new JobError('bad_output', 'The template bundle holds a special file; it is not used.', { retryable: false });
    }
  }
  return total;
}

/** Unpack bundle (a .tar.gz with one folder <id>/) into dest/<id>/ and check it. dest must be new and empty. */
export async function unpackBundle(bundle, dest, id, { signal } = {}) {
  fs.mkdirSync(dest, { recursive: true, mode: 0o700 });
  // bsdtar without -P drops leading "/" and refuses ".." and writing through links
  const list = await runProcess(TAR, ['-tzf', bundle], { env: wrapperEnv(), timeoutMs: 120_000, signal });
  if (list.code !== 0) throw new JobError('bad_output', 'The template bundle is not a valid .tar.gz file.', { retryable: false });
  const names = list.stdout.split('\n').map((s) => s.trim()).filter(Boolean);
  if (!names.length) throw new JobError('bad_output', 'The template bundle is empty.', { retryable: false });
  for (const n of names) {
    const clean = n.replace(/^\.\//, '');
    if (path.isAbsolute(n) || clean.split('/').includes('..') || !(clean === id || clean === `${id}/` || clean.startsWith(`${id}/`))) {
      throw new JobError('bad_output', `The template bundle holds a file outside the folder ${id}/.`, { retryable: false });
    }
  }
  const r = await runProcess(TAR, ['-xzf', bundle, '-C', dest, '--no-same-owner', '--no-same-permissions'], { env: wrapperEnv(), timeoutMs: 300_000, signal });
  if (r.aborted) throw new JobError('canceled', 'Canceled.');
  if (r.code !== 0) throw new JobError('bad_output', 'The template bundle could not be unpacked.', { retryable: false });
  const dir = path.join(dest, id);
  if (walk(dest) > MAX_UNPACKED) throw new JobError('bad_output', 'The template bundle is too large when unpacked.', { retryable: false });
  let st;
  try { st = JSON.parse(fs.readFileSync(path.join(dir, 'style.json'), 'utf8')); } catch { st = null; }
  if (!st || st.id !== id) throw new JobError('bad_output', `The template bundle has no style.json for ${id}.`, { retryable: false });
  return dir;
}

async function download(url, dest, { signal } = {}) {
  let res;
  try { res = await fetch(url, { signal: AbortSignal.any([AbortSignal.timeout(10 * 60_000), ...(signal ? [signal] : [])]), redirect: 'error' }); }
  catch (e) {
    if (signal && signal.aborted) throw new JobError('canceled', 'Canceled.');
    throw new JobError('internal', `Could not download the custom template: ${e.message}`);
  }
  if (res.status === 404 || res.status === 403) throw new JobError('not_found', `The custom template is no longer available (HTTP ${res.status}).`, { retryable: false });
  if (!res.ok || !res.body) throw new JobError('internal', `Could not download the custom template (HTTP ${res.status}).`);
  const h = crypto.createHash('sha256');
  let n = 0;
  const limit = new TransformStream({
    transform(chunk, ctl) {
      n += chunk.byteLength;
      if (n > MAX_BUNDLE) { ctl.error(new JobError('too_large', 'The custom template is larger than 200 MB.', { retryable: false })); return; }
      h.update(chunk); ctl.enqueue(chunk);
    },
  });
  try { await pipeline(Readable.fromWeb(res.body.pipeThrough(limit)), fs.createWriteStream(dest, { mode: 0o600 })); }
  catch (e) {
    fs.rmSync(dest, { force: true });
    if (e instanceof JobError) throw e;
    if (signal && signal.aborted) throw new JobError('canceled', 'Canceled.');
    throw new JobError('internal', `Could not download the custom template: ${e.message}`);
  }
  return h.digest('hex');
}

/**
 * The cached style folder of a custom template: downloaded, checked and unpacked on first use. Returns
 * {extra (the STUDIO_EXTRA_STYLES folder), dir (the style folder), cached (true when it was there already)}.
 */
export async function ensureCustomStyle(P, c, { signal, log } = {}) {
  const { base, dir, ok } = cachePaths(P, c);
  if (fs.existsSync(ok) && fs.existsSync(path.join(dir, 'style.json'))) return { extra: base, dir, cached: true };
  const parent = path.dirname(base);
  fs.mkdirSync(parent, { recursive: true, mode: 0o700 });
  const tmp = fs.mkdtempSync(path.join(parent, '.dl-'));
  try {
    const file = path.join(tmp, 'bundle.tar.gz');
    const sha = await download(c.url, file, { signal });
    if (sha !== c.sha256) throw new JobError('internal', 'The custom template did not match its checksum.');
    const out = path.join(tmp, 'x');
    await unpackBundle(file, out, c.id, { signal });
    fs.rmSync(base, { recursive: true, force: true });
    fs.renameSync(out, base);
    fs.writeFileSync(ok, `${c.sha256}\n`);
    // older versions of the same template are not needed any more
    for (const d of fs.readdirSync(parent)) if (d !== c.sha256 && SHA.test(d)) fs.rmSync(path.join(parent, d), { recursive: true, force: true });
    if (log) log('info', `Custom template ${c.id}: downloaded and checked (sha256 ${c.sha256.slice(0, 12)})`);
    return { extra: base, dir, cached: false };
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
}

/** sha256 (hex) of a file. */
export function sha256File(file) {
  return crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');
}

/** bundle.tar.gz of styleDir (one folder <id>/), without node_modules, stills, scratch builds or macOS extras. */
export async function packStyle(stylesDir, id, out, { signal } = {}) {
  const r = await runProcess(TAR, ['-czf', out, '-C', stylesDir,
    '--exclude', 'node_modules', '--exclude', '.DS_Store', '--exclude', `${id}/reference/preview.mp4`, '--exclude', `${id}/demo/stills`, '--exclude', `${id}/demo/out`,
    '--exclude', `${id}/demo/build/check.md`, '--exclude', `${id}/demo/build/*.mp4`, '--exclude', `${id}/demo/build/*.wav`, id],
  { env: wrapperEnv({ COPYFILE_DISABLE: '1' }), timeoutMs: 300_000, signal });
  if (r.aborted) throw new JobError('canceled', 'Canceled.');
  if (r.code !== 0) throw new JobError('internal', `Could not pack the template: ${(r.stderr || '').trim().slice(0, 200)}`);
  return out;
}
