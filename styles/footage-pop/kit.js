// Footage Pop kit. import * as fp from '/blz/styles/footage-pop/kit.js'
// Add the user's clip first:  node blizmatt/tools/blz.mjs footage add <project> <video> --name clip
import { h, md, svg } from '/blz/engine/dom.js';
import { icon } from '/blz/engine/icons.js';
import { footage } from '/blz/engine/footage.js';

export const YELLOW = '#FFE14D', PINK = '#FF4FA3', BLUE = '#3D7BFF', GREEN = '#39D98A';

// full-screen clip (slightly darkened for legible captions). o: footage options {at, start, rate, loop, dim, fit, position}
export const clip = (s, name, o = {}) => footage(s, name, { dim: 0.32, ...o });
// jump-cut zoom "punch" on a beat (the camera holds the zoom until the next punch or reset)
export function punch(s, at, zoom = 1.14, o = {}) { s.camera.set(at, { zoom, x: o.x ?? 0, y: o.y ?? 0 }); if (o.sfx) s.sfx(at, o.sfx); return s.camera; }
export const unpunch = (s, at) => s.camera.set(at, { zoom: 1, x: 0, y: 0 });
// die-cut sticker label. o: {bg, color, icon}
export const sticker = (text, o = {}) => h('div', { class: 'fp-sticker', style: { '--sbg': o.bg ?? YELLOW, '--sfg': o.color ?? '#111' } }, o.icon && icon(o.icon, { size: 56, stroke: 2.6 }), h('span', { text }));
export const round = (ic, o = {}) => h('div', { class: 'fp-round', style: { '--sbg': o.bg ?? PINK } }, icon(ic, { size: 84, stroke: 2.4, fill: o.fill }));
// counter sticker. returns {el, num}; count with s.node(C.num).count(at, to, {...})
export function counter(value, label, o = {}) { const num = h('b', { text: value }); return { el: h('div', { class: 'fp-counter', style: { '--sbg': o.bg ?? PINK } }, h('i', {}, icon(o.icon ?? 'user', { size: 50, stroke: 2.4 })), h('div', {}, num, h('span', { text: label }))), num }; }
// name tag for talking heads
export const lower = (name, sub, o = {}) => h('div', { class: 'fp-lower' }, h('i', { text: o.initial ?? name[0] }), h('div', {}, h('b', { text: name }), sub && h('span', { text: sub })));
// silent-reel captions (when there is no voice to drive real captions): the words come in chunks of o.max (3),
// each chunk pops in and the current word gets the yellow pill. words: ['I', 'posted', ...]. o: {gap, max, y, x, hold}
export function say(s, words, at, o = {}) {
  const t0 = s.at(at), gap = o.gap ?? 0.28, max = o.max ?? 3, nodes = [];
  for (let c = 0; c * max < words.length; c++) {
    const part = words.slice(c * max, c * max + max), spans = part.map(w => h('span', { text: w }));
    const a0 = t0 + c * max * gap, last = (c + 1) * max >= words.length, a1 = last ? a0 + part.length * gap + (o.hold ?? 1e6) : a0 + part.length * gap;
    const n = s.add(h('div', { class: 'fp-say' }, spans), { x: o.x ?? 540, y: o.y ?? 1180 });
    n.hide().in(a0, 'pop'); if (!last) n.set(a1, { opacity: 0 });
    spans.forEach((sp, i) => { const a = a0 + i * gap; s.node(sp).on(a, 'now').on(a + gap, null); });
    nodes.push(n);
  }
  return nodes;
}
// reel progress bar across the top (put it in a layer:'over' scene)
export function progress(s, o = {}) { const bar = h('i'); const n = s.add(h('div', { class: 'fp-progress' }, bar), { x: 540, y: o.y ?? 6 }); s.node(bar).fromTo(0, { '--p': 0 }, { '--p': 1 }, { dur: s.engine.duration || o.dur || 10, ease: 'linear' }); return n; }
// curved arrow sticker. o: {color, rotate, flip}
export function arrow(o = {}) {
  const c = o.color ?? '#fff';
  return svg('0 0 220 160', `<path d="M20 130 C 50 40, 130 20, 190 40" fill="none" stroke="#111" stroke-width="22" stroke-linecap="round"/><path d="M150 18 L 196 40 L 160 78" fill="none" stroke="#111" stroke-width="22" stroke-linecap="round" stroke-linejoin="round"/>
<path d="M20 130 C 50 40, 130 20, 190 40" fill="none" stroke="${c}" stroke-width="12" stroke-linecap="round"/><path d="M150 18 L 196 40 L 160 78" fill="none" stroke="${c}" stroke-width="12" stroke-linecap="round" stroke-linejoin="round"/>`, { class: 'fp-arrow', width: 220, height: 160, style: o.flip ? 'transform: scaleX(-1)' : '' });
}
// a pointing hand that slides in to (x, y) (fingertip) and taps n times. returns the node
export function hand(s, x, y, at, o = {}) {
  const shapes = '<rect x="46" y="6" width="26" height="78" rx="13"/><rect x="26" y="60" width="78" height="70" rx="24"/><ellipse cx="26" cy="92" rx="13" ry="24" transform="rotate(-28 26 92)"/><circle cx="76" cy="66" r="13"/><circle cx="94" cy="74" r="12"/>';
  const el = svg('0 0 130 150', `<g fill="#111" stroke="#111" stroke-width="12" stroke-linejoin="round">${shapes}</g><g fill="#fff">${shapes}</g><path d="M50 108 h36" stroke="#e5e5e5" stroke-width="5" stroke-linecap="round"/>`, { class: 'fp-hand', width: o.size ?? 130, height: Math.round((o.size ?? 130) * 150 / 130) });
  const n = s.add(el, { x: x + 4, y: y + 70, anchor: 'c', z: 9 }); const t = s.at(at), taps = o.taps ?? 2;
  n.hide().set(t, { opacity: 1 }).fromTo(t, { x: 260, y: 300 }, { x: 0, y: 0 }, { dur: 0.45, ease: 'swift' });
  for (let k = 0; k < taps; k++) { const a = t + 0.5 + k * 0.38; n.to(a, { scale: 0.86 }, { dur: 0.09, ease: 'out-quad' }).to(a + 0.09, { scale: 1 }, { dur: 0.2, ease: 'pop' }); s.sfx(a, 'click', { gain: 0.6 });
    const r = s.add(h('div', { class: 'fp-ring', 'data-deco': '' }), { x, y, z: 8 }); r.hide().fromTo(a, { scale: 0.3, opacity: 0.9 }, { scale: 1.6, opacity: 0 }, { dur: 0.45, ease: 'out-quad' }); }
  if (o.out != null) n.out(o.out, 'fade');
  return n;
}
export function install(E) { }
