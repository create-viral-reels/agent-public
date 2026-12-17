// Comic Pop demo: "3,000 unread emails" (no voice; times in seconds)
import { scene } from '/blz/engine/index.js';
import * as cp from '/blz/styles/comic-pop/kit.js';

const page1 = scene('problem', { from: 0, to: 4.2 }, (s) => {
  const P = cp.panel({ w: 1000, h: 820, bg: cp.CYAN, rays: true });
  s.add(P, { x: 540, y: 820 }).in(0.1, 'zoom', { sfx: 'whoosh' });
  cp.hero(s, P, { x: 330, y: 880, scale: 0.92, pose: 'idle' }).pose(0.9, 'surprised');
  s.add(cp.caption('Monday, 9:02 a.m.'), { x: 260, y: 470, rotate: -2 }).in(0.4, 'pop');
  s.add(cp.bubble('3,000 unread *emails?!*', { tail: 'bl', w: 470 }), { x: 720, y: 640 }).in(1.1, 'smash', { sound: 'pop' });
  s.add(cp.burst('WHAT?!', { color: cp.YELLOW, size: 340 }), { x: 790, y: 1360, rotate: 8 }).in(1.9, 'smash');
  cp.speed(s, 790, 1360, 1.9);
  s.add(cp.word('UGH.', { color: cp.MAGENTA, size: 120 }), { x: 230, y: 1420, rotate: -6 }).in(2.7, 'smash', { sound: 'stamp' });
});

const page2 = scene('fix', { from: 4.2 }, (s) => {
  const A = cp.panel({ w: 480, h: 640, bg: cp.YELLOW }), B = cp.panel({ w: 480, h: 640, bg: cp.RED, rays: true });
  s.add(A, { x: 290, y: 760 }).in(4.3, 'zoom'); s.add(B, { x: 790, y: 760 }).in(4.5, 'zoom', { sfx: 'whoosh' });
  s.add(cp.caption('Then: one rule'), { x: 290, y: 480, rotate: -2 }).in(4.6, 'pop');
  s.add(cp.icon('bolt', { size: 280 }), { x: 290, y: 800 }).in(4.9, 'smash', { sound: 'jump' });
  cp.hero(s, B, { x: 240, y: 690, scale: 0.6, pose: 'celebrate' });
  s.add(cp.bubble('Inbox zero!', { tail: 'br', w: 360, shout: true }), { x: 760, y: 470 }).in(5.6, 'smash', { sound: 'pop' });
  s.add(cp.word('POW!', { color: cp.YELLOW, size: 200 }), { x: 540, y: 1340, rotate: -5 }).in(6.3, 'smash'); cp.speed(s, 540, 1340, 6.3, { r0: 240 });
});

export default [page1, page2];
