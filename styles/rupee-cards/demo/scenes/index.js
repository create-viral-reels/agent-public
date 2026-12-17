// Rupee Cards demo: "every rupee meant so much" (no voice; times in seconds)
import { scene } from '/blz/engine/index.js';
import * as rc from '/blz/styles/rupee-cards/kit.js';

const salary = scene('salary', { from: 0, to: 3.3 }, (s) => {
  s.add(rc.head('When I was *earning*'), { x: 540, y: 430 }).words('rise', 0.15, { stagger: 0.07 });
  rc.money(s, 27000, { x: 540, y: 720, at: 0.55, dur: 1.0, label: 'every month' });
  s.add(rc.alert({ title: 'Salary credited', amount: '₹27,000', icon: 'wallet', time: '9:41' }), { x: 540, y: 1070 }).in(1.35, 'card-pop');
  s.add(rc.chip('30 days to make it last', { icon: 'calendar' }), { x: 540, y: 1300 }).in(2.05, 'card-pop');
});

const rupee = scene('rupee', { from: 3.3, to: 5.7, tr: 'slide-up' }, (s) => {
  s.add(rc.head('every *rupee* meant so much'), { x: 540, y: 430 }).words('rise', 3.45, { stagger: 0.06 });
  s.add(rc.ring(680), { x: 540, y: 910 }).in(3.5, 'fade', { dur: 0.6 }).idle('spin', { speed: 6 });
  s.add(rc.coin({ size: 400 }), { x: 540, y: 910 }).in(3.6, 'coin-spin');
  rc.sparkle(s, 540, 910, 4.5);
  s.add(rc.chip('Rent', { icon: 'home' }), { x: 230, y: 1330 }).in(4.65, 'card-pop');
  s.add(rc.chip('Food', { icon: 'coffee' }), { x: 540, y: 1400 }).in(4.85, 'card-pop');
  s.add(rc.chip('Family', { icon: 'heart' }), { x: 850, y: 1330 }).in(5.05, 'card-pop');
});

const combo = scene('combo', { from: 5.7, tr: 'slide-up' }, (s) => {
  s.add(rc.head('this *combo* or that one?'), { x: 540, y: 430 }).words('rise', 5.85, { stagger: 0.06 });
  s.add(rc.combo({ title: 'Combo 1', items: ['burger', 'fries', 'cola'], old: '₹329', price: '₹289' }), { x: 290, y: 930 }).in(6.1, 'card-pop');
  s.add(rc.vs(), { x: 540, y: 930 }).in(6.45, 'pop');
  s.add(rc.combo({ title: 'Combo 2', items: ['burger', 'fries', 'chai'], old: '₹289', price: '₹239', win: true }), { x: 790, y: 930 }).in(6.65, 'card-pop');
  s.add(rc.saved('Saved ₹50 every order'), { x: 540, y: 1330 }).in(7.45, 'card-pop', { sound: 'success' });
  rc.sparkle(s, 540, 1330, 7.5);
});

export default [salary, rupee, combo];