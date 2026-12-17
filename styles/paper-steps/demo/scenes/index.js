// Paper Steps demo: "Set up your first automation in 3 steps" (no voice; seconds)
import { scene, ui } from '/blz/engine/index.js';
import * as ps from '/blz/styles/paper-steps/kit.js';

// persistent frame: stays put while the steps change on top of it
const base = scene('frame', { layer: 'under' }, (s) => {
  s.add(ps.skyline(), { x: 540, y: 1920, anchor: 'bc' });
  s.add(ps.brand('blizmatt · tutorials'), { x: 540, y: 1840 });
});
const frame = (s, n, total, title, at) => {
  s.add(ps.step(n, total), { x: 540, y: 232 }).in(at, 'fade');
  s.add(ui.title(title, { size: 'm', align: 'center', w: 1000 }), { x: 540, y: 320 }).words('rise', at + 0.05, { each: 0.06 });
};
const s1 = scene('install', { from: 0, to: 3.1 }, (s) => {
  frame(s, 1, 3, 'Install the *app*', 0);
  const w = s.add(ui.window({ kind: 'mac', tone: 'dark', title: 'Setup', w: 900, pad: 40 }), { x: 540, y: 860 }).in(0.25, 'rise', { dist: 120 });
  const a = ps.appCard('FlowBot', 'automations for your inbox', { icon: 'bolt' }); w.add(a);
  s.node(a.bar).hide().set(1.2, { opacity: 1 }).fromTo(1.2, { '--p': 0 }, { '--p': 100 }, { dur: 1.0, ease: 'in-out-cubic' });
  s.node(a.btn).on(1.05, 'press').on(1.25, null);
  s.node(a.ok).hide().in(2.25, 'pop', { sfx: 'success' });
  const cur = s.add(ui.cursor({ kind: 'arrow' }), { x: 760, y: 1160 }).in(0.6, 'fade').to(0.7, { x: -250, y: -150 }, { dur: 0.4 });
  s.sfx(1.05, 'click');
});
const s2 = scene('connect', { from: 3.1, to: 5.9 }, (s) => {
  frame(s, 2, 3, 'Connect your *inbox*', 3.1);
  const w = s.add(ui.terminal({ title: 'Terminal', w: 900, h: 640, lines: [] }), { x: 540, y: 900 }).in(3.2, 'rise', { dist: 120 });
  const l1 = w.add(ui.termLine('$ flowbot connect --gmail')); s.node(l1.el.querySelector('.b-term-text')).type(3.45, 'flowbot connect --gmail', { cps: 30 });
  ['✓ signed in', '✓ 3 folders found', '✓ ready for rules'].forEach((t, i) => w.add(ui.termLine({ text: t, tone: 'good' })).in(4.4 + i * 0.25, 'fade'));
  ['free', 'open source', 'no code'].forEach((t, i) => s.add(ui.chip(t, { tone: 'light' }), { x: 300 + i * 240, y: 1320 }).in(5.0 + i * 0.12, 'pop', { sfx: i ? undefined : 'pop' }));
});
const s3 = scene('know', { from: 5.9 }, (s) => {
  frame(s, 3, 3, 'Good to *know*', 5.9);
  s.add(ps.canCant(['Sort mail', 'Reply drafts', 'Daily digest'], ['Send for you', 'Delete mail'], { yes: 'It can', no: 'It won’t' }), { x: 540, y: 880 }).in(6.1, 'rise', { dist: 100 });
  s.add(ui.title('Your inbox, *on autopilot*.', { size: 's', align: 'center', w: 860 }), { x: 540, y: 1300 }).words('rise', 7.0);
});
export default [base, s1, s2, s3];
