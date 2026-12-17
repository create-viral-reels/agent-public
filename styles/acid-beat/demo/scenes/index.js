// Acid Beat demo: "motion is half the video, sound is the other half" (no voice; times in seconds, 120 bpm)
import { scene, h } from '/blz/engine/index.js';
import * as ab from '/blz/styles/acid-beat/kit.js';

const dash = scene('dash', { from: 0, to: 3.0 }, (s) => {
  s.add(ab.bg('pastel'), { x: 0, y: 0, anchor: 'tl' });
  s.add(ab.tag(1, 'Product launch'), { x: 80, y: 250, anchor: 'cl' }).in(0.1, 'slide-left');
  ab.glass(s, { x: 540, y: 880, at: 0.4, value: 48210, label: 'Revenue · this week', row: [['Orders', '1,427'], ['Conv.', '3.8%'], ['Cities', '32']] }).in(0.3, 'pop', { sfx: true });
  s.add(ab.pill('One prompt. A full *launch* reel.'), { x: 540, y: 1460 }).in(1.6, 'slam-in', { from: 1.3 });
});

const loud = scene('loud', { from: 3.0, to: 6.0, tr: 'glitch' }, (s) => {
  s.add(ab.bg('black'), { x: 0, y: 0, anchor: 'tl' });
  const pinkBg = s.add(ab.bg('pink'), { x: 0, y: 0, anchor: 'tl' }); pinkBg.hide(); pinkBg.set(4.2, { opacity: 1 });
  ab.ticks(s, { x: 540, y: 1640, r: 480, at: 3.0, count: 6, color: ab.PINK });
  const dark = ab.ticks(s, { x: 540, y: 1640, r: 480, at: 4.25, count: 4, color: ab.BLACK }); dark.hide(); dark.set(4.2, { opacity: 1 });
  const V = s.add(ab.vinyl({ size: 900, tone: 'lime', label: 'NOVA' }), { x: 540, y: 1640 }); V.in(3.05, 'rise', { dist: 400, dur: 0.5 }); ab.spin(s, V, 3.05, { turns: 1.5, dur: 3 });
  s.add(ab.shout('Turn it up'), { x: 540, y: 520 }).in(3.2, 'slam-in');
  s.add(ab.shout('Louder!', { color: 'lime', size: 230 }), { x: 540, y: 800 }).in(4.25, 'slam-in', { sound: 'impact' });
  ab.flash(s, 4.2, ab.WHITE);
});

const half = scene('half', { from: 6.0, tr: 'glitch' }, (s) => {
  s.add(ab.bg('lime'), { x: 0, y: 0, anchor: 'tl' });
  s.add(h('div', { style: { width: '1080px', height: '900px', background: '#0B0B0B' } }), { x: 0, y: 1020, anchor: 'tl' }).in(7.0, 'wipe-up', { dur: 0.35 });
  ab.blocks(s, { y: 330, at: 6.1, n: 5 });
  s.add(ab.say('Motion is *half* the video.', { size: 92 }), { x: 80, y: 720, anchor: 'cl' }).words('pop', 6.3, { stagger: 0.12 });
  s.add(ab.say('Sound is the other half.', { color: 'lime', size: 92 }), { x: 80, y: 1230, anchor: 'cl' }).words('pop', 7.3, { stagger: 0.12 });
  ab.wave(s, { x: 540, y: 1560, at: 7.4, color: ab.LIME });
  s.add(ab.tag(2, 'Comment SOUND'), { x: 540, y: 1020 }).in(8.2, 'pop', { sfx: true });
});

export default [dash, loud, half];