// Footage Pop demo: stickers, counters, a tapping hand and pill captions over a clip (no voice; seconds).
// The demo clip is abstract footage made with ffmpeg; real reels use the user's own clips (blz footage add).
import { scene } from '/blz/engine/index.js';
import * as fp from '/blz/styles/footage-pop/kit.js';

const top = scene('top', { layer: 'over' }, (s) => { fp.progress(s, { dur: 9 }); });

const s1 = scene('hook', { from: 0, to: 4.6 }, (s) => {
  fp.clip(s, 'broll', { at: 0 });
  s.add(fp.sticker('POV:', { bg: fp.YELLOW }), { x: 250, y: 430, rotate: -7 }).in(0.2, 'pop', { sfx: 'pop' });
  fp.say(s, ['I', 'posted', 'every', 'day', 'for', '30', 'days'], 0.4, { y: 1180, gap: 0.3, max: 4 });
  const C = fp.counter('0', 'new followers', { icon: 'users', bg: fp.PINK });
  s.add(C, { x: 640, y: 760, rotate: 3 }).in(2.4, 'pop', { sfx: 'coin' }); s.node(C.num).count(2.5, 12480, { from: 0, dur: 1.2, prefix: '+', locale: 'en-US' });
  fp.hand(s, 780, 800, 3.0, { taps: 2 });
  fp.punch(s, 2.4, 1.12);
});

const s2 = scene('result', { from: 4.6 }, (s) => {
  fp.clip(s, 'broll', { at: 4.6, start: 4.6 });
  s.add(fp.round('fire', { bg: '#FF6A2B' }), { x: 210, y: 470, rotate: -8 }).in(4.75, 'pop', { sfx: 'pop' });
  s.add(fp.sticker('Day 30', { bg: '#fff' }), { x: 640, y: 470, rotate: 5 }).in(5.0, 'pop');
  fp.say(s, ['Here’s', 'what', 'actually', 'worked'], 5.3, { y: 1180, gap: 0.32, max: 4 });
  s.add(fp.arrow({ color: fp.YELLOW }), { x: 760, y: 980, rotate: 160 }).in(6.6, 'pop', { sfx: 'swipe' });
  s.add(fp.lower('Maya Reyes', '@maya.makes'), { x: 400, y: 1380 }).in(6.9, 'slide-right', { sfx: 'whoosh' });
  fp.punch(s, 6.6, 1.1).set(8.0, { zoom: 1 });
});

export default [top, s1, s2];
