// Dark Keynote demo: "Introducing Nova, the AI planner" (no voice; seconds)
import { scene, ui } from '/blz/engine/index.js';
import * as dk from '/blz/styles/dark-keynote/kit.js';

const s1 = scene('reveal', { from: 0, to: 4.2 }, (s) => {
  dk.stage(s, { at: 0.2 });
  s.add(dk.intro('Introducing'), { x: 540, y: 380 }).in(1.2, 'blur', { dur: 0.8 });
  dk.orb(s, 540, 900, { size: 400, at: 1.4 });
  const name = s.add(ui.title('Nova', { size: 'xl', align: 'center' }), { x: 540, y: 1360 }); name.in(2.9, 'blur', { dur: 0.9, blur: 30 }); s.sfx(2.9, 'impact', { gain: 0.6 });
  s.add(ui.body('Plans your week in *one click*.', { align: 'center', w: 900 }), { x: 540, y: 1480 }).in(3.4, 'fade', { dur: 0.6 });
  s.camera.to(0, { zoom: 1.06 }, { dur: 4.2, ease: 'linear' });
});
const s2 = scene('specs', { from: 4.2, tr: 'dip' }, (s) => {
  dk.stage(s, { floorY: 760 });
  dk.orb(s, 540, 560, { size: 260, floor: 780 });
  [['Planning', 'automatic'], ['Calendars', 'all of them'], ['Setup', '*60 seconds*']].forEach(([k, v], i) => s.add(dk.spec(k, v), { x: 540, y: 1060 + i * 110 }).in(5.0 + i * 0.3, 'fade', { dur: 0.6 }));
  s.add(ui.title('Available *today.*', { size: 'm', align: 'center' }), { x: 540, y: 1420 }).words('fade', 6.3, { each: 0.12 });
  s.sfx(6.3, 'chime', { gain: 0.6 });
});
export default [s1, s2];
