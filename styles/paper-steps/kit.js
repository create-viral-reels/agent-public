// Paper Steps kit. import * as ps from '/blz/styles/paper-steps/kit.js'
import { h, md } from '/blz/engine/dom.js';
import { icon } from '/blz/engine/icons.js';
import { ui } from '/blz/engine/ui.js';
import { rng } from '/blz/engine/core.js';

export const step = (n, total) => h('div', { class: 'ps-step', text: `Step ${n} / ${total}` });
export const brand = (t = 'blizmatt') => h('div', { class: 'ps-brand', 'data-deco': '', text: t });   // a watermark on the skyline
// faint line-art skyline along the bottom (original, procedural)
export function skyline(o = {}) {
  const r = rng(o.seed ?? 3), W = 1080, base = o.h ?? 300; let x = -10, d = '';
  while (x < W + 10) { const w = 50 + r() * 110, hh = 60 + r() * (base - 60); d += `M${x.toFixed(0)} ${base} V${(base - hh).toFixed(0)} H${(x + w).toFixed(0)} V${base} `;
    for (let wy = base - hh + 24; wy < base - 20; wy += 34) for (let wx = x + 14; wx < x + w - 18; wx += 28) d += `M${wx.toFixed(0)} ${wy.toFixed(0)} h12 `;
    x += w + 6 + r() * 14; }
  const s = h('svg', { class: 'ps-skyline', viewBox: `0 0 ${W} ${base}`, width: W, height: base, fill: 'none', stroke: 'currentColor', 'stroke-width': 2.5, 'data-deco': '' });
  s.innerHTML = `<path d="${d}"/>`; return s;
}
// rows like a file list: ps.rows(['Documents', 'Downloads'])
export const rows = (items) => h('div', { style: { display: 'flex', flexDirection: 'column', gap: '12px' } }, items.map(t => h('div', { class: 'ps-row' }, h('i', { class: 'sq' }), h('span', { html: md(t) }))));
// app card with a download button (+ progress / installed pill you can reveal)
export function appCard(name = 'Your app', sub = 'desktop app', o = {}) {
  const btn = ui.button('Download', { tone: 'accent', size: 'sm' }); const bar = ui.progress({ w: 380 }); const ok = h('div', { class: 'ps-ok' }, icon('check', { size: 30, stroke: 3 }), h('span', { text: o.done ?? 'Installed' }));
  const el = h('div', { class: 'ps-app' }, h('div', { class: 'ps-app-ic' }, icon(o.icon ?? 'sparkle', { size: 64 })), h('div', {}, h('b', { text: name }), h('small', { text: sub }), h('div', { style: { marginTop: '18px', display: 'flex', flexDirection: 'column', gap: '16px', alignItems: 'flex-start' } }, btn, bar, ok)));
  return { el, btn, bar, ok };
}
// "Good to know" can / can't cards
export const canCant = (can = [], cant = [], o = {}) => h('div', { class: 'ps-cards' }, h('div', { class: 'ps-card' }, h('h5', { text: o.yes ?? 'It can' }), ...can.map(t => h('div', { html: md(t) }))), h('div', { class: 'ps-card no' }, h('h5', { text: o.no ?? 'It can’t' }), ...cant.map(t => h('div', { html: md(t) }))));
export function install(E) { }
