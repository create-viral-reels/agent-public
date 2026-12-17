// Living Screencast kit. import * as ls from '/blz/styles/living-screencast/kit.js'
import { h, md } from '/blz/engine/dom.js';
import { icon } from '/blz/engine/icons.js';
import { mascot } from '/blz/engine/characters.js';
import { clamp, ease } from '/blz/engine/core.js';

// app window: sidebar + main column (slot). o: {w, h}. Height fits the content unless h is given. returns {el, slot}
export function app(title = 'Studio · New project', o = {}) {
  const main = h('div', { class: 'ls-main' }, h('div', { class: 'ls-bar' }, h('b'), h('b'), h('b'), h('span', { text: title, style: { marginLeft: '14px' } })));
  const st = { width: (o.w ?? 860) + 'px' }; if (o.h) st.height = o.h + 'px';
  const el = h('div', { class: 'ls-app', style: st }, h('div', { class: 'ls-side' }, h('i', { class: 'on' }), h('i'), h('i'), h('i')), main);
  return { el, slot: main };
}
export const heading = (t) => h('div', { class: 'ls-h', html: md(t) });
// text field; returns {el, text}. Type into it with s.node(f.text).type(at, '...', {cps, caret: true})
export function field(label = 'Describe your video') { const text = h('span'); return { el: h('div', { class: 'ls-field' }, h('small', { text: label }), text), text }; }
// option cards [[icon, label, colour]]; returns {el, opts}. Select one with s.node(opts[i]).on(at, 'on')
export function options(items) { const opts = items.map(([ic, label, col]) => h('div', { class: 'ls-opt' }, h('span', { style: { background: col ?? '#6E56F8' } }, icon(ic, { size: 52, stroke: 2.2 })), h('b', { text: label }))); return { el: h('div', { class: 'ls-opts' }, opts), opts }; }
export const chip = (t) => h('div', { class: 'ls-chip', html: md(t) });
// primary action button. Press it with s.node(btn).on(at, 'press').on(at + 0.2, null)
export const go = (t = 'Generate', ic = 'sparkle') => h('div', { class: 'ls-go' }, h('span', { text: t }), icon(ic, { size: 40, stroke: 2.4 }));
export const row = (...kids) => h('div', { class: 'ls-row' }, kids);
export const panel = (title, items) => h('div', { class: 'ls-panel' }, h('h6', { text: title }), items.map(([c, t]) => h('div', {}, h('i', { style: { background: c } }), h('span', { text: t }))));
// numbered step pills; returns {el, items}. States: 'on' (current) and 'done' (green check)
export function steps(labels) { const items = labels.map((l, i) => h('div', { class: 'ls-step' }, h('i', {}, h('b', { text: String(i + 1) }), icon('check', { size: 26, stroke: 3 })), h('span', { text: l }))); return { el: h('div', { class: 'ls-steps' }, items), items }; }
// the finished output card (9:16 thumbnail). o: {title, dur, from, to}. Animate its scrubber with '--p' (0-100)
export function result(o = {}) {
  return h('div', { class: 'ls-result', style: o.from ? { background: `linear-gradient(160deg, ${o.from} 0%, ${o.via ?? '#FF7A9A'} 45%, ${o.to ?? '#7C5CFF'} 100%)` } : {} },
    h('i', { class: 'sun' }), h('i', { class: 'hill' }), h('i', { class: 'hill b' }), h('div', { class: 'dur', text: o.dur ?? '0:15' }),
    h('div', { class: 'play' }, icon('play', { size: 44, stroke: 2.6, fill: 'currentColor' })),
    h('div', { class: 'meta' }, h('span', { text: o.title ?? 'Your video' }), h('div', { class: 'scrub' }, h('i'))));
}
// a click ring at a frame point
export function ripple(s, x, y, at, o = {}) { const n = s.add(h('div', { class: 'ls-ripple', 'data-deco': '' }), { x, y, z: 8 }); n.hide().fromTo(at, { scale: 0.3, opacity: 0.9 }, { scale: 1.7, opacity: 0 }, { dur: o.dur ?? 0.5, ease: 'out-quad' }); return n; }

// the guide: Blip the mascot walks between frame points and does the clicking.
// o: {x, y, size, color}. walkTo(at, x, y, dur) arrives at at + dur. click(at, [x, y]) hops, clicks and rings.
export function guide(s, o = {}) {
  const X0 = o.x ?? 860, Y0 = o.y ?? 1500;
  const m = mascot(s, { color: o.color ?? '#FF7A45', size: o.size ?? 140, x: X0, y: Y0 });
  const keys = [[-1e9, X0, Y0]]; const ez = ease('in-out-cubic');
  m.node.__fx.push({ from: -1e9, to: 1e9, f: (t) => {
    let a = keys[0], b = keys[0]; for (let i = 0; i < keys.length; i++) if (keys[i][0] <= t) { a = keys[i]; b = keys[i + 1] || keys[i]; }
    if (b === a) return { x: a[1] - X0, y: a[2] - Y0 };
    const u = ez(clamp((t - (b[0] - b[3])) / b[3]));
    return { x: a[1] + (b[1] - a[1]) * u - X0, y: a[2] + (b[2] - a[2]) * u - Y0 };
  } });
  const api = { m, node: m.node,
    walkTo(at, x, y, dur = 0.8) { keys.push([s.at(at) + dur, x, y, dur]); keys.sort((p, q) => p[0] - q[0]); m.hop(at, Math.max(1, Math.round(dur / 0.42))); return api; },
    click(at, x, y) { m.hop(at, 1); s.sfx(at, 'click'); if (x != null) ripple(s, x, y, s.at(at) + 0.12); return api; },
    wave(at) { m.wave(at); return api; }, in(at, p = 'pop') { m.in(at, p); return api; } };
  return api;
}
export function install(E) { }
