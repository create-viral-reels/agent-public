// Terminal Hacker demo: "Inbox zero in one command" (no voice; times in seconds)
import { scene } from '/blz/engine/index.js';
import * as th from '/blz/styles/terminal-hacker/kit.js';

const bg = scene('rain', { layer: 'under' }, (s) => th.rain(s, { alpha: 0.22 }));

const run = scene('run', { from: 0, to: 4.8 }, (s) => {
  s.add(th.tag('// ONE COMMAND · ZERO CLICKS'), { x: 540, y: 330 }).in(0.1, 'fade');
  const T = th.term(s, { x: 540, y: 900, title: '~/inbox — zsh' }); T.node.in(0.2, 'zoom-up');
  T.cmd(0.6, 'automate inbox --sort --reply', { cps: 26 })
    .out(1.9, '> connected: mail (OAuth)', 'dim')
    .prog(2.1, 'sorting  ', 1.1)
    .out(3.3, '✓ 1,284 emails sorted', 'ok')
    .out(3.6, '✓ 37 replies drafted', 'ok')
    .out(3.9, '✓ 4 need you today', 'ok');
});

const done = scene('done', { from: 4.8 }, (s) => {
  const B = s.add(th.big('42s'), { x: 540, y: 720 }); B.in(4.9, 'fade'); th.glitch(s, B, 4.9, { dur: 0.4 });
  s.add(th.tag('FROM 3 HOURS A WEEK'), { x: 540, y: 930 }).in(5.5, 'fade');
  const R = s.add(th.banner('INBOX: ZERO', 'every morning at 7:00'), { x: 540, y: 1200 }); R.in(6.1, 'zoom', { sfx: 'success' }); th.glitch(s, R, 6.1, { dur: 0.25, seed: 9 });
});

export default [bg, run, done];
