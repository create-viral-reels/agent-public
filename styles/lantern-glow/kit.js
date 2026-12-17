// Lantern Glow kit. import * as lg from '/blz/styles/lantern-glow/kit.js'
import { h, md } from '/blz/engine/dom.js';
import { icon } from '/blz/engine/icons.js';
import { particles } from '/blz/engine/particles.js';
import { sketchPad } from '/blz/engine/sketch.js';

export const TILE_COLORS = ['#3D4A3A', '#3B2A45', '#2F3B4E', '#5A3A2A'];
// cream price/label tag hanging on a string: add with s.add(lg.tag(...)) then .in(at, 'swing')
// one hanging tag reads as one label (its small line + word), also for blz check
export const tag = (text, o = {}) => h('div', { class: 'lg-tag', 'data-qa': '' }, o.string !== false && h('i', { class: 'lg-string' }), o.small && h('small', { text: o.small }), h('span', { html: md(text) }));
// chunky golden label ("FREE", "SAVED")
export const label = (text) => h('div', { class: 'lg-label', html: md(text), 'data-rot': -4 });
// open book: two pages with headings and lines (or a handwritten script line)
export function book(left = 'Chapter', right = 'Notes', o = {}) {
  const page = (cls, title, script) => h('div', { class: 'lg-page ' + cls }, h('h4', { text: title }), script ? h('div', { class: 'lg-script', html: md(script) }) : null, h('i'), h('i'), h('i'), h('i'), h('i'));
  return h('div', { class: 'lg-book' }, page('l', left, o.leftScript), page('r', right, o.rightScript));
}
// wooden drawers. Returns {el, drawers: [elements]} so you can slide each one out
export function drawers(labels = ['Ideas', 'Reels', 'Posts'], o = {}) {
  const ds = labels.map(l => h('div', { class: 'lg-drawer', html: md(l) }));
  return { el: h('div', { class: 'lg-drawers' }, h('div', { class: 'lg-drawers-top', text: o.title ?? 'PAGE BRAIN' }), ...ds), drawers: ds };
}
// honey jar; animate s.node(jar.honey).fromTo(at, {'--p': 0}, {'--p': 80})
export function jar(text = 'Taste') { const honey = h('div', { class: 'lg-jar-honey' }); return { el: h('div', { class: 'lg-jar' }, h('div', { class: 'lg-jar-lid' }), h('div', { class: 'lg-jar-body' }, honey), h('div', { class: 'lg-jar-label', text })), honey }; }
// muted icon tile with a gold line icon
export const tile = (name, i = 0) => h('div', { class: 'lg-tile', style: { background: TILE_COLORS[i % TILE_COLORS.length] } }, icon(name, { size: 84, stroke: 1.8 }));
// gold strike-through X over an element area (drawn on): lg.crossOut(s, x, y, w, h, at)
export function crossOut(s, x, y, w, hh, at, o = {}) { const pad = sketchPad(s, { stroke: '#E9B85C', width: o.width ?? 12, z: 6, seed: o.seed ?? 4 }); const a = pad.line(x, y, x + w, y + hh), b = pad.line(x + w, y, x, y + hh); a.draw(at, { dur: 0.3 }); b.draw(s.at(at) + 0.22, { dur: 0.3 }); return [a, b]; }
// sparkle dust burst around a point at a moment
export function magic(s, x, y, at, o = {}) { s.sfx(at, 'sparkle', { gain: 0.8 }); return particles.sparkles(s, { area: [x - (o.w ?? 300), y - (o.h ?? 240), (o.w ?? 300) * 2, (o.h ?? 240) * 2], count: o.count ?? 22, color: '#FFD98A', size: 14, from: at, to: s.at(at) + (o.dur ?? 1.6), rise: true }); }
export function install(E) { }
