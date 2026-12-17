// App Promo demo: a reading-habit app ("Skipping your reading? Again?") (no voice; seconds)
import { scene, ui } from '/blz/engine/index.js';
import * as ap from '/blz/styles/app-promo/kit.js';

const s1 = scene('again', { from: 0, to: 2.8 }, (s) => {
  s.add(ap.capsule('Skipping your reading'), { x: 540, y: 390 }).in(0.1, 'capsule', { sfx: 'bubble' });
  const cal = ui.calendar({ month: 'May 2026', days: 31, start: 5, marks: { 2: 'bad', 3: 'bad', 7: 'bad', 9: 'bad', 13: 'bad' }, w: 650 });
  const c = s.add(cal, { x: 540, y: 850 }).in(0.6, 'card3d');
  c.findAll('.b-cal-cell.is-bad').forEach((n, i) => n.in(1.0 + i * 0.1, 'pop', { sfx: i ? undefined : 'pop' }));
  s.add(ap.word3d('BOOK', { size: 230 }), { x: 540, y: 1415 }).in(1.4, 'drop', { dist: 300 });
  s.add(ap.capsule('Again?', { blue: false }), { x: 540, y: 1240 }).in(1.9, 'capsule', { sfx: 'bubble' });
});
const s2 = scene('log', { from: 2.8, to: 5.6, tr: 'zoom-in' }, (s) => {
  const L = ap.log('Reading log', [['book', '20 pages'], ['clock', 'Before bed'], ['bookmark', 'Notes saved']]);
  const n = s.add(L, { x: 540, y: 560 }).in(2.9, 'card3d'); n.persp(1600).to(3.6, { rx: 8, ry: -10 }, { dur: 1.6, ease: 'silk' });
  L.rows.forEach((r, i) => s.node(r).on(3.4 + i * 0.35, 'done'));
  [3.4, 3.75, 4.1].forEach(t => s.sfx(t, 'tick'));
  s.node(L.bar).fromTo(3.5, { '--p': 0 }, { '--p': 86 }, { dur: 1.4, ease: 'in-out-cubic' });
  s.add(ui.title('Finish *every* book', { size: 's', align: 'center' }), { x: 540, y: 975 }).words('pop', 4.2);
  const cal = ui.calendar({ month: 'June 2026', days: 30, start: 1, marks: Object.fromEntries(Array.from({ length: 22 }, (_, i) => [i + 1, 'good'])), w: 560 });
  const c = s.add(cal, { x: 540, y: 1290 }).in(4.4, 'card3d');
  c.findAll('.b-cal-cell.is-good').forEach((m, i) => m.in(4.6 + i * 0.03, 'pop'));
});
const s3 = scene('self', { from: 5.6, tr: 'zoom-in' }, (s) => {
  s.backdrop('ap-flash').out(5.75, 'fade', { dur: 0.25 });
  s.add(ap.guides(150, 930, 835, 965), { x: 0, y: 0, anchor: 'tl' }).in(5.9, 'fade');
  s.add(ui.title('Your *sharpest* self', { size: 'm', align: 'center', w: 860 }), { x: 540, y: 900 }).words('blur', 6.0);
  s.add(ap.capsule('Starts today', { icon: 'sparkle' }), { x: 540, y: 1170 }).in(6.9, 'capsule', { sfx: 'success' });
  s.add(ap.handle('@readmore.app'), { x: 540, y: 1410 }).in(7.4, 'pop');
});
export default [s1, s2, s3];
