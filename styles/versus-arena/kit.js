// Versus Arena kit. import * as va from '/blz/styles/versus-arena/kit.js'
// Side 'a' = left, red corner. Side 'b' = right, blue corner. Gold = the winner.
import { h, svg } from '/blz/engine/dom.js';
import { icon } from '/blz/engine/icons.js';
import { particles } from '/blz/engine/particles.js';

export const RED = '#FF3D3D', BLUE = '#2F80FF', GOLD = '#FFD54A';

// the arena (put it in a layer:'under' scene): coloured spotlights, crowd bokeh, ring ropes with corner posts
export function arena(s, o = {}) {
  s.add(h('div', { class: 'va-arena', 'data-deco': '' }, h('i', { class: 'spot l' }), h('i', { class: 'spot r' }), h('i', { class: 'spot c' })), { x: 540, y: 960 });
  particles.bokeh(s, { count: 20, colors: ['255,90,90', '90,150,255', '255,240,220'], size: 46, z: 0 });
  if (o.ropes !== false) s.add(h('div', { class: 'va-ropes', 'data-deco': '' }, h('i', { class: 'post l' }), h('i', { class: 'post r' }), h('b'), h('b'), h('b')), { x: 540, y: o.ropeY ?? 1590 });
}
// scoreboard. o: {a, b, sa, sb, round}. returns {el, a, b, round} (a/b = the score digits)
export function board(o = {}) {
  const a = h('b', { class: 'va-sc', text: String(o.sa ?? 0) }), b = h('b', { class: 'va-sc', text: String(o.sb ?? 0) }), round = h('div', { class: 'va-round', text: o.round ?? 'ROUND 1' });
  return { el: h('div', { class: 'va-board' }, h('div', { class: 'va-board-row' }, h('span', { class: 'va-nm a', text: o.a ?? 'RED' }), a, h('i', { text: ':' }), b, h('span', { class: 'va-nm b', text: o.b ?? 'BLUE' })), round), a, b, round };
}
// change a score digit with a slam + impact
// (set + to, not fromTo: a fromTo would hold the digit at its "from" size before the change)
export function score(s, digit, at, v) { s.node(digit).set(at, { text: String(v), scale: 2 }).to(at, { scale: 1 }, { dur: 0.45, ease: 'pop' }); s.sfx(at, 'impact', { gain: 0.7 }); }
// a fighter: round badge (icon or image URL) + name + sub line. o: {side: 'a'|'b', icon, img, sub, color}
export function fighter(name, o = {}) {
  const c = o.color ?? (o.side === 'b' ? BLUE : RED);
  const badge = o.img ? h('div', { class: 'va-badge', style: { backgroundImage: `url(${o.img})` } }) : h('div', { class: 'va-badge' }, icon(o.icon ?? 'bolt', { size: 150, stroke: 1.8 }));
  return h('div', { class: 'va-fighter', style: { '--c': c } }, badge, h('div', { class: 'va-name', text: name }), o.sub && h('div', { class: 'va-sub', text: o.sub }));
}
export const vs = (t = 'VS') => h('div', { class: 'va-vs' }, h('span', { text: t }));
export const roundTitle = (small, big) => h('div', { class: 'va-rt' }, h('small', { text: small }), h('b', { text: big }));
// head-to-head bar. o: {max, win: 'a'|'b', fa, fb (shown text)}. returns {el, fa, fb}
export function stat(label, a, b, o = {}) {
  const max = o.max ?? Math.max(a, b), fa = h('i', { class: 'fa', style: { width: (a / max * 50) + '%' } }), fb = h('i', { class: 'fb', style: { width: (b / max * 50) + '%' } });
  const el = h('div', { class: 'va-stat' + (o.win ? ' win-' + o.win : '') }, h('div', { class: 'va-stat-l', text: label }),
    h('div', { class: 'va-stat-row' }, h('b', { class: 'va-v a', text: o.ta ?? String(a) }), h('div', { class: 'va-track' }, fa, fb, h('em')), h('b', { class: 'va-v b', text: o.tb ?? String(b) })));
  return { el, fa, fb };
}
// fill a stat bar from the centre out
export function fill(s, S, at) {
  const t = s.at(at);
  s.node(S.fa).origin('100% 50%').fromTo(t, { sx: 0 }, { sx: 1 }, { dur: 0.7, ease: 'pop' });
  s.node(S.fb).origin('0% 50%').fromTo(t, { sx: 0 }, { sx: 1 }, { dur: 0.7, ease: 'pop' }); s.sfx(t, 'whoosh');
}
// a short white flash (keep to 3 per reel)
export function flash(s, at, o = {}) { const n = s.add(h('div', { class: 'va-flash', 'data-deco': '' }), { x: 540, y: 960, z: 20 }); n.hide().fromTo(at, { opacity: o.max ?? 0.5 }, { opacity: 0 }, { dur: o.dur ?? 0.24, ease: 'out-quad' }); return n; }
export function trophy(o = {}) {
  const S = o.size ?? 380;
  return svg('0 0 200 220', `<defs><linearGradient id="vaG" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#FFF4B8"/><stop offset=".45" stop-color="#FFC83D"/><stop offset="1" stop-color="#A86A12"/></linearGradient></defs>
<path d="M50 20 H150 V70 C150 110 125 130 100 132 C75 130 50 110 50 70 Z" fill="url(#vaG)"/>
<path d="M50 36 H24 C24 70 40 86 60 90" fill="none" stroke="url(#vaG)" stroke-width="12" stroke-linecap="round"/>
<path d="M150 36 H176 C176 70 160 86 140 90" fill="none" stroke="url(#vaG)" stroke-width="12" stroke-linecap="round"/>
<rect x="90" y="130" width="20" height="34" fill="url(#vaG)"/><path d="M62 164 H138 L146 196 H54 Z" fill="url(#vaG)"/>
<rect x="44" y="196" width="112" height="18" rx="4" fill="#2a1d0a"/>
<path d="M68 32 C66 60 72 90 90 112" fill="none" stroke="#fff" stroke-opacity=".6" stroke-width="7" stroke-linecap="round"/>
<path d="M100 44 l7 15 16 2 -12 11 3 16 -14 -8 -14 8 3 -16 -12 -11 16 -2z" fill="#A86A12" opacity=".55"/>`, { class: 'va-trophy', width: S, height: Math.round(S * 1.1) });
}
export const champion = (name, o = {}) => h('div', { class: 'va-champ', style: { '--c': o.color ?? BLUE } }, h('small', { text: o.label ?? 'CHAMPION' }), h('b', { text: name }));

export function install(E) {
  // 'slam': lands from big + blurred, then shakes the camera with an impact
  E.registerIn('slam', (n, at, o = {}) => {
    const d = o.dur ?? 0.26; n.from(at, { scale: o.from ?? 1.9, blur: 14 }, { dur: d, ease: 'in-quad' }); n.from(at, { opacity: 0 }, { dur: 0.08, ease: 'linear' });
    const t = n.at(at) + d; n.scene.camera.shake(t, { amp: o.amp ?? 18, dur: 0.35 }); if (o.sfx !== false) n.scene.sfx(t, 'impact', { gain: 0.8 });
  });
}
