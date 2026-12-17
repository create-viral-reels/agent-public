// Orange Editorial signature pieces. Import in scenes:  import * as oe from '/blz/styles/orange-editorial/kit.js';
import { h, md } from '/blz/engine/dom.js';
import { ui } from '/blz/engine/ui.js';

// black mono pill: "01 // SETUP"
export const label = (src) => h('div', { class: 'oe-label', html: md(src) });

// obsidian chapter card with a glowing italic numeral and a pager. Use on an `s.backdrop('oe-dark')` scene.
export function chapter(n = 1, total = 4, o = {}) {
  return h('div', { class: 'oe-chapter' }, h('div', { class: 'oe-chapter-title', text: o.title ?? `Step ${String(n).padStart(2, '0')}` }), ui.steps(total, { active: n }));
}

// orange core with dark dots orbiting: "the AI is working"
export function orbit(o = {}) {
  const ring = h('div', { class: 'oe-orbit-ring' });
  const n = o.dots ?? 8; for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2; const d = h('i'); d.style.transform = `translate(${Math.cos(a) * 62}px, ${Math.sin(a) * 62}px)`; ring.appendChild(d); }
  return h('div', { class: 'oe-orbit' }, h('div', { class: 'oe-orbit-core' }), ring);
}

// "style sheet" card: rows of label / value
export function sheet(title, rows = [], o = {}) {
  const c = ui.card({ tone: 'light', w: o.w ?? 860, title });
  c.slot.appendChild(h('div', { class: 'oe-rows' }, rows.map(([k, v]) => h('div', { class: 'oe-row' }, h('b', { text: k }), h('span', { html: md(v) })))));
  return c;
}

// app window with a serif greeting, like a desktop AI app
export function app(greeting = 'Good morning', o = {}) {
  const w = ui.window({ kind: 'mac', tone: 'light', w: o.w ?? 900, h: o.h, title: o.title ?? '' });
  w.slot.appendChild(h('div', { class: 'oe-spark', html: '✳' , style: { fontSize: '64px' } }));
  w.slot.appendChild(h('div', { class: 'oe-greet', text: greeting }));
  return w;
}

export function install(E) { /* default transition + motion come from style.json */ }
