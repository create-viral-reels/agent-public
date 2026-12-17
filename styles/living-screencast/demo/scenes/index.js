// Living Screencast demo: "Make a video in 3 clicks" (no voice; times in seconds)
import { scene, ui } from '/blz/engine/index.js';
import * as ls from '/blz/styles/living-screencast/kit.js';

// title + step pills sit in an 'over' layer, so the camera can follow the action without moving them
const hud = scene('hud', { layer: 'over' }, (s) => {
  s.add(ui.title('Make a video in *3 clicks*', { size: 's', align: 'center', w: 980 }), { x: 540, y: 285 }).words('rise', 0.1);
  const S = ls.steps(['Describe', 'Pick a style', 'Generate']); s.add(S, { x: 540, y: 400 }).in(0.5, 'rise');
  s.node(S.items[0]).on(1.4, 'on').on(3.3, 'done'); s.node(S.items[1]).on(3.3, 'on').on(4.7, 'done'); s.node(S.items[2]).on(4.7, 'on').on(6.6, 'done');
});

export default [hud, scene('tour', { from: 0 }, (s) => {
  const A = s.add(ls.app('Studio · New project'), { x: 500, y: 960 }).in(0.3, 'zoom-up', { sfx: 'whoosh-soft' });
  A.add(ls.heading('New video'));
  const f = ls.field('Describe your video'); A.add(f); s.node(f.text).type(1.6, 'a robot cooking pasta, cozy kitchen', { cps: 24, caret: true }); s.sfx(1.6, 'type');
  const O = ls.options([['film', 'Explainer', '#FF8A5B'], ['rocket', 'Promo', '#6E56F8'], ['book', 'Story', '#22C55E']]); A.add(O);
  s.node(O.opts[0]).on(3.65, 'on');
  const go = ls.go('Generate'); A.add(ls.row(ls.chip('15 sec · 9:16'), go));
  s.node(go).on(5.05, 'press').on(5.25, null);
  const bar = ui.progress({ w: 680 }); A.add(bar); s.node(bar).hide().set(5.25, { opacity: 1 }).fromTo(5.25, { '--p': 0 }, { '--p': 100 }, { dur: 1.3, ease: 'in-out-cubic' });

  const R = s.add(ls.result({ title: 'Robot Chef', dur: '0:15' }), { x: 760, y: 1250, rotate: 5 }).in(6.65, 'pop-big', { sfx: 'success' });
  R.fromTo(7.0, { '--p': 0 }, { '--p': 70 }, { dur: 1.4, ease: 'linear' });
  s.add(ui.toast('Export ready', { tone: 'light' }), { x: 330, y: 1450 }).in(6.85, 'rise', { sfx: 'pop' });

  const G = ls.guide(s, { x: 990, y: 1560, size: 140 });
  G.in(0.9).walkTo(1.2, 830, 760, 0.6).walkTo(3.0, 445, 1010, 0.7).click(3.65, 330, 960).walkTo(4.2, 855, 1135, 0.7).click(5.05, 700, 1135).walkTo(5.9, 560, 1460, 0.7).wave(7.1);

  s.camera.focus(1.4, 520, 820, 1.1, { dur: 0.9 }).focus(3.0, 500, 960, 1.1, { dur: 0.8 }).focus(4.3, 600, 1060, 1.1, { dur: 0.8 }).reset(5.6, { dur: 1.0 });
})];
