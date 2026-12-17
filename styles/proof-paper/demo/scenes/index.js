// Proof Paper demo: "1 topic, 6 reels" (no voice; times in seconds)
import { scene } from '/blz/engine/index.js';
import * as pr from '/blz/styles/proof-paper/kit.js';

const desk = scene('desk', { layer: 'under' }, (s) => {
  s.add(pr.header('Proof · 30-day test', '@yourbrand'), { x: 540, y: 245 }).in(0.2, 'fade');
  s.add(pr.marker('#FF5A1F'), { x: 230, y: 1700, rotate: -9 }).in(0.5, 'slide-up');
  s.add(pr.marker('#E0301E', { w: 380 }), { x: 870, y: 1750, rotate: 8 }).in(0.65, 'slide-up');
});

const hook = scene('hook', { from: 0, to: 4.4 }, (s) => {
  const T = s.add(pr.title('1 TOPIC.|[6 REELS.]', { size: 'xl' }), { x: 540, y: 500 }).words('rise', 0.15);
  pr.inkOn(s, T, 0.9);
  pr.fan(s, [
    { hue: 18, title: 'Why popcorn costs $8', views: '1.8M' }, { hue: 205, title: 'The $8 popcorn trick', views: '1.3M' },
    { hue: 140, title: 'Cinemas run on corn', views: '1.1M' }, { hue: 270, title: 'Popcorn maths, explained', views: '692K' },
    { hue: 42, title: 'Tickets vs snacks', views: '483K' }, { hue: 330, title: 'Butter is the business', views: '327K' },
  ], { x: 540, y: 1060, at: 1.3, spread: 112 });
  const N = s.add(pr.note('{5.7M views} from _one_ idea'), { x: 540, y: 1430 }).in(2.6, 'pop', { sfx: 'pop' });
  pr.inkOn(s, N, 2.9, { gap: 0.4 });
});

const proof = scene('proof', { from: 4.4 }, (s) => {
  const T = s.add(pr.title('No ~After Effects.~|No ~editor.~', { size: 'l' }), { x: 540, y: 470 }).words('rise', 4.6);
  pr.inkOn(s, T, 5.2, { gap: 0.5 });
  const C = pr.chart({ total: '0', unit: 'views', bars: [['R1', 1.8, '1.8M'], ['R2', 1.3, '1.3M'], ['R3', 1.1, '1.1M'], ['R4', 0.692, '692K'], ['R5', 0.483, '483K'], ['R6', 0.327, '327K']], note: 'Same topic, 6 different reels. Day 1 to 30.' });
  s.add(C, { x: 540, y: 1080 }).in(5.3, 'drop', { sfx: 'pageflip' });
  pr.grow(s, C, 5.6, { count: 5702000 });
  pr.ring(s, C.vals[0], 7.0);
  s.add(ui_stamp('30 DAYS'), { x: 760, y: 1430, rotate: -10 }).in(7.6, 'stamp', { sfx: 'stamp' });
});

function ui_stamp(t) { const d = document.createElement('div'); d.className = 'b-stamp is-accent'; d.textContent = t; return d; }
export default [desk, hook, proof];
