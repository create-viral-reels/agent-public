// Blue Editorial demo: a free guide offer (no voice; times in seconds)
import { scene } from '/blz/engine/index.js';
import * as be from '/blz/styles/blue-editorial/kit.js';

// the host lives in an 'over' layer so it stays while the pages change
const hostLayer = scene('host', { layer: 'over' }, (s) => {
  be.host(s).in(0.2, 'rise').pose(0.4, 'wave').pose(1.5, 'present').pose(3.1, 'point-up').pose(4.9, 'thumbs-up').pose(6.1, 'present').pose(7.5, 'celebrate');
});

const hook = scene('hook', { from: 0, to: 2.9 }, (s) => {
  s.add(be.eyebrow('Free guide · 2026'), { x: 540, y: 330 }).in(0.2, 'fade');
  s.add(be.headline('Stop editing.|*Start posting.*'), { x: 540, y: 520 }).words('rise', 0.3);
  const S = be.screen('Posted, every day', 'This week', [['MON', 'Hook reel'], ['TUE', 'Tutorial'], ['WED', 'Case study'], ['THU', 'Q&A'], ['FRI', 'Offer']]);
  s.add(be.phone(S, { w: 360 }), { x: 540, y: 1035, rotate: -4 }).in(0.8, 'rise', { sfx: 'whoosh-soft' }).float({ amp: 8, period: 4 });
  S.rows.forEach((r, i) => { s.node(r).on(1.3 + i * 0.25, 'done'); s.sfx(1.3 + i * 0.25, 'tick', { gain: 0.6 }); });
});

const inside = scene('inside', { from: 2.9, to: 5.8 }, (s) => {
  s.add(be.eyebrow("What's inside"), { x: 540, y: 330 }).in(3.0, 'fade');
  s.add(be.headline('Four things,|*done for you.*', { size: 'm' }), { x: 540, y: 490 }).words('rise', 3.05);
  const C = be.checks([['30 hook templates', 'PDF'], ['Script formula', '1 page'], ['Caption presets', '12'], ['Posting calendar', '90 days']]);
  s.add(C, { x: 540, y: 960 });
  be.tick(s, C, 3.5, { gap: 0.42 });
});

const offer = scene('offer', { from: 5.8 }, (s) => {
  const P = be.priceCard({ label: 'EVERYTHING INSIDE', badge: 'LIFETIME', now: '$129', was: '$129', note: 'One-time payment · free updates', items: ['4 toolkits', 'Commercial use', 'Updates'] });
  s.add(P, { x: 540, y: 740 }).in(5.95, 'rise', { sfx: 'whoosh-soft' });
  s.node(P.now).count(6.4, 49, { from: 129, dur: 0.9, prefix: '$', ease: 'out-cubic' }); s.sfx(6.4, 'coin');
  const D = s.add(be.download('DOWNLOAD'), { x: 540, y: 1175 }).in(7.2, 'pop', { sfx: 'pop' });
  D.find('i').idle('bob', { amp: 12, period: 0.8 });
});

export default [hostLayer, hook, inside, offer];
