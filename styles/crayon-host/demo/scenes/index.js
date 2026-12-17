// Crayon Host demo: "one skill file makes the whole video" (no voice; times in seconds)
import { scene } from '/blz/engine/index.js';
import * as cr from '/blz/styles/crayon-host/kit.js';

const hostLayer = scene('host', { layer: 'over' }, (s) => {
  const H = cr.host(s, {});
  H.in(0.05, 'rise', { dur: 0.6 });
  [[0.3, 'wave'], [1.2, 'point-up'], [2.4, 'present'], [3.2, 'idle'], [3.9, 'think'], [5.5, 'point-up'], [6.4, 'present'], [8.1, 'celebrate']].forEach(([t, p]) => H.pose(t, p));
});

const growth = scene('growth', { from: 0, to: 3.05 }, (s) => {
  s.add(cr.dots(4, 0), { x: 540, y: 200 }).in(0.1, 'fade');
  s.add(cr.head('over *300K* subscribers'), { x: 540, y: 300 }).words('rise', 0.15, { stagger: 0.07 });
  cr.stat(s, 306000, { x: 540, y: 640, at: 0.75, label: 'subscribers', format: (v) => Math.round(v / 1000) + 'K' }).in(0.6, 'drop-in');
  s.add(cr.pill('with just *34* posts', { tone: 'white', icon: 'film' }), { x: 540, y: 900 }).in(1.9, 'pop', { sfx: true });
});

const make = scene('make', { from: 3.05, to: 6.25 }, (s) => {
  s.add(cr.dots(4, 1), { x: 540, y: 200 }).in(3.1, 'fade');
  s.add(cr.head('type your video *idea*'), { x: 540, y: 300 }).words('rise', 3.15, { stagger: 0.07 });
  const A = cr.app({ title: 'Claude', file: 'skill file', input: 'Type your video idea…', button: 'Generate' });
  s.add(A.el, { x: 540, y: 690 }).in(3.3, 'drop-in');
  cr.typeIn(s, A, 3.95, 'A short video about the Mona Lisa', { cps: 24 });
  cr.press(s, A.btn, 5.55);
});

const ready = scene('ready', { from: 6.25 }, (s) => {
  s.add(cr.dots(4, 2), { x: 540, y: 200 }).in(6.3, 'fade');
  s.add(cr.head('every *scene*, ready to post'), { x: 540, y: 300 }).words('rise', 6.35, { stagger: 0.06 });
  const G = cr.thumbs({ cols: 2 }); s.add(G.el, { x: 540, y: 690 }).in(6.5, 'drop-in');
  G.items.forEach((it, i) => s.node(it).in(6.7 + i * 0.18, 'pop', { sfx: i === 0 }));
  s.add(cr.pill('Ready to post', { tone: 'green', icon: 'check' }), { x: 540, y: 1010 }).in(8.1, 'pop', { sound: 'success', sfx: true });
  cr.marks(s).underline(600, 350, 150).draw(7.2, { dur: 0.5 });
});

export default [growth, make, ready, hostLayer];