// 3D Story kit. import * as ds from '/blz/styles/3d-story/kit.js'
// The HD 3D shots are rendered in Blender (node blizmatt/tools/blz.mjs blender render <project> <shot.py>) into the project's
// footage; this kit puts them on screen with a slow push and adds the story layer: bold captions with the key word on a lime
// box, pill labels pinned beside things (positions from footage/<shot>/anchors.json), rings, arrows, counters and bursts.
import { h, md } from '/blz/engine/dom.js';
import { footage } from '/blz/engine/footage.js';
import { particles } from '/blz/engine/particles.js';

// a rendered 3D shot filling the frame, with a slow push-in. o: {at, start, rate, push (zoom at the end), dur, dim, from}
export function shot(s, name, o = {}) {
  const n = footage(s, name, { at: o.at ?? 's', start: o.start, rate: o.rate, fit: 'cover', dim: o.dim ?? 0.14, z: 0 });
  if (o.push !== false) { n.set(o.at ?? 's', { scale: o.from ?? 1 }); n.to(o.at ?? 's', { scale: o.push ?? 1.05 }, { dur: o.dur ?? 3.2, ease: 'linear' }); }
  return n;
}
// big title text in the captions' look (the *key word* sits on a lime box): o: {size: 'small'|'big', look: 'box' (default) | 'outline'}
export const say = (text, o = {}) => h('div', { class: ['ds-say', o.size, o.look === 'outline' && 'outline'], html: md(text) });
// a pill label pinned beside a thing in the shot (dark glass, a coloured dot, spaced capitals): o: {dot: 'red'|'blue'|'green'|'yellow'|'#hex'}
const DOTS = { red: '#FF453A', blue: '#3AA0FF', green: '#32D74B', yellow: '#FFD60A', lime: '#C9F23A', orange: '#FF9F0A' };
export const pill = (text, o = {}) => { const el = h('div', { class: 'ds-pill', html: `<i></i>${md(text)}` }); el.style.setProperty('--dot', DOTS[o.dot] || o.dot || DOTS.red); return el; };
export const label = (text, o = {}) => h('div', { class: ['ds-label', o.color], html: md(text) });
export const chip = (text) => h('div', { class: 'ds-chip', html: md(text) });
export const count = (text = '0') => h('div', { class: 'ds-count', text });
// a red ring on a spot of the shot (frame px)
export function ring(s, at, x, y, o = {}) {
  const sz = o.size ?? 300, n = s.add(h('div', { class: 'ds-ring', style: { width: sz + 'px', height: sz + 'px' } }), { x, y, z: 8 });
  n.hide(); n.set(at, { opacity: 1 }); n.from(at, { scale: 1.8 }, { dur: 0.3, ease: 'snap' }); n.idle('breathe', { amp: 0.04, period: 0.9 }); s.sfx(at, 'pop', { gain: 0.6 });
  if (o.until != null) n.out(o.until, 'fade');
  return n;
}
// a hand-drawn arrow from (x0, y0) to (x1, y1), white with a black outline, drawn on
export function arrow(s, at, x0, y0, x1, y1, o = {}) {
  const mx = (x0 + x1) / 2 + (o.bend ?? 0.25) * (y1 - y0), my = (y0 + y1) / 2 - (o.bend ?? 0.25) * (x1 - x0), a = Math.atan2(y1 - my, x1 - mx), L = 46;
  const head = `M${(x1 - L * Math.cos(a - 0.5)).toFixed(1)} ${(y1 - L * Math.sin(a - 0.5)).toFixed(1)} L${x1} ${y1} L${(x1 - L * Math.cos(a + 0.5)).toFixed(1)} ${(y1 - L * Math.sin(a + 0.5)).toFixed(1)}`;
  const d = `M${x0} ${y0} Q${mx.toFixed(1)} ${my.toFixed(1)} ${x1} ${y1}`;
  const sv = h('svg', { class: 'b-draw', viewBox: '0 0 1080 1920', width: 1080, height: 1920, fill: 'none', 'stroke-linecap': 'round', 'stroke-linejoin': 'round' });
  sv.innerHTML = `<path pathLength="1" d="${d}" stroke="#000" stroke-width="26"/><path pathLength="1" d="${head}" stroke="#000" stroke-width="26"/><path pathLength="1" d="${d}" stroke="${o.color ?? '#fff'}" stroke-width="13"/><path pathLength="1" d="${head}" stroke="${o.color ?? '#fff'}" stroke-width="13"/>`;
  const n = s.add(sv, { x: 0, y: 0, anchor: 'tl', z: 8 }); n.fromTo(at, { draw: 0 }, { draw: 1 }, { dur: o.dur ?? 0.4, ease: 'out-cubic' }); s.sfx(at, 'swipe', { gain: 0.5 });
  if (o.until != null) n.out(o.until, 'fade');
  return n;
}
// a white flash + a quick punch-in on the beat (the "impact" cut)
export function punch(s, at, o = {}) {
  const f = s.add(h('div', { style: { width: '1080px', height: '1920px', background: '#fff' } }), { x: 0, y: 0, anchor: 'tl', z: 30 });
  f.hide(); f.set(at, { opacity: o.flash ?? 0.55 }); f.to(at, { opacity: 0 }, { dur: 0.22, ease: 'out-quad' }); s.camera.kick(at, { zoom: o.zoom ?? 1.08 }); s.sfx(at, o.sound ?? 'impact', { gain: 0.6 });
  return f;
}
export const confetti = (s, at, o = {}) => particles.confetti(s, { at, y: 1500, count: 120, ...o });

export function install(E) {
  // 'punch': text punches in big and settles (on top of 3D shots)
  E.registerIn('punch', (n, at, o = {}) => { n.from(at, { scale: o.from ?? 1.6, opacity: 0 }, { dur: o.dur ?? 0.28, ease: 'snap' }); });
}
