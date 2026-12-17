// Peach Float demo: "Did you know one template can plan 30 days of posts?" (no voice; seconds)
import { scene, ui } from '/blz/engine/index.js';
import * as pf from '/blz/styles/peach-float/kit.js';

const hook = scene('hook', { from: 0, to: 2.9 }, (s) => {
  s.add(pf.eyebrow('Did you know'), { x: 540, y: 300 }).in(0.05, 'fade');
  s.add(ui.title('one template can plan|*30 days of posts?*', { size: 'm', align: 'center', w: 1000 }), { x: 540, y: 470 }).words('rise', 0.2, { each: 0.07 });
  s.add(pf.file('.plan'), { x: 240, y: 940 }).in(0.9, 'pop', { sfx: 'pop' }).float({ amp: 8, period: 3 });
  s.add(pf.link(), { x: 340, y: 940, anchor: 'cl' }).in(1.15, 'grow-x');
  s.add(pf.core('sparkle'), { x: 600, y: 940 }).in(1.35, 'pop', { sfx: 'pop' }).float({ amp: 8, period: 3, phase: 0.3 });
  const c = pf.chip('posts:', '0'); s.add(c, { x: 870, y: 820 }).in(1.6, 'pop');
  s.node(c.querySelector('b')).count(1.7, 30, { dur: 1.0 });
  pf.fan(s, [{ title: 'Monday tips' }, { title: 'Tool review' }, { title: 'Behind the scenes' }, { title: 'Q&A' }, { title: 'Weekly recap' }], { y: 1420, w: 200, spread: 150 })
    .forEach((n, i) => n.in(1.9 + i * 0.08, 'slide-up', { dist: 380 }));
  const p = pf.pip(s, { x: 600, y: 846, px: 12 }); p.in(1.4, 'pop').hop(2.2, 2);
});
const stats = scene('stats', { from: 2.9, to: 5.9 }, (s) => {
  const v = pf.stat('views'); s.add(v, { x: 540, y: 380 }).in(3.0, 'pop'); s.node(v.num).count(3.1, 437857, { dur: 1.6 });
  s.add(ui.body('in *two weeks*', { align: 'center' }), { x: 540, y: 505 }).in(3.4, 'fade');
  const grid = [0, 1, 2, 3, 4, 5].map(i => ui.reel({ w: 200, hue: (i * 53 + 10) % 360, views: ['126K', '122K', '97K', '70K', '68K', '61K'][i] }));
  grid.forEach((el, i) => s.add(el, { x: 230 + (i % 3) * 310, y: 770 + Math.floor(i / 3) * 395 }).in(3.3 + i * 0.09, 'pop'));
  const f = pf.stat('followers'); s.add(f, { x: 540, y: 1440 }).in(4.6, 'rise'); s.node(f.num).count(4.7, 11250, { dur: 1.0 });
  pf.pip(s, { x: 870, y: 620, px: 10 }).in(3.6, 'pop').walk(4.2, 5.4, 700);
  s.sfx(4.7, 'coin');
});
const cta = scene('cta', { from: 5.9 }, (s) => {
  const card = s.add(ui.card({ w: 780, pad: 50 }), { x: 540, y: 820 }).in(6.0, 'pop');
  card.add(ui.title('Comment', { size: 's', align: 'center' }));
  card.add(pf.hl('“ PLAN ”')).in(6.4, 'pop', { sfx: 'pop' });
  s.add(ui.body('*the first 100 people get the template free*', { align: 'center', w: 800 }), { x: 540, y: 1090 }).in(6.9, 'fade');
  [0, 1, 2, 3].forEach(i => pf.pip(s, { x: 330 + i * 140, y: 1270, px: 10 }).in(7.0 + i * 0.1, 'pop').hop(7.6 + i * 0.12, 2));
  ['♪ pop', '♪ whoosh', '♪ ding'].forEach((t, i) => s.add(pf.sound(t.slice(2)), { x: 260 + i * 280, y: 1430 }).in(7.2 + i * 0.12, 'pop'));
});
export default [hook, stats, cta];
