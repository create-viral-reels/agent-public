// Cut-Paper Land kit. import * as cp2 from '/blz/styles/cut-paper/kit.js'
import { h, md, svg } from '/blz/engine/dom.js';
import { icon } from '/blz/engine/icons.js';
import { rng } from '/blz/engine/core.js';

export const PAPER = '#F3EBDD', TEAL = '#3FA796', LIGHT = '#8FD3C2', DEEP = '#2D6F64', GREEN = '#7CC36E', SUN = '#FFC93C', RED = '#E8553F', SKY = '#BFE3F0', INK = '#2E2A24', CREAM = '#FFFDF8';
const W = 1080, H = 1920;

// a hill layer: wavy top edge from y0 down to the bottom of the frame. o: {y, amp, bumps, seed, color}
export function hill(o = {}) {
  const r = rng(o.seed ?? 3), n = o.bumps ?? 4, y0 = o.y ?? 1300, amp = o.amp ?? 90, pts = [];
  for (let i = 0; i <= n * 2; i++) pts.push([-40 + (i / (n * 2)) * (W + 80), y0 - (i % 2 ? amp * (0.6 + r() * 0.6) : amp * r() * 0.35)]);
  let d = `M-40 ${H + 40} L${pts[0][0]} ${pts[0][1]}`;
  for (let i = 1; i < pts.length; i++) { const [px, py] = pts[i - 1], [x, y] = pts[i], mx = (px + x) / 2; d += ` C${mx} ${py} ${mx} ${y} ${x} ${y}`; }
  d += ` L${W + 40} ${H + 40} Z`;
  return h('div', { class: 'cp2-layer cp2-shadow' }, svg(`0 0 ${W} ${H}`, `<path d="${d}" fill="${o.color ?? TEAL}"/>`, { width: W, height: H }));
}
// a winding white path / river across a hill. o: {color, width}
export const road = (o = {}) => h('div', { class: 'cp2-layer' }, svg(`0 0 ${W} ${H}`, `<path d="M${o.x0 ?? 470} ${H + 30} C ${o.x0 ?? 470} 1700, 760 1640, 640 1540 S 470 1420, 560 1350" fill="none" stroke="${o.color ?? CREAM}" stroke-width="${o.width ?? 56}" stroke-linecap="round"/>`, { width: W, height: H }));
// the smiling sun. o: {size, face, color}
export function sun(o = {}) {
  const S = o.size ?? 300, rays = Array.from({ length: 12 }, (_, i) => `<path d="M100 6 L109 34 L91 34 Z" fill="#F9A43A" transform="rotate(${i * 30} 100 100)"/>`).join('');
  const face = o.face === false ? '' : `<path d="M74 92 Q81 84 88 92" stroke="${INK}" stroke-width="5" fill="none" stroke-linecap="round"/><path d="M112 92 Q119 84 126 92" stroke="${INK}" stroke-width="5" fill="none" stroke-linecap="round"/><path d="M80 112 Q100 132 120 112" stroke="${INK}" stroke-width="5.5" fill="none" stroke-linecap="round"/><circle cx="70" cy="110" r="8" fill="#F98F6B" opacity=".7"/><circle cx="130" cy="110" r="8" fill="#F98F6B" opacity=".7"/>`;
  return h('div', { class: 'cp2-shadow', style: { width: S + 'px', height: S + 'px' } }, svg('0 0 200 200', `<g class="rays">${rays}</g><circle cx="100" cy="100" r="62" fill="${o.color ?? SUN}"/>${face}`, { width: S, height: S }));
}
export const cloud = (o = {}) => h('div', { class: 'cp2-shadow' }, svg('0 0 220 100', `<path d="M30 80 Q8 80 12 60 Q14 40 40 44 Q48 14 84 18 Q112 0 138 26 Q170 16 182 44 Q214 46 208 72 Q206 84 186 84 Z" fill="${o.color ?? '#FFFFFF'}"/>`, { width: o.w ?? 260, height: (o.w ?? 260) * 100 / 220 }));
// a little house. o: {w, color, roof, door}
export function house(o = {}) {
  const w = o.w ?? 130, c = o.color ?? '#FFD166', roof = o.roof ?? RED;
  return h('div', { class: 'cp2-shadow' }, svg('0 0 100 120', `<path d="M8 50 L50 10 L92 50 Z" fill="${roof}"/><rect x="16" y="48" width="68" height="70" fill="${c}"/><rect x="26" y="60" width="16" height="16" fill="#FFF4C7"/><rect x="58" y="60" width="16" height="16" fill="#FFF4C7"/><rect x="42" y="88" width="16" height="30" fill="${o.door ?? DEEP}"/>`, { width: w, height: w * 1.2 }));
}
// a tall town building (offices, flats). o: {w, h, color}
export function tower(o = {}) {
  const w = o.w ?? 110, hh = o.h ?? 260, c = o.color ?? '#F2F2F2', rows = Math.floor((hh - 30) / 34), win = Array.from({ length: rows }, (_, r) => `<rect x="18" y="${20 + r * 34}" width="22" height="18" fill="#BFE3F0"/><rect x="60" y="${20 + r * 34}" width="22" height="18" fill="#BFE3F0"/>`).join('');
  return h('div', { class: 'cp2-shadow' }, svg(`0 0 100 ${hh}`, `<rect x="4" y="0" width="92" height="${hh}" fill="${c}"/>${win}`, { width: w, height: hh * w / 100 }));
}
// an Indian temple with a shikhara and a flag. o: {w, color}
export const temple = (o = {}) => h('div', { class: 'cp2-shadow' }, svg('0 0 120 170', `<path d="M60 14 L60 2 L80 8 L60 14" fill="${RED}"/><path d="M60 16 C 40 40, 34 70, 34 96 L86 96 C 86 70, 80 40, 60 16 Z" fill="${o.color ?? '#F6B26B'}"/><path d="M60 24 L60 96" stroke="#E0914A" stroke-width="4"/><rect x="18" y="94" width="84" height="56" fill="${o.body ?? '#FFE0B2'}"/><path d="M48 150 L48 118 Q60 104 72 118 L72 150 Z" fill="${DEEP}"/><rect x="8" y="148" width="104" height="14" fill="#E0914A"/>`, { width: o.w ?? 160, height: (o.w ?? 160) * 170 / 120 }));
// a round tree. o: {h, color}
export const tree = (o = {}) => h('div', { class: 'cp2-shadow' }, svg('0 0 100 150', `<rect x="44" y="80" width="12" height="70" fill="#8A5A3B"/><circle cx="50" cy="56" r="44" fill="${o.color ?? DEEP}"/><circle cx="34" cy="46" r="12" fill="#ffffff" opacity=".12"/>`, { width: (o.h ?? 180) * 100 / 150, height: o.h ?? 180 }));
// a paper sign with the idea of the line. o: {tone: 'red'|'teal', small, rotate}
export const sign = (text, o = {}) => h('div', { class: 'cp2-sign' + (o.tone ? ' ' + o.tone : '') + (o.small ? ' small' : ''), html: md(text) });
export const tag = (text, o = {}) => h('div', { class: 'cp2-tag' }, o.icon ? icon(o.icon, { size: 38, stroke: 2.8 }) : null, h('span', { html: md(text) }));
// any idea as a paper badge: a line icon on a coloured paper disc. o: {color, size}
export const badge = (name, o = {}) => h('div', { class: 'cp2-badge', style: { width: (o.size ?? 220) + 'px', height: (o.size ?? 220) + 'px', background: o.color ?? RED } }, icon(name, { size: Math.round((o.size ?? 220) * 0.46), stroke: 2.4 }));
export const num = (text) => h('div', { class: 'cp2-num', text });
// birds that flap (placed). o: {x, y, n, at}
export function birds(s, o = {}) {
  const els = Array.from({ length: o.n ?? 3 }, (_, i) => h('div', { style: { position: 'absolute', left: `${i * 110}px`, top: `${(i % 2) * 44}px`, transformOrigin: '50% 50%' } }, svg('0 0 60 30', `<path d="M2 18 Q16 2 30 18 Q44 2 58 18" stroke="${INK}" stroke-width="4" fill="none" stroke-linecap="round"/>`, { width: 96, height: 48 })));
  const n = s.add(h('div', { style: { position: 'relative', width: '200px', height: '80px' } }, ...els), { x: o.x ?? 300, y: o.y ?? 600, anchor: 'c' });
  s.every((t) => els.forEach((e, i) => { e.style.transform = `scaleY(${(0.55 + 0.45 * Math.cos(t * 9 + i)).toFixed(3)}) translateX(${(Math.sin(t * 0.8 + i) * 18).toFixed(1)}px)`; }));
  return n;
}
// a paper plane looping along a curve, leaving a dotted trail (placed). o: {at, dur, from: [x,y], c1, c2, to: [x,y], size}
export function plane(s, o = {}) {
  const t0 = s.at(o.at ?? 's'), dur = o.dur ?? 3, P0 = o.from ?? [-80, 900], P1 = o.c1 ?? [300, 500], P2 = o.c2 ?? [760, 1200], P3 = o.to ?? [1160, 560];
  const B = (u) => { const a = 1 - u; return [a * a * a * P0[0] + 3 * a * a * u * P1[0] + 3 * a * u * u * P2[0] + u * u * u * P3[0], a * a * a * P0[1] + 3 * a * a * u * P1[1] + 3 * a * u * u * P2[1] + u * u * u * P3[1]]; };
  const dots = Array.from({ length: 34 }, (_, i) => { const [x, y] = B(i / 34); return h('i', { style: { position: 'absolute', left: (x - 5) + 'px', top: (y - 5) + 'px', width: '10px', height: '10px', borderRadius: '50%', background: o.trail ?? INK, opacity: 0 } }); });
  const p = h('div', { style: { position: 'absolute', left: '0px', top: '0px' } }, svg('0 0 120 80', `<path d="M4 40 L116 6 L52 52 Z" fill="#FFFFFF"/><path d="M52 52 L116 6 L64 76 Z" fill="#E6E0D4"/><path d="M4 40 L52 52 L44 64 Z" fill="#D8D1C2"/>`, { width: o.size ?? 150, height: (o.size ?? 150) * 80 / 120 }));
  const wrap = h('div', { class: 'cp2-layer' }, ...dots, p); s.add(wrap, { x: 0, y: 0, anchor: 'tl' });
  s.every((t) => { const u = Math.min(1, Math.max(0, (t - t0) / dur)), [x, y] = B(u), [x2, y2] = B(Math.min(1, u + 0.01)), ang = Math.atan2(y2 - y, x2 - x) * 180 / Math.PI;
    p.style.transform = `translate(${(x - 75).toFixed(1)}px, ${(y - 50).toFixed(1)}px) rotate(${ang.toFixed(1)}deg)`; p.style.opacity = t < t0 ? 0 : 1;
    dots.forEach((d, i) => { d.style.opacity = t >= t0 && i / 34 < u - 0.03 ? 0.55 : 0; }); });
}
// a whole land in one call (placed, enters in layers). o: {at, sun, town, temple, trees, road, seed, palette}
export function land(s, o = {}) {
  const at = s.at(o.at ?? 's'), out = {}, k = o.seed ?? 3;
  if (o.sun !== false) { out.sun = s.add(sun({ size: o.sunSize ?? 300 }), { x: o.sunX ?? 790, y: o.sunY ?? 560 }); out.sun.in(at + 0.5, 'rise', { dist: 320, dur: 0.9 }); s.node(out.sun.el.querySelector('.rays')).to(at, { rotate: 40 }, { dur: 12, ease: 'linear' }); }
  if (o.clouds !== false) [[180, 380, 240], [900, 300, 200]].forEach(([x, y, w], i) => s.add(cloud({ w }), { x, y }).in(at + 0.3 + i * 0.15, 'fade', { dur: 0.5 }).to(at, { x: (i ? -1 : 1) * 70 }, { dur: 12, ease: 'linear' }));
  out.far = s.add(hill({ y: 1180, amp: 120, bumps: 3, seed: k, color: o.far ?? LIGHT }), { x: 0, y: 0, anchor: 'tl' }); out.far.in(at, 'paper-up');
  if (o.town !== false) { const row = [house({ color: '#FFD166' }), tower({ h: 300, color: '#FFFFFF' }), house({ color: '#F28F6B', roof: DEEP }), house({ color: '#FFFFFF', roof: RED }), tower({ h: 220, color: '#FFD166' })];
    (o.temple ? row.slice(0, 4) : row).forEach((el, i) => s.add(el, { x: 180 + i * 175, y: 1290, anchor: 'bc' }).in(at + 0.55 + i * 0.08, 'paper-up', { dist: 140 })); }
  if (o.temple) s.add(temple({}), { x: o.templeX ?? 860, y: 1330, anchor: 'bc' }).in(at + 0.9, 'paper-up', { dist: 160 });
  out.mid = s.add(hill({ y: 1320, amp: 80, bumps: 4, seed: k + 2, color: o.mid ?? TEAL }), { x: 0, y: 0, anchor: 'tl' }); out.mid.in(at + 0.15, 'paper-up');
  if (o.trees !== false) [[120, 1420, 190], [940, 1440, 170], [300, 1470, 150]].forEach(([x, y, hh], i) => s.add(tree({ h: hh }), { x, y, anchor: 'bc' }).in(at + 0.7 + i * 0.1, 'paper-up', { dist: 120 }));
  out.near = s.add(hill({ y: 1500, amp: 60, bumps: 3, seed: k + 5, color: o.near ?? GREEN }), { x: 0, y: 0, anchor: 'tl' }); out.near.in(at + 0.3, 'paper-up');
  if (o.road !== false) s.add(road({}), { x: 0, y: 0, anchor: 'tl' }).in(at + 0.6, 'fade', { dur: 0.4 });
  return out;
}

export function install(E) {
  // 'paper-up': a paper layer slides up from below with a tiny overshoot and a page sound
  E.registerIn('paper-up', (n, at, o = {}) => { n.from(at, { y: (n.__base.y || 0) + (o.dist ?? 520) }, { dur: o.dur ?? 0.7, ease: 'spring(0.3)' }); if (o.sfx) n.scene.sfx(n.at(at), 'pageflip', { gain: 0.4 }); });
}
