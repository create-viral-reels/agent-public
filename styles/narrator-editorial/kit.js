// Narrator Editorial kit. import * as ne from '/blz/styles/narrator-editorial/kit.js'
import { h, md } from '/blz/engine/dom.js';
import { ui } from '/blz/engine/ui.js';
import { narrator as makeNarrator } from '/blz/engine/characters.js';

// mono header row: "// 01 · the result first"  ...  "your brand"
export const header = (left, right = '') => h('div', { class: 'ne-head', 'data-deco': '' }, h('span', { text: left }), h('span', { text: right }));
// karaoke headline top-left: upcoming words ghost grey, each turns ink when spoken (needs a voice; demo falls back to a steady pace)
export function headline(s, text, o = {}) {
  const n = s.add(ui.title(text, { size: o.size ?? 'm', cls: 'b-ghost', w: o.w ?? 900 }), { x: o.x ?? 64, y: o.y ?? 230, anchor: 'tl' });
  n.spoken({ ghost: true, from: o.from });
  return n;
}
// the presenter (original character). style defaults come from style.json "narrator"; user look from reel.json "narrator"
export function narrator(s, o = {}) { const d = s.engine.style.narrator || {}, user = s.engine.cfg.narrator || {}; return makeNarrator(s, { x: d.x ?? 820, y: 1960, scale: d.scale ?? 0.95, ...(d.default || {}), ...user, ...o }); }
export const badge = (n, o = {}) => h('div', { class: 'ne-badge' + (o.small ? ' ne-badge-sm' : ''), text: String(n) });
export function podium(n = 5, active = 3) { const els = Array.from({ length: n }, (_, i) => h('div', { class: i + 1 === active ? 'on' : '', style: { height: `${120 + i * 70}px` }, text: String(i + 1) })); return { el: h('div', { class: 'ne-podium' }, els), bars: els }; }
// score card: number rolls from -> to, then a PASS stamp
export function score(label = 'motion score', o = {}) { const num = h('b', { text: '0.0' }); const el = h('div', { class: 'ne-score' }, h('small', { text: label }), h('div', {}, num, h('span', { text: ` /${o.max ?? 10}` }))); return { el, num }; }
export const tag = (k, v) => h('div', { class: 'ne-tag' }, h('span', { text: k }), h('b', { html: md(String(v)) }));
export function install(E) { }
