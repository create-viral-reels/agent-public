// Iso System kit: true isometric drawing in SVG. import * as iso from '/blz/styles/iso-system/kit.js'
//   const B = iso.board(s, { x: 540, y: 1000, cells: 6 });  const a = B.block(1, 1, {color: 'mint', label: 'Idea', at: 1});
//   B.link(a, b, { at: 2 });  B.flow(link, from, to)
import { h, md } from '/blz/engine/dom.js';
import { clamp, lerp } from '/blz/engine/core.js';

export const COLORS = { mint: '#7FD8BE', amber: '#F4B860', lilac: '#B9A6F2', sky: '#8EC5F2', coral: '#F28B82', ink: '#2E323B' };
const NS = 'http://www.w3.org/2000/svg';
const el = (tag, a = {}) => { const e = document.createElementNS(NS, tag); for (const k in a) e.setAttribute(k, a[k]); return e; };
const shade = (hex, k) => { const n = parseInt(hex.slice(1), 16); const f = c => Math.max(0, Math.min(255, Math.round(c * k))); return `rgb(${f(n >> 16)},${f((n >> 8) & 255)},${f(n & 255)})`; };
const C30 = Math.cos(Math.PI / 6), S30 = 0.5;

export const head = (title = 'The system', sub = 'In one frame') => h('div', { class: 'is-head' }, h('span', { html: md(title) }), h('small', { text: sub }), h('i'));
export const legend = (items) => h('div', { style: { display: 'flex', flexDirection: 'column', gap: '14px' } }, items.map(([c, t]) => h('div', { class: 'is-legend' }, h('span', { style: { background: COLORS[c] || c } }), h('b', { text: t, style: { fontWeight: 600 } }))));
export const note = (t) => h('div', { class: 'is-note', html: md(t) });

export function board(s, o = {}) {
  const cx = o.x ?? 540, cy = o.y ?? 1020, N = o.cells ?? 6, U = o.unit ?? 120, thick = o.thick ?? 40;
  const P = (gx, gy, gz = 0) => [cx + (gx - gy) * C30 * U, cy + (gx + gy - N) * S30 * U - gz * U];
  const svg = el('svg', { viewBox: '0 0 1080 1920', width: 1080, height: 1920 }); svg.style.overflow = 'visible';
  const host = s.add(h('div', { 'data-deco': '' }, svg), { x: 0, y: 0, anchor: 'tl', z: 1 });
  const poly = (pts, fill, extra = {}) => el('polygon', { points: pts.map(p => p.map(v => v.toFixed(1)).join(',')).join(' '), fill, ...extra });
  // slab: top + two sides + soft shadow
  const slab = el('g'); const top = [P(0, 0), P(N, 0), P(N, N), P(0, N)];
  slab.appendChild(el('ellipse', { cx, cy: cy + U * 0.9 + thick, rx: N * C30 * U * 1.05, ry: N * S30 * U * 0.55, fill: 'rgba(30,32,40,.10)', filter: 'blur(14px)' }));
  slab.appendChild(poly([P(0, N), P(N, N), [P(N, N)[0], P(N, N)[1] + thick], [P(0, N)[0], P(0, N)[1] + thick]], '#E4E2DC'));
  slab.appendChild(poly([P(N, 0), P(N, N), [P(N, N)[0], P(N, N)[1] + thick], [P(N, 0)[0], P(N, 0)[1] + thick]], '#D3D0C8'));
  slab.appendChild(poly(top, '#FFFFFF', { stroke: '#E9E7E1', 'stroke-width': 2 }));
  if (o.grid !== false) for (let i = 1; i < N; i++) { slab.appendChild(el('line', { x1: P(i, 0)[0], y1: P(i, 0)[1], x2: P(i, N)[0], y2: P(i, N)[1], stroke: '#EEECE6', 'stroke-width': 2 })); slab.appendChild(el('line', { x1: P(0, i)[0], y1: P(0, i)[1], x2: P(N, i)[0], y2: P(N, i)[1], stroke: '#EEECE6', 'stroke-width': 2 })); }
  svg.appendChild(slab); const slabNode = s.node(slab);
  const defs = el('defs'); svg.appendChild(defs); let linkN = 0;
  const linksG = el('g'); svg.appendChild(linksG); const blocksG = el('g'); svg.appendChild(blocksG); const dotsG = el('g'); svg.appendChild(dotsG);
  const api = {
    host, slab: slabNode, P,
    // block at grid cell (gx, gy), size 1x1 by default. o2: {color, h, w, d, label, at}
    block(gx, gy, o2 = {}) {
      const col = COLORS[o2.color] || o2.color || COLORS.mint, hh = o2.h ?? 0.8, w = o2.w ?? 0.8, d = o2.d ?? 0.8, ox = gx + (1 - w) / 2, oy = gy + (1 - d) / 2;
      const g = el('g'); const a = P(ox, oy, hh), b = P(ox + w, oy, hh), c = P(ox + w, oy + d, hh), dd = P(ox, oy + d, hh);
      const a0 = P(ox + w, oy, 0), c0 = P(ox + w, oy + d, 0), d0 = P(ox, oy + d, 0);
      g.appendChild(poly([dd, c, c0, d0], shade(col, 0.86))); g.appendChild(poly([b, c, c0, a0], shade(col, 0.72))); g.appendChild(poly([a, b, c, dd], col));
      blocksG.appendChild(g); const n = s.node(g);
      const topC = P(gx + 0.5, gy + 0.5, hh);
      const lb = o2.label ? s.add(h('div', { class: 'is-label', html: md(o2.label) }), { x: topC[0], y: topC[1] - 70, z: 3 }) : null;
      if (o2.at != null) { const t = s.at(o2.at); n.from(t, { y: -260, opacity: 0 }, { dur: 0.7, ease: 'pop' }); if (lb) lb.in(t + 0.3, 'rise', { dist: 20 }); s.sfx(t + 0.25, 'pop', { gain: 0.7 }); }
      return { node: n, label: lb, top: topC, gx, gy, hh };
    },
    // dashed connector along the iso grid between two blocks (via the corner cell); draws on at `at`
    link(A, B, o2 = {}) {
      const p1 = P(A.gx + 0.5, A.gy + 0.5, 0.05), mid = P(B.gx + 0.5, A.gy + 0.5, 0.05), p2 = P(B.gx + 0.5, B.gy + 0.5, 0.05);
      const d = `M${p1[0]} ${p1[1]} L${mid[0]} ${mid[1]} L${p2[0]} ${p2[1]}`;
      // dashed line revealed by a mask stroke that draws on
      const id = 'isl' + (++linkN), mask = el('mask', { id, maskUnits: 'userSpaceOnUse', x: 0, y: 0, width: 1080, height: 1920 });
      const mp = el('path', { d, fill: 'none', stroke: '#fff', 'stroke-width': 16, 'stroke-linecap': 'round', pathLength: 1, class: 'b-draw' }); mask.appendChild(mp); defs.appendChild(mask);
      linksG.appendChild(el('path', { d, fill: 'none', stroke: o2.color ?? '#2E323B', 'stroke-width': 5, 'stroke-dasharray': '14 12', 'stroke-linecap': 'round', opacity: 0.85, mask: `url(#${id})` }));
      if (o2.at != null) s.node(mp).draw(o2.at, { dur: o2.dur ?? 0.6 });
      return { pts: [p1, mid, p2] };
    },
    // dots travelling along a link (loop) between from..to
    flow(L, from, to, o2 = {}) {
      const t0 = s.at(from), t1 = s.at(to), n = o2.count ?? 3, per = o2.period ?? 1.2, col = o2.color ?? '#E8664F';
      const dots = Array.from({ length: n }, () => { const c = el('circle', { r: 11, fill: col, stroke: '#fff', 'stroke-width': 4 }); dotsG.appendChild(c); return c; });
      const [a, b, c] = L.pts, l1 = Math.hypot(b[0] - a[0], b[1] - a[1]), l2 = Math.hypot(c[0] - b[0], c[1] - b[1]);
      s.every((t) => dots.forEach((dt, i) => { if (t < t0 || t > t1) { dt.setAttribute('opacity', 0); return; } const u = (((t - t0) / per + i / n) % 1) * (l1 + l2); const p = u < l1 ? [lerp(a[0], b[0], u / l1), lerp(a[1], b[1], u / l1)] : [lerp(b[0], c[0], (u - l1) / l2), lerp(b[1], c[1], (u - l1) / l2)]; dt.setAttribute('cx', p[0].toFixed(1)); dt.setAttribute('cy', p[1].toFixed(1)); dt.setAttribute('opacity', 1); }));
    },
  };
  return api;
}
export function install(E) { }
