// Chalkboard demo: "The content formula" (no voice; times in seconds)
import { scene } from '/blz/engine/index.js';
import * as cb from '/blz/styles/chalkboard/kit.js';

const slate = scene('slate', { layer: 'under' }, (s) => cb.board(s));

const formula = scene('formula', { from: 0, to: 4.6 }, (s) => {
  const T = s.add(cb.title('The *content* formula', { size: 'm' }), { x: 540, y: 330 }).words('fade', 0.2); cb.hand(s, T);
  const P = cb.piece(s); P.underline(250, 400, 580, { stroke: cb.YELLOW, width: 8 }).draw(1.0, { dur: 0.5 });
  s.add(cb.equation(s, [['1 idea', cb.WHITE], ['×'], ['7 formats', cb.YELLOW]], { at: 1.4, gap: 0.42, size: 84 }), { x: 540, y: 700 });
  s.add(cb.equation(s, [['='], ['7 posts', cb.PINK]], { at: 2.7, gap: 0.42, size: 110 }), { x: 540, y: 860 });
  P.ellipse(560, 868, 300, 105, { stroke: cb.PINK, width: 7 }).draw(3.6, { dur: 0.5 });
  s.add(cb.chalk('(and one afternoon)', { size: 52, color: cb.BLUE }), { x: 540, y: 1040 }).in(3.3, 'fade');
});

const week = scene('week', { from: 4.6, tr: 'erase' }, (s) => {
  const T = s.add(cb.title('Your *week*', { size: 'm' }), { x: 540, y: 330 }).words('fade', 4.9); cb.hand(s, T);
  const P = cb.piece(s);
  const days = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
  days.forEach((d, i) => { const x = 160 + (i % 4) * 253, y = 620 + Math.floor(i / 4) * 330; P.rect(x - 95, y - 110, 190, 220, { width: 6 }).draw(5.2 + i * 0.22, { dur: 0.35 });
    s.add(cb.chalk(d, { size: 46 }), { x, y: y - 55 }).in(5.35 + i * 0.22, 'fade'); P.check(x, y + 30, 64, { stroke: cb.YELLOW, width: 9 }).draw(6.9 + i * 0.12, { dur: 0.25 }); });
  s.add(cb.chalk('7 posts, *zero* stress', { size: 70, color: cb.WHITE }), { x: 540, y: 1420 }).in(7.8, 'fade', { sfx: 'ding' });
});

export default [slate, formula, week];
