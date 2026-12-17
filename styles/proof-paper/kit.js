// Proof Paper kit. import * as pr from '/blz/styles/proof-paper/kit.js'
import { h, md, svg } from '/blz/engine/dom.js';
import { ui } from '/blz/engine/ui.js';
import { icon } from '/blz/engine/icons.js';

// hand-drawn shapes in a 100 x 40 box (drawn with --draw 0..1)
const RING = 'M10 24 C7 9 40 3 63 5 C88 7 99 15 96 25 C93 35 62 39 39 37 C15 35 2 28 6 17 C9 9 23 6 36 5';
const BOX = 'M4 6 L96 3.5 L97 35 L3.5 37 L4.5 3';
const scalePath = (d, sx, sy) => { let i = 0; return d.replace(/-?\d*\.?\d+/g, n => (+n * (i++ % 2 ? sy : sx)).toFixed(1)); };
const ink = (d, cls) => { const e = svg('0 0 100 40', `<path d="${d}" pathLength="1"/>`, { class: 'pr-ink ' + cls, preserveAspectRatio: 'none' }); e.__d = d; return e; };
// once layout exists, re-draw a mark in real pixels so the stroke stays even on any word length
function fit(e) {
  if (e.__fit) return; const cs = getComputedStyle(e), W = parseFloat(cs.width), H = parseFloat(cs.height); if (!(W > 0 && H > 0)) return;
  e.setAttribute('viewBox', `0 0 ${W} ${H}`); e.querySelector('path').setAttribute('d', scalePath(e.__d, W / 100, H / 40)); e.__fit = true;
}
const fitAll = (s, els) => { const list = [...els]; if (list.length) s.every(() => { for (const e of list) fit(e); }); };

// headline with proof marks: [box] orange marker box, {fill} orange fill, ~strike~ red strike, _ring_ red ring.
// o: {size: 'xl'|'l'|'m'|'s', align, w}. Draw the marks with pr.inkOn(s, node, at).
export function title(src, o = {}) {
  const el = ui.title(src, { size: o.size ?? 'l', align: o.align ?? 'center', w: o.w ?? 980 });
  mark(el); return el;
}
// add the drawn box/ring to every [box] and _ring_ inside an element (titles do this for you)
export function mark(el) {
  el.querySelectorAll('mark').forEach(m => { if (!m.querySelector('.pr-ink')) m.appendChild(ink(BOX, 'pr-box')); });
  el.querySelectorAll('u').forEach(u => { if (!u.querySelector('.pr-ink')) u.appendChild(ink(RING, 'pr-ring')); });
  return el;
}
// draw the marks of a node in reading order, o.gap seconds apart (default 0.35). Returns the time after the last one.
export function inkOn(s, node, at, o = {}) {
  const root = node.el || node; let t = s.at(at); const gap = o.gap ?? 0.35;
  fitAll(s, root.querySelectorAll('.pr-ink'));
  for (const m of root.querySelectorAll('mark, .ac, s, u')) {
    const tag = m.tagName.toLowerCase();
    if (tag === 's') s.node(m).fromTo(t, { '--s': 0 }, { '--s': 1 }, { dur: 0.35, ease: 'in-out-quad' });
    else if (m.classList.contains('ac')) s.node(m).fromTo(t, { draw: 0 }, { draw: 1 }, { dur: 0.35, ease: 'out-quad' });
    else { const p = m.querySelector('.pr-ink'); if (!p) continue; s.node(p).fromTo(t, { draw: 0 }, { draw: 1 }, { dur: tag === 'u' ? 0.55 : 0.45, ease: 'in-out-quad' }); }
    if (o.sfx !== false) s.sfx(t, 'marker', { gain: 0.8 });
    t += gap;
  }
  return t;
}
// hand-drawn red ring around any element, drawn at `at`
export function ring(s, el, at, o = {}) {
  el.style.position = 'relative'; const r = ink(RING, 'pr-ring solo'); el.appendChild(r); fitAll(s, [r]);
  s.node(r).fromTo(at, { draw: 0 }, { draw: 1 }, { dur: o.dur ?? 0.55, ease: 'in-out-quad' }); s.sfx(at, 'marker'); return r;
}
// big red X over an area (frame coords, centre x/y), drawn as two strokes
export function cross(s, x, y, w, hh, at) {
  const P = (d) => `<path d="${scalePath(d, w / 100, hh / 100)}" pathLength="1"/>`;
  const el = svg(`0 0 ${w} ${hh}`, P('M6 8 L94 92') + P('M93 7 L7 93'), { class: 'pr-x', width: w, height: hh });
  const n = s.add(el, { x, y, z: 6 }); const [a, b] = el.querySelectorAll('path'); const t = s.at(at);
  s.node(a).fromTo(t, { draw: 0 }, { draw: 1 }, { dur: 0.25, ease: 'in-quad' }); s.node(b).fromTo(t + 0.28, { draw: 0 }, { draw: 1 }, { dur: 0.25, ease: 'in-quad' });
  s.sfx(t, 'marker'); s.sfx(t + 0.28, 'marker'); return n;
}

export const header = (left, right = '') => h('div', { class: 'pr-head' }, h('span', { html: md(left) }), h('span', { html: md(right) }));
// white pill with proof marks inside (draw them with inkOn)
export const note = (src) => mark(h('div', { class: 'b-text pr-note', html: md(src) }));
// a reel thumbnail to put in a polaroid: {hue, title, views}
export const thumb = (o = {}) => h('div', { class: 'pr-thumb', style: { '--hue': o.hue ?? 20 } }, h('b', { html: md(o.title ?? '') }), h('span', {}, icon('play', { size: 20 }), h('span', { text: o.views ?? '' })));
// taped polaroid around content (an element, or an image URL). o: {w, h, caption, tape: 'top'|'corners'|false}
export function polaroid(content, o = {}) {
  const w = o.w ?? 260, ph = typeof content === 'string' ? h('div', { class: 'pr-ph', style: { backgroundImage: `url(${content})` } }) : content;
  const tape = o.tape === false ? [] : o.tape === 'corners' ? [h('i', { class: 'pr-tape tl' }), h('i', { class: 'pr-tape tr' })] : [h('i', { class: 'pr-tape top' })];
  return h('div', { class: 'pr-pol', style: { width: w + 'px' } }, h('div', { class: 'pr-ph-wrap', style: { height: (o.h ?? Math.round(w * 1.25)) + 'px' } }, ph), o.caption && h('div', { class: 'pr-cap', text: o.caption }), ...tape);
}
// a fan of polaroid thumbnails dropping in like dealt cards. items: [{hue, title, views} | url]. returns the nodes
export function fan(s, items, o = {}) {
  const n = items.length, x = o.x ?? 540, y = o.y ?? 1080, sp = o.spread ?? 130, deg = o.deg ?? 7, t = s.at(o.at ?? 0);
  return items.map((it, i) => { const k = i - (n - 1) / 2;
    const p = polaroid(typeof it === 'string' ? it : thumb(it), { w: o.w ?? 230, tape: i % 2 ? 'corners' : 'top' });
    return s.add(p, { x: x + k * sp, y: y + Math.abs(k) * (o.drop ?? 26), rotate: k * deg }).in(t + i * (o.stagger ?? 0.09), o.enter ?? 'drop', { sfx: i % 2 ? undefined : 'pageflip' }); });
}
// views chart: big total + bars. o: {total, unit, bars: [[label, value, shown]], hi, w, h, note}. returns {el, total, bars, vals}
export function chart(o = {}) {
  const max = Math.max(...o.bars.map(b => b[1])), H = o.h ?? 360;
  const total = h('b', { class: 'pr-total', text: o.total ?? '0' });
  const cols = o.bars.map(([label, v, shown], i) => h('div', { class: 'pr-col' + (i === (o.hi ?? 0) ? ' hi' : '') }, h('span', { class: 'pr-val', text: shown ?? String(v) }), h('i', { class: 'pr-bar', style: { height: Math.max(8, Math.round(v / max * H)) + 'px' } }), h('span', { class: 'pr-lab', text: label })));
  const el = h('div', { class: 'pr-chart', style: { width: (o.w ?? 900) + 'px' } }, h('div', { class: 'pr-chart-head' }, total, h('span', { text: o.unit ?? 'views' })), h('div', { class: 'pr-cols' }, cols), o.note && h('div', { class: 'pr-chart-note', text: o.note }));
  return { el, total, bars: cols.map(c => c.querySelector('.pr-bar')), vals: cols.map(c => c.querySelector('.pr-val')) };
}
// grow a chart: bars rise one by one, values pop, the total counts up to o.count
export function grow(s, C, at, o = {}) {
  const t = s.at(at);
  C.bars.forEach((b, i) => s.node(b).origin('50% 100%').fromTo(t + i * 0.08, { sy: 0 }, { sy: 1 }, { dur: 0.6, ease: 'pop' }));
  C.vals.forEach((v, i) => s.node(v).in(t + 0.3 + i * 0.08, 'pop'));
  if (o.count != null) s.node(C.total).count(t, o.count, { dur: o.dur ?? 1.4, locale: o.locale ?? 'en-US' });
  s.sfx(t, 'riser', { gain: 0.5 });
}
export const price = (was, now) => h('div', { class: 'b-text pr-price' }, h('s', { text: was }), h('b', { text: now }));
// a marker pen lying on the paper (decoration)
export const marker = (color = '#FF5A1F', o = {}) => h('div', { class: 'pr-marker', 'data-deco': '', style: { '--mc': color, width: (o.w ?? 420) + 'px' } }, h('i', { class: 'tip' }), h('i', { class: 'neck' }), h('i', { class: 'body' }), h('i', { class: 'cap' }));
export function install(E) { }
