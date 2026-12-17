// Filmy Poster demo: a savings story sold like a Bollywood blockbuster (Hinglish, no voice; times in seconds)
import { scene } from '/blz/engine/index.js';
import * as fp from '/blz/styles/filmy-poster/kit.js';

const teaser = scene('teaser', { from: 0, to: 2.8 }, (s) => {
  s.add(fp.sky('black'), { x: 0, y: 0, anchor: 'tl' });
  fp.dust(s, { count: 40, alpha: 0.55 });
  fp.flare(s, { at: 0.15, y: 960, dur: 2.2, sweep: 760 });
  s.add(fp.card('Ek aadmi.'), { x: 540, y: 900 }).in(0.3, 'blur', { dur: 0.8 }).out(1.3, 'fade', { dur: 0.3 });
  s.add(fp.card('Ek *sapna*.'), { x: 540, y: 900 }).in(1.55, 'blur', { dur: 0.7 });
  fp.push(s, 0, 2.8, 1.07);
  s.sfx(0.3, 'whoosh-soft', { gain: 0.6 }); s.sfx(2.8, 'swell', { end: true, gain: 0.7 });
});

const poster = scene('poster', { from: 2.8, to: 6.6, tr: 'dip' }, (s) => {
  s.add(fp.sky('fire'), { x: 0, y: 0, anchor: 'tl' });
  fp.rays(s, { y: 1000 });
  const H = fp.hero(s, { who: 'man-stand', y: 2030, height: 1120 }); H.node.z(2); H.in(2.95, 'rise', { dist: 160, dur: 1.4 }); H.swap(4.7, 'man-open', 0.25);
  fp.dust(s);
  fp.flare(s, { at: 3.25, y: 1000, dur: 1.8, sweep: 640 });
  s.add(fp.tag('Ek aadmi. Ek sapna.'), { x: 540, y: 290, z: 5 }).in(3.0, 'fade', { dur: 0.8 });
  s.add(fp.title('बचत', { size: 320 }), { x: 540, y: 560, z: 5 }).in(3.45, 'title-slam');
  fp.flash(s, 3.45);
  s.add(fp.sub('The savings story'), { x: 540, y: 820, z: 5 }).in(4.1, 'rise', { dist: 30, dur: 0.6 });
  s.add(fp.billing(), { x: 540, y: 1410, z: 5 }).in(4.7, 'fade', { dur: 0.7 });
  fp.push(s, 2.8, 3.8, 1.05);
  s.sfx(4.1, 'dhol', { gain: 0.8 }); s.sfx(4.7, 'dhol', { gain: 0.8 });
});

const review = scene('review', { from: 6.6, tr: 'dip' }, (s) => {
  s.add(fp.sky('gold'), { x: 0, y: 0, anchor: 'tl' });
  fp.dust(s, { count: 50 });
  s.add(fp.laurel('Official selection | Family group chat'), { x: 540, y: 330 }).in(6.8, 'fade');
  s.add(fp.stars(5, 'Rated by Mummy'), { x: 540, y: 600 }).in(7.05, 'pop', { sfx: 'sparkle' });
  s.add(fp.quote('‘Har mahine *₹5,000*. | Bas itna.’', 'Papa'), { x: 540, y: 900 }).in(7.4, 'blur', { dur: 0.6 });
  fp.flare(s, { at: 8.0, y: 1270, dur: 1.4, sweep: 600 });
  s.add(fp.release('In your feed', 'This Friday'), { x: 540, y: 1270 }).in(8.2, 'title-slam', { from: 1.3 });
  fp.flash(s, 8.2, { sfx: false });
  s.add(fp.sub('A Blizmatt production'), { x: 540, y: 1460 }).in(8.7, 'fade', { dur: 0.6 });
  fp.push(s, 6.6, 3.0, 1.04);
});

export default [teaser, poster, review];
