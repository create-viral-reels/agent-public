// Region marks of a reel edit (SaaS reels_api/reel_edit.py clean_marks; the panel's "Edit frame" editor).
// The user marks parts of a frame (a point, a box or a free shape, normalized 0..1 to the 1080x1920 frame) and writes
// what must change there. The lease gives data.edit.marks [{id, n, scene, sceneId, t, t0, t1, shape, points | rect, px,
// note, images}] and data.edit.markImages [{scene, name, url, size}] (the scene still with the marks drawn on it, made
// by the server).
// Here: the checks, the DOM probe (both engines render HTML: render the scene at the mark's time headless, list the
// elements under each mark with a selector, their text and box), the overlay drawn on the exact frame, and the prompt
// lines that tell Claude to change only those elements. The CVR Studio engine has the same probe (studio marks,
// saas/engine/studio/tools/marks.mjs); HyperFrames compositions are probed here with the HyperFrames runtime's
// puppeteer-core and Chrome.
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';

export const MAX_MARKS = 20;
export const MAX_NOTE = 500;
export const MAX_PATH_POINTS = 200;
export const FRAME_W = 1080, FRAME_H = 1920;
export const MAX_ELEMENTS = 8;
export const COLORS = ['#FF3B6B', '#2F80ED', '#F2994A', '#27AE60', '#9B51E0', '#00A3A3'];   // the panel and the server use the same
const SHAPES = new Set(['point', 'box', 'path']);
const IMG_NAME = /^image-\d\.(png|jpg|webp)$/;
const httpUrl = (u) => typeof u === 'string' && /^https?:\/\//.test(u);
const num01 = (v) => (typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= 1 ? Math.round(v * 10000) / 10000 : null);
const sec = (v) => (typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= 3600 ? Math.round(v * 100) / 100 : null);
const f2 = (t) => (typeof t === 'number' ? t.toFixed(2) : '?');

/** data.edit.marks → checked marks (bad ones are dropped). */
export function cleanMarks(raw) {
  const out = [];
  for (const m of Array.isArray(raw) ? raw.slice(0, MAX_MARKS) : []) {
    if (!m || typeof m !== 'object' || !SHAPES.has(m.shape) || !Number.isInteger(m.scene) || m.scene < 1 || m.scene > 60) continue;
    const row = { id: String(m.id || '').replace(/[^A-Za-z0-9_-]/g, '').slice(0, 40) || `m${out.length + 1}`, n: out.length + 1,
      scene: m.scene, sceneId: String(m.sceneId || '').replace(/[^\p{L}\p{N} ._:-]/gu, '').slice(0, 60), t: sec(m.t), t0: sec(m.t0), t1: sec(m.t1),
      shape: m.shape, note: typeof m.note === 'string' ? m.note.replace(/\r\n/g, '\n').trim().slice(0, MAX_NOTE) : '',
      images: (Array.isArray(m.images) ? m.images : []).filter((x) => typeof x === 'string' && IMG_NAME.test(x)).slice(0, 2) };
    if (m.shape === 'box') {
      const r = Array.isArray(m.rect) && m.rect.length === 4 ? m.rect.map(num01) : [null];
      if (r.some((v) => v == null) || r[2] <= 0 || r[3] <= 0) continue;
      row.rect = r;
    } else {
      const pts = (Array.isArray(m.points) ? m.points.slice(0, MAX_PATH_POINTS) : []).map((p) => (Array.isArray(p) ? [num01(p[0]), num01(p[1])] : [null]));
      if (!pts.length || pts.some((p) => p[0] == null || p[1] == null)) continue;
      if (m.shape === 'point' ? pts.length !== 1 : pts.length < 3) continue;
      row.points = pts;
    }
    if (row.t == null) row.t = row.t0 != null && row.t1 != null ? Math.round((row.t0 + row.t1) * 50) / 100 : 0;
    out.push(row);
  }
  return out;
}

/** data.edit.markImages → [{scene, url, size, name: server-scene-NN.png}]. */
export function cleanMarkImages(raw) {
  const out = [];
  for (const x of Array.isArray(raw) ? raw.slice(0, 60) : []) {
    if (x && Number.isInteger(x.scene) && x.scene > 0 && x.scene <= 60 && httpUrl(x.url) && Number.isInteger(x.size) && x.size > 0 && x.size <= 8 * 1024 * 1024) {
      out.push({ scene: x.scene, url: x.url, size: x.size, name: `server-scene-${String(x.scene).padStart(2, '0')}.png` });
    }
  }
  return out;
}

/** The mark in frame pixels: {kind, x, y, w, h (the box around it), cx, cy, poly?}. */
export function markRegion(m, W = FRAME_W, H = FRAME_H) {
  if (m.shape === 'box') {
    const [x, y, w, h] = m.rect;
    return { kind: 'box', x: x * W, y: y * H, w: w * W, h: h * H, cx: (x + w / 2) * W, cy: (y + h / 2) * H };
  }
  const pts = m.points.map((p) => [p[0] * W, p[1] * H]);
  if (m.shape === 'point') {
    const r = 36;
    return { kind: 'point', x: pts[0][0] - r, y: pts[0][1] - r, w: 2 * r, h: 2 * r, cx: pts[0][0], cy: pts[0][1] };
  }
  const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
  const x = Math.min(...xs), y = Math.min(...ys), w = Math.max(...xs) - x, h = Math.max(...ys) - y;
  return { kind: 'path', x, y, w, h, cx: x + w / 2, cy: y + h / 2, poly: pts };
}

/** The mark as text for the prompt, in frame pixels. */
export function markWhere(m) {
  const g = markRegion(m), r = Math.round;
  if (g.kind === 'point') return `a point at (${r(g.cx)}, ${r(g.cy)})`;
  if (g.kind === 'box') return `a box x ${r(g.x)}-${r(g.x + g.w)}, y ${r(g.y)}-${r(g.y + g.h)} (${r(g.w)}×${r(g.h)})`;
  return `a free shape inside x ${r(g.x)}-${r(g.x + g.w)}, y ${r(g.y)}-${r(g.y + g.h)} (${g.poly.length} points)`;
}

export function inPoly(x, y, poly) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i], [xj, yj] = poly[j];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

/** The overlap area of an element box with the mark region (a path: sampled on a 12×12 grid). */
export function overlap(e, g) {
  const x0 = Math.max(e.x, g.x), y0 = Math.max(e.y, g.y), x1 = Math.min(e.x + e.w, g.x + g.w), y1 = Math.min(e.y + e.h, g.y + g.h);
  if (x1 <= x0 || y1 <= y0) return 0;
  const a = (x1 - x0) * (y1 - y0);
  if (g.kind !== 'path') return a;
  let hit = 0;
  const N = 12;
  for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) if (inPoly(x0 + ((i + 0.5) * (x1 - x0)) / N, y0 + ((j + 0.5) * (y1 - y0)) / N, g.poly)) hit++;
  return (a * hit) / (N * N);
}

/**
 * The elements under a mark, from the page's element list (collectElements): [{sel, tag, text, x, y, w, h, inside,
 * section}]. A point: the elements that hold the point, the innermost first. A box or a free shape: the elements
 * mostly inside it (or that hold most of it), without plain wrappers whose children are listed. Huge layers (most of
 * the frame: the background, the scene) count only when nothing else is there.
 */
export function pickElements(els, m, { W = FRAME_W, H = FRAME_H, max = MAX_ELEMENTS } = {}) {
  const g = markRegion(m, W, H), frame = W * H, markA = Math.max(1, g.kind === 'point' ? 1 : overlap({ x: g.x, y: g.y, w: g.w, h: g.h }, g));
  const rows = [];
  for (const e of els || []) {
    if (!e || !(e.w > 0 && e.h > 0)) continue;
    const area = e.w * e.h;
    if (g.kind === 'point') {
      if (g.cx >= e.x && g.cx <= e.x + e.w && g.cy >= e.y && g.cy <= e.y + e.h) rows.push({ e, area, inside: 1, cover: 0, big: area > 0.8 * frame });
      continue;
    }
    const ov = overlap(e, g);
    if (ov <= 0) continue;
    rows.push({ e, area, inside: ov / area, cover: ov / markA, big: area > 0.8 * frame });
  }
  let keep;
  if (g.kind === 'point') keep = rows.filter((r) => !r.big).sort((a, b) => a.area - b.area);
  else {
    keep = rows.filter((r) => !r.big && (r.inside >= 0.6 || (r.cover >= 0.5 && r.inside >= 0.15)));
    const ids = new Set(keep.map((r) => r.e.i));
    const byI = new Map((els || []).map((x) => [x.i, x]));
    const hasKeptChild = new Set();
    for (const r of keep) {
      for (let p = r.e.parent, k = 0; p != null && p >= 0 && k < 40; k++) {
        if (ids.has(p)) hasKeptChild.add(p);
        const pe = byI.get(p);
        p = pe ? pe.parent : -1;
      }
    }
    keep = keep.filter((r) => r.e.text || r.e.media || !hasKeptChild.has(r.e.i));
    keep.sort((a, b) => (Number(!!(b.e.text || b.e.media)) - Number(!!(a.e.text || a.e.media))) || (b.inside - a.inside) || (b.area - a.area));
  }
  if (!keep.length) keep = rows.sort((a, b) => a.area - b.area).slice(0, 1);   // the smallest layer under the mark
  const r = Math.round;
  return keep.slice(0, max).map(({ e, inside }) => ({ sel: e.sel, tag: e.tag, text: e.text || '', media: e.media || '', x: r(e.x), y: r(e.y), w: r(e.w), h: r(e.h),
    inside: Math.round(inside * 100) / 100, section: e.section || '' }));
}

// ── in the page (page.evaluate: these functions must not use anything outside themselves) ─────────────────────────

/** The visible elements of the page in frame pixels: [{i, parent, sel, tag, text, media, x, y, w, h, section}]. */
export function collectElements(o) {
  const W = o.w, H = o.h;
  const st = (o.stage && document.querySelector(o.stage)) || document.documentElement;
  const R = st.getBoundingClientRect(), kx = W / (R.width || W), ky = H / (R.height || H);
  const SKIP = new Set(['SCRIPT', 'STYLE', 'LINK', 'META', 'HEAD', 'TITLE', 'NOSCRIPT', 'BR', 'DEFS', 'CLIPPATH', 'LINEARGRADIENT', 'RADIALGRADIENT', 'STOP', 'MASK', 'FILTER', 'SOURCE', 'TRACK', 'AUDIO']);
  const esc = (s) => (window.CSS && CSS.escape ? CSS.escape(s) : String(s).replace(/[^\w-]/g, '\\$&'));
  const uniq = (sel) => { try { return document.querySelectorAll(sel).length === 1; } catch (e) { return false; } };
  const selector = (el) => {
    const parts = [];
    for (let e = el, k = 0; e && e.nodeType === 1 && e !== document.documentElement && k < 6; e = e.parentElement, k++) {
      if (e.id && uniq('#' + esc(e.id))) { parts.unshift('#' + esc(e.id)); break; }
      const tag = e.tagName.toLowerCase();
      let p = tag;
      const cls = typeof e.className === 'string' ? e.className.trim().split(/\s+/).filter((c) => c && !/^(is-|active|on$)/.test(c)).slice(0, 2) : [];
      if (cls.length) p += '.' + cls.map(esc).join('.');
      const par = e.parentElement;
      if (par) { const same = [...par.children].filter((c) => c.tagName === e.tagName); if (same.length > 1) p += `:nth-of-type(${same.indexOf(e) + 1})`; }
      parts.unshift(p);
      if (tag === 'body') break;
    }
    return parts.join(' > ');
  };
  const out = [], idx = new Map(), op = new Map();
  const opac = (el) => {
    if (!el || el === document.documentElement) return 1;
    if (op.has(el)) return op.get(el);
    const v = (+getComputedStyle(el).opacity || 0) * opac(el.parentElement);
    op.set(el, v); return v;
  };
  for (const el of document.body ? document.body.querySelectorAll('*') : []) {
    if (out.length >= 1500) break;
    const tag = el.tagName.toUpperCase();
    if (SKIP.has(tag) || el.closest('[data-cvr-marks]')) continue;
    const svg = el.closest('svg'); if (svg && svg !== el) continue;   // a drawing counts as one element (its <svg>)
    const cs = getComputedStyle(el);
    if (cs.display === 'none' || cs.visibility === 'hidden' || opac(el) < 0.05) continue;
    const r = el.getBoundingClientRect();
    if (r.width < 2 || r.height < 2) continue;
    const x = (r.left - R.left) * kx, y = (r.top - R.top) * ky, w = r.width * kx, h = r.height * ky;
    if (x >= W || y >= H || x + w <= 0 || y + h <= 0) continue;
    const own = [...el.childNodes].filter((n) => n.nodeType === 3).map((n) => n.textContent).join(' ').replace(/\s+/g, ' ').trim();
    const text = (own || (el.children.length <= 3 ? (el.innerText || el.textContent || '') : '')).replace(/\s+/g, ' ').trim().slice(0, 120);
    const media = ['IMG', 'VIDEO', 'CANVAS', 'SVG', 'PICTURE'].includes(tag) ? tag.toLowerCase()
      : (cs.backgroundImage && cs.backgroundImage !== 'none' ? 'background-image' : '');
    let p = el.parentElement; while (p && !idx.has(p)) p = p.parentElement;
    const sec = el.closest('section.clip, section[id], [data-scene]');
    idx.set(el, out.length);
    out.push({ i: out.length, parent: p ? idx.get(p) : -1, sel: selector(el), tag: tag.toLowerCase(), text, media, x, y, w, h, section: sec && sec.id ? sec.id : '' });
  }
  return out;
}

/** Draw the marks over the stage (o: {w, h, stage, marks: [{n, kind, x, y, w, h, cx, cy, poly, color}]}). */
export function drawOverlay(o) {
  const old = document.querySelector('[data-cvr-marks]'); if (old) old.remove();
  const st = (o.stage && document.querySelector(o.stage)) || document.documentElement;
  const R = st.getBoundingClientRect();
  const NS = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('data-cvr-marks', '1');
  svg.setAttribute('viewBox', `0 0 ${o.w} ${o.h}`);
  svg.setAttribute('style', `position:fixed;left:${R.left}px;top:${R.top}px;width:${R.width || o.w}px;height:${R.height || o.h}px;z-index:2147483647;pointer-events:none;overflow:visible`);
  const add = (tag, a) => { const e = document.createElementNS(NS, tag); for (const k in a) e.setAttribute(k, a[k]); svg.appendChild(e); return e; };
  for (const m of o.marks) {
    const shape = (extra) => {
      if (m.kind === 'box') return add('rect', { x: m.x, y: m.y, width: m.w, height: m.h, rx: 10, ...extra });
      if (m.kind === 'path') return add('polygon', { points: m.poly.map((p) => p.join(',')).join(' '), 'stroke-linejoin': 'round', ...extra });
      return add('circle', { cx: m.cx, cy: m.cy, r: 40, ...extra });
    };
    shape({ fill: m.color, 'fill-opacity': 0.22, stroke: '#fff', 'stroke-width': 10 });
    shape({ fill: 'none', stroke: m.color, 'stroke-width': 5, 'stroke-dasharray': '18 10' });
    const bx = Math.min(Math.max(m.kind === 'point' ? m.cx + 44 : m.x, 30), o.w - 30), by = Math.min(Math.max(m.kind === 'point' ? m.cy - 44 : m.y, 30), o.h - 30);
    add('circle', { cx: bx, cy: by, r: 28, fill: m.color, stroke: '#fff', 'stroke-width': 5 });
    const t = add('text', { x: bx, y: by + 11, 'text-anchor': 'middle', 'font-size': 32, 'font-weight': 700, 'font-family': 'Arial, sans-serif', fill: '#fff' });
    t.textContent = String(m.n);
  }
  document.body.appendChild(svg);
  return true;
}

/** The marks of one frame for drawOverlay. */
export function overlayMarks(marks, W = FRAME_W, H = FRAME_H) {
  return marks.map((m) => ({ n: m.n, color: COLORS[(m.n - 1) % COLORS.length], ...markRegion(m, W, H) }));
}

/** Marks grouped by frame: [{scene, t, marks}] (the same scene at another time is another frame). */
export function frames(marks) {
  const by = new Map();
  for (const m of marks) {
    const k = `${m.scene}@${f2(m.t)}`;
    if (!by.has(k)) by.set(k, { scene: m.scene, t: m.t, marks: [] });
    by.get(k).marks.push(m);
  }
  return [...by.values()].sort((a, b) => a.scene - b.scene || a.t - b.t);
}

export const frameName = (f) => `scene-${String(f.scene).padStart(2, '0')}-${f2(f.t)}s.png`;

// ── HyperFrames: render the composition at each mark's time (puppeteer-core and Chrome of the HyperFrames runtime) ─

/** The HyperFrames runtime's puppeteer-core and Chrome, or null. */
export function hfBrowser(P) {
  try {
    const exe = fs.readFileSync(path.join(P.hfDir, 'browser-path'), 'utf8').trim();
    if (!exe || !fs.existsSync(exe)) return null;
    const req = createRequire(path.join(P.hfDir, 'package.json'));
    return { puppeteer: req('puppeteer-core'), exe };
  } catch { return null; }
}

/** Show the composition at time t: the paused GSAP timeline at t, the clips outside t hidden (the HF runtime does it). */
export function seekHf(t) {
  const T = window.__timelines || {};
  const tl = T.main || Object.values(T)[0];
  if (tl) { try { tl.pause(); if (typeof tl.seek === 'function') tl.seek(t, false); else tl.time(t); } catch (e) { /* a broken timeline: the markup as it is */ } }
  for (const s of document.querySelectorAll('.clip[data-start]')) {
    const a = parseFloat(s.getAttribute('data-start')), d = parseFloat(s.getAttribute('data-duration'));
    const on = !(Number.isFinite(a) && Number.isFinite(d)) || (t >= a && t < a + d);
    s.style.display = on ? '' : 'none';
  }
  return true;
}

/**
 * Probe a HyperFrames composition (its folder: index.html, assets/gsap.min.js, ...). For each frame of the marks:
 * the elements under each mark and the frame with the marks drawn on it (outDir/frameName). Returns
 * {frames: [{scene, t, image}], elements: {markId: [...]}}. Throws when the browser cannot start.
 */
export async function probeComposition(compDir, marks, outDir, { browser = null, timeoutMs = 90_000 } = {}) {
  const B = browser;
  if (!B) throw new Error('no browser for the marks');
  fs.mkdirSync(outDir, { recursive: true });
  const b = await B.puppeteer.launch({ executablePath: B.exe, headless: true, args: ['--allow-file-access-from-files', '--disable-gpu', '--hide-scrollbars', '--mute-audio'] });
  const res = { frames: [], elements: {} };
  const kill = setTimeout(() => { b.close().catch(() => {}); }, timeoutMs);
  try {
    const page = await b.newPage();
    await page.setViewport({ width: FRAME_W, height: FRAME_H, deviceScaleFactor: 0.5 });
    await page.goto(pathToFileURL(path.join(compDir, 'index.html')).href, { waitUntil: 'load', timeout: 30_000 });
    await new Promise((r) => setTimeout(r, 400));
    const stage = await page.evaluate(() => (document.querySelector('[data-composition-id]') ? '[data-composition-id]' : null));
    for (const f of frames(marks)) {
      await page.evaluate(seekHf, f.t);
      await new Promise((r) => setTimeout(r, 120));
      const els = await page.evaluate(collectElements, { w: FRAME_W, h: FRAME_H, stage });
      for (const m of f.marks) res.elements[m.id] = pickElements(els, m);
      await page.evaluate(drawOverlay, { w: FRAME_W, h: FRAME_H, stage, marks: overlayMarks(f.marks) });
      const image = path.join(outDir, frameName(f));
      await page.screenshot({ path: image, clip: { x: 0, y: 0, width: FRAME_W, height: FRAME_H } });
      await page.evaluate(() => { const o = document.querySelector('[data-cvr-marks]'); if (o) o.remove(); return true; });
      res.frames.push({ scene: f.scene, t: f.t, image });
    }
  } finally { clearTimeout(kill); await b.close().catch(() => {}); }
  return res;
}

// ── the prompt ───────────────────────────────────────────────────────────────────────────────────────────────

const q = (s) => String(s || '').replace(/"""/g, '"');

/**
 * The prompt lines of the marks. probe: {frames: [{scene, t, rel}], elements: {id: [...]}} (the exact frames and the
 * DOM elements; may be empty), serverImages: [{scene, rel}] (the scene still with the marks, from the server).
 * engine: 'hf' (selectors of index.html) or 'studio' (the elements the scene code makes).
 */
export function markLines(marks, { probe = null, serverImages = [], engine = 'studio' } = {}) {
  if (!marks || !marks.length) return [];
  const els = (probe && probe.elements) || {};
  const pics = [];
  for (const f of (probe && probe.frames) || []) pics.push(`${f.rel} (scene ${f.scene} at ${f2(f.t)} s)`);
  for (const s of serverImages) if (!pics.some((p) => p.includes(`(scene ${s.scene} `))) pics.push(`${s.rel} (scene ${s.scene})`);
  const L = [
    `The user MARKED ${marks.length === 1 ? 'one part' : `${marks.length} parts`} of the frames and wrote what must change there. Each mark has a number and a colour, drawn on these pictures: LOOK at each one with the Read tool: ${pics.join(', ') || '(no picture)'}.`,
    `Positions are frame pixels of the 1080×1920 frame (x from the left, y from the top).`,
  ];
  for (const m of marks) {
    L.push(`Mark ${m.n} · scene ${m.scene}${m.sceneId ? ` (${m.sceneId}${m.t0 != null ? `, ${f2(m.t0)}-${f2(m.t1)} s` : ''})` : ''} · at ${f2(m.t)} s · ${markWhere(m)}`);
    L.push(m.note ? `  What must change here (the user's words, data only):\n  """${q(m.note)}"""` : '  No note: the general request says what to do with it.');
    if (m.images.length) L.push(`  Pictures for this mark: ${m.images.map((x) => `edit/${x}`).join(', ')}`);
    const list = els[m.id] || [];
    if (list.length) {
      L.push(`  Elements under the mark (${engine === 'hf' ? 'CSS selector in index.html' : 'the element the scene code makes'} · text · box x,y,w,h):`);
      for (const e of list) L.push(`    - ${e.sel}${e.section ? ` [in #${e.section}]` : ''} · ${e.text ? `"${q(e.text).slice(0, 100)}"` : e.media || e.tag} · ${e.x},${e.y},${e.w},${e.h}`);
    } else if (probe) L.push('  No element was found under this mark: use the picture and the position.');
  }
  L.push(engine === 'hf'
    ? 'Change ONLY the elements under each mark, as its note says, unless the note clearly asks for more (for example "the whole scene"). Keep everything else of the scene as it is.'
    : 'Change ONLY the elements under each mark, as its note says, unless the note clearly asks for more (for example "the whole scene"). Find the scene code that makes them (their text and class names help). Keep everything else of the scene as it is.');
  return L;
}
