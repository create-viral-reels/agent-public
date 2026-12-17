// Kinetic Minimal kit. import * as km from '/blz/styles/kinetic-minimal/kit.js'
import { h, md } from '/blz/engine/dom.js';
import { icon } from '/blz/engine/icons.js';

const NS = 'http://www.w3.org/2000/svg';
const sv = (vb, inner, a = {}) => { const s = document.createElementNS(NS, 'svg'); s.setAttribute('viewBox', vb); for (const k in a) s.setAttribute(k, a[k]); s.innerHTML = inner; return s; };
const ACC = 'var(--accent)';

// giant stopwatch: ticks + accent arc + a needle you rotate: const d = km.dial(); s.node(d.needle).to(at, {rotate: 90})
export function dial(o = {}) {
  const R = o.r ?? 900; let ticks = '';
  for (let i = 0; i < 60; i++) { const a = i / 60 * Math.PI * 2, r1 = R - (i % 5 ? 40 : 90); ticks += `<line x1="${Math.cos(a) * r1}" y1="${Math.sin(a) * r1}" x2="${Math.cos(a) * (R - 10)}" y2="${Math.sin(a) * (R - 10)}" stroke="#0A0A0A" stroke-width="${i % 5 ? 4 : 8}" opacity="${i % 5 ? .35 : .9}"/>`; }
  const s = sv(`${-R - 20} ${-R - 20} ${2 * R + 40} ${2 * R + 40}`, `<circle r="${R}" fill="none" stroke="${ACC}" stroke-width="14" stroke-dasharray="${R * 1.4} ${R * 10}" transform="rotate(-100)"/>${ticks}${[0, 1, 2, 3].map(i => `<circle cx="${Math.cos(-1.75 + i * .35) * R}" cy="${Math.sin(-1.75 + i * .35) * R}" r="16" fill="#fff" stroke="#0A0A0A" stroke-width="6"/>`).join('')}`, { width: 2 * R + 40, height: 2 * R + 40 });
  const needle = document.createElementNS(NS, 'g'); needle.style.transformBox = 'view-box'; needle.style.transformOrigin = '0 0'; needle.innerHTML = `<path d="M0 0 L-14 -${R * 0.5} L0 -${R * 0.86} L14 -${R * 0.5} Z" fill="#0A0A0A"/><path d="M0 -${R * 0.6} l-22 -60 22 -40 22 40 z" fill="#fff" stroke="#0A0A0A" stroke-width="7"/><circle r="40" fill="#0A0A0A"/><circle r="16" fill="${ACC}"/>`; s.appendChild(needle);
  return { el: h('div', { 'data-deco': '' }, s), needle };
}
// green hexagon with a white icon and a callout line to its label
export function hex(name = 'target', label = '', o = {}) {
  const sz = o.size ?? 230, up = o.labelUp !== false;
  const s = sv('-115 -115 230 230', `<path d="M0 -110 L95 -55 L95 55 L0 110 L-95 55 L-95 -55 Z" fill="${ACC}"/><path d="M-95 55 L-95 70 L0 125 L95 70 L95 55" fill="none" stroke="#0A0A0A" stroke-width="10" stroke-linejoin="round"/>`, { width: sz, height: sz });
  const ic = icon(name, { size: sz * 0.42, stroke: 1.8, color: '#fff' }); ic.style.position = 'absolute'; ic.style.left = '50%'; ic.style.top = '50%'; ic.style.transform = 'translate(-50%,-50%)';
  const line = sv('0 0 120 120', '<path class="b-draw" pathLength="1" d="M60 120 L60 60 L10 10" fill="none" stroke="#0A0A0A" stroke-width="4"/>', { width: 120, height: 120 });
  return h('div', { class: 'km-hex' }, up && label && h('div', { class: 'km-hex-label', html: md(label) }), up && line, h('div', { style: { position: 'relative', width: sz + 'px', height: sz + 'px' } }, s, ic));
}
export const pill = (text, on = false) => h('div', { class: 'km-pill' + (on ? ' on' : ''), html: md(text) });
// soft blurred accent arcs at the corners (decor that keeps the white page alive)
export function arcs(s, o = {}) { [[-260, -260, 620], [860, 1560, 700]].forEach(([x, y, d], i) => { const n = s.add(h('div', { class: 'km-arc', 'data-deco': '', style: { width: d + 'px', height: d + 'px' } }), { x, y, anchor: 'tl' }); n.idle('spin', { speed: i ? -6 : 8 }); }); }
// countdown ring with a number (draw the ring with node.draw)
export function ring(n = 4) { const s = sv('0 0 200 200', `<circle cx="100" cy="100" r="88" fill="none" stroke="#e6e6e6" stroke-width="10"/><circle class="b-draw" pathLength="1" cx="100" cy="100" r="88" fill="none" stroke="${ACC}" stroke-width="10" stroke-linecap="round" transform="rotate(-90 100 100)"/>`, { width: 200, height: 200 }); s.style.position = 'absolute'; return h('div', { class: 'km-ring' }, s, h('b', { text: String(n) })); }
// group of people icons, the centre one in ink
export function people(n = 5) { return h('div', { style: { display: 'flex', alignItems: 'flex-end', gap: '10px' } }, Array.from({ length: n }, (_, i) => { const mid = i === Math.floor(n / 2); return icon('user', { size: mid ? 150 : 110, stroke: mid ? 3.4 : 3, color: mid ? '#0A0A0A' : ACC, fill: mid ? '#0A0A0A' : ACC }); })); }
// a glowing accent ellipse to circle a phrase (draws in)
export const glow = (w = 520, hh = 150) => h('div', { class: 'km-glow', style: { width: w + 'px', height: hh + 'px' } });
export const logo = (name) => h('div', { class: 'km-logo' }, h('i'), h('span', { text: name }));
export function install(E) { if (E.cfg.accent) document.documentElement.style.setProperty('--accent', E.style.accents?.[E.cfg.accent] || E.cfg.accent); }
