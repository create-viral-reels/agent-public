// Clay Pop demo: "₹10 ki chai, roz" (Hinglish, no voice; times in seconds; 10 x 365 = 3,650)
import { scene } from '/blz/engine/index.js';
import * as cp from '/blz/styles/clay-pop/kit.js';

const chai = scene('chai', { from: 0, to: 3.4 }, (s) => {
  const C = cp.world(s, { bg: 'peach', cam: [0, 3.0, 12], target: [0, 0.55, 0] });   // look a little lower: the cup sits higher, the number below it
  C.add(cp.chai(C, { at: [-0.75, 0, 0.5], size: 1.35 })).drop(0.3, { from: 6 }).wobble({ amp: 0.02 });
  for (let i = 0; i < 6; i++) C.add(cp.coin({ flat: true, r: 0.6, at: [0.95, i * 0.23, 0.35], turn: i * 37 }), { shadow: i === 0 }).drop(1.0 + i * 0.2, { from: 5, dur: 0.6 });
  s.add(cp.title('Roz ki *₹10* chai'), { x: 540, y: 330 }).in(0.45, 'clay-pop');
  s.add(cp.num('₹0'), { x: 540, y: 1385 }).in(2.1, 'clay-pop').count(2.15, 3650, { prefix: '₹', dur: 1.0 });
  s.add(cp.sub('= saal bhar mein'), { x: 540, y: 1495 }).in(2.3, 'rise');
  for (let i = 0; i < 6; i++) s.sfx(1.3 + i * 0.2, 'coin', { gain: 0.35 });
});

const piggy = scene('piggy', { from: 3.4, to: 6.8, tr: 'slide-up' }, (s) => {
  const C = cp.world(s, { bg: 'mint', cam: [0, 3.1, 12.5], target: [0, 1.3, 0] });
  C.add(cp.piggy({ at: [0.4, 0, 0], color: cp.PAL.pink, scale: 0.85 })).drop(3.55, { from: 7 }).wobble();
  const B = C.add(cp.buddy({ at: [-1.15, 0, 0.45], scale: 0.74, top: cp.PAL.coral, skin: 'brown', hair: 'short' })); B.pop(3.9).wave(4.3, { dur: 1.3 }).hop(5.9, { n: 2, height: 0.5 });
  for (const t0 of [4.6, 5.25]) C.add(cp.coin({ r: 0.38, at: [1.2, 0, 0.8] }), { shadow: false }).pop(t0).move(t0 + 0.35, [0.38, 2.05, 0], { dur: 0.55, arc: 1.1 }).out(t0 + 0.95, { dur: 0.2 });
  s.add(cp.title('Bas *chhota sa* badlaav', { small: true }), { x: 540, y: 320 }).in(3.6, 'clay-pop');
  s.add(cp.bubble('Aaj se *bachat*!', { tail: '28%' }), { x: 330, y: 560 }).in(4.4, 'clay-pop');
  s.sfx(4.95, 'coin', { gain: 0.5 }); s.sfx(5.6, 'coin', { gain: 0.5 });
});

const grow = scene('grow', { from: 6.8, tr: 'slide-up' }, (s) => {
  const C = cp.world(s, { bg: 'butter', cam: [0, 3.2, 12.5], target: [0, 1.0, 0] });
  cp.bars(C, [1, 3, 5], { at: 7.0, height: 2.2, gap: 1.0, colors: [cp.PAL.sky, cp.PAL.lilac, cp.PAL.coral] });
  ['1 saal', '3 saal', '5 saal'].forEach((t, i) => C.label(cp.label(t), [(i - 1) * 1.0, -0.05, 0.6], { anchor: 'tc' }).in(7.1 + i * 0.14, 'clay-pop', { sfx: false }));
  C.add(cp.shape('star', { at: [1.0, 2.55, 0], size: 0.42 }), { shadow: false }).pop(8.0).spin(8.0, { turns: 1, dur: 1.1 }).float({ amp: 0.06 });
  s.add(cp.title('Chhoti bachat, *badi* jeet', { small: true }), { x: 540, y: 320 }).in(7.0, 'clay-pop');
  s.add(cp.tag('Comment *CHAI* ☕', cp.PAL.ink), { x: 540, y: 1460 }).in(8.6, 'clay-pop');
  s.sfx(8.0, 'success', { gain: 0.6 });
});

export default [chai, piggy, grow];
