// Data Story kit. import * as ds from '/blz/styles/data-story/kit.js'
import { h, md, svg } from '/blz/engine/dom.js';
import { clamp, ease } from '/blz/engine/core.js';

export const CORAL = '#FF6B4A', TEAL = '#1FA49B', BLUE = '#3B6FE0', MUSTARD = '#F2B33D', GREY = '#B9B4AA';

// kicker + chart title + subtitle block
export const heading = (kicker, title, sub) => h('div', { class: 'ds-head' }, kicker && h('div', { class: 'ds-kicker', text: kicker }), h('div', { class: 'ds-title', html: md(title) }), sub && h('div', { class: 'ds-sub', html: md(sub) }));
export const source = (t) => h('div', { class: 'ds-source', text: 'Source: ' + t });
export const legend = (items) => h('div', { class: 'ds-legend' }, items.map(([c, t]) => h('span', {}, h('i', { style: { background: c } }), h('span', { text: t }))));

// line chart that draws itself; a dot and a live value ride the end of the line.
// o: {x, y, w, h, data: [numbers], labels: [x labels], min, max, color, at, dur, format(v), yTicks, area}
export function line(s, o = {}) {
  const W = o.w ?? 900, H = o.h ?? 620, X = o.x ?? 540, Y = o.y ?? 1000, d = o.data, n = d.length, c = o.color ?? CORAL;
  const min = o.min ?? 0, max = o.max ?? Math.max(...d) * 1.1, pad = { l: 70, r: 30, t: 20, b: 60 };
  const px = (i) => pad.l + (W - pad.l - pad.r) * (i / (n - 1)), py = (v) => pad.t + (H - pad.t - pad.b) * (1 - (v - min) / (max - min));
  const pts = d.map((v, i) => [px(i), py(v)]);
  const ticks = o.yTicks ?? [min, (min + max) / 2, max].map(v => Math.round(v));
  const grid = ticks.map(v => `<line x1="${pad.l}" x2="${W - pad.r}" y1="${py(v)}" y2="${py(v)}"/><text x="${pad.l - 14}" y="${py(v) + 8}" text-anchor="end">${(o.tick || String)(v)}</text>`).join('');
  const labs = (o.labels ?? []).map((t, i) => `<text x="${px(i)}" y="${H - 14}" text-anchor="middle">${t}</text>`).join('');
  const P = 'M' + pts.map(p => p.join(' ')).join(' L');
  const el = svg(`0 0 ${W} ${H}`, `<g class="grid">${grid}</g><line class="base" x1="${pad.l}" x2="${W - pad.r}" y1="${H - pad.b}" y2="${H - pad.b}"/>${labs}
${o.area !== false ? `<path class="area" d="${P} L${pts[n - 1][0]} ${H - pad.b} L${pts[0][0]} ${H - pad.b} Z" fill="${c}"/>` : ''}<path class="line" d="${P}" stroke="${c}" pathLength="1"/>`, { class: 'ds-chart', width: W, height: H });
  const chart = s.add(el, { x: X, y: Y });
  // progress shared by line, dot and value
  const t0 = s.at(o.at ?? 0), dur = o.dur ?? 2.2, ez = ease(o.ease ?? 'in-out-cubic'), U = (t) => ez(clamp((t - t0) / dur));
  s.node(el.querySelector('.line')).fromTo(t0, { draw: 0 }, { draw: 1 }, { dur, ease: o.ease ?? 'in-out-cubic' });
  s.node(el.querySelector('.area') || el).fromTo(t0, { draw: 0 }, { draw: 1 }, { dur, ease: o.ease ?? 'in-out-cubic' });
  const seg = []; let L = 0; for (let i = 1; i < n; i++) { const l = Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]); seg.push(l); L += l; }
  const at = (u) => { let k = u * L; for (let i = 0; i < seg.length; i++) { if (k <= seg[i] || i === seg.length - 1) { const f = seg[i] ? clamp(k / seg[i]) : 0; return { x: pts[i][0] + (pts[i + 1][0] - pts[i][0]) * f, y: pts[i][1] + (pts[i + 1][1] - pts[i][1]) * f, v: d[i] + (d[i + 1] - d[i]) * f }; } k -= seg[i]; } return { x: pts[n - 1][0], y: pts[n - 1][1], v: d[n - 1] }; };
  const ox = X - W / 2, oy = Y - H / 2, fmt = o.format ?? ((v) => Math.round(v).toLocaleString('en-US'));
  const dot = s.add(h('div', { class: 'ds-dot', style: { '--c': c } }), { x: ox + pts[0][0], y: oy + pts[0][1], z: 3 });
  dot.hide().in(t0, 'pop'); dot.__fx.push({ from: -1e9, to: 1e9, f: (t) => { const p = at(U(t)); return { x: p.x - pts[0][0], y: p.y - pts[0][1] }; } });
  const valEl = h('div', { class: 'ds-val', text: fmt(d[0]) }), val = s.add(valEl, { x: ox + pts[0][0], y: oy + pts[0][1] - 70, z: 4 });
  val.hide().in(t0, 'pop'); val.__fx.push({ from: -1e9, to: 1e9, f: (t) => { const p = at(U(t)); return { x: p.x - pts[0][0] - Math.max(0, p.x - (W - 150)) , y: p.y - pts[0][1] }; } });
  s.every((t) => { const tx = fmt(at(U(t)).v); if (valEl.__tx !== tx) { valEl.textContent = tx; valEl.__tx = tx; } });
  if (o.sfx !== false) s.sfx(t0, 'whoosh-soft', { gain: 0.5 });
  return { chart, dot, val, point: (i) => ({ x: ox + pts[i][0], y: oy + pts[i][1] }) };
}
// annotation: a big figure + a short line of text with a coloured rule
export const note = (fig, text, c = CORAL) => h('div', { class: 'ds-note', style: { '--c': c } }, h('b', { text: fig }), h('span', { html: md(text) }));
// unit chart: n dots (cols per row); k of them light up in order. returns {el, dots}
export function units(n = 100, o = {}) { const dots = Array.from({ length: n }, () => h('i')); return { el: h('div', { class: 'ds-units', style: { gridTemplateColumns: `repeat(${o.cols ?? 10}, 62px)`, '--c': o.color ?? CORAL } }, dots), dots }; }
export function light(s, U, k, at, o = {}) { const t = s.at(at), gap = o.gap ?? 0.018; for (let i = 0; i < k; i++) s.node(U.dots[i]).on(t + i * gap, 'on'); s.sfx(t, 'tick', { gain: 0.5 }); s.sfx(t + k * gap, 'ding', { gain: 0.6 }); }
// giant number + sentence. returns {el, num}
export function big(value, text, o = {}) { const num = h('span', { text: value }); return { el: h('div', { class: 'ds-big', style: { '--c': o.color ?? CORAL } }, h('b', {}, num, o.unit && h('small', { text: o.unit })), h('span', { html: md(text) })), num }; }
// horizontal bars. rows: [[label, value, shown, colour]]. returns {el, bars}; grow with ds.grow
export function hbars(rows, o = {}) {
  const max = o.max ?? Math.max(...rows.map(r => r[1]));
  const R = rows.map(([lab, v, shown, c]) => { const pct = v / max * (o.span ?? 78); const bar = h('i', { style: { width: pct + '%', '--c': c ?? GREY } }); return { row: h('div', { class: 'ds-hbar' }, h('span', { text: lab }), h('div', {}, bar, h('em', { text: shown ?? String(v), style: { left: `calc(${pct}% + 16px)` } }))), bar }; });
  return { el: h('div', { class: 'ds-hbars', style: { width: (o.w ?? 920) + 'px' } }, R.map(r => r.row)), bars: R.map(r => r.bar), rows: R.map(r => r.row) };
}
export function grow(s, B, at, o = {}) { const t = s.at(at); B.bars.forEach((b, i) => s.node(b).fromTo(t + i * (o.gap ?? 0.15), { sx: 0 }, { sx: 1 }, { dur: 0.8, ease: 'glide' })); B.rows.forEach((r, i) => s.node(r.querySelector('em')).in(t + i * (o.gap ?? 0.15) + 0.5, 'fade')); }
export function install(E) { }
