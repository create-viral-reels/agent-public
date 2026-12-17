// Narrator Editorial demo: "How I post every day without burning out" (no voice: ghost words light up at a steady pace)
import { scene, ui } from '/blz/engine/index.js';
import * as ne from '/blz/styles/narrator-editorial/kit.js';

const base = scene('frame', { layer: 'under' }, (s) => { s.add(ne.header('// 01 · the result first', 'daily system'), { x: 0, y: 0, anchor: 'tl' }); });
const n = (s, poses) => { const p = ne.narrator(s); poses.forEach(([t, pose]) => p.pose(t, pose)); return p; };

const result = scene('result', { from: 0, to: 2.9 }, (s) => {
  ne.headline(s, 'I post *every day*|without burning out.');
  const ph = ui.phone({ w: 360, screen: 'linear-gradient(165deg,#FFE3D6,#FFC1A8)' }); ph.slot.appendChild(ui.reel({ w: 324, hue: 14, views: '2.3M views', bg: 'transparent' }));
  s.add(ph, { x: 400, y: 1050, rotate: -6 }).in(0.9, 'pop').float({ amp: 8, period: 3.4 });
  const t = ne.tag('days in a row', '0'); s.add(t, { x: 430, y: 1470 }).in(1.4, 'rise'); s.node(t.querySelector('b')).count(1.5, 214, { dur: 1.2 });
  n(s, [[0, 'wave'], [0.9, 'point-left'], [2.0, 'present']]);
});
const steps = scene('steps', { from: 2.9, to: 5.6 }, (s) => {
  ne.headline(s, 'It’s just *five steps.*');
  const p = ne.podium(5, 3); s.add(p, { x: 420, y: 1300, anchor: 'bc' }).in(3.1, 'fade');
  p.bars.forEach((b, i) => s.node(b).in(3.15 + i * 0.12, 'grow-y', { dur: 0.5 }));
  s.add(ne.badge(1), { x: 220, y: 760 }).in(3.9, 'pop', { sfx: 'pop' }).float({ amp: 6, period: 2.8 });
  s.add(ui.title('Batch on *Sunday*', { size: 's' }), { x: 300, y: 760, anchor: 'cl' }).words('rise', 4.0);
  n(s, [[2.9, 'think'], [3.9, 'point-up']]);
});
const proof = scene('proof', { from: 5.6, to: 8.9 }, (s) => {
  ne.headline(s, 'and it *fixes itself.*');
  const sc = ne.score('consistency score'); s.add(sc, { x: 540, y: 820 }).in(5.75, 'rise', { dist: 100 });
  s.node(sc.num).count(5.9, 8.7, { from: 5.1, dur: 1.2, format: v => v.toFixed(1) });
  s.add(ui.stamp('Pass', { tone: 'bad', rotate: -10 }), { x: 790, y: 860 }).in(7.2, 'stamp', { sfx: 'stamp' });
  s.camera.kick(7.22, { zoom: 1.04 });
  n(s, [[5.6, 'shrug'], [7.2, 'thumbs-up']]);
});
export default [base, result, steps, proof];
