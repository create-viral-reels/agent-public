// Collage Zine demo: "3 things I learned at 25" (Hinglish, no voice; times in seconds)
import { scene } from '/blz/engine/index.js';
import * as cz from '/blz/styles/collage-zine/kit.js';

const intro = scene('intro', { from: 0, to: 3.4 }, (s) => {
  s.add(cz.bg('kraft'), { x: 0, y: 0, anchor: 'tl' });
  cz.put(s, cz.ransom('3 things I | learned at 25', { size: 112, seed: 4 }), { x: 540, y: 470, rot: -2, at: 0.2 });
  cz.put(s, cz.photo({ icon: '🎂', color: cz.COL.pink, caption: 'age *25*', w: 470, h: 470 }), { x: 680, y: 1180, rot: 6, at: 1.0 });
  cz.put(s, cz.tape({ w: 210 }), { x: 690, y: 880, rot: -9, at: 1.2, sound: 'swipe', z: 4 });
  cz.put(s, cz.sticker('real | talk', { shape: 'round', color: cz.COL.blue }), { x: 250, y: 1360, rot: -10, at: 1.7 });
  cz.draw(s, 'circle', 0.55, { x: 545, y: 655, w: 330, rot: -4 });
  cz.draw(s, 'arrow', 2.3, { x: 330, y: 1060, w: 300, rot: 18, color: cz.COL.ink });
});

const one = scene('one', { from: 3.4, to: 6.6, tr: 'tear' }, (s) => {
  s.add(cz.bg('notebook'), { x: 0, y: 0, anchor: 'tl' });
  cz.put(s, cz.scrap('#1', { color: cz.COL.yellow, size: 96 }), { x: 210, y: 300, rot: -6, at: 3.55 });
  cz.put(s, cz.type('Paisa *bachao*, phir kharcho.'), { x: 560, y: 500, rot: 1.5, at: 3.8 });
  cz.draw(s, 'underline', 4.25, { x: 560, y: 585, w: 640, color: cz.COL.red });
  cz.put(s, cz.note('Pehle *20%* save, | baaki ka maza.'), { x: 330, y: 1020, rot: -5, at: 4.5 });
  cz.put(s, cz.photo({ icon: '💰', color: cz.COL.green, w: 380, h: 380 }), { x: 770, y: 1180, rot: 7, at: 4.9 });
  cz.put(s, cz.tape({ w: 170 }), { x: 770, y: 935, rot: 10, at: 5.05, sound: 'swipe', z: 4 });
  cz.draw(s, 'star', 5.4, { x: 880, y: 760, w: 150, color: cz.COL.blue });
  cz.put(s, cz.stamp('Approved'), { x: 640, y: 1430, rot: -12, at: 5.75, enter: 'stamp-in' });
});

const end = scene('end', { from: 6.6, tr: 'tear' }, (s) => {
  s.add(cz.bg('black'), { x: 0, y: 0, anchor: 'tl' });
  cz.put(s, cz.ransom('You are | the plan', { size: 140, seed: 9 }), { x: 540, y: 620, rot: 2, at: 6.8 });
  cz.put(s, cz.scrap('Comment *25* if you relate', { color: cz.COL.paper, size: 58 }), { x: 540, y: 1050, rot: -2, at: 7.7 });
  cz.put(s, cz.sticker('follow | for #2', { shape: 'star', color: cz.COL.yellow, ink: cz.COL.ink }), { x: 780, y: 1310, rot: 8, at: 8.3 });
  cz.draw(s, 'sparkle', 8.6, { x: 250, y: 1360, w: 170, color: cz.COL.yellow });
  cz.draw(s, 'heart', 8.9, { x: 330, y: 1580, w: 170, color: cz.COL.pink });
});

export default [intro, one, end];
