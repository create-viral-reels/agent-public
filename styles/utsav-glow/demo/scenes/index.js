// Utsav Glow demo: a Diwali greeting and festive offer (Hindi + Hinglish, no voice; times in seconds)
import { scene } from '/blz/engine/index.js';
import * as ug from '/blz/styles/utsav-glow/kit.js';

const wish = scene('wish', { from: 0, to: 4.6 }, (s) => {
  s.add(ug.bg('diwali'), { x: 0, y: 0, anchor: 'tl' });
  ug.sparkles(s, { count: 26 });
  ug.mandala(s, { x: 540, y: 820, r: 400, at: 0.25, dur: 2.2 });
  ug.toran(s, { at: 0.1 });
  s.add(ug.title('शुभ दीपावली', { size: 150 }), { x: 540, y: 820, z: 5 }).in(1.5, 'glow-in');
  s.add(ug.sub('Roshni, mithaas aur *apno ka saath*'), { x: 540, y: 1110, z: 5 }).in(2.3, 'glow-in', { sfx: false });
  ug.diyas(s, { y: 1590, n: 5, at: 0.9, stagger: 0.32, size: 0.95 });
  s.sfx(0.15, 'ghanti', { gain: 0.55 });
});

const sale = scene('sale', { from: 4.6, to: 7.4, tr: 'fade' }, (s) => {
  s.add(ug.bg('night'), { x: 0, y: 0, anchor: 'tl' });
  ug.fireworks(s, { at: 4.2, count: 7, every: 0.4, area: [150, 220, 930, 760] });
  ug.petals(s, { from: 5.2, count: 26 });
  s.add(ug.kicker('Festive sale'), { x: 540, y: 1000, z: 5 }).in(5.3, 'glow-in', { sfx: false });
  s.add(ug.seal('40%', 'off'), { x: 540, y: 1290, z: 5 }).in(5.55, 'pop', { sfx: 'chime' });
  s.add(ug.sub('Sirf *Dhanteras se Bhai Dooj* tak'), { x: 540, y: 1470, z: 5 }).in(6.1, 'glow-in', { sfx: false });
});

const blessing = scene('blessing', { from: 7.4, tr: 'fade' }, (s) => {
  s.add(ug.bg('diwali'), { x: 0, y: 0, anchor: 'tl' });
  ug.rangoli(s, { x: 540, y: 1240, r: 430, at: 7.45, dur: 1.5 });
  ug.diyas(s, { y: 1700, n: 3, x0: 300, x1: 780, at: 8.2, stagger: 0.2, size: 0.8 });
  s.add(ug.title('Aapke ghar *khushiyan* aayein', { size: 110 }), { x: 540, y: 430, z: 5 }).in(7.6, 'glow-in');
  s.add(ug.kicker('— From all of us'), { x: 540, y: 690, z: 5 }).in(8.6, 'glow-in', { sfx: false });
});

export default [wish, sale, blessing];
