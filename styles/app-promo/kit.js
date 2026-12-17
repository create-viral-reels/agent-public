// App Promo kit. import * as ap from '/blz/styles/app-promo/kit.js'
import { h, md } from '/blz/engine/dom.js';
import { icon } from '/blz/engine/icons.js';
import { ui } from '/blz/engine/ui.js';

// capsule that expands open: s.add(ap.capsule('Skipping the gym'), ...).in(at, 'capsule')
export const capsule = (text, o = {}) => h('div', { class: 'ap-capsule' + (o.blue ? ' blue' : '') }, o.icon && icon(o.icon, { size: 44, stroke: 2.4 }), h('span', { html: md(text) }));
// big extruded 3D word (stacked shading)
export const word3d = (text, o = {}) => h('div', { class: 'ap-x3d', style: { fontSize: (o.size ?? 300) + 'px' }, text });
// log card: title + rows (icon, label) with checks; returns {el, rows, bar}
export function log(title, items, o = {}) {
  const rows = items.map(([ic, label]) => h('div', { class: 'ap-row' }, h('span', { class: 'ic' }, icon(ic, { size: 36, stroke: 2.4 })), h('span', { text: label }), h('span', { class: 'ck' }, icon('check', { size: 40, stroke: 3 }))));
  const bar = h('i'); const el = h('div', { class: 'ap-log' }, h('h4', { text: title }), ...rows, h('small', { text: o.progress ?? 'Weekly progress', style: { fontFamily: 'Inter', fontWeight: 600, fontSize: '26px', color: '#7D8BA3' } }), h('div', { class: 'ap-stripe' }, bar));
  return { el, rows, bar };
}
// dashed design-tool guides with ✦ sparkles at two intersections
export function guides(x1 = 160, x2 = 920, y1 = 880, y2 = 1040) {
  const s = h('svg', { class: 'ap-guides', viewBox: '0 0 1080 1920', width: 1080, height: 1920, 'data-deco': '' });
  const star = (x, y) => `<path d="M${x} ${y - 38} C ${x + 4} ${y - 6}, ${x + 6} ${y - 4}, ${x + 38} ${y} C ${x + 6} ${y + 4}, ${x + 4} ${y + 6}, ${x} ${y + 38} C ${x - 4} ${y + 6}, ${x - 6} ${y + 4}, ${x - 38} ${y} C ${x - 6} ${y - 4}, ${x - 4} ${y - 6}, ${x} ${y - 38} Z" fill="#0F1E36"/>`;
  s.innerHTML = `<line x1="${x1}" y1="0" x2="${x1}" y2="1920"/><line x1="${x2}" y1="0" x2="${x2}" y2="1920"/><line x1="0" y1="${y1}" x2="1080" y2="${y1}"/><line x1="0" y1="${y2}" x2="1080" y2="${y2}"/>${star(x1, y1)}${star(x2, y2)}`;
  return s;
}
export const handle = (name, o = {}) => h('div', { class: 'ap-handle' }, ui.avatar({ initials: o.initials ?? name.replace('@', '')[0].toUpperCase(), size: 150, ring: true, color: o.color ?? 'linear-gradient(135deg,#3B82F6,#22C55E)' }), h('span', { text: name }));
export function install(E) {
  // capsule entrance: a small pill that stretches open (width reveal) with a spring
  E.registerIn('capsule', (n, at, o = {}) => { n.from(at, { sx: 0.22, opacity: 0 }, { dur: o.dur ?? 0.6, ease: 'pop' }); n.from(at, { clipR: 30, clipL: 30 }, { dur: o.dur ?? 0.55, ease: 'swift' }); });
  // 3D card fly-in with tilt
  E.registerIn('card3d', (n, at, o = {}) => { n.persp(1600); n.from(at, { rx: 32, ry: -18, y: 220, opacity: 0, scale: 0.9 }, { dur: o.dur ?? 0.8, ease: 'swift' }); });
}
