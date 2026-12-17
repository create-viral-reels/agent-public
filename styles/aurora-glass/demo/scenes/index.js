// Aurora Glass demo: "Your savings, on autopilot" (no voice; times in seconds)
import { scene, ui } from '/blz/engine/index.js';
import * as ag from '/blz/styles/aurora-glass/kit.js';

const sky = scene('sky', { layer: 'under' }, (s) => ag.aurora(s));

const balance = scene('balance', { from: 0, to: 4.0 }, (s) => {
  s.add(ui.title('Your savings,|*on autopilot.*', { size: 'l', align: 'center', w: 980 }), { x: 540, y: 440 }).words('blur', 0.2);
  const G = ag.glass({ w: 900 }); const B = ag.big('€0'); const SW = ag.switches([['coin', 'Round-ups'], ['calendar', 'Weekly auto-save'], ['shield', 'Safety buffer']]);
  G.slot.append(ag.label('Savings balance'), B.el, ag.delta('+ €84 this week'), SW.el);
  s.add(G, { x: 540, y: 1100 }).in(0.8, 'blur', { sfx: 'whoosh-soft' });
  s.node(B.num).count(1.0, 12480, { from: 11200, dur: 1.8, prefix: '€', locale: 'en-IE', ease: 'silk' });
  SW.rows.forEach((r, i) => { s.node(r).on(1.9 + i * 0.4, 'on'); s.sfx(1.9 + i * 0.4, 'click', { gain: 0.6 }); });
});

const goal = scene('goal', { from: 4.0 }, (s) => {
  s.add(ui.title('Trip to Japan', { size: 'm', align: 'center', w: 980 }), { x: 540, y: 400 }).words('blur', 4.15);
  const R = ag.ring(0.72, { size: 560 }); const B = ag.big('0', '%');
  R.inner.append(B.el, ag.label('of €4,000 goal'));
  s.add(R, { x: 540, y: 900 }).in(4.3, 'blur');
  ag.fillRing(s, R, 4.5); s.node(B.num).count(4.5, 72, { from: 0, dur: 1.6, ease: 'silk' });
  s.add(ag.note('Goal update', 'You are 3 weeks ahead of plan.', { icon: 'sparkle' }), { x: 540, y: 1420 }).in(6.3, 'rise', { sfx: 'chime' });
});

export default [sky, balance, goal];
