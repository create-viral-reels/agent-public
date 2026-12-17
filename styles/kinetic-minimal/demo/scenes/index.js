// Kinetic Minimal demo: "Attention is the new currency" (no voice; seconds)
import { scene, ui } from '/blz/engine/index.js';
import * as km from '/blz/styles/kinetic-minimal/kit.js';

const s1 = scene('attention', { from: 0, to: 2.4 }, (s) => {
  km.arcs(s);
  s.add(ui.title('Attention', { size: 'l' }), { x: 540, y: 600 }).in(0.05, 'whip-left', { sfx: 'whoosh' });
  const d = km.dial({ r: 900 }); s.add(d, { x: 140, y: 1780 }).in(0.6, 'zoom', { from: 0.6, dur: 0.6 });
  s.node(d.needle).fromTo(0.7, { rotate: 8 }, { rotate: 62 }, { dur: 1.7, ease: 'in-out-quart' });
  s.add(ui.body('every second your audience spends|trying to understand you', { align: 'center', w: 760 }), { x: 540, y: 735 }).in(1.0, 'rise', { dist: 30 });
  s.camera.to(0.6, { zoom: 1.12, rotate: -2 }, { dur: 1.8, ease: 'in-out-cubic' });
});
const s2 = scene('losing', { from: 2.4, to: 4.9, tr: 'whip-left' }, (s) => {
  [['users', 'Losing *trust*', 330, 900], ['rocket', 'Losing *momentum*', 750, 900], ['chart-bar', 'Losing *sales*', 540, 1330]].forEach(([ic, l, x, y], i) => {
    const hx = s.add(km.hex(ic, l, { size: 230 }), { x, y }); hx.in(2.6 + i * 0.35, 'pop', { sfx: i ? 'tick' : 'click' });
    hx.findAll('.b-draw').forEach(n => n.draw(2.7 + i * 0.35, { dur: 0.4 }));
  });
  s.camera.from(2.4, { zoom: 1.4 }, { dur: 1.0, ease: 'out-expo' });
});
const s3 = scene('pills', { from: 4.9, to: 7.1, tr: 'zoom-in' }, (s) => {
  km.arcs(s);
  s.add(ui.title('Great brands *aren’t louder.*', { size: 's', align: 'center', w: 960 }), { x: 540, y: 520 }).words('slide', 4.95, { each: 0.05 });
  [['Clearer', 1], ['Sharper', 0], ['More intentional', 0], ['Remove friction', 1], ['Easy to choose', 1]].forEach(([t, on], i) => {
    const col = i % 2, row = Math.floor(i / 2);
    s.add(km.pill(t, on), { x: col ? 720 : 360, y: 840 + row * 120 }).in(5.3 + i * 0.22, col ? 'slide-left' : 'slide-right', { dist: 160, dur: 0.4, sfx: 'tick' });
  });
});
const s4 = scene('leverage', { from: 7.1, tr: 'whip-left' }, (s) => {
  // the first half sweeps through and leaves the frame completely; the payoff lands centred
  const line = s.add(ui.title('Because clarity isn’t an advantage.', { size: 's' }), { x: 1100, y: 960, anchor: 'cl' }).css({ whiteSpace: 'nowrap' });
  line.el.setAttribute('data-marquee', '');   // a sweep across the frame: crossing the edges is the point
  line.to(7.15, { x: -2250 }, { dur: 1.7, ease: 'in-out-cubic' });
  s.add(ui.title('It’s *leverage.*', { size: 's' }), { x: 540, y: 960 }).in(8.35, 'slide-left', { dist: 520, dur: 0.55 });
  const g = s.add(km.glow(330, 140), { x: 618, y: 962 }); g.in(8.85, 'zoom', { from: 1.3, dur: 0.4 }); s.sfx(8.85, 'swoosh');
  s.add(km.logo('studio·km'), { x: 540, y: 1420 }).in(9.0, 'fade');
});
export default [s1, s2, s3, s4];
