// Versus Arena demo: "Coffee vs Tea, final round" (no voice; times in seconds)
import { scene } from '/blz/engine/index.js';
import { particles } from '/blz/engine/particles.js';
import * as va from '/blz/styles/versus-arena/kit.js';

const ring = scene('ring', { layer: 'under' }, (s) => { va.arena(s); s.camera.drift({ amp: 5, period: 8 }); });
const top = scene('top', { layer: 'over' }, (s) => {
  const S = va.board({ a: 'COFFEE', b: 'TEA', sa: 1, sb: 1, round: 'FINAL ROUND' });
  s.add(S, { x: 540, y: 300 }).in(0.1, 'drop', { sfx: 'whoosh' });
  va.score(s, S.b, 5.5, 2);
  s.node(S.round).set(6.3, { text: 'WINNER · TEA' });
});

const faceoff = scene('faceoff', { from: 0, to: 3.0 }, (s) => {
  s.add(va.fighter('COFFEE', { side: 'a', icon: 'bolt', sub: 'Fast energy' }), { x: 285, y: 930 }).in(0.45, 'slam');
  s.add(va.fighter('TEA', { side: 'b', icon: 'leaf', sub: 'Calm focus' }), { x: 795, y: 930 }).in(0.95, 'slam');
  s.add(va.vs(), { x: 540, y: 770 }).in(1.5, 'slam', { from: 3, amp: 26 });
  va.flash(s, 1.76); particles.burst(s, { at: 1.76, x: 540, y: 770, color: '#FFD54A', r0: 130 });
});

const round = scene('round', { from: 3.0, to: 6.2 }, (s) => {
  s.add(va.roundTitle('FINAL ROUND', 'HEALTH'), { x: 540, y: 640 }).in(3.1, 'slam', { from: 1.5, amp: 10 }); s.sfx(3.1, 'ding');
  const A = va.stat('Antioxidants', 38, 64, { win: 'b' }); s.add(A, { x: 540, y: 930 }).in(3.5, 'rise'); va.fill(s, A, 3.6);
  const B = va.stat('Calm focus', 4, 8, { win: 'b', ta: '4/10', tb: '8/10' }); s.add(B, { x: 540, y: 1130 }).in(4.0, 'rise'); va.fill(s, B, 4.1);
  s.add(ui_stamp('WIN'), { x: 830, y: 1330, rotate: -10 }).in(4.9, 'stamp', { sfx: 'stamp' });
});

const champ = scene('champ', { from: 6.2 }, (s) => {
  particles.rays(s, { x: 540, y: 860, color: '255,200,70', alpha: 0.2, count: 16 });
  s.add(va.trophy({ size: 400 }), { x: 540, y: 860 }).in(6.4, 'slam', { from: 0.3, amp: 14 });
  s.add(va.champion('TEA'), { x: 540, y: 1330 }).in(6.9, 'pop', { sfx: 'success' });
  particles.confetti(s, { at: 6.9, x: 540, y: 1050, colors: ['#FFD54A', '#2F80FF', '#FFFFFF', '#FF3D3D'] });
});

function ui_stamp(t) { const d = document.createElement('div'); d.className = 'b-stamp is-accent'; d.textContent = t; return d; }
export default [ring, top, faceoff, round, champ];
