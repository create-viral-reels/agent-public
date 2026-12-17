// Myth Buster kit. import * as mb from '/blz/styles/myth-buster/kit.js'
//   mb.page(s)                          (layer:'under') dark page + dot grid + caution tape top and bottom
//   mb.header(s, name)                  (layer:'over') red MYTH BUSTER tag left, channel name right
//   mb.caseFile(text, {n}) · mb.stamp('MYTH') · mb.big('NAHI.') · mb.label('MUSCLE + {ELASTIC}') · mb.note(md, {icon})
//   mb.muscle() · mb.band() · mb.capsule() · mb.pill(text, tone) · mb.clock() · mb.stat(label, value) · mb.meter(label, pct)
//   character + hook: mb.doctor(s, o) → .pose(at, name) · mb.hook(s, '*RUKO!* ...', {at, y})
//   infographics: mb.icon(name, tone) · mb.tile(icon, label, tone, {mark}) · mb.arrow(dir) · mb.swatch(color, label, ok) · mb.wave(title) · mb.donut(value, label) · mb.iceberg(top, low) · mb.layers(outer, inner, core)
//   mb.pelvic() · mb.chip(text) · mb.box(text) · mb.neq() · mb.strike(text) · mb.mini(label) · mb.bubble(text) · mb.endCard(o)
//   info pack: mb.src · mb.term · mb.people(s,o) · mb.redflag(s,items,ats) · mb.poll() · mb.recap(myth,fact,points) · mb.teaser(n,text) · mb.diagram('uterus'|'cycle'|'testis')
//   pack 2: mb.factTag(i,n) · mb.srcStrip(t) · mb.fline(md) · mb.dyk(text, src) · mb.mythMeter(s,{at,verdict,y}) · mb.bars(s, items, o) · mb.pattern(s, icons) · diagrams 'heart'|'vulva'|'male'
//   layout: mb.pop · mb.pair · mb.flow3 · mb.row3 · mb.row4
// Positions: widgets sit in the band y 380-1300, centred at x 540; captions are the engine's (y 1530).
import { h, md, svg } from '/blz/engine/dom.js';
import { narrator } from '/blz/engine/characters.js';

const X = () => h('i', { class: 'mb-x' });
const OK = () => h('i', { class: 'mb-ok' });

export function page(s) {
  s.add(h('div', { class: 'mb-page' }), { x: 0, y: 0, anchor: 'tl', z: 0 });
  s.add(h('div', { class: 'mb-tape' }), { x: 0, y: 0, anchor: 'tl', z: 2 });
  s.add(h('div', { class: 'mb-tape mb-tape-b' }), { x: 0, y: 1920, anchor: 'bl', z: 2 });
}
export function header(s, name = 'The Intimacy Guru', tag = 'MYTH BUSTER') {
  s.add(h('div', { class: 'mb-head' }, h('span', { class: 'mb-tag', text: tag }), h('span', { class: 'mb-name', text: name })), { x: 540, y: 250, z: 9 });
}
export const caseFile = (text, o = {}) => h('div', { class: 'mb-case', 'data-rot': o.rot ?? -2.2 }, h('div', { class: 'mb-case-k', text: `CASE FILE #${String(o.n ?? 1).padStart(2, '0')}` }), h('div', { class: 'mb-case-q', html: md(`“${text}”`) }));
export const stamp = (text = 'MYTH', o = {}) => h('div', { class: ['mb-stamp', o.cls], 'data-rot': o.rot ?? -9, text });
export const big = (text, o = {}) => h('div', { class: ['mb-big', o.cls], 'data-c': o.color ?? 'yellow', text });
export const label = (src, o = {}) => h('div', { class: ['mb-label', o.cls], html: md(src) });
export const note = (src, o = {}) => h('div', { class: ['mb-note', o.cls] }, o.icon === 'ok' ? OK() : o.icon === 'x' ? X() : null, h('span', { html: md(src) }));
// red striated muscle in a dark box
export function muscle() {
  let p = ''; for (let i = 0; i < 9; i++) { const x = 30 + i * 22; p += `<path d="M${x} 26 C ${x - 5} 50, ${x + 5} 74, ${x} 98" />`; }
  return h('div', { class: 'mb-muscle' }, svg('0 0 250 124', `<g class="mb-fib">${p}</g>`));
}
// the elastic band: a glowing yellow bar with end dots (stretch it with .to({ sx }))
export const band = () => h('div', { class: 'mb-band' }, h('i'), h('b'), h('i'));
// the neon capsule (stretch with sx / sy)
export const capsule = () => h('div', { class: 'mb-cap' });
export const ticks = () => h('div', { class: 'mb-ticks' }, h('i'), h('i'));
export const pill = (text, tone = 'red') => h('div', { class: 'mb-pill', 'data-t': tone, text });
export const clock = () => h('div', { class: 'mb-clock' }, h('i'));
export const stat = (lab, value) => h('div', { class: 'mb-stat' }, h('div', { class: 'mb-stat-k', text: lab }), h('div', { class: 'mb-stat-v', text: value }));
export const meter = (lab, pct = '0%') => h('div', { class: 'mb-meter' }, h('div', { class: 'mb-meter-top' }, h('span', { text: lab }), h('b', { text: pct })), h('div', { class: 'mb-meter-bar' }, h('i')));
export const ask = (src) => h('div', { class: 'mb-ask' }, h('span', { html: md(src) }), X());
// pelvic floor: a grey U with a red muscle sling inside (squeeze it with .to({ sy }))
export function pelvic() {
  return h('div', { class: 'mb-pelvic' }, svg('0 0 420 220', `<path class="mb-pv-bowl" d="M10 10 C 10 150, 120 205, 210 205 C 300 205, 410 150, 410 10" pathLength="1"/>
    <path class="mb-pv-sling" d="M70 120 C 120 185, 300 185, 350 120" pathLength="1"/><path class="mb-pv-glow" d="M62 135 C 120 205, 300 205, 358 135" pathLength="1"/>`));
}
export const chip = (text) => h('div', { class: 'mb-chip', text });
export const box = (text) => h('div', { class: 'mb-box', text });
export const neq = () => h('div', { class: 'mb-neq', text: '≠' });
export const strike = (text) => h('div', { class: 'mb-strike' }, h('span', { text }), h('i'));
export const mini = (lab) => h('div', { class: 'mb-mini' }, h('div', { class: 'mb-mini-k', text: lab }), h('div', { class: 'mb-mini-bar' }, h('i')));
export const bubble = (text) => h('div', { class: 'mb-bubble' }, h('span', { text: `“${text}”` }), h('i', { class: 'mb-bubble-line' }));
export const science = () => h('div', { class: 'mb-sci' }, X(), h('span', { text: 'science' }));
export function endCard(o = {}) {
  const [a, ...b] = (o.name ?? 'The Intimacy Guru').split(' ');
  return h('div', { class: 'mb-end' }, h('div', { class: 'mb-end-n', html: `${(o.name ?? 'The Intimacy Guru').replace(/(\S+)$/, '<em>$1</em>')}` }),
    o.tagline ? h('div', { class: 'mb-end-t', text: o.tagline }) : null, h('div', { class: 'mb-end-b', text: o.button ?? 'Follow' }));
}

// hymen shapes: 'ring' (annular) or 'crescent' — a dark opening with a neon red rim (draw the rim with .draw / fade)
export function hymen(kind = 'ring') {
  const rim = kind === 'crescent'
    ? '<path class="mb-hy-rim" d="M48 120 C 48 270, 252 270, 252 120" pathLength="1"/>'
    : '<ellipse class="mb-hy-rim" cx="150" cy="150" rx="92" ry="120" pathLength="1"/>';
  return h('div', { class: 'mb-hymen' }, svg('0 0 300 300', `<ellipse class="mb-hy-open" cx="150" cy="150" rx="64" ry="92"/>${rim}`));
}
export const seal = (text = 'SEAL') => h('div', { class: 'mb-seal' }, h('span', { text }));
export const card = (kicker, src) => h('div', { class: 'mb-qcard' }, h('div', { class: 'mb-q-k', text: kicker }), h('div', { class: 'mb-q-t', html: md(src) }));
export const verdict = (lab, tone = 'green', text = 'NORMAL') => h('div', { class: 'mb-verdict' }, h('div', { class: 'mb-v-k', text: lab }), pill(text, tone));
export const sheet = () => h('div', { class: 'mb-sheet' }, h('i', { class: 'mb-sheet-drop' }));

// ── infographics ──────────────────────────────────────────────────────────
// line icons (viewBox 48): drop shield sparkle beaker heart smell itch doctor battery search calendar check cross
const ICONS = {
  drop: '<path d="M24 6 C16 18 12 24 12 30 a12 12 0 0 0 24 0 C36 24 32 18 24 6z"/>',
  shield: '<path d="M24 5 L39 11 V23 C39 33 32 40 24 43 C16 40 9 33 9 23 V11z"/><path d="M17 24 l5 5 l9 -10"/>',
  sparkle: '<path d="M24 6 L27 21 L42 24 L27 27 L24 42 L21 27 L6 24 L21 21z"/>',
  beaker: '<path d="M18 6 h12 M20 6 v12 L10 38 a3 3 0 0 0 3 4 h22 a3 3 0 0 0 3 -4 L28 18 V6"/><path d="M14 30 h20"/>',
  heart: '<path d="M24 40 C10 30 6 22 10 15 a8 8 0 0 1 14 0 a8 8 0 0 1 14 0 C42 22 38 30 24 40z"/>',
  smell: '<path d="M6 18 h24 a5 5 0 1 0 -5 -5 M6 26 h30 a5 5 0 1 1 -5 5 M6 34 h16"/>',
  itch: '<path d="M6 24 l6 -8 l6 16 l6 -16 l6 16 l6 -16 l6 8"/>',
  doctor: '<path d="M12 6 v12 a8 8 0 0 0 16 0 V6"/><path d="M20 26 v6 a8 8 0 0 0 16 0 v-4"/><circle cx="36" cy="24" r="4"/>',
  battery: '<rect x="6" y="15" width="32" height="18" rx="3"/><path d="M41 21 v6"/><rect x="10" y="19" width="7" height="10" class="mb-ic-fill"/>',
  search: '<circle cx="21" cy="21" r="12"/><path d="M30 30 l11 11"/>',
  calendar: '<rect x="7" y="10" width="34" height="31" rx="4"/><path d="M7 19 h34 M16 6 v8 M32 6 v8"/>',
  check: '<path d="M10 25 l9 9 l19 -20"/>',
  cross: '<path d="M12 12 l24 24 M36 12 l-24 24"/>',
  bolt: '<path d="M26 4 L12 27 h11 l-3 17 L36 20 H25z"/>',
  pulse: '<path d="M4 26 h9 l4 -10 l6 20 l5 -14 l3 4 h13"/>',
  glass: '<path d="M14 6 h20 l-2 14 a8 8 0 0 1 -16 0z"/><path d="M24 28 v12 M16 42 h16"/>',
  cigarette: '<rect x="4" y="26" width="34" height="8" rx="2"/><path d="M30 26 v8 M42 26 v8 M40 12 c-4 4 4 6 0 10"/>',
  gauge: '<path d="M8 32 a16 16 0 1 1 32 0"/><path d="M24 32 l8 -10"/><circle cx="24" cy="32" r="2.5"/>',
  cube: '<path d="M24 6 L40 15 V33 L24 42 L8 33 V15z"/><path d="M8 15 L24 24 L40 15 M24 24 V42"/>',
  film: '<rect x="6" y="10" width="36" height="28" rx="3"/><path d="M6 18 h36 M14 10 l4 8 M24 10 l4 8 M34 10 l4 8"/>',
  couple: '<circle cx="16" cy="14" r="6"/><circle cx="32" cy="14" r="6"/><path d="M6 40 c0 -12 20 -12 20 0 M22 40 c0 -12 20 -12 20 0"/>',
  timer: '<circle cx="24" cy="27" r="15"/><path d="M24 27 V18 M20 6 h8 M24 6 v6"/>',
  pill: '<path d="M12 36 a8 8 0 0 1 0 -11 L25 12 a8 8 0 0 1 11 11 L23 36 a8 8 0 0 1 -11 0z"/><path d="M18.5 18.5 l11 11"/>',
  egg: '<ellipse cx="24" cy="26" rx="13" ry="16"/>',
  hand: '<path d="M4 24 l8 -8 h8 l6 4 l6 -4 h8 l4 6"/><path d="M14 26 l8 8 a3 3 0 0 0 4 -4 M20 22 l8 8 a3 3 0 0 0 4 -4 l-6 -8"/><path d="M4 24 l10 12 a3 3 0 0 0 4 0"/>',
  bowl: '<path d="M6 22 h36 a18 16 0 0 1 -36 0z"/><path d="M18 14 c0 -4 4 -4 4 -8 M26 14 c0 -4 4 -4 4 -8"/>',
  bug: '<ellipse cx="24" cy="28" rx="6" ry="11"/><circle cx="24" cy="14" r="4"/><path d="M24 10 V3 M18 24 L6 18 M30 24 L42 18 M18 32 L8 40 M30 32 L40 40"/>',
  syringe: '<path d="M34 6 l8 8 M38 10 L14 34 L8 28 L32 4z M14 34 l-8 8 M22 18 l4 4 M18 22 l4 4"/>',
  sperm: '<ellipse cx="13" cy="20" rx="8" ry="7"/><path d="M21 22 c6 5 9 -5 15 0 s7 6 9 3"/>',
  cloud: '<path d="M14 32 a8 8 0 0 1 2 -16 a10 10 0 0 1 19 2 a7 7 0 0 1 -1 14z"/><path d="M18 38 l-2 4 M26 38 l-2 4 M34 38 l-2 4"/>',
};
export const icon = (name, tone = 'y') => h('div', { class: 'mb-ic', 'data-t': tone }, svg('0 0 48 48', ICONS[name] || ''));
// an icon tile: icon + label, tone y|green|red|grey, optional mark 'ok'|'x' badge top-right
export const tile = (name, lab, tone = 'y', o = {}) => h('div', { class: 'mb-tile', 'data-t': tone }, o.mark === 'ok' ? h('i', { class: 'mb-tile-m ok' }) : o.mark === 'x' ? h('i', { class: 'mb-tile-m x' }) : null, icon(name, tone), h('div', { class: 'mb-tile-l', text: lab }));
// a down / right arrow between infographic steps
export const arrow = (dir = 'down') => h('div', { class: 'mb-arrow', 'data-d': dir, 'data-rot': dir === 'right' ? -90 : dir === 'up' ? 180 : dir === 'left' ? 90 : 0 });
// a colour swatch with ✓ / ✗ (discharge colours, skin tones...)
export const swatch = (color, lab, ok = true) => h('div', { class: 'mb-sw' }, h('i', { class: 'mb-sw-c', style: `background:${color}` }), h('span', { text: lab }), ok ? OK() : X());
// a 28-day line chart: draw its curve with sub(s, n, '.mb-wv') .set({draw:0}).to({draw:1})
// a ring chart: fill it with sub(s, n, '.mb-dn').set({draw:0}).to({draw: pct})
export const donut = (value, lab) => h('div', { class: 'mb-donut' }, svg('0 0 300 300',
  '<circle class="mb-dn-bg" cx="150" cy="150" r="120"/><circle class="mb-dn" cx="150" cy="150" r="120" pathLength="1" transform="rotate(-90 150 150)"/>'),
  h('div', { class: 'mb-dn-c' }, h('b', { text: value }), h('span', { text: lab })));
// an iceberg: a small tip above the water line and a big hidden part (fade '.mb-ib-top' / '.mb-ib-low' in)
export const iceberg = (top = 'Symptoms', low = 'Bina symptoms') => h('div', { class: 'mb-ice' }, svg('0 0 640 560',
  '<path class="mb-ib-w" d="M0 150 H640"/>' +
  '<g class="mb-ib-top"><path d="M320 40 L385 150 H255z"/><text x="420" y="110">' + top + '</text></g>' +
  '<g class="mb-ib-low"><path d="M255 150 H385 L520 330 L340 520 L130 340z"/><text x="320" y="345" text-anchor="middle">' + low + '</text></g>'));
// protective layers: outer ring, inner ring, glowing core, with labels on the right (fade '.mb-ly-o' / '.mb-ly-i' / '.mb-ly-c')
export const layers = (outer, inner, core) => h('div', { class: 'mb-layers' }, svg('0 0 760 460',
  '<g class="mb-ly-o"><circle cx="230" cy="230" r="210"/><path d="M420 120 H500"/><text x="512" y="130">' + outer + '</text></g>' +
  '<g class="mb-ly-i"><circle cx="230" cy="230" r="140"/><path d="M350 230 H500"/><text x="512" y="240">' + inner + '</text></g>' +
  '<g class="mb-ly-c"><circle cx="230" cy="230" r="62"/><path d="M290 330 L500 340"/><text x="512" y="350">' + core + '</text></g>'));
export function wave(title = 'MAHINE BHAR') {
  const d = 'M40 200 C 120 210, 150 170, 230 150 S 330 60, 420 70 S 520 150, 600 130 S 720 90, 780 120';
  return h('div', { class: 'mb-wave' }, h('div', { class: 'mb-wave-k', text: title }), svg('0 0 820 260',
    `<path class="mb-wv-ax" d="M40 230 H780"/><path class="mb-wv" d="${d}" pathLength="1"/>` +
    `<text x="40" y="258">Day 1</text><text x="410" y="258" text-anchor="middle">Day 14</text><text x="780" y="258" text-anchor="end">Day 28</text>`));
}

// ── character + hook ──────────────────────────────────────────────────────
// "Dr. Guru": a doctor presenter (white coat, glasses) standing bottom-right under the captions. Talks on the voice.
//   const dr = mb.doctor(s); dr.pose('w:3', 'surprised'); dr.pose('w:9', 'point-up'); ...  poses: idle wave point-left point-right
//   point-up thumbs-up shrug think present celebrate surprised facepalm
export const doctor = (s, o = {}) => narrator(s, { skin: '#C68A63', hair: '#1E1714', hairStyle: 'side', top: '#F2F0EA', top2: '#2A8C7C', glasses: true, lips: '#9E4E45', x: 850, y: 1960, scale: 0.6, ...o });
// a scroll-stopping hook: red flash + big words that slam in one by one (md *word* = yellow). Call in a scene that starts at 0.
export function hook(s, src, o = {}) {
  const at = s.at(o.at ?? 's'), gap = o.gap ?? 0.09;
  const flash = s.add(h('div', { class: 'mb-flash' }), { x: 0, y: 0, anchor: 'tl', z: 8 });
  flash.set(at, { opacity: 0.85 }); flash.to(at + 0.02, { opacity: 0 }, { dur: 0.45 });
  const words = md(src).split(/\s+/);
  const longest = Math.max(...words.map((w) => w.replace(/<[^>]+>/g, '').length));
  const el = h('div', { class: 'mb-hook', style: longest > 11 ? 'font-size:78px' : longest > 9 ? 'font-size:92px' : '' }, ...words.map((w) => h('span', { html: w })));
  const n = s.add(el, { x: 540, y: o.y ?? 620, z: 6 });
  el.querySelectorAll('span').forEach((sp, i) => s.node(sp).in(at + 0.05 + i * gap, 'pop', { dur: 0.22 }));
  n.set(at, { scale: 1.12 }); n.to(at + 0.05 + words.length * gap, { scale: 1 }, { dur: 0.4, ease: 'out-back' });
  s.sfx(at, 'impact', { gain: 0.55 });
  return n;
}

// ── information pack (recap, sources, terms, people scale, red flags, poll, teaser, diagrams, layout helpers) ──
// layout helpers: pop a tile/el in with a sound; pair = A → B; flow3 = A → B → C; row3 = three tiles in a row; row4 = four small tiles
// numbers inside stat cards and rings count up from 0 when they pop in ("13 cm", "~8,000 baar", "99%"; skips "5 mein se 1")
export function countUp(s, el, at) {
  el.querySelectorAll('.mb-stat-v, .mb-dn-c b').forEach((v) => {
    const m = v.textContent.trim().match(/^([~]?)(\d[\d,]*(?:\.\d+)?)(.*)$/);
    if (!m || /\d/.test(m[3])) return;
    const num = parseFloat(m[2].replace(/,/g, '')), dec = (m[2].split('.')[1] || '').length, comma = m[2].includes(',');
    s.node(v).count(at, num, { from: 0, dur: 0.9, prefix: m[1], suffix: m[3], format: (x) => (dec ? x.toFixed(dec) : comma ? Math.round(x).toLocaleString('en-IN') : String(Math.round(x))) });
  });
}
export const pop = (s, el, pos, at, snd = 'pop') => { const n = s.add(el, pos).in(at, 'pop', { dur: 0.35 }); s.sfx(at, snd, { gain: 0.35 }); countUp(s, el, at); return n; };
export const pair = (s, y, a, b) => { pop(s, tile(...a[0]), { x: 330, y }, a[1]); s.add(arrow('right'), { x: 540, y }).in(b[1], 'fade', { dur: 0.2 }); return pop(s, tile(...b[0]), { x: 750, y }, b[1], 'ding'); };
export const flow3 = (s, y, a, b, c) => {
  const SM = { width: '250px', height: '250px' };
  pop(s, tile(...a[0]), { x: 195, y }, a[1]).css(SM); s.add(arrow('right'), { x: 367, y }).in(b[1], 'fade', { dur: 0.2 });
  pop(s, tile(...b[0]), { x: 540, y }, b[1]).css(SM); s.add(arrow('right'), { x: 713, y }).in(c[1], 'fade', { dur: 0.2 });
  return pop(s, tile(...c[0]), { x: 885, y }, c[1], 'ding').css(SM);
};
export const row3 = (s, y, items) => items.forEach(([args, at], i) => pop(s, tile(...args), { x: 220 + i * 320, y }, at));
export const row4 = (s, y, items) => items.forEach(([args, at], i) => pop(s, tile(...args), { x: 150 + i * 260, y }, at).css({ width: '230px', height: '250px' }));
// a small source tag under a number: mb.src('NHS 2024')
export const src = (text) => h('div', { class: 'mb-src' }, h('b', { text: 'SOURCE' }), h('span', { text }));
// a jargon pop-up: mb.term('Ovulation', 'anda nikalna')
export const term = (word, meaning) => h('div', { class: 'mb-term' }, h('b', { text: word }), h('span', { text: '= ' + meaning }));
// relatable scale: a grid of `total` people, `hi` of them light up at `hiAt`. mb.people(s, { total: 10, hi: 9, y: 700, at, hiAt, tone })
export function people(s, o) {
  const total = o.total ?? 10, cols = o.cols ?? Math.min(total, 10), size = o.size ?? (cols > 6 ? 82 : 110), gap = size * 1.12;
  const P = (on) => h('div', { class: ['mb-person', on && 'on'], 'data-t': o.tone ?? 'y' }, svg('0 0 40 56', '<circle cx="20" cy="11" r="9"/><path d="M4 54 C4 30 36 30 36 54 Z"/>'));
  const rows = Math.ceil(total / cols), x0 = 540 - (cols - 1) * gap / 2, y0 = (o.y ?? 700) - (rows - 1) * gap * 0.6;
  for (let i = 0; i < total; i++) {
    const x = x0 + (i % cols) * gap, y = y0 + Math.floor(i / cols) * gap * 1.2;
    s.add(P(false), { x, y }).css({ width: size + 'px' }).in(`${o.at ?? 's'}+${(i * 0.03).toFixed(2)}`, 'pop', { dur: 0.2 });
    if (i < (o.hi ?? 0)) { const on = s.add(P(true), { x, y, z: 2 }).css({ width: size + 'px' }); on.set('s', { opacity: 0 }); on.to(`${o.hiAt}+${(i * 0.05).toFixed(2)}`, { opacity: 1 }, { dur: 0.15 }); }
  }
  s.sfx(o.hiAt, 'ding', { gain: 0.35 });
}
// the red-flag box: mb.redflag(s, ['Tez dard', 'Bleeding'], ['w:10', 'w:12'], { y })
export function redflag(s, items, ats, o = {}) {
  const box = h('div', { class: 'mb-flag' }, h('div', { class: 'mb-flag-k', text: o.title ?? 'DOCTOR KAB?' }), ...items.map((t) => h('div', { class: 'mb-flag-i', text: t })));
  const n = s.add(box, { x: 540, y: o.y ?? 720 }).in(o.at ?? 's+0.05', 'rise', { dur: 0.35 });
  box.querySelectorAll('.mb-flag-i').forEach((el, i) => { s.node(el).in(ats[i], 'slide-left', { dur: 0.3 }); s.sfx(ats[i], 'tick', { gain: 0.35 }); });
  return n;
}
// poll: two buttons SACH / MYTH + "comment karo"
export const poll = () => h('div', { class: 'mb-poll' }, h('div', { class: 'mb-poll-b', 'data-t': 'green', text: 'SACH?' }), h('div', { class: 'mb-poll-b', 'data-t': 'red', text: 'MYTH?' }), h('div', { class: 'mb-poll-c', text: 'COMMENT KARO ↓' }));
// recap card: myth ✗ vs fact ✓ + takeaways (animate '.mb-rc-p' items with s.node)
export const recap = (myth, fact, points = []) => h('div', { class: 'mb-recap' },
  h('div', { class: 'mb-rc-row' }, h('div', { class: 'mb-rc-m' }, h('b', { text: 'MYTH' }), h('span', { text: myth })), h('div', { class: 'mb-rc-f' }, h('b', { text: 'FACT' }), h('span', { text: fact }))),
  h('div', { class: 'mb-rc-k', text: 'YAAD RAKHO' }), ...points.map((p) => h('div', { class: 'mb-rc-p', text: p })));
// next-episode teaser
export const teaser = (n, text) => h('div', { class: 'mb-teaser' }, h('div', { class: 'mb-tz-k', text: `AGLA CASE FILE #${n}` }), h('div', { class: 'mb-tz-t', text }), h('i'));
// simple line diagrams: 'uterus' (tubes + ovaries + path), 'cycle' (28-day ring), 'testis'. Reveal '.mb-dg' paths with draw.
export function diagram(kind, o = {}) {
  const el = diagramEl(kind); if (o.sm) el.classList.add('sm'); return el;
}
function diagramEl(kind) {
  const L = (x, y, t, a = 'start') => `<text x="${x}" y="${y}" text-anchor="${a}">${t}</text>`;
  if (kind === 'uterus') return h('div', { class: 'mb-diag' }, svg('0 0 760 520',
    '<path class="mb-dg" pathLength="1" d="M300 150 C300 260 330 330 360 360 L360 440 M460 150 C460 260 430 330 400 360 L400 440 M300 150 C340 130 420 130 460 150"/>' +
    '<path class="mb-dg" pathLength="1" d="M300 150 C240 110 190 110 150 150 M460 150 C520 110 570 110 610 150"/>' +
    '<ellipse class="mb-dg mb-dg-o" pathLength="1" cx="135" cy="185" rx="38" ry="26"/><ellipse class="mb-dg mb-dg-o" pathLength="1" cx="625" cy="185" rx="38" ry="26"/>' +
    '<circle class="mb-dg-egg" cx="560" cy="122" r="14"/>' +
    L(20, 245, 'Ovary') + L(600, 90, 'Fallopian tube') + L(380, 250, 'Uterus', 'middle') + L(420, 410, 'Cervix') + L(420, 470, 'Vagina')));
  if (kind === 'cycle') {
    const arc = (a0, a1, cls) => { const r = 190, c = 260, p = (a) => [c + r * Math.sin(a * Math.PI / 14), c - r * Math.cos(a * Math.PI / 14)]; const [x0, y0] = p(a0), [x1, y1] = p(a1); return `<path class="mb-dg ${cls}" pathLength="1" d="M${x0} ${y0} A${r} ${r} 0 ${a1 - a0 > 14 ? 1 : 0} 1 ${x1} ${y1}"/>`; };
    return h('div', { class: 'mb-diag' }, svg('0 0 760 520', arc(0, 5, 'mb-c-p') + arc(5.4, 12, 'mb-c-f') + arc(12.4, 15.6, 'mb-c-o') + arc(16, 27.6, 'mb-c-l') +
      L(520, 120, 'Period') + L(520, 380, 'Fertile days') + L(30, 420, 'Agla period') + `<text class="mb-c-mid" x="260" y="270" text-anchor="middle">~28 din</text>`));
  }
  if (kind === 'heart') return h('div', { class: 'mb-diag' }, svg('0 0 760 520',
    '<path class="mb-dg mb-dg-r" pathLength="1" d="M380 480 C 210 370 120 270 160 170 C 200 80 320 80 380 170 C 440 80 560 80 600 170 C 640 270 550 370 380 480z"/>' +
    '<path class="mb-dg" pathLength="1" d="M380 170 C 360 250 360 330 380 420 M300 250 C 340 270 420 270 460 250"/>' + L(620, 120, 'Heart muscle') + L(40, 470, 'Stress → kamzor')));
  if (kind === 'vulva') return h('div', { class: 'mb-diag' }, svg('0 0 760 520',
    '<ellipse class="mb-dg mb-dg-o" pathLength="1" cx="380" cy="270" rx="120" ry="215"/><ellipse class="mb-dg" pathLength="1" cx="380" cy="290" rx="58" ry="150"/>' +
    '<circle class="mb-dg-egg" cx="380" cy="105" r="12"/><circle class="mb-dg-egg" cx="380" cy="215" r="7"/><ellipse class="mb-dg mb-dg-r" pathLength="1" cx="380" cy="330" rx="26" ry="52"/>' +
    L(540, 110, 'Clitoris') + L(540, 220, 'Urethra (peshab)') + L(540, 340, 'Vagina (andar)') + L(30, 470, 'Vulva = bahar ka hissa')));
  if (kind === 'male') return h('div', { class: 'mb-diag' }, svg('0 0 760 520',
    '<path class="mb-dg" pathLength="1" d="M200 200 C 300 190 420 190 560 210 C 600 215 610 260 570 270 C 420 290 300 290 200 280"/>' +
    '<ellipse class="mb-dg mb-dg-o" pathLength="1" cx="230" cy="380" rx="70" ry="90"/><path class="mb-dg mb-dg-r" pathLength="1" d="M290 340 C 340 300 330 230 260 170 C 220 140 170 150 150 190"/>' +
    L(600, 200, 'Penis') + L(320, 470, 'Testis') + L(40, 140, 'Vas deferens')));
  return h('div', { class: 'mb-diag' }, svg('0 0 760 520',
    '<ellipse class="mb-dg" pathLength="1" cx="300" cy="300" rx="110" ry="150"/><path class="mb-dg" pathLength="1" d="M400 200 C470 230 470 380 400 420"/><path class="mb-dg" pathLength="1" d="M400 200 C430 120 470 80 520 60"/>' +
    L(170, 490, 'Testis') + L(480, 330, 'Epididymis') + L(530, 70, 'Vas deferens')));
}

// ── graphics pack 2: fact counter, source strip, myth-meter, bars, icon pattern, did-you-know, fact line ──
export const factTag = (i, n) => h('div', { class: 'mb-fact', html: `FACT <b>${i}</b>/${n}` });
export const srcStrip = (text) => h('div', { class: 'mb-srcstrip', text: 'SOURCES: ' + text });
export const fline = (src) => h('div', { class: 'mb-fline', html: md(src) });
export const dyk = (text, source) => h('div', { class: 'mb-dyk' }, h('div', { class: 'mb-dyk-k', text: 'KYA AAP JAANTE HO?' }), h('div', { class: 'mb-dyk-t', html: md(text) }), source ? h('div', { class: 'mb-dyk-s', text: 'Source: ' + source }) : null);
// myth-meter: a gauge whose needle swings from SACH (left) to MYTH (right) at `at`, with the verdict word under it
export function mythMeter(s, o = {}) {
  const el = h('div', { class: 'mb-mm' }, svg('0 0 520 290', '<path class="mb-mm-g" d="M40 260 A220 220 0 0 1 260 40"/><path class="mb-mm-r" d="M260 40 A220 220 0 0 1 480 260"/><text x="60" y="285">SACH</text><text x="460" y="285" text-anchor="end">MYTH</text>'),
    h('i', { class: 'mb-mm-n' }), h('b', { class: 'mb-mm-c' }), h('div', { class: 'mb-mm-v', text: o.verdict ?? 'MYTH.' }));
  const n = s.add(el, { x: 540, y: o.y ?? 1040 }).in(o.in ?? 's', 'pop', { dur: 0.35 });
  const nd = s.node(el.querySelector('.mb-mm-n')).origin('50% 100%');
  nd.set('s', { rotate: -10 }); nd.to(o.at, { rotate: 62 }, { dur: 0.55, ease: 'out-back' });
  s.node(el.querySelector('.mb-mm-v')).set('s', { opacity: 0 }).to(o.at, { opacity: 1 }, { dur: 0.2 });
  return n;
}
// horizontal bar chart: items [{ label, value, text, tone, at }]; bars grow to value/max
export function bars(s, items, o = {}) {
  const max = o.max ?? Math.max(...items.map((i) => i.value));
  const el = h('div', { class: 'mb-bars' }, ...items.map((it) => h('div', { class: 'mb-bar', 'data-t': it.tone ?? 'y' }, h('div', { class: 'mb-bar-l', text: it.label }), h('div', { class: 'mb-bar-t' }, h('i', { style: `width:${Math.max(4, 100 * it.value / max)}%` })), h('div', { class: 'mb-bar-v', text: it.text ?? String(it.value) }))));
  const n = s.add(el, { x: 540, y: o.y ?? 720 }).in(o.in ?? 's+0.05', 'rise', { dur: 0.35 });
  el.querySelectorAll('.mb-bar').forEach((row, i) => {
    const at = items[i].at;
    s.node(row.querySelector('.mb-bar-t i')).origin('0% 50%').set('s', { sx: 0 }).to(at, { sx: 1 }, { dur: 0.8, ease: 'out-cubic' });
    s.node(row.querySelector('.mb-bar-v')).set('s', { opacity: 0 }).to(at, { opacity: 1 }, { dur: 0.3 });
    s.sfx(at, 'tick', { gain: 0.35 });
  });
  return n;
}
// faint topic icons drifting behind everything (call in the 'under' page scene)
export function pattern(s, icons = ['heart', 'drop', 'shield', 'sparkle']) {
  const P = [[150, 520], [920, 610], [110, 980], [960, 1120], [200, 1500], [880, 1580], [540, 1720], [600, 420]];
  P.forEach(([x, y], i) => {
    const n = s.add(h('div', { class: 'mb-pat' }, icon(icons[i % icons.length], 'grey')), { x, y, z: 1 });
    n.idle('breathe', { amp: 0.06, period: 3 + (i % 3) });
  });
}
export function install(E) { }
