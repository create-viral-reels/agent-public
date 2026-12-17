// Voxel World demo: "Your business, one block at a time" (no voice; times in seconds)
import { scene, ui } from '/blz/engine/index.js';
import * as vx from '/blz/styles/voxel-world/kit.js';

export default [scene('town', { from: 0 }, (s) => {
  const W = vx.world(s, { speed: 0.12, phase: -0.5 });
  const V = vx.voxels(W);
  vx.island(V, { r: 7, depth: 4, at: 0.2, water: [[4, -4], [5, -4], [4, -5], [5, -3], [3, -4]] });
  vx.house(V, -4, -3, { at: 1.6, roof: vx.PAL.roof });
  vx.house(V, 1, -5, { w: 3, d: 2, h: 2, at: 2.0, roof: vx.PAL.roof3, wall: vx.PAL.wall2 });
  vx.house(V, -1, 2, { w: 4, d: 3, h: 4, at: 2.4, roof: vx.PAL.roof2 });
  vx.tree(V, 4, 2, { at: 2.9 }); vx.tree(V, -5, 3, { at: 3.1 }); vx.tree(V, 2, -1, { at: 3.3, h: 3 });
  vx.path(V, [[-3, 0], [-2, 0], [-1, 0], [0, 0], [1, 0], [2, 1], [3, 1], [4, 0], [5, 0]], 2.2);
  vx.cloud(W, -8, -6, 5, { phase: 0 }); vx.cloud(W, 8, -7, -6, { phase: 2, size: 1 });
  vx.person(W, [[-3, 1], [3, 1], [4, -1], [-2, -1]], { at: 3.6, shirt: '#E4604E' });
  vx.person(W, [[5, 3], [1, 4], [-3, 4], [0, 3]], { at: 3.8, shirt: '#6C8CE8', hair: '#C98A3A', phase: 0.4 });
  W.label(vx.label('Studio', vx.PAL.roof), [-2.5, 7.3, -1.5]).in(3.4, 'pop', { sfx: 'bubble' });
  W.label(vx.label('Shop', vx.PAL.roof3), [2, 5.3, -4]).in(3.8, 'pop', { sfx: 'bubble' });
  W.label(vx.label('Café', vx.PAL.roof2), [1, 8.3, 3]).in(4.2, 'pop', { sfx: 'bubble' });
  W.cam(0, [40, 33, 40], [0, 2.2, 0], { dur: 0.01 }).cam(0.01, [30, 25, 30], [0, 2.2, 0], { dur: 5, ease: 'out-cubic' });
  s.add(ui.title('Your business,|*one block at a time.*', { size: 'm', align: 'center', w: 980 }), { x: 540, y: 400 }).words('pop', 0.3);
  s.add(vx.chip('3 places · 2 helpers · 1 island'), { x: 540, y: 1470 }).in(5.2, 'rise', { sfx: 'chime' });
})];
