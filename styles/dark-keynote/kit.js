// Dark Keynote kit. import * as dk from '/blz/styles/dark-keynote/kit.js'
import { h, md } from '/blz/engine/dom.js';
import { particles } from '/blz/engine/particles.js';

// the stage: spotlight cone + reflective floor + faint dust. o.at = when the light switches on
export function stage(s, o = {}) {
  const spot = s.add(h('div', { class: 'dk-spot', 'data-deco': '' }), { x: 540, y: -200, anchor: 'tc', z: 0 });
  if (o.at != null) spot.from(o.at, { opacity: 0, sy: 0.6 }, { dur: o.dur ?? 1.0, ease: 'out-cubic' });
  s.add(h('div', { class: 'dk-floor', 'data-deco': '' }), { x: 0, y: o.floorY ?? 1240, anchor: 'tl', z: 0 });
  if (o.dust !== false) particles.dust(s, { count: 40, color: '200,200,255', alpha: 0.35, size: 2.5 });
  return spot;
}
// glowing orb (your product, an idea, the "thing"), with a floor ring + reflection
export function orb(s, x = 540, y = 960, o = {}) {
  const size = o.size ?? 420, col = o.color ?? '#7C6CFF';
  const ring = s.add(h('div', { class: 'dk-ring', 'data-deco': '' }), { x, y: o.floor ?? 1300, z: 1 });
  const ref = s.add(h('div', { class: 'dk-orb dk-reflect', style: { width: size + 'px', height: size + 'px', '--orb': col } }), { x, y: (o.floor ?? 1300) + size * 0.55, z: 1 });
  const ball = s.add(h('div', { class: 'dk-orb', style: { width: size + 'px', height: size + 'px', '--orb': col } }), { x, y, z: 2 });
  ball.float({ amp: 12, period: 4.5 });
  if (o.at != null) { const t = s.at(o.at); ball.from(t, { y: 260, opacity: 0, scale: 0.7, blur: 20 }, { dur: 1.4, ease: 'glide' }); ref.from(t, { opacity: 0 }, { dur: 1.6 }); ring.from(t + 0.3, { opacity: 0, sx: 0.4 }, { dur: 1.0, ease: 'swift' }); s.sfx(t - 0.4, 'riser', { gain: 0.6 }); }
  return { ball, ring, ref };
}
export const intro = (t = 'Introducing') => h('div', { class: 'dk-intro', text: t });
export const spec = (k, v) => h('div', { class: 'dk-spec' }, h('b', { text: k, style: { fontWeight: 500 } }), h('span', { html: md(v) }));
export const count = (n) => h('div', { class: 'dk-count', text: String(n) });
export function install(E) { if (E.cfg.accent) document.documentElement.style.setProperty('--accent', E.style.accents?.[E.cfg.accent] || E.cfg.accent); }
