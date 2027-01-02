// Secret masking (contract §1.4, §7.2): bridge shapes + sk-ant-…, Bearer …, rc_at_…, and exact values
// (the current job's elevenKey, the login code) registered at run time.

const SHAPES = [
  [/(xi-api-key["']?\s*[:=]\s*["']?)[^\s"',;}]+/gi, '$1***'],
  [/sk-ant-[A-Za-z0-9_-]+/g, '***'],
  [/sk_[A-Za-z0-9]{6,}/g, '***'],
  [/\b[a-f0-9]{32}\b/gi, '***'],
  [/(Bearer\s+)[^\s"',;}]+/gi, '$1***'],
  [/rc_(?:at|ml)_[A-Za-z0-9_-]+/g, '***'],   // the token of this Mac, the code of an install line
];

const exact = new Map();   // value -> refcount

/** Register an exact secret value (≥ 4 chars) to be masked everywhere until `forget`. */
export function remember(value) {
  if (typeof value !== 'string' || value.length < 4) return;
  exact.set(value, (exact.get(value) || 0) + 1);
}

export function forget(value) {
  if (!exact.has(value)) return;
  const n = exact.get(value) - 1;
  if (n <= 0) exact.delete(value); else exact.set(value, n);
}

/** Text with every known secret replaced by ***. `extra` adds values for this call only. */
export function mask(text, extra = []) {
  let s = text == null ? '' : String(text);
  const vals = [...exact.keys(), ...extra.filter((v) => typeof v === 'string' && v.length >= 4)]
    .sort((a, b) => b.length - a.length);
  for (const v of vals) s = s.split(v).join('***');
  for (const [rx, rep] of SHAPES) s = s.replace(rx, rep);
  return s;
}

/** Only the registered exact values (used on whole request bodies as a last line of defence). */
export function maskExact(text) {
  let s = String(text);
  for (const v of [...exact.keys()].sort((a, b) => b.length - a.length)) s = s.split(v).join('***');
  return s;
}

/** Deep-mask every string in a JSON-able value. */
export function maskDeep(v, extra = []) {
  if (typeof v === 'string') return mask(v, extra);
  if (Array.isArray(v)) return v.map((x) => maskDeep(x, extra));
  if (v && typeof v === 'object') {
    const o = {};
    for (const [k, x] of Object.entries(v)) o[k] = maskDeep(x, extra);
    return o;
  }
  return v;
}

export function _resetForTests() { exact.clear(); }
