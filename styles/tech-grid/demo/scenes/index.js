// Tech Grid demo: "5 tools, $214 a month -> one system" (no voice; times in seconds)
import { scene, ui } from '/blz/engine/index.js';
import * as tg from '/blz/styles/tech-grid/kit.js';

const world = scene('world', { layer: 'under' }, (s) => tg.floor(s));

const audit = scene('audit', { from: 0, to: 3.8 }, (s) => {
  s.add(tg.label('Stack audit · 2026'), { x: 540, y: 300 }).in(0.1, 'fade');
  s.add(ui.title('4 tools.|*$214 a month.*', { size: 'l', align: 'center', w: 980 }), { x: 540, y: 480 }).words('blur', 0.2);
  const C = [['image', 'Design app', '$45'], ['film', 'Video editor', '$79'], ['calendar', 'Scheduler', '$29'], ['chat', 'Captions', '$61']].map(([ic, t, v], i) =>
    { const el = tg.card(ic, t, v); s.add(el, { x: 540, y: 780 + i * 150 }).in(0.7 + i * 0.14, 'slide-left', { sfx: i ? undefined : 'whoosh' }); return el; });
  C.forEach((el, i) => tg.cancel(s, el, 2.1 + i * 0.3));
});

const system = scene('system', { from: 3.8 }, (s) => {
  s.add(ui.title('One system.|*Everything synced.*', { size: 'l', align: 'center', w: 980 }), { x: 540, y: 430 }).words('blur', 3.95);
  tg.orbit(s, { x: 540, y: 1060, r: 290, core: ['cpu', 'AI'], nodes: [['book', 'Script'], ['mic', 'Voice'], ['chat', 'Captions'], ['music', 'Music'], ['film', 'Edit'], ['send', 'Post']], at: 4.3 });
  s.add(tg.pill('6 services connected · $0 extra'), { x: 540, y: 1480 }).in(6.3, 'rise', { sfx: 'success' });
  s.camera.from(3.8, { zoom: 1.08 }, { dur: 2.4 });
});

export default [world, audit, system];
