// Orange Editorial demo: "Plan a week of content in one hour" (no voice; cues in seconds)
import { scene, ui } from '/blz/engine/index.js';
import * as oe from '/blz/styles/orange-editorial/kit.js';

const hook = scene('hook', { from: 0, to: 2.5 }, (s) => {
  s.add(oe.label('The weekly system'), { x: 540, y: 300 }).in(0.1, 'blur');
  s.add(ui.title('Plan a *week* of reels|in *one hour*', { size: 'l', align: 'center', w: 980 }), { x: 540, y: 520 }).words('blur', 0.25, { each: 0.08 });
  const hues = [8, 330, 28];
  [-1, 0, 1].forEach((k, i) => {
    const ph = ui.phone({ w: 300, screen: `linear-gradient(165deg, hsl(${hues[i]} 92% 66%), hsl(${hues[i] + 30} 85% 52%))` });
    ph.slot.appendChild(ui.reel({ w: 264, views: ['2.4M views', '890K views', '1.9M views'][i], hue: hues[i], bg: 'transparent' }));
    s.add(ph, { x: 540 + k * 290, y: 1240 + Math.abs(k) * 60, rotate: k * 9 }).in(0.7 + i * 0.12, 'slide-up', { dist: 500, dur: 0.75 }).float({ amp: 9, period: 3.2, phase: i * 0.3 });
  });
  s.add(ui.body('*three posts a day, zero stress*', { align: 'center', w: 900 }), { x: 540, y: 740 }).in(1.5, 'blur');
  s.camera.to(0, { zoom: 1.04 }, { dur: 2.5, ease: 'linear' });
});

const chapter = scene('chapter', { from: 2.5, to: 4.1, tr: { type: 'blur', dur: 0.35 } }, (s) => {
  s.backdrop('oe-dark');
  s.add(oe.chapter(1, 4), { x: 540, y: 900 }).in(2.55, 'zoom-up', { dur: 0.6 });
  s.add(ui.body('Dump every idea in one place', { align: 'center', w: 900 }), { x: 540, y: 1300 }).css({ color: '#F6F4F0' }).in(2.95, 'blur');
  s.sfx(2.55, 'whoosh-soft');
});

const app = scene('app', { from: 4.1, to: 6.8, tr: { type: 'push-up', dur: 0.45 } }, (s) => {
  s.add(oe.label('02 // Draft'), { x: 540, y: 260 }).in(4.2, 'blur');
  const w = s.add(oe.app('Good morning', { w: 920, h: 1080 }), { x: 540, y: 900 }).in(4.15, 'rise', { dist: 160 });
  const pr = ui.prompt({ w: 820, placeholder: 'Ask anything…' });
  w.add(pr); const typed = s.node(pr.text).type(4.6, 'Turn my notes into 7 reel scripts', { cps: 26 });
  const checks = ui.checklist(['Hooks for every idea', 'Scripts, 30 s each', 'Captions + hashtags'], { w: 760 });
  const cn = w.add(checks); cn.in(5.5, 'rise', { dist: 40 });
  cn.findAll('.b-check').forEach((c, i) => c.on(5.8 + i * 0.32, 'done'));
  const orb = s.add(oe.orbit(), { x: 900, y: 1530 }).in(5.4, 'pop');
  [5.8, 6.12, 6.44].forEach(t => s.sfx(t, 'tick'));
});

const approved = scene('approved', { from: 6.8, tr: { type: 'blur', dur: 0.3 } }, (s) => {
  s.add(oe.label('03 // Style'), { x: 540, y: 300 }).in(6.85, 'blur');
  const c = s.add(oe.sheet('Your style sheet', [['Fonts', 'Instrument Serif · Inter'], ['Colors', '#E8692A · #0D1117 · #F6F4F0'], ['Captions', 'Word by word, blur-in'], ['Motion', 'Spring cuts, 0.3 s']], { w: 900 }), { x: 540, y: 880 }).in(6.85, 'rise', { dist: 140 });
  s.add(ui.stamp('Approved', { tone: 'accent', rotate: -9 }), { x: 640, y: 1130 }).in(7.6, 'stamp', { sfx: 'stamp' });
  s.camera.kick(7.62, { zoom: 1.045 });
  s.add(ui.title('Same look,|*every* reel.', { size: 'm', align: 'center', w: 960 }), { x: 540, y: 1400 }).words('blur', 8.0, { each: 0.09 });
});

export default [hook, chapter, app, approved];
