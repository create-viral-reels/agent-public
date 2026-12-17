// Rose Line kit. import * as rl from '/blz/styles/rose-line/kit.js'
import { h, md, svg } from '/blz/engine/dom.js';
import { icon as lineIcon } from '/blz/engine/icons.js';
import { particles } from '/blz/engine/particles.js';

export const ROSE = '#F0647A', BLUSH = '#F2A6AE', SAGE = '#8FB98A', INK = '#F6ECE8';

// ── page ─────────────────────────────────────────────
// persistent backdrop pieces: slow dust motes + the series name at the top. Use in a layer:'under' scene.
export function page(s, o = {}) {
  particles.dust(s, { count: o.dust ?? 46, color: '242,166,174', size: 2.6, alpha: 0.45, seed: 7 });
  if (o.series) s.add(h('div', { class: 'rl-head', text: o.series }), { x: 540, y: o.headY ?? 250 }).in(o.at ?? 0, 'fade', { dur: 0.8 });
}
// the serif line under the drawing: 'Main words *soft pink italic*' ('|' = new line). Add at y ≈ 1440.
export const line = (src, o = {}) => h('div', { class: ['rl-line', o.small && 'small'], html: md(src) });
export const num = (t) => h('div', { class: 'rl-num', text: t });                 // '01' over the line
export const label = (t, o = {}) => h('div', { class: ['rl-label', o.rose && 'rose'], text: t });
export const note = (src) => h('div', { class: 'rl-note', html: md(src).replace(/<em>/g, '<b>').replace(/<\/em>/g, '</b>') });
export const pill = (t, ic) => h('div', { class: 'rl-pill' }, ic ? lineIcon(ic, { size: 30, stroke: 2 }) : null, h('span', { text: t }));
export const bubble = (t, o = {}) => h('div', { class: 'rl-bubble', text: t, style: o.tail ? { '--tail': o.tail } : {} });
export const myth = (t) => h('div', { class: 'rl-myth', text: t });

// ── line art (draws on with rl.draw) ──────────────────
// any SVG line drawing: rl.art('0 0 200 160', '<path d="..."/>', {w, h, color, soft, dim})
export function art(vb, inner, o = {}) {
  const [, , vw, vh] = vb.split(/\s+/).map(Number), w = o.w ?? 300, hh = o.h ?? Math.round(w * vh / vw);
  const el = svg(vb, inner, { class: ['rl-art', 'b-draw', o.soft && 'soft', o.dim && 'dim'].filter(Boolean).join(' '), width: w, height: hh });
  el.querySelectorAll('path,circle,ellipse,rect,line,polyline').forEach(p => { if (!p.classList.contains('solid')) p.setAttribute('pathLength', '1'); });
  el.style.setProperty('--sw', (3.2 * vw / w).toFixed(3));   // ≈ 3.2 px on screen whatever the size
  if (o.color) el.style.setProperty('--c', o.color);
  return el;
}
// a built-in line icon (heart, brain, chat, shield, user, users, check, send, help, alert ...) in the glow style
export function icon(name, o = {}) {
  const el = lineIcon(name, { size: o.size ?? 200, stroke: 2, draw: true }); el.classList.add('rl-art'); el.style.setProperty('--sw', (3.2 * 24 / (o.size ?? 200)).toFixed(3));
  if (o.soft) el.classList.add('soft'); if (o.color) el.style.setProperty('--c', o.color); return el;
}
// draw a line-art node on (hidden before `at`): rl.draw(s, node, at, {dur})
export function draw(s, node, at, o = {}) {
  node.fromTo(at, { draw: 0 }, { draw: 1 }, { dur: o.dur ?? 1.1, ease: o.ease ?? 'in-out-sine' });
  if (o.sfx !== false) s.sfx(at, 'whoosh-soft', { gain: 0.22 });
  return node;
}

// people: a simple head-and-shoulders outline. o.hair: 'long' | 'short'
export function person(o = {}) {
  const long = o.hair !== 'short';
  const inner = long
    ? '<path d="M60 14c-22 0-34 18-32 42 1 14-2 26-10 34 10 4 20 2 26-4M60 14c22 0 34 18 32 42-1 14 2 26 10 34-10 4-20 2-26-4"/><ellipse cx="60" cy="50" rx="21" ry="26"/><path d="M8 168c0-34 22-56 52-56s52 22 52 56"/>'
    : '<ellipse cx="60" cy="50" rx="22" ry="27"/><path d="M38 44c2-18 12-24 22-24s20 6 22 24"/><path d="M8 168c0-34 22-56 52-56s52 22 52 56"/>';
  return art('0 0 120 170', inner, { w: o.w ?? 220, color: o.color, soft: o.soft });
}
// the uterus (front view): body, lining, tubes, ovaries
export function uterus(o = {}) {
  return art('0 0 220 170', `
    <path d="M78 44H142C142 98 128 112 122 118V156H98V118C92 112 78 98 78 44Z"/>
    <path class="thin" d="M92 56H128L110 100Z"/>
    <path d="M78 50C58 30 34 28 24 46C18 58 26 70 36 66M142 50C162 30 186 28 196 46C202 58 194 70 184 66"/>
    <ellipse cx="30" cy="78" rx="13" ry="9"/><ellipse cx="190" cy="78" rx="13" ry="9"/>`, { w: o.w ?? 420, color: o.color });
}
// little cramp zig-zags around a point
export const cramps = (o = {}) => art('0 0 60 24', '<path d="M2 14l8-8 8 10 8-10 8 10 8-10 8 10 8-8"/>', { w: o.w ?? 70, color: o.color ?? ROSE });
// a drop of blood, filled with a soft glowing gradient
export function drop(o = {}) {
  const el = art('0 0 100 130', `<defs><radialGradient id="rl-drop" cx="40%" cy="62%" r="70%"><stop offset="0" stop-color="#FF7A90"/><stop offset=".6" stop-color="#E0304C"/><stop offset="1" stop-color="#8E1A2C"/></radialGradient></defs>
    <path class="solid" d="M50 6C50 6 14 56 14 84a36 36 0 0 0 72 0C86 56 50 6 50 6Z"/>
    <path d="M50 6C50 6 14 56 14 84a36 36 0 0 0 72 0C86 56 50 6 50 6Z"/><path class="thin" d="M32 78c0-10 6-22 12-30"/>`, { w: o.w ?? 260 });
  return el;
}
// a germ
export const germ = (o = {}) => art('0 0 40 40', '<circle cx="20" cy="20" r="8"/><path d="M20 4v6M20 30v6M4 20h6M30 20h6M9 9l4 4M27 27l4 4M31 9l-4 4M13 27l-4 4"/>', { w: o.w ?? 56, color: o.color ?? BLUSH, soft: true });
// a curved line that ends in a paper plane (share)
export const sendPath = (o = {}) => art('0 0 600 520', '<path d="M20 500C200 500 260 380 330 300S470 120 560 40"/>', { w: o.w ?? 600, color: o.color ?? BLUSH, soft: true });

// ── widgets ──────────────────────────────────────────
// cycle ring of dots; the first `on` dots light up red from `at`. Returns the dot nodes.
export function ring(s, o = {}) {
  const n = o.n ?? 28, r = o.r ?? 230, cx = o.x ?? 540, cy = o.y ?? 760, on = o.on ?? 5, at = s.at(o.at ?? 's'), onAt = s.at(o.onAt ?? at + 0.8);
  const dots = [];
  for (let i = 0; i < n; i++) {
    const a = -Math.PI / 2 + (i / n) * Math.PI * 2, lit = i < on;
    const d = s.add(h('i', { class: 'rl-dot' + (lit ? ' on' : '') }), { x: cx + Math.cos(a) * r, y: cy + Math.sin(a) * r });
    d.in(lit ? onAt + i * 0.12 : at + i * 0.025, lit ? 'pop' : 'fade', { dur: 0.35, sfx: false }); dots.push(d);
  }
  if (o.sfx !== false) s.sfx(onAt, 'tick', { gain: 0.25 });
  return dots;
}
// comfort gauge: needle angle from --v (0 = red, 1 = green). Animate with node.to(at, {'--v': 0.85})
let gid = 0;
export function gauge(text = 'COMFORT') {
  const id = 'rlg' + (gid++);
  return h('div', { class: 'rl-gauge', html: `<svg viewBox="0 0 190 120"><defs><linearGradient id="${id}"><stop offset="0" stop-color="#F0647A"/><stop offset=".5" stop-color="#E8B86A"/><stop offset="1" stop-color="#8FB98A"/></linearGradient></defs><path d="M20 100A75 75 0 0 1 170 100" fill="none" stroke="url(#${id})" stroke-width="10" stroke-linecap="round"/></svg><i class="needle"></i><i class="hub"></i><div class="lab">${text}</div>` });
}
// vertical meter (animate '--fill' 0..1)
export const meter = () => h('div', { class: 'rl-meter' }, h('i'));
// a row of `days` cells; `on` = indices lit red, `ov` = indices glowing (ovulation window)
export function dayBar(days = 24, on = [0, 1, 2, 3, 4], ov = []) {
  return h('div', { class: 'rl-bar' }, ...Array.from({ length: days }, (_, i) => h('i', { class: on.includes(i) ? 'on' : ov.includes(i) ? 'ov' : '' })));
}
export const chance = () => h('div', { class: 'rl-chance' }, h('i'));
// on/off toggle: node.on(at, 'on') = yes. labels: {no, yes}
export const toggle = (o = {}) => h('div', { class: 'rl-toggle' },
  h('span', { class: 'no', text: o.no ?? 'Not today' }), h('div', { class: 'sw' }, h('b')), h('span', { class: 'yes', text: o.yes ?? 'Yes' }));
// checklist row with an icon; tick it with rl.tick(s, row, at)
export function row(text, ic = 'check') {
  const box = h('div', { class: 'box' }, lineIcon('check', { size: 40, stroke: 2.6, draw: true }));
  return h('div', { class: 'rl-row' }, icon(ic, { size: 64, soft: true }), h('span', { class: 't', text }), box);
}
export function tick(s, rowEl, at) {
  const ck = rowEl.querySelector('.box svg'); s.node(ck).fromTo(at, { draw: 0 }, { draw: 1 }, { dur: 0.4, ease: 'out-cubic' });
  s.sfx(at, 'tick', { gain: 0.35 });
}
// end card: the series name, big
export const endCard = (src) => h('div', { class: 'rl-end', html: md(src) });
export const rule = () => h('div', { class: 'rl-rule' });

export function install(E) { }
