// Blueprint kit. import * as bp from '/blz/styles/blueprint/kit.js'
import { h, md } from '/blz/engine/dom.js';
import { sketchPad } from '/blz/engine/sketch.js';

// sheet border + title block (use in a layer:'under' scene)
export function sheet(s, o = {}) {
  s.add(h('div', { class: 'bp-frame', 'data-deco': '' }), { x: 36, y: 36, anchor: 'tl', w: 1008, h: 1848 });
  const rows = [['Fig.', o.fig ?? '1'], ['Sheet', o.sheet ?? '01 / 01'], ['Drawn by', o.by ?? 'blizmatt'], ['Scale', o.scale ?? '1 : 1']];
  s.add(h('div', { class: 'bp-block', 'data-deco': '' }, ...rows.flatMap(([k, v]) => [h('span', { text: k }), h('span', { text: v })])), { x: 1044, y: 1884, anchor: 'br' });
}
// precise white pen (low roughness): all drawing helpers come from sketchPad (line, rect, circle, arrow, ...)
export const pen = (s, o = {}) => sketchPad(s, { stroke: o.color ?? '#FFFFFF', width: o.width ?? 4, rough: o.rough ?? 0.18, seed: o.seed ?? 3, z: o.z ?? 2 });
export const label = (t, o = {}) => h('div', { class: 'bp-label' + (o.small ? ' small' : ''), html: md(t) });
export const tag = (t) => h('div', { class: 'bp-tag', html: md(t) });
// dimension line with end ticks + a measurement label in the middle
export function dim(s, P, x1, y1, x2, y2, text, at, o = {}) {
  const t = s.at(at), horiz = Math.abs(y2 - y1) < Math.abs(x2 - x1);
  const tick = (x, y) => horiz ? P.line(x, y - 18, x, y + 18, { width: 3 }) : P.line(x - 18, y, x + 18, y, { width: 3 });
  const a = P.line(x1, y1, x2, y2, { width: 3 }); a.draw(t, { dur: 0.5 }); tick(x1, y1).draw(t, { dur: 0.2 }); tick(x2, y2).draw(t + 0.4, { dur: 0.2 });
  const lb = s.add(label(text, { small: true }), { x: (x1 + x2) / 2 + (horiz ? 0 : 60), y: (y1 + y2) / 2 + (horiz ? -34 : 0) }); lb.in(t + 0.35, 'fade');
  return lb;
}
// leader line from a point on the drawing to a label
export function callout(s, P, x, y, lx, ly, text, at, o = {}) {
  const t = s.at(at); const dot = P.circle(x, y, 9, { width: 4 }); dot.draw(t, { dur: 0.2 });
  const l = P.path(`M${x} ${y} L${lx} ${ly} L${lx + (lx > x ? 60 : -60)} ${ly}`, { width: 3 }); l.draw(t + 0.1, { dur: 0.45 });
  return s.add(label(text), { x: lx + (lx > x ? 74 : -74), y: ly, anchor: lx > x ? 'cl' : 'cr' }).in(t + 0.4, 'fade', { sfx: o.sfx ?? 'tick' });
}
// a few ready line drawings (centered at x,y). returns the stroke nodes (draw them in order)
export const draw = {
  phone(P, x, y, w = 420, hh = 820) { return [P.rect(x - w / 2, y - hh / 2, w, hh), P.rect(x - w / 2 + 26, y - hh / 2 + 70, w - 52, hh - 160), P.circle(x, y + hh / 2 - 45, 20), P.line(x - 50, y - hh / 2 + 36, x + 50, y - hh / 2 + 36)]; },
  bulb(P, x, y, r = 170) { return [P.circle(x, y, r), P.rect(x - r * 0.45, y + r * 0.9, r * 0.9, r * 0.5), P.line(x - r * 0.45, y + r * 1.15, x + r * 0.45, y + r * 1.15), P.path(`M${x - 40} ${y + r * 0.9} L${x - 30} ${y} L${x} ${y + 40} L${x + 30} ${y} L${x + 40} ${y + r * 0.9}`)]; },
  cup(P, x, y, w = 360, hh = 420) { return [P.path(`M${x - w / 2} ${y - hh / 2} L${x + w / 2} ${y - hh / 2} L${x + w * 0.36} ${y + hh / 2} L${x - w * 0.36} ${y + hh / 2} Z`), P.ellipse(x, y - hh / 2, w / 2, 26), P.path(`M${x + w * 0.46} ${y - hh * 0.25} C ${x + w * 0.85} ${y - hh * 0.25}, ${x + w * 0.8} ${y + hh * 0.2}, ${x + w * 0.4} ${y + hh * 0.15}`), P.path(`M${x - 40} ${y - hh / 2 - 40} C ${x - 70} ${y - hh / 2 - 100}, ${x - 10} ${y - hh / 2 - 130}, ${x - 40} ${y - hh / 2 - 190}`)]; },
  box(P, x, y, w = 360, hh = 280, d = 140) { return [P.rect(x - w / 2, y - hh / 2, w, hh), P.path(`M${x - w / 2} ${y - hh / 2} L${x - w / 2 + d} ${y - hh / 2 - d * 0.6} L${x + w / 2 + d} ${y - hh / 2 - d * 0.6} L${x + w / 2} ${y - hh / 2}`), P.path(`M${x + w / 2 + d} ${y - hh / 2 - d * 0.6} L${x + w / 2 + d} ${y + hh / 2 - d * 0.6} L${x + w / 2} ${y + hh / 2}`)]; },
};
// draw a list of stroke nodes one after another starting at `at`
export function ink(s, nodes, at, o = {}) { const t = s.at(at), d = o.dur ?? 0.55, gap = o.gap ?? 0.12; nodes.forEach((n, i) => (n.nodes || [n]).forEach((m, k) => m.draw(t + i * (d + gap) + k * 0.15, { dur: d }))); if (o.sfx !== false) s.sfx(t, 'marker', { gain: 0.5 }); return t + nodes.length * (d + gap); }
export function install(E) { }
