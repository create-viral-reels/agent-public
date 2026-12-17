// Breaking News kit. import * as bn from '/blz/styles/breaking-news/kit.js'
import { h, md, svg } from '/blz/engine/dom.js';

// a front page. o: {name, date, issue, price, tag, tagline, head, deck, photo: url | 'city' | null, caption, cols, w}
// returns {el, head, photo, tag}
export function page(o = {}) {
  const head = h('div', { class: 'bn-head', html: md(o.head ?? 'Big news|today.') });
  const tag = h('div', { class: 'bn-tag' }, h('b', { text: o.tag ?? 'BREAKING' }), h('span', { text: o.tagline ?? 'Live · developing story' }));
  const ph = o.photo === null ? null : photo(o.photo ?? 'city', { h: o.photoH ?? 400, caption: o.caption });
  const el = h('div', { class: 'bn-page', style: { width: (o.w ?? 940) + 'px' } },
    h('div', { class: 'bn-mast', text: o.name ?? 'The Daily Brief' }),
    h('div', { class: 'bn-date' }, h('span', { text: o.date ?? 'Saturday, 15 November 2026' }), h('span', { text: `${o.issue ?? 'No. 315'} · ${o.price ?? '$1.00'}` })),
    tag, head, o.deck && h('div', { class: 'bn-deck', html: md(o.deck) }), ph && ph.el, ph && o.caption && h('div', { class: 'bn-cap', text: o.caption }),
    o.cols !== 0 && columns(o.cols ?? 3));
  return { el, head, tag, photo: ph && ph.el };
}
// halftone print photo: an image URL, or 'city' for a built-in skyline. returns {el}
export function photo(src = 'city', o = {}) {
  const inner = src === 'city' ? city() : h('div', { class: 'bn-img', style: { backgroundImage: `url(${src})` } });
  return { el: h('div', { class: 'bn-photo', style: { height: (o.h ?? 400) + 'px', width: o.w ? o.w + 'px' : undefined } }, inner) };
}
const city = () => svg('0 0 860 400', `<defs><linearGradient id="bnSky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f4efe6"/><stop offset="1" stop-color="#a39b8e"/></linearGradient></defs>
<rect width="860" height="400" fill="url(#bnSky)"/><circle cx="640" cy="120" r="64" fill="#fff" opacity=".85"/>
<path d="M0 400 V250 h60 v-40 h40 v60 h50 V170 h70 v100 h40 v-70 h60 v120 h50 V140 h30 v-30 h20 v30 h30 v150 h60 v-90 h70 v120 h40 V200 h80 v200 Z" fill="#4a463f"/>
<path d="M0 400 V320 h90 v-30 h60 v50 h110 v-60 h80 v70 h140 v-40 h90 v40 h120 v-50 h80 v70 h90 V400 Z" fill="#26241f"/>`, { width: '100%', height: '100%', preserveAspectRatio: 'xMidYMid slice' });
// decorative body-text columns (grey lines)
export function columns(n = 3, lines = 7) {
  const col = (k) => h('div', { class: 'bn-col' }, Array.from({ length: lines }, (_, i) => h('i', { style: { width: i === 0 ? '80%' : (88 + ((i * 37 + k * 13) % 12)) + '%' } })));
  return h('div', { class: 'bn-cols' }, Array.from({ length: n }, (_, k) => col(k)));
}
// a torn newspaper clipping holding anything (quote, stat). returns the element
export const clipping = (...kids) => h('div', { class: 'bn-clip' }, kids);
export const quote = (text, by) => [h('div', { class: 'bn-quote', html: md(text) }), by && h('div', { class: 'bn-by', text: '— ' + by })];
export const stat = (num, label) => h('div', { class: 'bn-stat' }, h('b', { text: num }), h('span', { html: md(label) }));
// the live ticker (put it in a layer:'over' scene). items: ['...', '...']. o: {y, label, speed px/s, at}
export function ticker(s, items, o = {}) {
  const track = h('div', { class: 'bn-track' }, [...items, ...items, ...items].map(t => h('span', { text: t })));
  const n = s.add(h('div', { class: 'bn-ticker', 'data-marquee': '' }, h('b', {}, h('i'), h('span', { text: o.label ?? 'LIVE' })), track), { x: 540, y: o.y ?? 1500 });
  n.in(o.at ?? 0.3, 'slide-up', { sfx: 'swoosh' });
  s.node(track).fromTo(o.at ?? 0.3, { '--tx': 0 }, { '--tx': (o.speed ?? 170) * 60 }, { dur: 60, ease: 'linear' });
  return n;
}
export function install(E) {
  // 'spin-in': the classic newspaper spin, landing with a thud
  E.registerIn('spin-in', (n, at, o = {}) => {
    const d = o.dur ?? 1.0, r = n.__base.rotate || 0;
    n.from(at, { rotate: r - (o.turns ?? 2) * 360, scale: o.from ?? 0.04 }, { dur: d, ease: 'out-cubic' }); n.from(at, { opacity: 0 }, { dur: 0.1, ease: 'linear' });
    const t = n.at(at); if (o.sfx !== false) { n.scene.sfx(t, 'swoosh'); n.scene.sfx(t + d - 0.05, 'impact', { gain: 0.6 }); }
    n.scene.camera.kick(t + d - 0.02, { zoom: 1.035 });
  });
}
