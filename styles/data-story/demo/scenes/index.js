// Data Story demo: "Short video took over" (no voice; illustrative numbers; times in seconds)
import { scene } from '/blz/engine/index.js';
import * as ds from '/blz/styles/data-story/kit.js';

const trend = scene('trend', { from: 0, to: 4.4 }, (s) => {
  s.add(ds.heading('Daily habits · 2019–2026', 'Minutes a day spent on *short video*', 'Average adult, all platforms'), { x: 540, y: 400 }).in(0.1, 'rise');
  const L = ds.line(s, { x: 540, y: 1000, w: 920, h: 600, data: [18, 26, 41, 52, 61, 70, 78, 84], labels: ['19', '20', '21', '22', '23', '24', '25', '26'], max: 100, yTicks: [0, 50, 100], at: 0.6, dur: 2.4, format: (v) => Math.round(v) + ' min' });
  s.add(ds.note('+367%', 'in seven years'), { x: 420, y: 770 }).in(3.1, 'rise', { sfx: 'pop' });
  s.add(ds.source('Illustrative data for this demo'), { x: 540, y: 1400 }).in(0.6, 'fade');
});

const units = scene('units', { from: 4.4 }, (s) => {
  const B = ds.big('0', 'of viewers watch with the *sound off*', { unit: 'in 10' });
  s.add(B, { x: 540, y: 440 }).in(4.55, 'rise'); s.node(B.num).count(4.7, 7, { from: 0, dur: 0.9 });
  const U = ds.units(100, { cols: 10, color: ds.CORAL }); s.add(U, { x: 540, y: 1060 }).in(4.7, 'fade');
  ds.light(s, U, 70, 5.0, { gap: 0.02 });
  s.add(ds.source('Illustrative data for this demo'), { x: 540, y: 1520 }).in(5.0, 'fade');
});

export default [trend, units];
