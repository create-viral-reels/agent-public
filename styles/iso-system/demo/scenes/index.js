// Iso System demo: "My content system in one frame" (no voice; seconds)
import { scene, ui } from '/blz/engine/index.js';
import * as iso from '/blz/styles/iso-system/kit.js';

export default [scene('system', { from: 0 }, (s) => {
  s.add(iso.head('The system', 'In one frame'), { x: 90, y: 320, anchor: 'tl' }).in(0.1, 'rise', { dist: 30 });
  const B = iso.board(s, { x: 540, y: 990, cells: 6, unit: 128 });
  B.slab.in(0.3, 'rise', { dist: 120 });
  const idea = B.block(1, 1, { color: 'mint', label: 'Idea', at: 0.9 });
  const script = B.block(4, 1, { color: 'amber', label: 'Script', at: 1.5, h: 1.1 });
  const post = B.block(1, 4, { color: 'sky', label: 'Post', at: 2.1 });
  const edit = B.block(4, 4, { color: 'lilac', label: 'Edit', at: 2.7, h: 0.6 });
  const l1 = B.link(idea, script, { at: 3.2 }), l2 = B.link(script, edit, { at: 3.6 }), l3 = B.link(edit, post, { at: 4.0 });
  B.flow(l1, 3.6, 9, { color: '#E8664F' }); B.flow(l2, 4.0, 9, { color: '#E8664F' }); B.flow(l3, 4.4, 9, { color: '#E8664F' });
  s.add(iso.legend([['mint', 'Idea'], ['amber', 'Script'], ['lilac', 'Edit'], ['sky', 'Post']]), { x: 90, y: 1360, anchor: 'tl' }).in(4.6, 'fade');
  s.add(iso.note('4 steps · 1 frame · every day'), { x: 940, y: 1490, anchor: 'cr' }).in(5.0, 'fade');
  s.add(ui.title('One loop.|*Every* day.', { size: 'm', align: 'right' }), { x: 990, y: 320, anchor: 'tr' }).words('rise', 5.4);
  s.camera.from(0.2, { zoom: 1.15 }, { dur: 2.5, ease: 'glide' });
})];
