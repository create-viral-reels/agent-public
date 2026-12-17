// Transit Map demo: "The morning-routine line" (no voice; seconds)
import { scene, ui } from '/blz/engine/index.js';
import * as tm from '/blz/styles/transit-map/kit.js';

export default [scene('map', { from: 0 }, (s) => {
  s.add(tm.head('Morning line'), { x: 90, y: 300, anchor: 'tl' }).in(0.1, 'rise', { dist: 30 });
  s.add(ui.title('Your best day|starts at *6:00*', { size: 's' }), { x: 90, y: 390, anchor: 'tl' }).words('rise', 0.3);
  const M = tm.map(s);
  const red = M.line([[180, 600], [180, 850], [420, 1090], [820, 1090], [820, 1390]], 'red', { at: 0.8, dur: 1.6 });
  const blue = M.line([[640, 720], [640, 1390], [470, 1560]], 'blue', { at: 2.2, dur: 1.0, width: 22 });
  M.station(180, 600, 'Wake', { sub: '6:00', at: 1.0 });
  M.station(180, 850, 'Water', { sub: '6:05', at: 1.3 });
  M.station(640, 1090, 'Move', { sub: '6:15', side: 'ul', interchange: true, at: 1.8, sfx: 'ding' });
  M.station(820, 1090, 'Plan', { sub: '6:45', side: 'ur', at: 2.1 });
  M.station(820, 1390, 'Deep work', { sub: '7:00', side: 'd', at: 2.4 });
  M.station(640, 720, 'Podcast', { side: 'r', at: 2.5 });
  M.train(red, 0, 4, 3.0, 6.0);
  s.add(tm.legend([['red', 'Morning line'], ['blue', 'Learning line']]), { x: 90, y: 1520, anchor: 'bl' }).in(3.4, 'rise');
  s.camera.from(0.5, { zoom: 1.1 }, { dur: 2.5, ease: 'glide' });
})];
