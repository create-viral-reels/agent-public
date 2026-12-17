// Whiteboard kit. import * as wb from '/blz/styles/whiteboard/kit.js'
import { h, md } from '/blz/engine/dom.js';
import { ui } from '/blz/engine/ui.js';
import { sketchPad, ensureFilters, jitter } from '/blz/engine/sketch.js';

export const BLACK = '#1E2024', BLUE = '#1F5FD1', RED = '#D93636', GREEN = '#1E9E5A';

// the board (put it in a layer:'under' scene): aluminium frame, faint ghosts of old erased writing, marker tray
export function board(s, o = {}) {
  ensureFilters();
  s.add(h('div', { class: 'wb-frame', 'data-deco': '' }), { x: 540, y: 960 });
  for (const [t, x, y, sz, r] of o.ghosts ?? [['Q3 plan?', 200, 1180, 70, -6], ['x = 2y', 860, 330, 60, 4], ['→ call Sam', 760, 1330, 54, -3]]) s.add(h('div', { class: 'wb-ghost', text: t, style: { fontSize: sz + 'px' } }), { x, y, rotate: r });
  if (o.tray !== false) {
    s.add(h('div', { class: 'wb-tray', 'data-deco': '' }), { x: 540, y: 1840 });
    [[BLUE, 300], [RED, 560], [BLACK, 800]].forEach(([c, x], i) => s.add(h('div', { class: 'wb-marker', 'data-deco': '', style: { '--mc': c } }, h('i', { class: 'body' }), h('i', { class: 'cap' })), { x, y: 1808, rotate: i === 1 ? -3 : 2 }));
  }
}
// marker heading / text (call wb.hand(s, node) after .words() for the wobble)
export const title = (src, o = {}) => ui.title(src, { size: o.size ?? 'l', align: o.align ?? 'center', w: o.w ?? 980 });
export const hand = (s, node, o = {}) => jitter(s, node, { tilt: 1.8, ...o });
export const label = (src, color = BLACK, size = 46) => h('div', { class: 'wb-label', html: md(src), style: { '--c': color, fontSize: size + 'px' } });
export const sticker = (src) => h('div', { class: 'wb-sticker', html: md(src), 'data-rot': -3 });
// the marker: rough strokes that draw on (sketchPad). o: {color, width}
export function marker(s, o = {}) { ensureFilters(); return sketchPad(s, { stroke: o.color ?? BLACK, width: o.width ?? 8, seed: o.seed ?? 17, z: o.z ?? 4 }); }
// a box with a label, drawn then labelled. returns {box, label}
export function box(s, x, y, w, hh, text, o = {}) {
  const P = o.pad ?? marker(s, { color: o.color ?? BLACK }), t = s.at(o.at ?? 0);
  const B = P.rect(x - w / 2, y - hh / 2, w, hh, { stroke: o.color ?? BLACK, width: o.width ?? 8 }).draw(t, { dur: o.dur ?? 0.6 });
  const L = s.add(label(text, o.textColor ?? o.color ?? BLACK, o.size ?? 46), { x, y }); L.hide().in(t + (o.dur ?? 0.6) * 0.7, 'pop');
  s.sfx(t, 'marker', { gain: 0.7 }); return { box: B, label: L };
}
// a stick figure standing with feet at (x, y). o: {color, at, size, pose: 'stand'|'wave'|'point'}
export function stick(s, x, y, o = {}) {
  const P = o.pad ?? marker(s, { color: o.color ?? BLACK, width: 7 }), k = o.size ?? 1, t = s.at(o.at ?? 0), c = o.color ?? BLACK;
  const head = P.circle(x, y - 250 * k, 42 * k, { stroke: c });
  const body = P.line(x, y - 205 * k, x + 3, y - 95 * k, { stroke: c });
  const legs = P.multi([P.rough.line(x + 3, y - 95 * k, x - 45 * k, y), P.rough.line(x + 3, y - 95 * k, x + 50 * k, y)], { stroke: c });
  const arms = o.pose === 'wave' ? [P.rough.line(x, y - 175 * k, x - 70 * k, y - 120 * k), P.rough.line(x, y - 175 * k, x + 60 * k, y - 250 * k)]
    : o.pose === 'point' ? [P.rough.line(x, y - 175 * k, x - 60 * k, y - 115 * k), P.rough.line(x, y - 175 * k, x + 95 * k, y - 190 * k)]
    : [P.rough.line(x, y - 175 * k, x - 65 * k, y - 110 * k), P.rough.line(x, y - 175 * k, x + 65 * k, y - 110 * k)];
  const A = P.multi(arms, { stroke: c });
  head.draw(t, { dur: 0.35 }); body.draw(t + 0.3, { dur: 0.25 }); A.draw(t + 0.5, { dur: 0.3 }); legs.draw(t + 0.75, { dur: 0.3 });
  s.sfx(t, 'marker', { gain: 0.6 }); return { head, body, arms: A, legs };
}
// a vertical or horizontal flow of boxes joined by arrows. steps: ['Idea', 'Script', ...]. o: {x, y, w, h, gap, dir: 'down'|'right', at, step, colors}
export function flow(s, steps, o = {}) {
  const P = marker(s), dir = o.dir ?? 'down', w = o.w ?? 420, hh = o.h ?? 130, gap = o.gap ?? 110, t0 = s.at(o.at ?? 0), st = o.step ?? 0.9, out = [];
  steps.forEach((txt, i) => {
    const x = (o.x ?? 540) + (dir === 'right' ? i * (w + gap) : 0), y = (o.y ?? 600) + (dir === 'down' ? i * (hh + gap) : 0), c = (o.colors ?? [BLACK])[i % (o.colors ?? [BLACK]).length];
    out.push(box(s, x, y, w, hh, txt, { pad: P, color: c, at: t0 + i * st }));
    if (i < steps.length - 1) { const a = t0 + i * st + 0.55; if (dir === 'down') P.arrow(x, y + hh / 2 + 12, x + 4, y + hh / 2 + gap - 12, { curve: 0.05, stroke: BLUE, head: 30 }).draw(a, { dur: 0.35 }); else P.arrow(x + w / 2 + 12, y, x + w / 2 + gap - 12, y + 4, { curve: 0.05, stroke: BLUE, head: 30 }).draw(a, { dur: 0.35 }); }
  });
  return { pad: P, boxes: out };
}
export function install(E) { ensureFilters(); }
