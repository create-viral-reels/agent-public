// Lantern Glow demo: "Save your family recipes, forever" (no voice; seconds)
import { scene, ui } from '/blz/engine/index.js';
import * as lg from '/blz/styles/lantern-glow/kit.js';
import { particles } from '/blz/engine/particles.js';

const hook = scene('hook', { from: 0, to: 2.7 }, (s) => {
  particles.dust(s, { count: 50 });
  s.add(ui.title('Every family has *recipes*|nobody wrote down.', { size: 's', align: 'center', w: 960 }), { x: 540, y: 330 }).words('blur', 0.1, { each: 0.09 });
  [['Breakfast', 300, 1060, -6], ['Holidays', 760, 940, 5], ['Sweets', 540, 1330, -2]].forEach(([t, x, y, r], i) =>
    s.add(lg.tag(t, { small: 'Nani’s' }), { x, y, rotate: r }).in(0.7 + i * 0.25, 'swing', { angle: -24 - i * 6 }).idle('sway', { angle: 2.5, period: 2.6 + i * 0.4, phase: i * 0.3 }));
  s.sfx(0.75, 'thump', { gain: 0.5 });
});

const book = scene('book', { from: 2.7, to: 5.4 }, (s) => {
  particles.dust(s, { count: 40 });
  s.add(ui.title('One sentence in,', { size: 's', align: 'center' }), { x: 540, y: 330 }).words('blur', 2.75);
  const p = ui.prompt({ w: 860, tone: 'dark' }); const pn = s.add(p, { x: 540, y: 640 }).in(2.8, 'zoom-up');
  s.node(p.text).type(3.0, 'Make a book of Nani’s recipes', { cps: 24 });
  s.add(lg.book('Breakfast', 'Notes', { leftScript: 'Saffron rice, *the way she made it*', rightScript: 'Soak 20 min. Butter, never oil.' }), { x: 540, y: 1220 }).in(4.25, 'zoom-up', { dur: 0.8 }).float({ amp: 6, period: 4 });
  lg.magic(s, 540, 1150, 4.25, { w: 420 });
  pn.out(4.15, 'blur');
});

const drawers = scene('drawers', { from: 5.4, to: 7.4, tr: { type: 'blur', dur: 0.5 } }, (s) => {
  particles.dust(s, { count: 40 });
  s.add(ui.title('a whole *family book* out.', { size: 's', align: 'center' }), { x: 540, y: 330 }).words('blur', 5.45);
  const d = lg.drawers(['Recipes', 'Stories', 'Photos'], { title: 'FAMILY BOOK' }); s.add(d, { x: 330, y: 1000 }).in(5.5, 'rise', { dist: 120 });
  d.drawers.forEach((el, i) => s.node(el).to(5.9 + i * 0.3, { x: 46 }, { dur: 0.45, ease: 'pop' }).to(6.35 + i * 0.3, { x: 0 }, { dur: 0.5 }));
  const j = lg.jar('Love'); s.add(j, { x: 800, y: 1080 }).in(5.7, 'pop');
  s.node(j.honey).fromTo(5.9, { '--p': 0 }, { '--p': 82 }, { dur: 1.4, ease: 'in-out-cubic' });
});

const saved = scene('saved', { from: 7.4, tr: { type: 'blur', dur: 0.5 } }, (s) => {
  particles.dust(s, { count: 50 });
  s.add(lg.label('Saved.'), { x: 540, y: 880 }).in(7.6, 'stamp', { sfx: 'thump' });
  lg.magic(s, 540, 880, 7.62, { w: 460, h: 260, count: 26 });
  s.add(ui.title('One evening.|*Forever.*', { size: 'm', align: 'center' }), { x: 540, y: 1300 }).words('blur', 8.1, { each: 0.12 });
  s.camera.to(7.4, { zoom: 1.04 }, { dur: 2, ease: 'linear' });
});

export default [hook, book, drawers, saved];
