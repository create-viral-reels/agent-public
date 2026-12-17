// Blueprint demo: "Anatomy of a product page that sells" (no voice; seconds)
import { scene, ui } from '/blz/engine/index.js';
import * as bp from '/blz/styles/blueprint/kit.js';

const base = scene('sheet', { layer: 'under' }, (s) => bp.sheet(s, { fig: '1', sheet: '01 / 02', by: 'blizmatt', scale: '1 : 1' }));
const s1 = scene('page', { from: 0, to: 5.0 }, (s) => {
  s.add(bp.label('Fig. 1 · Product page'), { x: 110, y: 235, anchor: 'tl' }).in(0.05, 'fade');
  s.add(ui.title('Anatomy of a|page that *sells*', { size: 's' }), { x: 110, y: 290, anchor: 'tl' }).words('fade', 0.15, { each: 0.08 });
  const P = bp.pen(s);
  const strokes = bp.draw.phone(P, 470, 1020, 440, 840); bp.ink(s, strokes, 0.6, { dur: 0.5, gap: 0.08 });
  const blocks = [P.rect(320, 700, 300, 120), P.rect(320, 850, 300, 70), P.rect(320, 950, 140, 140), P.rect(480, 950, 140, 140), P.rect(320, 1130, 300, 90), P.rect(360, 1260, 220, 70)];
  bp.ink(s, blocks, 2.2, { dur: 0.3, gap: 0.05, sfx: false });
  bp.callout(s, P, 620, 760, 760, 640, 'Hero', 3.3);
  bp.callout(s, P, 620, 1020, 780, 960, 'Proof', 3.6);
  bp.callout(s, P, 620, 1175, 760, 1180, 'Price', 3.9);
  bp.callout(s, P, 580, 1295, 760, 1400, 'Buy', 4.2);
  bp.dim(s, P, 250, 1460, 690, 1460, '390 px', 2.8);
  bp.dim(s, P, 200, 600, 200, 1440, '844 px', 3.0);
});
const s2 = scene('rule', { from: 5.0, tr: 'wipe-right' }, (s) => {
  s.add(bp.label('Fig. 2 · The rule'), { x: 110, y: 235, anchor: 'tl' }).in(5.1, 'fade');
  const P = bp.pen(s, { seed: 9 });
  bp.ink(s, bp.draw.bulb(P, 540, 820, 190), 5.2, { dur: 0.45, gap: 0.05 });
  s.add(ui.title('One page,|*one* decision.', { size: 'm', align: 'center', w: 960 }), { x: 540, y: 1320 }).words('fade', 6.4, { each: 0.1 });
  s.add(bp.tag('Approved for build'), { x: 540, y: 1470 }).in(7.2, 'stamp', { sfx: 'stamp' });
});
export default [base, s1, s2];
