// Paper Pop-up demo: "The little bakery that went viral" (no voice; seconds)
import { scene, ui } from '/blz/engine/index.js';
import * as pp from '/blz/styles/paper-popup/kit.js';

export default [scene('story', { from: 0 }, (s) => {
  s.add(ui.title('The little bakery|that went *viral*', { size: 'm', align: 'center', w: 1000 }), { x: 540, y: 330 }).words('pop', 0.2, { each: 0.09 });
  const B = pp.book(s);
  B.layer(pp.shapes.sky(820), { depth: 40, h: 820, at: 0.8, dur: 1.1 });
  B.layer(pp.shapes.city(330, { seed: 5 }), { depth: 110, h: 330, at: 1.5 });
  B.layer(pp.shapes.hills(280, { color: '#3E7F5A', seed: 3 }), { depth: 170, h: 280, at: 1.9 });
  B.layer(pp.shapes.house(330, { x: 450, w: 320, roof: '#D9534F' }), { depth: 235, h: 330, at: 2.4 });
  B.layer(pp.sign('BAKERY'), { depth: 236, h: 560, align: 'top', at: 2.9, ease: 'bouncy' });
  B.layer(pp.shapes.pines(230, { seed: 11, count: 7 }), { depth: 290, h: 230, at: 3.3 });
  B.layer(pp.shapes.grass(110), { depth: 345, h: 110, at: 3.6 });
  B.hang(pp.moon(), { x: 800, y: 760, at: 4.0 }); B.hang(pp.cloud(), { x: 280, y: 860, at: 4.3, phase: 0.4 });
  s.add(pp.banner('Open since 1998'), { x: 540, y: 1490 }).in(5.0, 'pop', { sfx: 'chime' });
  s.sfx(0.7, 'pageflip');
  s.camera.from(0.2, { zoom: 1.12, y: 80 }, { dur: 3.5, ease: 'glide' });
})];
