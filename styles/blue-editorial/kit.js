// Blue Editorial kit. import * as be from '/blz/styles/blue-editorial/kit.js'
import { h, md } from '/blz/engine/dom.js';
import { ui } from '/blz/engine/ui.js';
import { icon } from '/blz/engine/icons.js';
import { narrator } from '/blz/engine/characters.js';

// eyebrow with a rule: "─── WHAT'S INSIDE"
export const eyebrow = (t) => ui.eyebrow(t, { dot: false, rule: true });
// bold black headline; *words* turn into the soft grey italic serif, {words} turn blue
export const headline = (src, o = {}) => ui.title(src, { size: o.size ?? 'l', align: o.align ?? 'center', w: o.w ?? 980 });
// blue check rows; items: 'text' or ['text', 'right label']. returns {el, rows}
export function checks(items) {
  const rows = items.map(it => { const [t, r] = Array.isArray(it) ? it : [it]; return h('div', { class: 'be-row' }, h('i', {}, icon('check', { size: 36, stroke: 3.2 })), h('span', { html: md(t) }), r && h('small', { text: r })); });
  return { el: h('div', { class: 'be-checks' }, rows), rows };
}
// rows rise in and tick one by one (gap s). Returns the time after the last tick.
export function tick(s, C, at, o = {}) {
  let t = s.at(at); const gap = o.gap ?? 0.4;
  C.rows.forEach((r) => { s.node(r).in(t, 'rise'); s.node(r).on(t + 0.22, 'done'); s.node(r.querySelector('i')).fromTo(t + 0.22, { scale: 0.6 }, { scale: 1 }, { dur: 0.45, ease: 'pop' }); s.sfx(t + 0.22, 'tick'); t += gap; });
  return t;
}
// phone screen: a blue header and a list that can tick. rows: [[day, text]]. returns {el, rows}
export function screen(title, sub, rows) {
  const R = rows.map(([d, t]) => h('div', {}, h('b', { text: d }), h('span', { text: t }), h('i', {}, icon('check', { size: 20, stroke: 3.4 }))));
  return { el: h('div', { class: 'be-screen' }, h('h6', {}, h('small', { text: sub }), h('span', { text: title })), h('div', { class: 'be-sched' }, R)), rows: R };
}
// a light phone holding a screen element. returns {el, slot}
export function phone(content, o = {}) { const P = ui.phone({ w: o.w ?? 300, tone: 'light' }); P.slot.appendChild(content.el || content); return P; }
// full blue price card. o: {label, badge, now, was, note, items}. returns {el, now}
export function priceCard(o = {}) {
  const now = h('b', { class: 'be-now', text: o.now ?? '$49' });
  const el = h('div', { class: 'be-price' },
    h('div', { class: 'be-price-top' }, h('span', { text: o.label ?? 'EVERYTHING INSIDE' }), h('span', { class: 'be-badge', text: o.badge ?? 'LIFETIME' })),
    h('div', { class: 'be-price-row' }, now, o.was && h('s', { text: o.was })),
    o.note && h('div', { class: 'be-price-note', text: o.note }),
    o.items && h('div', { class: 'be-price-items' }, o.items.map(t => h('span', {}, icon('check', { size: 28, stroke: 3 }), h('span', { text: t })))));
  return { el, now };
}
// giant blue call to action with a round arrow button
export const download = (t = 'DOWNLOAD', ic = 'arrow-down') => h('div', { class: 'be-dl' }, h('span', { text: t }), h('i', {}, icon(ic, { size: 70, stroke: 2.8 })));
// the host: the shared narrator standing at the bottom centre (reads style.json "narrator" + reel.json overrides)
export function host(s, o = {}) { const d = s.engine.style.narrator || {}, user = s.engine.cfg.narrator || {}; return narrator(s, { ...d, ...user, ...o }); }
export function install(E) { }
