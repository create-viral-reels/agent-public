// Case File demo: "Case file: why the posts got no views" (no voice; seconds)
import { scene, ui } from '/blz/engine/index.js';
import * as cf from '/blz/styles/case-file/kit.js';

const s1 = scene('file', { from: 0, to: 4.4 }, (s) => {
  s.add(ui.title('Why did 40 posts|get *no views?*', { size: 's', align: 'center' }), { x: 540, y: 330 }).words('fade', 0.1, { each: 0.08 });
  const F = cf.folder({ title: 'Case file', num: '08', rows: [['Subject', 'A creator'], ['Posts', '40'], ['Avg. views', '[312]'], ['Cause', '[unknown]'], ['Status', 'Open']] });
  const f = s.add(F, { x: 540, y: 980, rotate: -2 }).in(0.5, 'slide-up', { dist: 900, dur: 0.8, sfx: 'pageflip' });
  cf.redact(s, f, 1.6);
  s.add(cf.note('Hook comes|*after* 4 seconds.'), { x: 760, y: 1400, rotate: 4 }).in(2.4, 'drop', { dist: 120, sfx: 'pageflip' });
  s.add(ui.stamp('Classified', { tone: 'bad', rotate: -12 }), { x: 640, y: 760 }).in(3.3, 'stamp', { sfx: 'stamp' });
});
const s2 = scene('board', { from: 4.4, tr: 'slide-up' }, (s) => {
  s.add(ui.title('Evidence', { size: 'm', align: 'center' }), { x: 540, y: 300 }).in(4.5, 'fade');
  const ev = [['Slow hook', 280, 700, -6], ['No subtitles', 800, 760, 5], ['Posted at 3 AM', 520, 1180, -3]];
  ev.forEach(([c, x, y, r], i) => { s.add(cf.polaroid(c), { x, y, rotate: r }).in(4.6 + i * 0.3, 'drop', { dist: 150, sfx: 'shutter' }); s.add(cf.pin(), { x, y: y - 200, z: 5 }).in(4.7 + i * 0.3, 'pop'); });
  cf.string(s, [[280, 500], [800, 560], [520, 980], [280, 500]], 5.8, { dur: 1.0 });
  s.add(ui.stamp('Solved', { tone: 'bad', rotate: 8 }), { x: 560, y: 1400 }).in(7.0, 'stamp', { sfx: 'stamp' });
});
export default [s1, s2];
