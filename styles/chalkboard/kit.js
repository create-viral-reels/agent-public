// Chalkboard kit. import * as cb from '/blz/styles/chalkboard/kit.js'
import { h, md } from '/blz/engine/dom.js';
import { ui } from '/blz/engine/ui.js';
import { sketchPad, ensureFilters, jitter } from '/blz/engine/sketch.js';
import { particles } from '/blz/engine/particles.js';

export const WHITE = '#F3F1E7', YELLOW = '#F7E07A', PINK = '#F59AB5', BLUE = '#8FCBF2', GREEN = '#A8E6A1';

// the board (put it in a layer:'under' scene): wooden frame, old smudges, chalk ledge with sticks, drifting dust
export function board(s, o = {}) {
  ensureFilters();
  for (const [x, y, w, hh] of [[300, 600, 700, 300], [760, 1300, 600, 260], [500, 1000, 900, 200]]) s.add(h('i', { class: 'cb-smudge', 'data-deco': '', style: { display: 'block', width: w + 'px', height: hh + 'px' } }), { x, y });
  s.add(h('div', { class: 'cb-frame', 'data-deco': '' }), { x: 540, y: 960 });
  if (o.ledge !== false) { s.add(h('div', { class: 'cb-ledge', 'data-deco': '' }), { x: 540, y: 1860 }); [[380, -4], [560, 6], [700, -2]].forEach(([x, r]) => s.add(h('div', { class: 'cb-stick', 'data-deco': '' }), { x, y: 1828, rotate: r })); }
  particles.dust(s, { count: 40, color: '255,255,245', alpha: 0.35, size: 2.5 });
}
export const title = (src, o = {}) => ui.title(src, { size: o.size ?? 'l', align: o.align ?? 'center', w: o.w ?? 980 });
export const hand = (s, node, o = {}) => jitter(s, node, { tilt: 2.2, ...o });
export const chalk = (src, o = {}) => h('div', { class: 'cb-chalk', html: md(src), style: { color: o.color ?? WHITE, fontSize: (o.size ?? 60) + 'px', textAlign: o.align ?? 'center', width: o.w ? o.w + 'px' : undefined } });
// the chalk: rough strokes that draw on (sketchPad), thicker and dusty. o: {color, width}
export function piece(s, o = {}) { ensureFilters(); return sketchPad(s, { stroke: o.color ?? WHITE, width: o.width ?? 9, seed: o.seed ?? 23, z: o.z ?? 4, rough: 1.2 }); }
// an equation that builds term by term: terms [['1 idea', WHITE], ['×'], ['7 formats', YELLOW], ['='], ['7 posts', PINK]]
// o: {size, at, gap}. returns {el, terms}
export function equation(s, terms, o = {}) {
  const T = terms.map(([t, c]) => h('span', { class: 'cb-term', html: md(t), style: { '--c': c ?? WHITE, fontSize: (o.size ?? 84) + 'px' } }));
  const el = h('div', { class: 'cb-eq' }, T); const t0 = s.at(o.at ?? 0), gap = o.gap ?? 0.45;
  T.forEach((sp, i) => { s.node(sp).hide().in(t0 + i * gap, 'fade', { dur: 0.25 }); s.sfx(t0 + i * gap, 'chalk', { gain: 0.6 }); });
  return { el, terms: T };
}
export function install(E) {
  ensureFilters();
  // 'erase': an eraser swipe clears the old board (the old scene fades under a dusty wipe)
  E.registerTransition('erase', (p, A, B) => {
    const x = (1 - p) * 1400 - 700;
    A.style.opacity = String(Math.max(0, 1 - p * 1.6)); A.style.filter = `blur(${p * 6}px)`;
    B.style.opacity = String(Math.min(1, Math.max(0, (p - 0.35) / 0.65))); B.style.filter = '';
    A.style.clipPath = `inset(0 0 0 ${Math.max(0, (p * 1.3) * 100 - 30)}%)`; void x;
  }, 0.7);
}
