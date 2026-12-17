// Swiss Grid demo: "3 rules of a great presentation" (no voice; seconds)
import { scene, ui } from '/blz/engine/index.js';
import * as sg from '/blz/styles/swiss-grid/kit.js';
const { X, Y } = sg;

const frame = scene('grid', { layer: 'under' }, (s) => { sg.grid(s, { at: 0 }); });
const s1 = scene('rules', { from: 0, to: 3.0 }, (s) => {
  s.add(sg.note('International typographic style|12 col / 24 base'), { x: X(1), y: Y(3), anchor: 'tl' }).in(0.2, 'fade');
  s.add(sg.num(1), { x: X(1) - 20, y: Y(4), anchor: 'tl' }).in(0.4, 'mask-up', { dist: 120 });
  s.add(sg.red(270), { x: X(9), y: Y(4), anchor: 'tl' }).in(0.75, 'wipe-down', { sfx: 'tick' });
  s.add(sg.rule(X(10)), { x: X(1), y: Y(11), anchor: 'tl' }).in(1.0, 'grow-x');
  s.add(ui.title('rules', { size: 'xl' }), { x: X(1) - 10, y: Y(12), anchor: 'tl' }).words('mask', 1.15);
  s.add(ui.title('of a great talk', { size: 's' }), { x: X(1), y: Y(15), anchor: 'tl' }).words('mask', 1.45, { each: 0.05 });
  s.add(sg.note('01 grid · 12 columns|02 flush left, ragged|03 one red'), { x: X(6), y: Y(17), anchor: 'tl' }).in(1.9, 'fade');
});
const s2 = scene('contrast', { from: 3.0, to: 5.8 }, (s) => {
  s.add(sg.note('rule **02** · contrast'), { x: X(1), y: Y(3), anchor: 'tl' }).in(3.1, 'fade');
  s.add(sg.aa('A', 'a'), { x: X(1) - 30, y: Y(4), anchor: 'tl' }).in(3.2, 'mask-up', { dist: 200, dur: 0.8 });
  s.add(sg.circle(240), { x: X(9), y: Y(14), anchor: 'tl' }).in(3.7, 'pop', { sfx: 'tick' });
  s.add(sg.rule(X(6)), { x: X(1), y: Y(15), anchor: 'tl' }).in(3.9, 'grow-x');
  s.add(ui.title('Big against|*small.*', { size: 'm' }), { x: X(1), y: Y(16), anchor: 'tl' }).words('mask', 4.1, { each: 0.08 });
});
const s3 = scene('list', { from: 5.8 }, (s) => {
  s.add(sg.note('summary'), { x: X(1), y: Y(3), anchor: 'tl' }).in(5.9, 'fade');
  s.add(sg.red(90), { x: X(10), y: Y(3), anchor: 'tl' }).in(6.0, 'wipe-right');
  ['One idea per *slide*', 'Contrast, not *clutter*', 'Leave *space*'].forEach((t, i) => {
    s.add(sg.item(i + 1, t), { x: X(1), y: Y(5 + i * 3), anchor: 'tl' }).in(6.2 + i * 0.35, 'wipe-right', { dur: 0.5, sfx: 'swipe' });
    s.add(sg.rule(X(10)), { x: X(1), y: Y(7 + i * 3) - 10, anchor: 'tl' }).css({ height: '4px' }).in(6.25 + i * 0.35, 'grow-x');
  });
  s.add(sg.num(3, { size: 360, color: '#E30613' }), { x: X(1) - 14, y: Y(13), anchor: 'tl' }).in(7.5, 'mask-up', { dist: 100 });
});
export default [frame, s1, s2, s3];
