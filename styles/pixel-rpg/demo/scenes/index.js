// Pixel RPG demo: "30 days of posting = 30 levels" (no voice; seconds)
import { scene } from '/blz/engine/index.js';
import * as px from '/blz/styles/pixel-rpg/kit.js';

const s1 = scene('day1', { from: 0, to: 4.4 }, (s) => {
  const W = px.world(s, { day: 1, level: 1, coins: 0 });
  W.hero.run(0.2, 4.2, 40).jump(1.0).jump(2.3);
  W.coin(1.25, 400, 1180); W.coin(2.55, 400, 1180); W.coin(3.4, 520, 1330);
  s.add(px.dialog('Post one reel a day.|Every post = *new level*.'), { x: 540, y: 620, z: 5 }).in(0.4, 'pop').words('type', 0.6, { cps: 26 });
  W.setDay(2.0, 2).setLevel(2.0, 2).setDay(3.2, 3).setLevel(3.2, 3);
});
const s2 = scene('day30', { from: 4.4, tr: 'iris' }, (s) => {
  const W = px.world(s, { day: 29, level: 29, coins: 28 });
  W.hero.run(4.5, 7.6, 50).jump(5.2);
  W.coin(5.45, 400, 1180);
  W.setDay(5.9, 30).setLevel(5.9, 30);
  W.levelUp(6.0, 'LEVEL|UP!');
  s.add(px.tag('30 DAYS = 30 LEVELS'), { x: 540, y: 960, z: 5 }).in(6.6, 'pop', { sfx: 'pop' });
});
export default [s1, s2];
