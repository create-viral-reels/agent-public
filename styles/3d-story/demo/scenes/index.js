// 3D Story demo: "What if you save ₹100 every day?" (Hinglish, no voice; times in seconds; 100 x 365 = 36,500)
// The shots were rendered with: node blizmatt/tools/blz.mjs blender render <demo> demo/shots/<shot>.py --seconds 3
// Labels sit beside the faces using each shot's footage/<shot>/anchors.json (x, y of a face in the reel, frame by frame).
import { scene } from '/blz/engine/index.js';
import * as ds from '/blz/styles/3d-story/kit.js';

const think = scene('think', { from: 0, to: 3.0 }, (s) => {
  ds.shot(s, 'think', { at: 0, push: 1.04 });
  s.add(ds.chip('Day 1'), { x: 120, y: 290, anchor: 'cl', z: 9 }).in(0.2, 'pop');
  s.add(ds.say('Agar aap roz *₹100* bachao...'), { x: 540, y: 1300, z: 9 }).in(0.35, 'punch');
  s.sfx(0.0, 'whoosh', { gain: 0.5 });
});

const duo = scene('duo', { from: 3.0, to: 6.0 }, (s) => {
  ds.shot(s, 'duo', { at: 3.0, push: 1.05 });
  s.add(ds.pill('Riya · *25*', { dot: 'blue' }), { x: 790, y: 600, z: 9 }).in(3.45, 'pop');
  ds.arrow(s, 3.65, 690, 640, 745, 740, { bend: 0.35, until: 5.7 });
  s.add(ds.say('Dost bole: *invest karo*', { size: 'small' }), { x: 540, y: 1360, z: 9 }).in(3.25, 'punch');
  s.sfx(5.6, 'riser', { gain: 0.5, end: true });
});

const win = scene('win', { from: 6.0 }, (s) => {
  ds.shot(s, 'win', { at: 6.0, push: 1.06 });
  ds.punch(s, 6.05);
  s.add(ds.count('₹0'), { x: 540, y: 1150, z: 9 }).in(6.15, 'punch').count(6.2, 36500, { prefix: '₹', dur: 1.1 });
  s.add(ds.say('sirf *1 saal* mein', { size: 'small' }), { x: 540, y: 1310, z: 9 }).in(6.9, 'punch');
  ds.confetti(s, 7.3);
  s.add(ds.label('Comment *SAVE*', { color: 'yellow' }), { x: 540, y: 1480, z: 9 }).in(8.1, 'pop');
  s.sfx(7.3, 'ding', { gain: 0.6 });
});

export default [think, duo, win];
