// Cut-Paper Land demo: "once upon a tiny town, one idea changed everything" (no voice; times in seconds)
import { scene } from '/blz/engine/index.js';
import * as cp2 from '/blz/styles/cut-paper/kit.js';

const town = scene('town', { from: 0, to: 4.7 }, (s) => {
  cp2.land(s, { at: 0.05, temple: true, templeX: 880 });
  s.add(cp2.sign('Once upon a *tiny* town'), { x: 540, y: 300, rotate: -2 }).in(0.9, 'pop', { sfx: true });
  cp2.birds(s, { x: 330, y: 760, at: 1.2 }).in(1.3, 'fade', { dur: 0.4 });
  cp2.plane(s, { at: 1.8, dur: 2.6, from: [-90, 1000], c1: [260, 640], c2: [720, 1180], to: [1170, 640] });
});

const idea = scene('idea', { from: 4.7, tr: 'slide-up' }, (s) => {
  cp2.land(s, { at: 4.7, sun: false, town: false, road: false, seed: 9, far: '#BFE3C8', mid: '#7CC36E', near: '#3FA796' });
  s.add(cp2.sign('one *idea* changed everything', { tone: 'teal' }), { x: 540, y: 330, rotate: 1.5 }).in(4.95, 'pop', { sfx: true });
  [['bulb', '#FFC93C', 270], ['store', '#E8553F', 540], ['heart', '#3FA796', 810]].forEach(([ic, c, x], i) => s.add(cp2.badge(ic, { color: c, size: 230 }), { x, y: 760 }).in(5.6 + i * 0.25, 'pop', { sfx: true }));
  s.add(cp2.tag('Day 1 → Day 100', { icon: 'calendar' }), { x: 540, y: 1060 }).in(6.6, 'paper-up', { dist: 120, sfx: true });
  s.add(cp2.num('100'), { x: 540, y: 1270 }).in(7.3, 'pop');
});

export default [town, idea];