// Rupee Cards kit. import * as rc from '/blz/styles/rupee-cards/kit.js'
import { h, md, svg } from '/blz/engine/dom.js';
import { icon } from '/blz/engine/icons.js';
import { footage } from '/blz/engine/footage.js';
import { particles } from '/blz/engine/particles.js';

export const ORANGE = '#F26A1B', COCOA = '#3A1D0E', GOLD = '#F5B82E', GREEN = '#15A05A', PEACH = '#FFF1E6';

// two-tone headline: cocoa words, *orange* words. o: {size: 'l'|'m'|'s', w}
export const head = (text, o = {}) => h('div', { class: 'rc-head' + (o.size && o.size !== 'l' ? ' ' + o.size : ''), html: md(text), style: o.w ? { width: o.w + 'px' } : {} });
export const label = (text, o = {}) => h('div', { class: 'rc-label' + (o.orange ? ' o' : ''), html: md(text) });
// a big orange amount that counts up (Indian grouping for Indian languages: ₹12,34,567). Placed for you; returns the node.
export function money(s, value, o = {}) {
  const num = h('b', { text: (o.prefix ?? '₹') + '0' }), el = h('div', { class: 'rc-amount' }, num, o.label ? h('span', { html: md(o.label) }) : null);
  if (o.size) num.style.fontSize = o.size + 'px';
  const n = s.add(el, { x: o.x ?? 540, y: o.y ?? 760, anchor: o.anchor ?? 'c', parent: o.parent });
  s.node(num).count(o.at ?? 's', value, { from: o.from ?? 0, dur: o.dur ?? 1.1, prefix: o.prefix ?? '₹', suffix: o.suffix ?? '', ease: o.ease ?? 'out-expo' });
  return n;
}
// a bank / app notification card. o: {title, amount, icon, time}
export const alert = (o = {}) => h('div', { class: 'rc-card rc-alert' }, h('div', { class: 'ic' }, icon(o.icon ?? 'wallet', { size: 52, stroke: 2.4 })),
  h('div', {}, h('small', { html: md(o.title ?? 'Salary credited') }), h('b', { html: md(o.amount ?? '₹27,000') })), o.time ? h('i', { class: 't', text: o.time }) : null);
export const chip = (text, o = {}) => h('div', { class: 'rc-chip' + (o.tone ? ' ' + o.tone : '') }, o.icon ? icon(o.icon, { size: 36, stroke: 2.8 }) : null, h('span', { html: md(text) }));
export const saved = (text = 'Saved ₹50') => chip(text, { tone: 'green', icon: 'check' });
// the gold rupee coin (use the 'coin-spin' entrance). o: {size, sym}
export const coin = (o = {}) => h('div', { class: 'rc-coin', style: { width: (o.size ?? 320) + 'px', height: (o.size ?? 320) + 'px', fontSize: Math.round((o.size ?? 320) * 0.5) + 'px' } }, h('b', { text: o.sym ?? '₹' }));
export const ring = (size = 560) => h('div', { class: 'rc-ring', style: { width: size + 'px', height: size + 'px' } });
// an app tile for "app A vs app B" (use made-up names, never real logos). o: {name, price, color, letter, icon}
export const app = (o = {}) => h('div', { class: 'rc-card rc-app' },
  h('div', { class: 'logo', style: { background: o.color ?? ORANGE } }, o.icon ? icon(o.icon, { size: 60, stroke: 2.4 }) : (o.letter ?? (o.name || 'A')[0])),
  h('b', { text: o.name ?? 'Zaika' }), o.price ? h('span', { html: md(o.price) }) : null);
export const vs = (text = 'vs') => h('div', { class: 'rc-vs', text });
// simple flat food / thing drawings for combo cards: burger fries cola chai pizza thali
const FOOD = {
  burger: '<path d="M14 46 Q14 16 50 16 Q86 16 86 46 Z" fill="#F0A73A"/><circle cx="36" cy="30" r="2.4" fill="#FFF2D6"/><circle cx="52" cy="25" r="2.4" fill="#FFF2D6"/><circle cx="64" cy="33" r="2.4" fill="#FFF2D6"/><path d="M10 50 Q20 44 30 50 T50 50 T70 50 T90 50 L90 56 L10 56 Z" fill="#5DBB4A"/><rect x="12" y="55" width="76" height="14" rx="7" fill="#6B3A1E"/><path d="M14 56 L86 56 L70 66 Z" fill="#F9D45C"/><path d="M14 72 L86 72 Q86 86 50 86 Q14 86 14 72 Z" fill="#F0A73A"/>',
  fries: '<rect x="30" y="14" width="8" height="40" rx="3" fill="#F9D45C" transform="rotate(-8 34 34)"/><rect x="42" y="10" width="8" height="44" rx="3" fill="#FFE07A"/><rect x="54" y="12" width="8" height="42" rx="3" fill="#F9D45C" transform="rotate(7 58 33)"/><rect x="64" y="18" width="8" height="38" rx="3" fill="#FFE07A" transform="rotate(12 68 37)"/><path d="M24 40 L76 40 L68 88 L32 88 Z" fill="#E5484D"/><path d="M34 52 Q50 62 66 52" stroke="#fff" stroke-width="4" fill="none"/>',
  cola: '<path d="M30 30 L70 30 L64 88 L36 88 Z" fill="#E5484D"/><rect x="26" y="22" width="48" height="10" rx="5" fill="#fff"/><rect x="54" y="4" width="5" height="22" rx="2" fill="#3A1D0E" transform="rotate(14 56 15)"/><path d="M38 52 L62 52 L60 66 L40 66 Z" fill="#fff" opacity=".9"/>',
  chai: '<path d="M22 40 L78 40 L70 84 Q50 92 30 84 Z" fill="#B5652B"/><ellipse cx="50" cy="40" rx="28" ry="7" fill="#D69A5C"/><path d="M40 12 Q34 20 40 28 M52 8 Q46 18 52 28 M64 12 Q58 20 64 28" stroke="#C9A890" stroke-width="3.5" fill="none" stroke-linecap="round"/>',
  pizza: '<path d="M50 90 L14 22 Q50 6 86 22 Z" fill="#F9D45C"/><path d="M14 22 Q50 6 86 22 L82 30 Q50 16 18 30 Z" fill="#E09B3D"/><circle cx="44" cy="40" r="6" fill="#E5484D"/><circle cx="60" cy="52" r="6" fill="#E5484D"/><circle cx="48" cy="64" r="5" fill="#E5484D"/>',
  thali: '<circle cx="50" cy="54" r="38" fill="#D7DCE2"/><circle cx="50" cy="54" r="31" fill="#EEF1F4"/><circle cx="36" cy="46" r="9" fill="#F0A73A"/><circle cx="62" cy="44" r="9" fill="#5DBB4A"/><circle cx="58" cy="66" r="9" fill="#E5484D"/><path d="M28 62 Q38 74 46 64" stroke="#fff" stroke-width="7" stroke-linecap="round" fill="none"/>',
};
export const food = (name, size = 120) => svg('0 0 100 100', FOOD[name] || FOOD.burger, { width: size, height: size });
// a combo / plan card with an old (struck) and a new price. o: {title, items: ['burger','fries','cola'], price, old, win}
export const combo = (o = {}) => h('div', { class: 'rc-card rc-combo' + (o.win ? ' win' : '') }, h('div', { class: 'top', html: md(o.title ?? 'Combo A') }),
  h('div', { class: 'items' }, ...(o.items ?? ['burger', 'fries', 'cola']).map((f, i) => food(f, i === 0 ? 128 : 100))),
  o.old ? h('div', { class: 'old', text: o.old }) : null, h('div', { class: 'price', text: o.price ?? '₹239' }));
// a calculator. pressKeys(s, calc, at, ['2','4','9','−','2','3','9','='], {cps}) presses them and shows the result
export function calc(o = {}) {
  const disp = h('div', { class: 'disp', text: o.value ?? '0' }), keys = ['7', '8', '9', '÷', '4', '5', '6', '×', '1', '2', '3', '−', '0', '.', '=', '+'].map(k => h('i', { class: /[÷×−+=]/.test(k) ? 'o' : '', text: k }));
  const el = h('div', { class: 'rc-calc' }, disp, h('div', { class: 'keys' }, ...keys)); return { el, disp, keys };
}
export function pressKeys(s, C, at, seq, o = {}) {
  const t0 = s.at(at), gap = o.gap ?? 0.16; let shown = '';
  seq.forEach((k, i) => { const key = C.keys.find(x => x.textContent === k); const t = t0 + i * gap; if (key) { s.node(key).on(t, 'press').on(t + 0.1, null); } s.sfx(t, 'tick', { gain: 0.35 });
    shown = k === '=' ? (o.result ?? shown) : (/[÷×−+]/.test(k) ? shown + ' ' + k + ' ' : shown + k); s.node(C.disp).set(t, { text: shown.trim() }); });
  return t0 + seq.length * gap;
}
// a budget / progress bar (placed). o: {label, right, value 0-1, at, dur, x, y}
export function bar(s, o = {}) {
  const fill = h('div', { class: 'fill' }), el = h('div', { class: 'rc-bar' }, h('div', { class: 'lbl' }, h('b', { html: md(o.label ?? 'Spent') }), h('span', { html: md(o.right ?? '') })), h('div', { class: 'track' }, fill));
  const n = s.add(el, { x: o.x ?? 540, y: o.y ?? 1000, anchor: 'c' }); s.node(fill).fromTo(o.at ?? 's', { sx: 0 }, { sx: o.value ?? 0.7 }, { dur: o.dur ?? 1.0, ease: 'out-cubic' }); return n;
}
// the creator's own talking-head clip in a rounded frame (blz footage add <reel> clip.mp4 --name face). o: {x,y,w,h,at,start}
export function face(s, clip, o = {}) {
  const w = o.w ?? 360, hh = o.h ?? 480, box = h('div', { class: 'rc-face', style: { width: w + 'px', height: hh + 'px', position: 'relative' } });
  const n = s.add(box, { x: o.x ?? 250, y: o.y ?? 420, anchor: 'c' }); footage(s, clip, { parent: box, x: w / 2, y: hh / 2, w, h: hh, at: o.at ?? 's', start: o.start ?? 0, fit: 'cover' }); return n;
}
export const brand = (text = 'Blizmatt', o = {}) => h('div', { class: 'rc-brand' }, h('i', { text: o.mark ?? '₹' }), h('span', { text }));
export const sparkle = (s, x, y, at) => particles.burst(s, { at, x, y, color: GOLD, count: 18, r0: 150, dur: 0.6, width: 7 });

export function install(E) {
  // 'card-pop': a soft springy rise for cards and chips
  E.registerIn('card-pop', (n, at, o = {}) => { n.from(at, { scale: o.from ?? 0.86, y: (n.__base.y || 0) + (o.dist ?? 46) }, { dur: o.dur ?? 0.55, ease: 'spring(0.35)' }); n.from(at, { opacity: 0 }, { dur: 0.18, ease: 'linear' }); if (o.sfx !== false) n.scene.sfx(n.at(at), o.sound ?? 'pop', { gain: 0.45 }); });
  // 'coin-spin': the rupee flips in on its vertical axis and the shine sweeps across
  E.registerIn('coin-spin', (n, at, o = {}) => { n.persp(1100); n.from(at, { ry: o.turns ?? 540, scale: 0.3, y: (n.__base.y || 0) - 260 }, { dur: o.dur ?? 1.0, ease: 'out-cubic' }); n.from(at, { opacity: 0 }, { dur: 0.12, ease: 'linear' }); n.fromTo(n.at(at) + (o.dur ?? 1.0) - 0.15, { '--shine': 130 }, { '--shine': -30 }, { dur: 0.7, ease: 'in-out-sine' }); if (o.sfx !== false) n.scene.sfx(n.at(at) + 0.55, 'coin', { gain: 0.6 }); });
}
