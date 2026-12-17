// Neon Glow demo: "Open 24/7" (no voice; times in seconds)
import { scene } from '/blz/engine/index.js';
import * as ng from '/blz/styles/neon-glow/kit.js';

const bricks = scene('wall', { layer: 'under' }, (s) => ng.wall(s));

const open = scene('open', { from: 0, to: 3.8 }, (s) => {
  ng.light(s, 540, 820, { w: 900, h: 760, color: ng.VIOLET, alpha: 0.3, at: 0.5 });
  ng.light(s, 540, 790, { w: 760, h: 300, color: ng.PINK, alpha: 0.6, at: 1.4 });
  ng.light(s, 540, 1010, { w: 560, h: 240, color: ng.CYAN, alpha: 0.5, at: 2.1 });
  ng.drawOn(s, s.add(ng.frame({ w: 860, h: 700, color: ng.VIOLET }), { x: 540, y: 820 }), 0.2, { dur: 1.0 });
  s.add(ng.sign('your brand is', { color: ng.GOLD, size: 64, script: true }), { x: 540, y: 600 }).in(1.0, 'flicker');
  ng.hum(ng.flicker(s, s.add(ng.sign('OPEN', { color: ng.PINK, size: 230 }), { x: 540, y: 790 }), 1.4));
  s.add(ng.sign('24/7', { color: ng.CYAN, size: 170, tube: true }), { x: 540, y: 1010 }).in(2.1, 'flicker');
  s.add(ng.tag('Replies while you sleep', { color: ng.GREEN }), { x: 540, y: 1330 }).in(2.8, 'fade', { sfx: 'chime' });
});

const how = scene('how', { from: 3.8 }, (s) => {
  const items = [['chat', 'Reply', ng.CYAN, 270, 820, 4.3], ['bolt', 'Book', ng.PINK, 810, 820, 4.8], ['heart', 'Repeat', ng.GREEN, 540, 1150, 5.3]];
  ng.light(s, 540, 470, { w: 700, h: 200, color: ng.GOLD, alpha: 0.45, at: 3.95 });
  for (const [, , c, x, y, at] of items) ng.light(s, x, y, { w: 420, h: 420, color: c, alpha: 0.45, at: at + 0.5 });
  ng.light(s, 540, 1480, { w: 760, h: 240, color: ng.PINK, alpha: 0.55, at: 6.4 });
  s.add(ng.sign('while you sleep', { color: ng.GOLD, size: 76, script: true }), { x: 540, y: 470 }).in(3.95, 'flicker');
  for (const [ic, lab, c, x, y, at] of items) {
    const el = ng.item(ic, lab, c); s.add(el, { x, y });
    ng.drawOn(s, s.node(el.querySelector('svg')), at, { dur: 0.7 }); s.node(el.querySelector('.ng-sign')).in(at + 0.5, 'flicker');
  }
  ng.flicker(s, s.add(ng.sign('+38% sales', { color: ng.PINK, size: 120 }), { x: 540, y: 1480 }), 6.4);
});

export default [bricks, open, how];
