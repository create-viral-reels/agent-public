// Cinematic 3D demo: "Make your money work" (no voice; times in seconds)
import { scene, ui } from '/blz/engine/index.js';
import * as c3 from '/blz/styles/cinematic-3d/kit.js';

const bars = scene('bars', { layer: 'over' }, (s) => { c3.letterbox(s, { at: 0, h: 150 }); });

export default [bars, scene('gold', { from: 0 }, (s) => {
  const W = c3.stage(s, { cam: [10, 3.0, 21], target: [0, 2.3, 0] });
  c3.pyramid(W, 0.6, { gap: 0.3 });
  c3.coins(W, { at: 3.3, count: 28, spread: 1.8 });
  W.cam(0, [10, 3.0, 21], [0, 2.3, 0], { dur: 0.01 }).cam(0.01, [6.2, 4.6, 15.5], [0, 2.1, 0], { dur: 7.5, ease: 'glide' });
  s.add(c3.kicker('Episode 01 · Wealth'), { x: 540, y: 300 }).in(0.4, 'fade', { dur: 1 });
  s.add(ui.title('Make your money|*work.*', { size: 'l', align: 'center', w: 980 }), { x: 540, y: 470 }).words('blur', 1.2);
  s.add(c3.sub('Compound interest, explained in 60 seconds.'), { x: 540, y: 690 }).in(5.4, 'blur', { dur: 1 });
  s.sfx(0.1, 'riser', { gain: 0.6 });
})];
