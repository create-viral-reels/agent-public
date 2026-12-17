// Swiss Grid kit. import * as sg from '/blz/styles/swiss-grid/kit.js'
import { h, md } from '/blz/engine/dom.js';

export const COL = 1080 / 12;          // 90 px columns
export const X = (col) => Math.round(col * COL);   // grid helpers: x of column n (0-12)
export const Y = (row) => Math.round(row * 80);    // 24 rows of 80 px
// faint 12-column grid that draws on (put first, or in a layer:'under' scene)
export function grid(s, o = {}) {
  const svgEl = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); svgEl.setAttribute('class', 'sg-grid'); svgEl.setAttribute('viewBox', '0 0 1080 1920'); svgEl.setAttribute('width', 1080); svgEl.setAttribute('height', 1920);
  let inner = ''; for (let c = 1; c < 12; c++) inner += `<line class="b-draw" pathLength="1" x1="${X(c)}" y1="0" x2="${X(c)}" y2="1920"/>`; for (let r = 1; r < 24; r += 3) inner += `<line class="b-draw" pathLength="1" x1="0" y1="${Y(r)}" x2="1080" y2="${Y(r)}"/>`;
  svgEl.innerHTML = inner; const n = s.add(h('div', { 'data-deco': '' }, svgEl), { x: 0, y: 0, anchor: 'tl', z: 0 });
  if (o.at != null) n.findAll('line').forEach((l, i) => l.draw(s.at(o.at) + i * 0.025, { dur: 0.5 }));
  return n;
}
export const num = (n, o = {}) => h('div', { class: 'sg-num', style: { fontSize: o.size ? o.size + 'px' : undefined, color: o.color }, text: String(n).padStart(2, '0') });
export const red = (w = 180, hh = w) => h('div', { class: 'sg-red', style: { width: w + 'px', height: hh + 'px' } });
export const rule = (w = 720) => h('div', { class: 'sg-rule', style: { width: w + 'px' } });
export const note = (src) => h('div', { class: 'sg-note', html: md(src) });
export const aa = (a = 'A', b = 'a') => h('div', { class: 'sg-aa' }, a, h('span', { text: b }));
export const circle = (d = 300) => h('div', { class: 'sg-circle', style: { width: d + 'px', height: d + 'px' } });
export const item = (n, text) => h('div', { class: 'sg-item' }, h('small', { text: String(n).padStart(2, '0') }), h('span', { html: md(text) }));
export function install(E) { }
