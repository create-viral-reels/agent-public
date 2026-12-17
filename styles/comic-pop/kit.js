// Comic Pop kit. import * as cp from '/blz/styles/comic-pop/kit.js'
import { h, md, svg } from '/blz/engine/dom.js';
import { icon as lineIcon } from '/blz/engine/icons.js';
import { narrator } from '/blz/engine/characters.js';
import { particles } from '/blz/engine/particles.js';

export const YELLOW = '#FFD43B', RED = '#FF3B30', BLUE = '#2E7CF6', MAGENTA = '#FF3EA5', CYAN = '#2EC4F1';

// a comic panel: thick border, hard shadow, halftone shading. o: {w, h, bg, rays}. Content goes in .slot
export function panel(o = {}) { const slot = h('div', { class: 'cp-slot' }); const el = h('div', { class: 'cp-panel' + (o.rays ? ' rays' : ''), style: { width: (o.w ?? 1000) + 'px', height: (o.h ?? 700) + 'px', '--pbg': o.bg ?? CYAN } }, slot); return { el, slot }; }
// speech bubble with a tail. o: {tail: 'bl'|'br'|'b'|'tl'|'tr', w, shout (boxy, comic font)}
export function bubble(text, o = {}) {
  const t = o.tail ?? 'bl', pos = { bl: 'left:18%;bottom:-58px', br: 'right:18%;bottom:-58px', b: 'left:45%;bottom:-58px', tl: 'left:18%;top:-58px;transform:scaleY(-1)', tr: 'right:18%;top:-58px;transform:scaleY(-1)' }[t];
  const flip = t === 'br' || t === 'tr';
  const tail = svg('0 0 70 70', `<path d="M8 0 L${flip ? 60 : 10} 66 L44 0" fill="#fff" stroke="#111" stroke-width="7" stroke-linejoin="round"/><rect x="5" y="-8" width="45" height="12" fill="#fff"/>`, { class: 'cp-tail', style: pos });
  return h('div', { class: 'cp-bubble' + (o.shout ? ' shout' : ''), style: { width: o.w ? o.w + 'px' : undefined } }, h('span', { html: md(text) }), tail);
}
// starburst sound effect ("POW!"). o: {color, size, points, text size}
export function burst(text, o = {}) {
  const S = o.size ?? 380, n = o.points ?? 14, pts = [];
  for (let i = 0; i < n * 2; i++) { const a = (i / (n * 2)) * Math.PI * 2 - Math.PI / 2, r = i % 2 ? 0.62 + ((i * 37) % 7) / 60 : 1; pts.push(`${(50 + Math.cos(a) * 50 * r).toFixed(1)},${(50 + Math.sin(a) * 50 * r).toFixed(1)}`); }
  const shape = svg('0 0 100 100', `<polygon points="${pts.join(' ')}" fill="#111" transform="translate(3 3)"/><polygon points="${pts.join(' ')}" fill="${o.color ?? YELLOW}" stroke="#111" stroke-width="2.4" stroke-linejoin="round"/>`, { width: S, height: S, preserveAspectRatio: 'none' });
  return h('div', { class: 'cp-burst', style: { width: S + 'px', height: S + 'px' } }, shape, h('b', { text, style: { fontSize: (o.font ?? Math.round(S * 0.24)) + 'px', color: o.ink ?? '#fff' } }));
}
export const caption = (text) => h('div', { class: 'cp-caption', html: md(text) });
// giant onomatopoeia / title word with outline and hard shadow
export const word = (text, o = {}) => h('div', { class: 'cp-word', text, style: { '--c': o.color ?? YELLOW, fontSize: (o.size ?? 150) + 'px' } });
// a big icon with a hard comic shadow
export const icon = (name, o = {}) => h('div', { class: 'cp-icon' }, lineIcon(name, { size: o.size ?? 260, stroke: o.stroke ?? 2.2 }));
// the hero (shared original narrator) placed inside a panel. o: {x, y (panel coords, feet), scale, pose, look...}
export function hero(s, P, o = {}) {
  const N = narrator(s, { x: o.x ?? 300, y: o.y ?? 760, scale: o.scale ?? 0.8, top: o.top ?? '#FF3B30', top2: o.top2 ?? '#FFD43B', outline: '#111', line: 6, pose: o.pose ?? 'idle', ...o.look });
  (P.slot || P).appendChild(N.el); return N;
}
// radial speed lines behind something (frame coords)
export const speed = (s, x, y, at, o = {}) => particles.burst(s, { at, x, y, color: o.color ?? '#111', count: o.count ?? 26, r0: o.r0 ?? 170, dur: o.dur ?? 0.5, width: o.width ?? 10 });
export function install(E) {
  // 'smash': grows from nothing with a twist and overshoot (bursts, words, bubbles)
  E.registerIn('smash', (n, at, o = {}) => { const r = n.__base.rotate || 0; n.from(at, { scale: o.from ?? 0.05, rotate: r - (o.twist ?? 18) }, { dur: o.dur ?? 0.38, ease: 'spring(0.5)' }); n.from(at, { opacity: 0 }, { dur: 0.06, ease: 'linear' }); if (o.sfx !== false) n.scene.sfx(n.at(at), o.sound ?? 'impact', { gain: 0.6 }); });
}
