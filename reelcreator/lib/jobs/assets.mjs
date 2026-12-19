// Brand assets (BUILD-CONTRACT §16): the owner's logos, images, piece sets, boards and fonts reach the Mac ONLY
// through a job lease: {id, file, kind, mime, size, sha256, url}, where url is a presigned GET of the server's own
// MinIO object. Renderers never fetch anything else; each file is capped at 5 MB and checked against the leased
// size and sha256 before a renderer sees it.
//   carousel_render  data.assets {id: asset}       → <job>/assets/<file>, assets.json, engine --assets
//   hf_render        data.brandAssets [asset]      → proj/assets/brand/<file> (the composition's own paths)
//   render           data.logos {dark?, light?}    → <job>/brand/<file>, engine make --logo-dark / --logo-light
//                    (the old data.logo = both slots)
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { JobError } from '../claude.mjs';
import { fetchRetry } from '../retry.mjs';

export const MAX_ASSET = 5 * 1024 * 1024;
export const MAX_ASSETS = 40;
export const FILE_RE = /^[a-z0-9-]{1,60}\.(png|jpg|webp|svg|woff2|ttf)$/;
export const ID_RE = /^[A-Za-z0-9][A-Za-z0-9_-]{0,79}$/;
export const IMAGE_EXT = new Set(['png', 'jpg', 'webp', 'svg']);
const KINDS = new Set(['logo', 'image', 'piece-set', 'board', 'font', 'other']);
const TIMEOUT_MS = 2 * 60_000;

const bad = (m) => new JobError('invalid_request', m, { retryable: false });

/** One leased asset, checked (shape only; the bytes are checked by fetchAsset). */
export function cleanAsset(a, where = 'asset') {
  if (!a || typeof a !== 'object' || Array.isArray(a)) throw bad(`${where} must be an object`);
  if (typeof a.id !== 'string' || !ID_RE.test(a.id)) throw bad(`${where}.id is not valid`);
  if (typeof a.file !== 'string' || !FILE_RE.test(a.file)) throw bad(`${where}.file is not a safe file name`);
  if (typeof a.url !== 'string' || !/^https?:\/\//.test(a.url)) throw bad(`${where}.url is missing`);
  if (!Number.isInteger(a.size) || a.size <= 0 || a.size > MAX_ASSET) throw bad(`${where}.size must be 1..${MAX_ASSET} bytes`);
  if (a.sha256 != null && (typeof a.sha256 !== 'string' || !/^[0-9a-f]{64}$/.test(a.sha256))) throw bad(`${where}.sha256 is not valid`);
  return { id: a.id, file: a.file, kind: KINDS.has(a.kind) ? a.kind : 'other', mime: typeof a.mime === 'string' ? a.mime.slice(0, 60) : '',
    size: a.size, sha256: a.sha256 || null, url: a.url, ext: a.file.split('.').pop() };
}

/** Download one asset into dir/<file>; verifies size and sha256. Returns the absolute path. */
export async function fetchAsset(a, dir, { signal, retryMs, sleep } = {}) {
  const dest = path.join(dir, a.file);
  if (!dest.startsWith(path.resolve(dir) + path.sep)) throw bad(`bad asset file name ${a.file}`);
  fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
  let res;
  try { res = await fetchRetry(a.url, { redirect: 'error' }, { signal, timeoutMs: TIMEOUT_MS, retryMs, sleep }); } catch (e) {
    if (signal && signal.aborted) throw new JobError('canceled', 'Canceled.');
    throw new JobError('internal', `Could not download the brand asset "${a.file}": ${e.message}`);
  }
  if (res.status === 404 || res.status === 403) throw new JobError('not_found', `The brand asset "${a.file}" is no longer available (HTTP ${res.status}). Upload it again or retry.`, { retryable: false });
  if (!res.ok || !res.body) throw new JobError('internal', `Could not download the brand asset "${a.file}" (HTTP ${res.status}).`);
  const chunks = [];
  let n = 0;
  for await (const c of res.body) {
    n += c.byteLength;
    if (n > MAX_ASSET || n > a.size) throw new JobError('too_large', `The brand asset "${a.file}" is larger than announced.`, { retryable: false });
    chunks.push(Buffer.from(c));
  }
  const buf = Buffer.concat(chunks);
  if (buf.length !== a.size) throw new JobError('internal', `The brand asset "${a.file}" arrived with ${buf.length} bytes, expected ${a.size}.`);
  if (a.sha256 && crypto.createHash('sha256').update(buf).digest('hex') !== a.sha256) {
    throw new JobError('internal', `The brand asset "${a.file}" did not match its checksum.`);
  }
  fs.writeFileSync(dest, buf, { mode: 0o600 });
  return dest;
}

/** carousel_render: data.assets {id: asset} → files under dir and {id: {file, kind, mime}} (absolute paths). */
export async function fetchAssetMap(map, dir, opts = {}) {
  if (map == null) return {};
  if (typeof map !== 'object' || Array.isArray(map)) throw bad('assets must be an object {id: asset}');
  const entries = Object.entries(map);
  if (entries.length > MAX_ASSETS) throw bad(`at most ${MAX_ASSETS} assets`);
  const out = {};
  for (const [id, raw] of entries) {
    const a = cleanAsset({ ...(raw || {}), id: raw && raw.id ? raw.id : id }, `assets.${String(id).slice(0, 40)}`);
    if (a.id !== id) throw bad(`assets.${id.slice(0, 40)}.id does not match its key`);
    const file = await fetchAsset(a, dir, opts);
    out[id] = { file, kind: a.kind, mime: a.mime };
  }
  return out;
}

/** hf_render: data.brandAssets [asset] → files under dir (proj/assets/brand); returns the file names. */
export async function fetchAssetList(list, dir, opts = {}) {
  if (list == null) return [];
  if (!Array.isArray(list)) throw bad('brandAssets must be a list');
  if (list.length > MAX_ASSETS) throw bad(`at most ${MAX_ASSETS} brand assets`);
  const names = [];
  for (const [i, raw] of list.entries()) {
    const a = cleanAsset(raw, `brandAssets[${i}]`);
    await fetchAsset(a, dir, opts);
    names.push(a.file);
  }
  return names;
}
