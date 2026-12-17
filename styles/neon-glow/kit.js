// Neon Glow kit. import * as ng from '/blz/styles/neon-glow/kit.js'
import { h, svg } from '/blz/engine/dom.js';
import { icon as lineIcon } from '/blz/engine/icons.js';

export const PINK = '#FF3EA5', CYAN = '#3EF0FF', GOLD = '#FFD23E', GREEN = '#3EFF8B', VIOLET = '#A35CFF';

// the brick wall (put it in a layer:'under' scene)
export const wall = (s) => s.add(h('div', { class: 'ng-wall', 'data-deco': '' }), { x: 540, y: 960 });
// coloured light spilling onto the bricks behind a sign; it switches on with the sign at `at`. Add it BEFORE the sign.
export function light(s, x, y, o = {}) {
  const w = o.w ?? 760, hh = o.h ?? 420, a = o.alpha ?? 0.5;
  const n = s.add(h('i', { class: 'ng-spill', 'data-deco': '', style: { width: w + 'px', height: hh + 'px', background: `radial-gradient(closest-side, ${o.color ?? PINK}, transparent)` } }), { x, y });
  n.base({ opacity: a });
  if (o.at != null) { const t = s.at(o.at); n.hide(); for (const [dt, v] of [[0, 0.8], [0.05, 0.1], [0.11, 0.7], [0.16, 0], [0.27, 1], [0.33, 0.3], [0.4, 1]]) n.set(t + dt, { opacity: v * a }); }
  return n;
}
// a neon sign. o: {color, size, tube (outline glass tube), script (italic serif)}
export const sign = (text, o = {}) => h('div', { class: 'ng-sign' + (o.tube ? ' tube' : '') + (o.script ? ' script' : ''), text, style: { '--c': o.color ?? PINK, fontSize: (o.size ?? 140) + 'px' } });
// a neon line icon that can draw itself on (s.node(el).fromTo(at, {draw: 0}, {draw: 1}) or ng.drawOn)
export function icon(name, o = {}) { const el = lineIcon(name, { size: o.size ?? 220, stroke: o.stroke ?? 1.4, draw: true }); el.classList.add('ng-icon'); el.style.setProperty('--c', o.color ?? CYAN); return el; }
// a neon tube rectangle (rounded), drawn with --draw. o: {w, h, r, color}
export function frame(o = {}) {
  const w = o.w ?? 900, hh = o.h ?? 600, r = o.r ?? 60;
  const el = svg(`0 0 ${w} ${hh}`, `<rect x="6" y="6" width="${w - 12}" height="${hh - 12}" rx="${r}" pathLength="1"/>`, { class: 'ng-frame', width: w, height: hh });
  el.style.setProperty('--c', o.color ?? VIOLET); return el;
}
// an outlined neon pill label
export const tag = (text, o = {}) => h('div', { class: 'ng-tag', text, style: { '--c': o.color ?? GREEN } });
// an icon with a sign under it
export const item = (name, label, color = CYAN) => h('div', { class: 'ng-item' }, icon(name, { color, size: 180 }), sign(label, { color, size: 54 }));

// switch a sign on like a real tube: a few uneven flickers, then steady (with a buzz)
export function flicker(s, node, at, o = {}) {
  const t = s.at(at), seq = o.seq ?? [[0, 0.9], [0.05, 0.1], [0.11, 0.8], [0.16, 0.05], [0.27, 1], [0.33, 0.35], [0.4, 1]];
  node.hide(); for (const [dt, v] of seq) node.set(t + dt, { opacity: v });
  if (o.sfx !== false) s.sfx(t, 'glitch', { gain: 0.3 });
  return node;
}
// draw an icon or frame on (its strokes), then let it hum
export function drawOn(s, node, at, o = {}) { const t = s.at(at); node.fromTo(t, { draw: 0 }, { draw: 1 }, { dur: o.dur ?? 0.9, ease: o.ease ?? 'in-out-quad' }); if (o.sfx !== false) s.sfx(t, 'whoosh-soft', { gain: 0.5 }); return node; }
// a slow, subtle hum on a lit sign (brightness wobble)
export function hum(node, o = {}) { return node.idle('breathe', { amp: o.amp ?? 0.012, period: o.period ?? 1.7 }); }

export function install(E) {
  E.registerIn('flicker', (n, at, o = {}) => { const t = n.at(at); n.hide(); for (const [dt, v] of [[0, 0.9], [0.05, 0.1], [0.11, 0.8], [0.16, 0.05], [0.27, 1], [0.33, 0.35], [0.4, 1]]) n.set(t + dt, { opacity: v }); if (o.sfx !== false) n.scene.sfx(t, 'glitch', { gain: 0.3 }); });
}
