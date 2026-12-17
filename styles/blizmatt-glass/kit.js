// Blizmatt Glass kit. import * as bg from '/blz/styles/blizmatt-glass/kit.js'
import { h, md } from '/blz/engine/dom.js';
import { icon } from '/blz/engine/icons.js';
import { particles } from '/blz/engine/particles.js';

// warm light behind the glass: slow rays + blurred orange orbs (so the frosted glass has something to blur)
export function glow(s, o = {}) {
  particles.rays(s, { x: 540, y: o.y ?? 2050, count: 12, color: '255,120,50', alpha: o.rays ?? 0.12, len: 2300, speed: 0.04 });
  (o.orbs ?? [[220, 640, 260, '#FF6A2A'], [860, 1180, 300, '#FFB35C'], [420, 1500, 220, '#FF4E1A']]).forEach(([x, y, r, c], i) => {
    s.add(h('div', { class: 'bg-orb', 'data-deco': '', style: { width: r * 2 + 'px', height: r * 2 + 'px', background: `radial-gradient(circle, ${c}, transparent 68%)`, opacity: o.orbAlpha ?? 0.55 } }), { x, y }).float({ amp: 40, period: 6 + i, phase: i * 0.2 });
  });
}
export const mono = (t) => h('div', { class: 'bg-mono', html: md(t) });
export const tag = (t) => h('div', { class: 'bg-tag', html: md(t) });
// dark frosted glass card with a slot
export function glass(o = {}) { const body = h('div', { class: 'b-card-body' }); const el = h('div', { class: 'b-card bg-glass', style: { width: (o.w ?? 860) + 'px', padding: (o.pad ?? 48) + 'px' } }, o.title && h('div', { class: 'b-card-title', html: md(o.title) }), body); return { el, slot: body }; }
// isometric exploded stack of layers (bottom -> top). returns {el, layers}; explode with layer nodes' z
export function stack(labels = ['Script', 'Voice', 'Motion', 'Music'], o = {}) {
  const layers = labels.map((l, i) => h('div', { class: 'bg-layer' + (i === labels.length - 1 ? ' hot' : '') }, icon(o.icons?.[i] ?? ['file-text', 'mic', 'sparkle', 'music', 'type', 'layers'][i % 6], { size: 54, stroke: 2 }), h('span', { html: md(l) })));
  // the outer wrapper is what the engine positions; the inner element keeps its isometric CSS rotation
  return { el: h('div', { style: { width: '560px', height: '360px' } }, h('div', { class: 'bg-stack' }, layers)), layers };
}
// receipt / invoice card: rows [[label, value]], total
export const receipt = (title, rows, total) => h('div', { class: 'bg-receipt' }, h('h5', { text: title }), ...rows.map(([a, b]) => h('div', { class: 'row' }, h('span', { html: md(a) }), h('span', { html: md(b) }))), h('div', { class: 'tot' }, h('span', { text: 'Total' }), h('span', { text: total })));
export function install(E) { }
