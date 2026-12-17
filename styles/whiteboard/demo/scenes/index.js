// Whiteboard demo: "How referrals grow a business" (no voice; times in seconds)
import { scene } from '/blz/engine/index.js';
import * as wb from '/blz/styles/whiteboard/kit.js';

const boardL = scene('board', { layer: 'under' }, (s) => wb.board(s));

const loop = scene('loop', { from: 0, to: 4.6 }, (s) => {
  const T = s.add(wb.title('How *referrals* work', { size: 'm' }), { x: 540, y: 300 }).words('pop', 0.15); wb.hand(s, T);
  const P = wb.marker(s);
  wb.stick(s, 250, 1020, { at: 0.8, pose: 'wave', pad: P });
  s.add(wb.label('You', wb.BLACK), { x: 250, y: 1090 }).in(1.6, 'pop');
  wb.stick(s, 830, 1020, { at: 1.6, color: wb.BLUE, pad: wb.marker(s, { color: wb.BLUE, width: 7 }) });
  s.add(wb.label('Friend', wb.BLUE), { x: 830, y: 1090 }).in(2.4, 'pop');
  P.arrow(360, 760, 720, 760, { curve: -0.25, stroke: wb.RED, head: 34 }).draw(2.6, { dur: 0.5 });
  s.add(wb.label('shares a link', wb.RED, 40), { x: 540, y: 640 }).in(2.9, 'pop');
  P.arrow(720, 1180, 360, 1180, { curve: -0.25, stroke: wb.GREEN, head: 34 }).draw(3.4, { dur: 0.5 });
  s.add(wb.label('$20 each', wb.GREEN, 44), { x: 540, y: 1330 }).in(3.7, 'pop', { sfx: 'ding' });
});

const flowS = scene('flow', { from: 4.6 }, (s) => {
  const T = s.add(wb.title('The loop', { size: 'm' }), { x: 540, y: 300 }).words('pop', 4.7); wb.hand(s, T);
  wb.flow(s, ['1 happy customer', 'tells 2 friends', '+2 customers'], { x: 540, y: 560, w: 560, h: 140, gap: 120, at: 5.0, step: 0.8, colors: [wb.BLACK, wb.BLUE, wb.GREEN] });
  s.add(wb.sticker('repeat ↻'), { x: 860, y: 1300 }).in(7.6, 'pop', { sfx: 'pop' });
});

export default [boardL, loop, flowS];
