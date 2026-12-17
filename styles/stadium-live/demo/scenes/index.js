// Stadium Live demo: a fictional last over (no voice; times in seconds). Teams and the player are made up for the demo.
import { scene } from '/blz/engine/index.js';
import * as sl from '/blz/styles/stadium-live/kit.js';

const over = scene('over', { from: 0, to: 3.7 }, (s) => {
  s.add(sl.bg('stadium'), { x: 0, y: 0, anchor: 'tl' }); sl.lights(s);
  const bug = sl.scorebug(s, { team: 'IND', score: '168/4', overs: '19.0 ov', info: 'Need 12 off 6' }).in(0.2);
  s.add(sl.head('*Last* over'), { x: 540, y: 780 }).in(0.45, 'skew-in').out(1.5, 'fade', { dur: 0.2 });
  s.sfx(1.62, 'bat', { gain: 0.9 });
  sl.sting(s, 1.7, 'SIX!', { color: '#1E5BFF', color2: '#C6FF3D' });
  bug.set(1.95, { score: '174/4', overs: '19.1 ov', info: 'Need 6 off 5' });
  s.add(sl.player({ name: 'Kabir Rao', role: 'Batter · Right hand', no: '18', color: '#1E5BFF', stats: [['52*', 'Runs'], ['24', 'Balls'], ['4', 'Sixes']] }), { x: 540, y: 1320 }).in(2.7, 'skew-in');
});

const review = scene('review', { from: 3.7, to: 6.8, tr: 'stinger' }, (s) => {
  s.add(sl.bg('field'), { x: 0, y: 0, anchor: 'tl' });
  s.add(sl.tag('Ball tracking · LBW review'), { x: 540, y: 290 }).in(3.85, 'skew-in');
  sl.tracker(s, { at: 4.15, dur: 1.4, length: 0.9, line: [0.32, 0.06, 0.0], hit: 0.36, verdict: 'HITTING' });
  sl.sting(s, 6.0, 'OUT!', { color: '#FF4D6D', color2: '#FFC530', sound: 'impact', y: 1080 });
});

const predict = scene('predict', { from: 6.8, tr: 'stinger' }, (s) => {
  s.add(sl.bg('studio'), { x: 0, y: 0, anchor: 'tl' });
  s.add(sl.head('Who *wins*?'), { x: 540, y: 330 }).in(6.95, 'skew-in');
  s.add(sl.stat('6', 'off 4 balls'), { x: 540, y: 860 }).in(7.15, 'pop', { sfx: 'impact' });
  sl.predictor(s, { a: { team: 'IND', pct: 64 }, b: { team: 'AUS' }, y: 1340 }).in(7.4).set(7.9, 38, { from: 64 });
  sl.ticker(s, 'Comment *your prediction* · IND need 6 off 4 · Wicket: Kabir Rao 52 (25) · Next: the final ball', { at: 7.5, y: 1490 }).in(7.5, 'rise', { dist: 80 });
});

export default [over, review, predict];
