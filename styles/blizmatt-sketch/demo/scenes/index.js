// Blizmatt Sketch demo: "Phone vs Notebook" (no voice; times in seconds)
import { scene } from '/blz/engine/index.js';
import * as bs from '/blz/styles/blizmatt-sketch/kit.js';

const hook = scene('hook', { from: 0, to: 3.6 }, (s) => {
  s.add(bs.label('Focus experiment · week 1'), { x: 540, y: 300 }).in(0.1, 'fade');
  const T = s.add(bs.title('Phone *vs* [Notebook]', { size: 'l' }), { x: 540, y: 470 }).words('pop', 0.2); bs.hand(s, T);
  bs.swipe(s, T, 1.0);
  const L = s.add(bs.doodle('phone', { size: 250 }), { x: 270, y: 900 }); bs.drawIcon(s, L.el, 1.2);
  const R = s.add(bs.doodle('book', { size: 250, color: bs.ORANGE }), { x: 810, y: 900 }); bs.drawIcon(s, R.el, 1.6);
  const P = bs.pen(s); P.arrow(400, 1110, 680, 1110, { curve: -0.3, stroke: bs.BLUE }).draw(2.1, { dur: 0.6 });
  P.circle(810, 900, 190, { stroke: bs.ORANGE, width: 8 }).draw(2.6, { dur: 0.6 });
  s.add(bs.note('which one helps you *focus*?'), { x: 540, y: 1300 }).in(2.3, 'pop');
});

const verdict = scene('verdict', { from: 3.6 }, (s) => {
  s.add(bs.title('The [results]', { size: 'm' }), { x: 540, y: 380 }).words('pop', 3.75);
  const T = bs.table(s, { x: 60, y: 560, cols: [380, 290, 290], head: ['', 'Phone', 'Notebook'], rows: [['Distractions', 'no', 'yes'], ['Speed', 'yes', '~'], ['Memory', 'no', 'yes']], at: 4.0, gap: 0.55 });
  T.pad.ellipse(T.colX(2), 630, 150, 62, { stroke: bs.ORANGE, width: 8 }).draw(6.6, { dur: 0.5 });
  s.add(bs.sticky('Notebook|wins *2–1*', { rotate: 4 }), { x: 790, y: 1420 }).in(7.0, 'drop', { sfx: 'pop' });
  s.add(bs.note('try it for 7 days →', { w: 520, align: 'left' }), { x: 330, y: 1400 }).in(7.4, 'pop');
});

export default [hook, verdict];
