// Blizmatt Glass demo: "One studio replaces five subscriptions" (no voice; seconds)
import { scene, ui } from '/blz/engine/index.js';
import * as bg from '/blz/styles/blizmatt-glass/kit.js';

const s1 = scene('hook', { from: 0, to: 2.8 }, (s) => {
  bg.glow(s);
  s.add(bg.mono('Blizmatt · studio'), { x: 540, y: 330 }).in(0.05, 'fade');
  s.add(ui.title('One studio.|*Five* subscriptions gone.', { size: 'm', align: 'center', w: 1000 }), { x: 540, y: 520 }).words('rise', 0.15, { each: 0.07 });
  const st = bg.stack(['Script', 'Voice', 'Motion', 'Music']); s.add(st, { x: 540, y: 1260 }).in(0.7, 'fade');
  st.layers.forEach((l, i) => { const n = s.node(l); n.base({ z: i * 40 }); n.from(0.8 + i * 0.12, { z: -300, opacity: 0 }, { dur: 0.7 }); n.to(1.9, { z: i * 120 }, { dur: 0.8, ease: 'swift' }); });
  [['script ready', 230, 1490], ['voice recorded', 840, 1420], ['captions synced', 250, 1020]].forEach(([t, x, y], i) => s.add(bg.tag(t), { x, y }).in(2.0 + i * 0.12, 'rise', { dist: 30 }));
  s.sfx(1.9, 'whoosh-soft');
});
const s2 = scene('cost', { from: 2.8, to: 5.6, tr: 'blur' }, (s) => {
  bg.glow(s, { rays: 0.08 });
  s.add(ui.title('Never pay *per video*', { size: 'm', align: 'center' }), { x: 540, y: 420 }).words('rise', 2.85);
  const r = s.add(bg.receipt('INVOICE · VIDEO EDIT', [['Edit, 30 s', '$120'], ['Captions', '$35'], ['Music licence', '$25']], '$180'), { x: 540, y: 1000, rotate: -3 }).in(3.1, 'slide-up', { dist: 400 });
  s.add(ui.stamp('Cancelled', { tone: 'bad', rotate: -14 }), { x: 560, y: 1070 }).in(4.2, 'stamp', { sfx: 'stamp' });
  r.to(4.8, { y: 60, opacity: 0.35, blur: 6 }, { dur: 0.7 });
});
const s3 = scene('offer', { from: 5.6, tr: 'blur' }, (s) => {
  bg.glow(s);
  const g = s.add(bg.glass({ w: 820, title: 'Blizmatt Studio' }), { x: 540, y: 820 }).in(5.7, 'rise', { dist: 120 });
  g.add(ui.checklist(['Unlimited reels', '49 styles', 'Your voice, any language'], { done: [], w: 700 })).findAll('.b-check').forEach((c, i) => c.on(6.1 + i * 0.25, 'done'));
  const p = s.add(ui.price({ was: '$49/mo', now: '$29', note: 'one time' }), { x: 540, y: 1260 }).in(6.9, 'pop', { sfx: 'chime' });
  const b = s.add(ui.button('Get it now', { iconRight: 'arrow-right' }), { x: 540, y: 1500 }).in(7.4, 'rise');
  const cur = s.add(ui.cursor({ kind: 'hand' }), { x: 760, y: 1700 }).in(7.7, 'fade').to(7.8, { x: -150, y: -170 }, { dur: 0.5 });
  b.on(8.35, 'press'); s.sfx(8.35, 'click');
});
export default [s1, s2, s3];
