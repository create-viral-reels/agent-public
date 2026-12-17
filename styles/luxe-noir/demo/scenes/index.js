// Luxe Noir demo: a perfume launch (no voice; times in seconds)
import { scene, ui } from '/blz/engine/index.js';
import * as ln from '/blz/styles/luxe-noir/kit.js';

const room = scene('room', { layer: 'under' }, (s) => ln.stage(s, { floorY: 1300 }));

const reveal = scene('reveal', { from: 0, to: 4.4 }, (s) => {
  s.add(ln.mono('Maison Élan · Paris'), { x: 540, y: 330 }).in(1.0, 'fade', { dur: 1.2 });
  s.add(ln.product('bottle', { w: 340 }), { x: 540, y: 1000 }).in(0.2, 'rise', { dur: 1.8, ease: 'silk', dist: 60 });
  const F = s.add(ln.foil('Noir *No. 7*', { size: 150 }), { x: 540, y: 1400 }); F.in(1.6, 'mask-up', { dur: 1.1 }); ln.shine(s, F, 2.3);
  ln.rule(s, 540, 410, 1.2);
  s.camera.from(0, { zoom: 1.08 }, { dur: 4.4, ease: 'silk' });
});

const notes = scene('notes', { from: 4.4 }, (s) => {
  s.add(ln.mono('The notes'), { x: 540, y: 560 }).in(4.6, 'fade', { dur: 1 });
  s.add(ln.notes(['Bergamot', 'Oud', 'Amber']), { x: 540, y: 700 }).in(4.9, 'blur', { dur: 1.2 });
  ln.rule(s, 540, 860, 5.4, { w: 420 });
  s.add(ln.price('From', '€240'), { x: 540, y: 1000 }).in(5.9, 'mask-up', { dur: 1 });
  s.add(ln.cta('Discover'), { x: 540, y: 1250 }).in(6.6, 'fade', { dur: 1, sfx: 'chime' });
});

export default [room, reveal, notes];
