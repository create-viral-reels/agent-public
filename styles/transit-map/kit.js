// Transit Map kit. import * as tm from '/blz/styles/transit-map/kit.js'
//   const M = tm.map(s);  const red = M.line([[160,600],[160,900],[460,1200],[900,1200]], 'red', { at: 0.5 });
//   M.station(160, 600, 'Wake', { at: 0.6 });  M.train(red, 0, 3, 2.0, 3.0)
import { h, md } from '/blz/engine/dom.js';
import { clamp, ease } from '/blz/engine/core.js';

export const COLORS = { red: '#E2453B', blue: '#2F6BFF', green: '#22A55A', yellow: '#F5B700', purple: '#8E44AD', ink: '#1B1C20' };
const NS = 'http://www.w3.org/2000/svg';
const el = (tag, a = {}) => { const e = document.createElementNS(NS, tag); for (const k in a) e.setAttribute(k, a[k]); return e; };

export const head = (title = 'Workflow line') => h('div', { class: 'tm-head' }, h('div', { class: 'roundel' }), h('b', { html: md(title) }));
export const legend = (items) => h('div', { class: 'tm-legend' }, items.map(([c, t]) => h('div', {}, h('i', { style: { background: COLORS[c] || c } }), h('span', { html: md(t) }))));

export function map(s, o = {}) {
  const svg = el('svg', { viewBox: '0 0 1080 1920', width: 1080, height: 1920 }); svg.style.overflow = 'visible';
  s.add(h('div', { 'data-deco': '' }, svg), { x: 0, y: 0, anchor: 'tl', z: 1 });
  const linesG = el('g'); svg.appendChild(linesG); const stG = el('g'); svg.appendChild(stG);
  const api = {
    // a line through points (use horizontal / vertical / 45° segments for the real metro look)
    line(pts, color = 'red', o2 = {}) {
      const d = 'M' + pts.map(p => p.join(' ')).join(' L');
      const casing = el('path', { d, fill: 'none', stroke: '#fff', 'stroke-width': (o2.width ?? 26) + 14, 'stroke-linejoin': 'round', 'stroke-linecap': 'round', pathLength: 1, class: 'b-draw' }); linesG.appendChild(casing);
      const p = el('path', { d, fill: 'none', stroke: COLORS[color] || color, 'stroke-width': o2.width ?? 26, 'stroke-linejoin': 'round', 'stroke-linecap': 'round', pathLength: 1, class: 'b-draw' }); linesG.appendChild(p);
      const n = s.node(p); if (o2.at != null) { n.draw(o2.at, { dur: o2.dur ?? 1.2, ease: 'in-out-quad' }); s.node(casing).draw(o2.at, { dur: o2.dur ?? 1.2, ease: 'in-out-quad' }); }
      const segs = []; let L = 0; for (let i = 1; i < pts.length; i++) { const l = Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]); segs.push(l); L += l; }
      return { pts, segs, L, node: n, color };
    },
    // station: ring (or interchange pill) + label. side: 'r' | 'l' | 'u' | 'd'
    station(x, y, label, o2 = {}) {
      const g = el('g'); stG.appendChild(g);
      if (o2.interchange) g.appendChild(el('rect', { x: x - 34, y: y - 22, width: 68, height: 44, rx: 22, fill: '#fff', stroke: '#1B1C20', 'stroke-width': 8 }));
      else g.appendChild(el('circle', { cx: x, cy: y, r: 20, fill: '#fff', stroke: '#1B1C20', 'stroke-width': 8 }));
      const n = s.node(g); n.el.style.transformBox = 'fill-box'; n.el.style.transformOrigin = '50% 50%';
      // side: r l u d, or diagonal ur ul dr dl (use diagonals at interchanges so labels clear both lines)
      const side = o2.side ?? 'r', off = 44, dg = 30, SIDES = { r: [off, 0, 'cl'], l: [-off, 0, 'cr'], u: [0, -off, 'bc'], d: [0, off, 'tc'], ur: [dg, -dg, 'bl'], ul: [-dg, -dg, 'br'], dr: [dg, dg, 'tl'], dl: [-dg, dg, 'tr'] };
      const [dx, dy, anc] = SIDES[side] || SIDES.r;
      const lb = s.add(h('div', { class: 'tm-label' }, h('span', { html: md(label) }), o2.sub && h('small', { text: o2.sub })), { x: x + dx, y: y + dy, anchor: anc, z: 3 });
      if (o2.at != null) { n.in(o2.at, 'pop'); lb.in(s.at(o2.at) + 0.1, 'rise', { dist: 16 }); s.sfx(o2.at, o2.sfx ?? 'tick', { gain: 0.6 }); }
      return { node: n, label: lb, x, y };
    },
    // a train riding line L from point index i0 to i1 between `from` and `to`
    train(L, i0, i1, from, to, o2 = {}) {
      const tr = s.add(h('div', { class: 'tm-train', 'data-deco': '' }), { x: L.pts[i0][0], y: L.pts[i0][1], z: 4 }); tr.hide();
      const a = s.at(from), b = s.at(to), ez = ease(o2.ease ?? 'in-out-cubic');
      const at0 = L.segs.slice(0, i0).reduce((x, y) => x + y, 0), at1 = L.segs.slice(0, i1).reduce((x, y) => x + y, 0);
      tr.set(a, { opacity: 1 });
      tr.__fx.push({ from: -1e9, to: 1e9, f: (t) => { const u = ez(clamp((t - a) / (b - a))); let d = at0 + (at1 - at0) * u, k = 0; while (k < L.segs.length - 1 && d > L.segs[k]) { d -= L.segs[k]; k++; } const p0 = L.pts[k], p1 = L.pts[k + 1] || p0, f = L.segs[k] ? Math.min(1, d / L.segs[k]) : 0; const x = p0[0] + (p1[0] - p0[0]) * f - L.pts[i0][0], y = p0[1] + (p1[1] - p0[1]) * f - L.pts[i0][1]; return { x, y, rotate: Math.atan2(p1[1] - p0[1], p1[0] - p0[0]) * 180 / Math.PI }; } });
      return tr;
    },
  };
  return api;
}
export function install(E) { }
