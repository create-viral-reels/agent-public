// Breaking News demo: "Creators quit editing" (no voice; times in seconds)
import { scene } from '/blz/engine/index.js';
import * as bn from '/blz/styles/breaking-news/kit.js';

const tick = scene('ticker', { layer: 'over' }, (s) => {
  bn.ticker(s, ['Creators post 3× more', 'New tools launch today', 'Editing time down 80%', 'One idea, seven videos'], { y: 1500, at: 1.3 });
});

const front = scene('front', { from: 0, to: 3.6 }, (s) => {
  const P = bn.page({ name: 'The Daily Brief', head: 'Creators quit|*editing.*', deck: 'New tools turn one idea into a week of videos.', caption: 'Downtown, 7:40 a.m. Fewer timelines, more posts.', photoH: 360 });
  s.add(P, { x: 540, y: 860, rotate: -2 }).in(0.15, 'spin-in');
  s.camera.to(1.9, { zoom: 1.16, y: 150 }, { dur: 1.4, ease: 'in-out-cubic' });
});

const quote = scene('quote', { from: 3.6 }, (s) => {
  s.add(bn.clipping(...bn.quote('I made a week of videos *before lunch.*', 'Maya R., creator')), { x: 540, y: 690, rotate: 1.5 }).in(3.75, 'spin-in', { turns: 1, dur: 0.8 });
  s.add(bn.clipping(bn.stat('3×', 'more posts|per week')), { x: 520, y: 1180, rotate: -2 }).in(4.9, 'drop', { sfx: 'pageflip' });
  s.add(ui_stamp('EXCLUSIVE'), { x: 780, y: 420, rotate: 9 }).in(5.9, 'stamp', { sfx: 'stamp' });
});

function ui_stamp(t) { const d = document.createElement('div'); d.className = 'b-stamp is-bad'; d.textContent = t; return d; }
export default [tick, front, quote];
