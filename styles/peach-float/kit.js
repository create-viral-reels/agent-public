// Peach Float kit. import * as pf from '/blz/styles/peach-float/kit.js'
import { h, md } from '/blz/engine/dom.js';
import { icon } from '/blz/engine/icons.js';
import { ui } from '/blz/engine/ui.js';

export const eyebrow = (t) => h('div', { class: 'pf-eyebrow', html: md(t) });
export const hl = (t) => h('div', { class: 'pf-hl', html: md(t) });                 // coral highlight box
export const chip = (k, v) => h('div', { class: 'pf-chip' }, h('span', { text: k }), v != null && h('b', { text: v }));
export const file = (ext = '.plan') => h('div', { class: 'pf-file' }, h('i'), h('i'), h('i'), h('span', { text: ext }));
export const core = (name = 'sparkle') => h('div', { class: 'pf-core' }, icon(name, { size: 120, stroke: 2.2 }));
export const link = () => h('div', { class: 'pf-link' });
export const sound = (name) => h('div', { class: 'pf-sound' }, icon('music', { size: 28 }), h('span', { text: name }));
// stat card: big rolling number + italic coral unit. animate: s.node(st.num).count(at, 437857)
export function stat(unit = 'views') { const num = h('b', { text: '0' }); return { el: h('div', { class: 'pf-stat' }, num, h('em', { text: unit })), num }; }
// fan of colourful vertical thumbnails (your reels / posts / screenshots)
export function fan(s, items, o = {}) {
  const n = items.length, x0 = o.x ?? 540, y0 = o.y ?? 1180, spread = o.spread ?? 170, w = o.w ?? 230;
  return items.map((it, i) => { const k = i - (n - 1) / 2;
    const el = it instanceof Element ? it : ui.reel({ w, hue: it.hue ?? (i * 47 + 8) % 360, title: it.title, views: it.views });
    return s.add(el, { x: x0 + k * spread, y: y0 + Math.abs(k) * 26, rotate: k * 7, z: 10 - Math.abs(Math.round(k)) }); });
}
// "Pip": an original 8x6 pixel critter. returns api {node, hop(at, n), walk(from, to, x1)}
const PIP = ['.XXXXXX.', 'XXXXXXXX', 'XXoXXoXX', 'XXXXXXXX', '.XXXXXX.'];
export function pip(s, o = {}) {
  const px = o.px ?? 14, col = o.color ?? '#E2603F', W = 8 * px, H = 7 * px;
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); svg.setAttribute('viewBox', `0 0 ${W} ${H}`); svg.setAttribute('width', W); svg.setAttribute('height', H); svg.setAttribute('shape-rendering', 'crispEdges'); svg.classList.add('pf-pix');
  let body = ''; PIP.forEach((row, y) => [...row].forEach((c, x) => { if (c !== '.') body += `<rect x="${x * px}" y="${y * px}" width="${px}" height="${px}" fill="${c === 'o' ? '#2B1A14' : col}"/>`; }));
  svg.innerHTML = `<g class="body">${body}</g><g class="legs"></g>`;
  const legs = svg.querySelector('.legs'), bodyG = svg.querySelector('.body');
  const node = s.add(h('div', { 'data-deco': '' }, svg), { x: o.x ?? 540, y: o.y ?? 960, anchor: 'bc', z: o.z ?? 12 });
  const hops = [], walks = [];
  const api = { node, hop(at, n = 1) { hops.push([s.at(at), n]); return api; }, walk(from, to, x1) { walks.push([s.at(from), s.at(to), x1]); return api; }, in(at, p = 'pop', op) { node.in(at, p, op); return api; } };
  s.every((t) => {
    let y = 0, step = Math.floor(t * 8) % 2, moving = false;
    for (const [t0, n] of hops) { const u = (t - t0) / 0.38; if (u >= 0 && u < n) { y = -Math.sin(Math.PI * (u % 1)) * px * 4; moving = true; } }
    for (const [a, b] of walks) if (t >= a && t < b) moving = true;
    bodyG.setAttribute('transform', `translate(0 ${(y + (moving ? 0 : Math.sin(t * 4) * 1.5)).toFixed(1)})`);
    const L = moving ? (step ? [1, 5] : [2, 6]) : [2, 5];
    legs.innerHTML = L.map(x => `<rect x="${x * px}" y="${5 * px + y}" width="${px}" height="${px}" fill="${col}"/>`).join('');
  });
  // walking = additive x offset, a pure function of t (evaluated by the engine before the frame is drawn)
  node.__fx.push({ f: (t) => { let dx = 0; for (const [a, b, x1] of walks) if (t >= a) dx = (x1 - (o.x ?? 540)) * Math.min(1, (t - a) / (b - a)); return { x: dx }; }, from: -1e9, to: 1e9 });
  node.__usesT = true; return api;
}
export function install(E) { }
