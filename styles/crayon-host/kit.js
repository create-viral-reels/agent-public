// Crayon Host kit. import * as cr from '/blz/styles/crayon-host/kit.js'
import { h, md } from '/blz/engine/dom.js';
import { icon } from '/blz/engine/icons.js';
import { narrator } from '/blz/engine/characters.js';
import { sketchPad } from '/blz/engine/sketch.js';

export const RED = '#EE4B2B', INK = '#1E1A16', TEAL = '#2F8F83', CREAM = '#F1ECE4', GREEN = '#1F9D57';
let uid = 0;
// crayon texture: wobbly edges + paper showing through the colour
export function ensure() {
  if (document.getElementById('cr-defs')) return;
  const d = document.createElement('div'); d.id = 'cr-defs'; d.style.cssText = 'position:absolute;width:0;height:0;overflow:hidden';
  d.innerHTML = `<svg width="0" height="0"><defs><filter id="cr-crayon" x="-4%" y="-4%" width="108%" height="108%">
<feTurbulence type="fractalNoise" baseFrequency="0.035" numOctaves="2" seed="6" result="n"/><feDisplacementMap in="SourceGraphic" in2="n" scale="4" xChannelSelector="R" yChannelSelector="G" result="w"/>
<feTurbulence type="fractalNoise" baseFrequency="0.85" numOctaves="1" seed="11" result="g"/><feColorMatrix in="g" type="matrix" values="0 0 0 0 1  0 0 0 0 0.98  0 0 0 0 0.95  0 0 0 -4.2 1.55" result="sp"/>
<feComposite in="sp" in2="w" operator="in" result="spi"/><feBlend in="spi" in2="w" mode="screen"/></filter></defs></svg>`;
  document.body.appendChild(d);
}

// the host: an original crayon-drawn presenter at the bottom of the frame. o: narrator options (skin, hair, hairStyle,
// top, top2, glasses, beard, x, y, scale, pose). Returns the narrator: .pose(at, name), .in(), .out()
export function host(s, o = {}) {
  ensure();
  const look = { hairStyle: 'side', hair: '#2B1E16', skin: '#C68863', top: TEAL, top2: CREAM, glasses: true, outline: '#2A2420', line: 5, ...o };
  const N = narrator(s, { x: 540, y: 1940, scale: 1.04, ...look });
  N.el.classList.add('cr-host');
  // knitted sweater: the top colour becomes a crayon hatch
  const sv = N.el.querySelector('svg'), id = 'cr-knit' + (++uid), top = String(look.top).toLowerCase();
  const pat = document.createElementNS('http://www.w3.org/2000/svg', 'defs');
  pat.innerHTML = `<pattern id="${id}" width="16" height="16" patternUnits="userSpaceOnUse" patternTransform="rotate(38)"><rect width="16" height="16" fill="${look.top}"/><rect width="4" height="16" fill="#0b2a26" opacity=".16"/><rect x="9" width="2" height="16" fill="#ffffff" opacity=".14"/></pattern>`;
  sv.insertBefore(pat, sv.firstChild);
  sv.querySelectorAll('path').forEach(p => { if ((p.getAttribute('fill') || '').toLowerCase() === top) p.setAttribute('fill', `url(#${id})`); });
  return N;
}
export const head = (text, o = {}) => h('div', { class: 'cr-head', html: md(text), style: { fontSize: o.size ? o.size + 'px' : undefined, width: o.w ? o.w + 'px' : undefined } });
export const pill = (text, o = {}) => h('div', { class: 'cr-pill' + (o.tone ? ' ' + o.tone : '') }, o.icon ? icon(o.icon, { size: 30, stroke: 2.8 }) : null, h('span', { html: md(text) }));
export const file = (name = 'skill file', o = {}) => h('div', { class: 'cr-file' }, h('i'), h('span', { text: name }), o.ok ? h('b', { class: 'ok' }, icon('check', { size: 18, stroke: 3.4 })) : null);
// a clean app window. o: {title, lines, input (placeholder), button, file, w}. Returns {el, input, btn, body}
export function app(o = {}) {
  const txt = h('span'), ph = h('span', { class: 'ph', text: o.input ?? '' }), input = o.input != null ? h('div', { class: 'cr-input' }, ph, txt) : null;
  const btn = o.button ? h('div', { class: 'cr-btn' }, icon('sparkle', { size: 26, stroke: 2.6 }), h('span', { text: o.button })) : null;
  const body = h('div', { class: 'body' }, ...Array.from({ length: o.lines ?? 0 }, (_, i) => h('div', { class: 'cr-line', style: { width: `${[78, 92, 64, 84][i % 4]}%` } })), o.file ? file(o.file, { ok: true }) : null, input, btn);
  const el = h('div', { class: 'cr-card cr-app', style: o.w ? { width: o.w + 'px' } : {} }, h('div', { class: 'bar' }, h('i'), h('span', { text: o.title ?? 'Claude' }), h('s', { style: { marginLeft: 'auto' } }), h('s'), h('s')), body);
  return { el, input, btn, body, txt, ph };
}
// type into an app's input (the placeholder hides as typing starts)
export function typeIn(s, A, at, text, o = {}) { s.node(A.ph).set(s.at(at), { display: 'none' }); s.node(A.txt).type(at, text, { cps: o.cps ?? 26, caret: true }); s.sfx(at, 'type', { gain: 0.3 }); }
export function press(s, el, at) { s.node(el).on(at, 'press').on(s.at(at) + 0.14, null); s.sfx(at, 'click', { gain: 0.5 }); }
// a big stat card: placed; counts up. o: {x, y, at, label, prefix, suffix, dur}
export function stat(s, value, o = {}) {
  const num = h('b', { text: '0' }), el = h('div', { class: 'cr-card cr-stat' }, num, h('span', { html: md(o.label ?? '') }));
  const n = s.add(el, { x: o.x ?? 540, y: o.y ?? 700, anchor: 'c' }); s.node(num).count(o.at ?? 's', value, { dur: o.dur ?? 1.0, prefix: o.prefix ?? '', suffix: o.suffix ?? '', format: o.format });
  return n;
}
// a grid of thumbnails (videos, posts, scenes). o: {cols, w, items: [{label, color}]}
export function thumbs(o = {}) {
  const items = (o.items ?? ['#6B8BFF', '#F2A33A', '#2F8F83', '#EE4B2B'].map((c, i) => ({ label: `Scene ${i + 1}`, color: c }))).map(t => h('i', { text: t.label, style: { background: `linear-gradient(160deg, ${t.color}, ${shade(t.color)})` } }));
  const el = h('div', { class: 'cr-card cr-thumbs', style: { width: (o.w ?? 760) + 'px', gridTemplateColumns: `repeat(${o.cols ?? 2}, 1fr)` } }, ...items); return { el, items };
}
const shade = (hex) => { const n = parseInt(hex.slice(1), 16), f = c => Math.round(c * 0.7).toString(16).padStart(2, '0'); return '#' + f(n >> 16) + f((n >> 8) & 255) + f(n & 255); };
// score bars: [{label, value 0-100}] -> {el, rows}; fill them with fillScores(s, S, at)
export function scores(items) {
  const rows = items.map(it => { const f = h('i', { class: 'f' }), b = h('b', { text: '0' }); return { el: h('div', { class: 'cr-score' }, h('span', { text: it.label }), h('div', { class: 't' }, f), b), f, b, v: it.value }; });
  return { el: h('div', { class: 'cr-card cr-scores' }, ...rows.map(r => r.el)), rows };
}
export function fillScores(s, S, at, o = {}) { const t = s.at(at); S.rows.forEach((r, i) => { s.node(r.f).fromTo(t + i * (o.gap ?? 0.18), { sx: 0 }, { sx: r.v / 100 }, { dur: 0.7, ease: 'out-cubic' }); s.node(r.b).count(t + i * (o.gap ?? 0.18), r.v, { dur: 0.7 }); }); }
// step dots (• • ━ •). i = current
export const dots = (n = 4, i = 0) => h('div', { class: 'cr-dots' }, ...Array.from({ length: n }, (_, k) => h('i', { class: k === i ? 'on' : '' })));
// comment box + DM card for "comment X and I'll DM you the link"
export function comment(text = 'Comment') { const txt = h('span', { class: 'txt' }); return { el: h('div', { class: 'cr-card cr-comment' }, h('i', { class: 'av' }), txt, h('i', { class: 'send' }, icon('send', { size: 28, stroke: 2.6 }))), txt, text }; }
export const dm = (rows = [['Your file', 'Download'], ['Setup guide', 'Open']]) => h('div', { class: 'cr-card cr-dm' }, ...rows.map(([a, b]) => h('div', { class: 'row' }, h('i'), h('b', { text: a }), h('span', { text: b }))));
// crayon doodles (underline, circle, arrow ...) in red: const pen = cr.marks(s); pen.circle(540, 700, 260).draw(at)
export const marks = (s, o = {}) => sketchPad(s, { stroke: o.color ?? RED, width: o.width ?? 9, seed: o.seed ?? 5 });

export function install(E) {
  // 'drop-in': cards fall in from slightly above with a soft bounce
  E.registerIn('drop-in', (n, at, o = {}) => { n.from(at, { y: (n.__base.y || 0) - (o.dist ?? 70), scale: 0.94 }, { dur: o.dur ?? 0.55, ease: 'spring(0.4)' }); n.from(at, { opacity: 0 }, { dur: 0.16, ease: 'linear' }); if (o.sfx !== false) n.scene.sfx(n.at(at), o.sound ?? 'pop', { gain: 0.4 }); });
}
