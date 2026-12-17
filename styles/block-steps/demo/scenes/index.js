// Block Steps demo: "everyone's making motion graphics, here's how" (no voice; times in seconds)
import { scene } from '/blz/engine/index.js';
import { world } from '/blz/styles/voxel-world/kit.js';
import * as bs from '/blz/styles/block-steps/kit.js';

const hill = scene('hill', { from: 0, to: 3.6 }, (s) => {
  const W = bs.hillside(s, { at: 0 });
  const G = bs.guide(W, { at: 0.55 }); G.wave(1.0, 1.6); G.jump(2.9);
  s.add(bs.head("everyone's making *motion graphics*"), { x: 540, y: 330 }).words('pop', 0.3, { stagger: 0.08 });
  [['you type', 'keyboard', 240], ['it writes', 'pen', 540], ['it animates', 'film', 840]].forEach(([t, ic, x], i) => s.add(bs.mini(t, ic), { x, y: 760 }).in(1.3 + i * 0.22, 'pop', { sfx: true }));
});

const free = scene('free', { from: 3.6, to: 5.8, tr: 'pixels' }, (s) => {
  s.add(bs.bg('dream'), { x: 0, y: 0, anchor: 'tl' });
  s.add(bs.head('no paid *plugins*'), { x: 540, y: 430 }).words('pop', 3.95, { stagger: 0.1 });
  s.add(bs.pixNum('₹0', { cell: 40, color: bs.YELLOW }), { x: 540, y: 880 }).in(4.25, 'pop-big', { sfx: true });
  bs.confetti(s, 4.35, { y: 1350 });
});

const steps = scene('steps', { from: 5.8, tr: 'pixels' }, (s) => {
  s.add(bs.bg('lilac'), { x: 0, y: 0, anchor: 'tl' });
  s.add(bs.step(1, 'upload the *skill file*'), { x: 90, y: 360, anchor: 'cl' }).in(6.1, 'slide-left', { dist: 60 });
  s.add(bs.dots(3, 0), { x: 90, y: 470, anchor: 'cl' }).in(6.25, 'fade');
  const A = bs.app({ title: 'Claude', file: 'SKILL.md', input: 'What are we making today?' }); s.add(A.el, { x: 540, y: 820 }).in(6.45, 'pop', { sfx: true });
  s.node(A.body.firstChild).in(7.0, 'drop', { sfx: true });
  s.add(bs.chip('done in *2 minutes*', { tone: 'y', icon: 'clock' }), { x: 540, y: 1130 }).in(8.0, 'pop', { sound: 'success', sfx: true });
  const W2 = world(s, { cam: [0, 1.4, 8], target: [0, 1.1, 0], fov: 40, orbit: false });
  bs.guide(W2, { at: 6.2, x: -1.15, z: 0, y: -1.35, scale: 0.85 }).wave(7.0, 1.2);
});

export default [hill, free, steps];