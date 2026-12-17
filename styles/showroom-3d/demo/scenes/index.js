// Showroom 3D demo: "3 tools every creator needs" (no voice; seconds). One scene, the camera dollies between exhibits.
import { scene, ui } from '/blz/engine/index.js';
import * as sr from '/blz/styles/showroom-3d/kit.js';

export default [scene('tour', { from: 0 }, (s) => {
  const W = sr.world(s);
  const ex = [
    W.exhibit(0, sr.number(1, 'Tool')),
    W.exhibit(1, sr.preview('For writing', 'Script *assistant*', { icon: 'pen' })),
    W.exhibit(2, sr.preview('For voice', 'Studio *voice*', { icon: 'mic', bg: '#151515', color: '#F4F2EE', iconColor: '#CCF23A' })),
    W.exhibit(3, sr.preview('For editing', 'Auto *captions*', { icon: 'type', bg: '#CCF23A' })),
  ];
  W.tiles(undefined, 0); W.tiles(undefined, 2);
  W.focus(0, 0, { dur: 0, z: -600 }).focus(0.1, 0, { z: 0, dur: 1.4 });
  ex[0].poster.in(0.3, 'rise', { dist: 60 });
  W.focus(2.2, 1, { ry: -6 }).focus(4.4, 2, { ry: -6 }).focus(6.6, 3, { ry: -6 });
  s.sfx(2.2, 'whoosh-soft'); s.sfx(4.4, 'whoosh-soft'); s.sfx(6.6, 'whoosh-soft');
  const titles = [['Creator *toolkit*', 'Three picks'], ['Script *assistant*', 'For writing'], ['Studio *voice*', 'For voice'], ['Auto *captions*', 'For editing']];
  titles.forEach(([t, p], i) => {
    const t0 = i ? 2.2 * i + 0.4 : 0.3, t1 = 2.2 * (i + 1) + 0.1;
    const pl = s.add(sr.pill(p), { x: 540, y: 270 }).in(t0, 'rise', { dist: 20 }); const ti = s.add(ui.title(t, { size: 'm', align: 'center', w: 1000 }), { x: 540, y: 380 }).words('rise', t0 + 0.05, { each: 0.06 });
    if (i < 3) { pl.out(t1, 'fade', { dur: 0.2 }); ti.out(t1, 'fade', { dur: 0.2 }); }
  });
})];
