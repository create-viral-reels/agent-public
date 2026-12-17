// Blizmatt Sketch kit. import * as bs from '/blz/styles/blizmatt-sketch/kit.js'
import { h, md } from '/blz/engine/dom.js';
import { ui } from '/blz/engine/ui.js';
import { icon } from '/blz/engine/icons.js';
import { sketchPad, ensureFilters, jitter } from '/blz/engine/sketch.js';

export const GRAPHITE = '#2B2B2E', ORANGE = '#FF6A1A', BLUE = '#2F5BEA', RED = '#E5484D', GREEN = '#2FA36B', YELLOW = '#FFE45C';

// marker-lettered title. [words] get a highlighter swipe (draw it with bs.swipe), {words} turn orange. Animate with .words()
export const title = (src, o = {}) => ui.title(src, { size: o.size ?? 'l', align: o.align ?? 'center', w: o.w ?? 980 });
// wobble the words of a title so it looks hand-lettered (call after .words())
export const hand = (s, node, o = {}) => jitter(s, node, o);
// highlighter swipes behind [marked] words, in order, `gap` apart
export function swipe(s, node, at, o = {}) { let t = s.at(at); for (const m of (node.el || node).querySelectorAll('mark')) { s.node(m).fromTo(t, { draw: 0 }, { draw: 1 }, { dur: o.dur ?? 0.4, ease: 'in-out-quad' }); s.sfx(t, 'marker', { gain: 0.7 }); t += o.gap ?? 0.35; } return t; }
export const note = (src, o = {}) => h('div', { class: 'bs-note', html: md(src), style: { width: o.w ? o.w + 'px' : undefined, textAlign: o.align ?? 'center' } });
export const label = (t) => h('div', { class: 'bs-label', text: t });
// a pencil doodle of any icon that draws itself on (s.node(el).fromTo(at, {draw: 0}, {draw: 1}) or bs.drawIcon)
export function doodle(name, o = {}) { const el = icon(name, { size: o.size ?? 220, stroke: o.stroke ?? 1.3, draw: true, color: o.color ?? GRAPHITE }); el.classList.add('bs-doodle'); return el; }
export function drawIcon(s, el, at, o = {}) { s.node(el).fromTo(at, { draw: 0 }, { draw: 1 }, { dur: o.dur ?? 0.9, ease: 'in-out-sine' }); s.sfx(at, 'chalk', { gain: 0.5 }); return el; }
export const sticky = (src, o = {}) => h('div', { class: 'bs-sticky', html: md(src), 'data-rot': o.rotate ?? 3 });
// the pen: a sketch pad for arrows, circles, underlines, checks, crosses (all draw on). Colours: GRAPHITE ORANGE BLUE RED GREEN
export function pen(s, o = {}) { ensureFilters(); return sketchPad(s, { stroke: o.color ?? GRAPHITE, width: o.width ?? 7, seed: o.seed ?? 21, z: o.z ?? 4 }); }
// a hand-drawn comparison table. o: {x, y, cols: [w...], rowH, head: [...], rows: [[label, a, b], ...], at, gap}
// cells: text, 'yes' (drawn check), 'no' (drawn cross), '~' (wavy so-so). returns {pad, cells, end}
export function table(s, o = {}) {
  ensureFilters(); const P = pen(s, { width: 6, seed: o.seed ?? 31 }), X = o.x ?? 60, Y = o.y ?? 700, cols = o.cols ?? [380, 280, 280], rowH = o.rowH ?? 150, headH = o.headH ?? 140;
  const W = cols.reduce((a, b) => a + b, 0), rows = o.rows ?? [], H = headH + rows.length * rowH; let t = s.at(o.at ?? 0); const gap = o.gap ?? 0.5, cells = [];
  const cx = (i) => X + cols.slice(0, i).reduce((a, b) => a + b, 0) + cols[i] / 2;
  const cell = (txt, x, y, cls, at) => { const el = h('div', { class: 'bs-cell ' + cls, html: md(txt) }); const n = s.add(el, { x, y, anchor: 'c' }); n.hide().in(at, 'pop'); cells.push(n); return n; };
  // grid lines
  P.line(X, Y + headH, X + W, Y + headH + 4, { width: 7 }).draw(t, { dur: 0.5 });
  let xx = X; for (let i = 0; i < cols.length - 1; i++) { xx += cols[i]; P.line(xx, Y + 10, xx + 4, Y + H - 10).draw(t + 0.15 + i * 0.15, { dur: 0.5 }); }
  s.sfx(t, 'marker');
  (o.head ?? []).forEach((txt, i) => { if (txt) cell(txt, cx(i), Y + headH / 2, 'bs-head', t + 0.3 + i * 0.15); });
  t += 0.8;
  rows.forEach((r, k) => {
    const y = Y + headH + k * rowH + rowH / 2;
    r.forEach((v, i) => {
      const x = cx(i), a = t + i * 0.18;
      if (v === 'yes') { P.check(x, y + 6, 70, { stroke: o.yes ?? GREEN, width: 9 }).draw(a, { dur: 0.35 }); s.sfx(a, 'tick'); }
      else if (v === 'no') { P.cross(x, y, 56, { stroke: o.no ?? RED, width: 9 }).draw(a, { dur: 0.4 }); s.sfx(a, 'marker', { gain: 0.6 }); }
      else if (v === '~') P.wave(x - 50, y, 100, { stroke: o.so ?? ORANGE, width: 8 }).draw(a, { dur: 0.4 });
      else if (v) cell(v, x, y, 'bs-row', a);
    });
    if (k < rows.length - 1) P.line(X + 10, Y + headH + (k + 1) * rowH, X + W - 10, Y + headH + (k + 1) * rowH + 3, { width: 3, stroke: 'rgba(43,43,46,.35)' }).draw(t + 0.1, { dur: 0.4 });
    t += gap;
  });
  return { pad: P, cells, end: t, colX: cx, top: Y, height: H, width: W };
}
export function install(E) { ensureFilters(); }
