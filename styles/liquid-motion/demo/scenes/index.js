// Liquid Motion demo: "Pulse", a 13 s launch film for a (fictional) heart-rate app. 60 fps, no voice, cues in seconds.
// One technique per chapter, hard cuts on the beat, a hit on every chapter change, all inside the viewfinder HUD.
import { scene } from '/blz/engine/index.js';
import * as lq from '/blz/styles/liquid-motion/kit.js';

const T = { intro: 0, type: 1.6, sim: 3.0, k1: 4.4, k2: 4.8, k3: 5.2, hand: 5.7, data: 6.3, flow: 8.0, ui: 8.8, fluid: 10.2, end: 11.4, out: 13.0 };

const hud = scene('hud', { from: 0, to: T.out, layer: 'over' }, (s) => lq.hud(s, [
  [T.intro, 'navy', 'PULSE / LAUNCH 01', '01 / INTRO'],
  [T.type, 'orange', 'LAUNCH — 2026', 'IDENTITY / TYPE'],
  [T.sim, 'sim', 'PULSE / LAUNCH 01', '02 / SIMULATION'],
  [T.k1, 'paper', 'KINETIC TYPE', '03 / TYPE'], [T.k2, 'dark', 'KINETIC TYPE', '03 / TYPE'], [T.k3, 'blue', 'KINETIC TYPE', '03 / TYPE'],
  [T.hand, 'orange', 'TYPE / SERIF', '04 / HANDWRITING'],
  [T.data, 'paper', 'SYNC / STATS', '05 / DATA'],
  [T.flow, 'dark', 'PULSE / LAUNCH 01', '06 / PARTICLES'],
  [T.ui, 'blue', 'INTERFACE', '07 / PRODUCT'],
  [T.fluid, 'orange', 'METABALLS', '08 / FLUID'],
  [T.end, 'navy', 'PULSE / LAUNCH 01', 'END'],
]));

// 01 intro: a point of light, a caption, a light streak; the riser lands on the first cut
const intro = scene('intro', { from: T.intro, to: T.type }, (s) => {
  lq.ground(s, 'navy');
  lq.spark(s, 540, 930, 0.1, { scale: 1 });
  s.add(lq.mono('PULSE // LAUNCH FILM', { color: 'rgba(255,233,220,.6)', size: 20 }), { x: 540, y: 1000 }).in(0.35, 'blur');
  lq.streak(s, 1.15);
});

// identity: the wordmark lands on the hit and its weight ripples; the serif line answers
const type = scene('type', { from: T.type, to: T.sim }, (s) => {
  lq.ground(s, 'orange'); lq.hit(s, T.type, { big: true, zoom: 1.04 });
  s.add(lq.mono('LAUNCH — 2026', { color: 'rgba(25,10,4,.55)' }), { x: 540, y: 800 }).in(T.type + 0.05, 'blur');
  const w = s.add(lq.word('PULSE.', { size: 230 }), { x: 540, y: 930 }).in(T.type, 'punch');
  lq.wave(s, w, T.type + 0.25, { dur: 1.1 });
  s.add(lq.serif('feel every beat', { size: 100 }), { x: 540, y: 1085 }).in(T.type + 0.3, 'blur');
});

// simulation: a glossy sphere bouncing over a field of cubes (three.js)
const sim = scene('sim', { from: T.sim, to: T.k1 }, async (s) => {
  await lq.sim(s, { at: T.sim }); lq.hit(s, T.sim);
});

// kinetic type: three words, one per beat
const k1 = scene('k1', { from: T.k1, to: T.k2 }, (s) => {
  lq.ground(s, 'paper'); lq.hit(s, T.k1, { gain: 0.6 });
  s.add(lq.word('ZERO', { size: 250 }), { x: 540, y: 960 }).in(T.k1, 'smear', { dir: -1 });
});
const k2 = scene('k2', { from: T.k2, to: T.k3 }, (s) => {
  lq.ground(s, 'dark'); lq.hit(s, T.k2, { gain: 0.6 });
  lq.rows(s, 'GUESS', { at: T.k2, color: 'rgba(255,255,255,.09)' });
  s.add(lq.word('GUESS', { size: 205, color: lq.ORANGE }), { x: 540, y: 960 }).in(T.k2, 'smear');
});
const k3 = scene('k3', { from: T.k3, to: T.hand }, (s) => {
  lq.ground(s, 'blue'); lq.hit(s, T.k3, { gain: 0.6 });
  lq.rows(s, 'WORK.', { at: T.k3, color: 'rgba(255,255,255,.12)' });
  s.add(lq.viewfinder({ w: 880, h: 470, spec: '60 FPS · 1080×1920' }), { x: 540, y: 960 }).in(T.k3, 'punch', { from: 1.12 });
  const w = s.add(lq.word('WORK.', { size: 200, fit: 760, color: '#fff', rgb: true }), { x: 540, y: 960 }).in(T.k3, 'punch');
  lq.rgb(s, w, T.k3 + 0.04, { dur: 0.45 });
});

// handwriting: an italic serif line and a drawn underline
const hand = scene('hand', { from: T.hand, to: T.data }, (s) => {
  lq.ground(s, 'orange'); lq.hit(s, T.hand, { gain: 0.55, kick: false });
  s.add(lq.serif('pure signal.', { size: 160, color: '#fff' }), { x: 540, y: 930 }).in(T.hand + 0.02, 'blur');
  lq.underline(s, 560, 1035, 520, T.hand + 0.22, { color: '#fff', dur: 0.32 });
});

// data: a rolling counter, a gauge, a legend, bars with a line, a status pill
const data = scene('data', { from: T.data, to: T.flow }, (s) => {
  lq.ground(s, 'paper'); lq.hit(s, T.data, { gain: 0.6 });
  const st = lq.stat('BEATS SYNCED TODAY', '0', 'beats, zero gaps');
  s.add(st.el, { x: 150, y: 520, anchor: 'cl' }).in(T.data, 'blur');
  lq.roll(s, st.num, T.data + 0.1, 1.2e6, { dur: 1.2, format: (v) => (v / 1e6).toFixed(1) + 'M' });
  const G = lq.gauge('bpm', { size: 250 }); s.add(G.el, { x: 290, y: 920 }).in(T.data + 0.3, 'pop'); lq.fillGauge(s, G, T.data + 0.35, 72, 100, { dur: 1.0 });
  s.add(lq.legend([[lq.INK, 'every beat'], [lq.ORANGE, '72 bpm avg'], [lq.BLUE, '0 missed']]), { x: 520, y: 905, anchor: 'cl' }).in(T.data + 0.45, 'blur');
  const C = lq.chart([30, 46, 38, 58, 50, 66, 60, 74, 70, 86, 82, 100], { w: 760, h: 380 });
  s.add(C.el, { x: 530, y: 1370 }); lq.growChart(s, C, T.data + 0.55, { gap: 0.04, dur: 0.8 });
  s.add(lq.pill('sync ✓ live'), { x: 820, y: 1100 }).in(T.data + 1.2, 'pop', { sfx: 'cc0/click' });
});

// particles: a flow field of light that gathers into rings
const flow = scene('flow', { from: T.flow, to: T.ui }, (s) => {
  lq.ground(s, 'dark'); lq.hit(s, T.flow, { gain: 0.55 });
  lq.flow(s, { at: T.flow, ringsAt: T.flow + 0.36, ringDur: 0.4, seed: 5 });
  s.sfx(T.flow + 0.36, 'cc0/swipe', { gain: 0.7 });
});

// product: a card that runs (toggle, press, progress, done), driven by a cursor; then it collapses into a glowing square
const ui = scene('ui', { from: T.ui, to: T.fluid }, (s) => {
  lq.ground(s, 'blue'); lq.hit(s, T.ui, { gain: 0.6 });
  const C = lq.card({ file: 'pulse.app', title: 'Start a session', toggle: 'Live heart rate', rows: [['Sample rate', '250 Hz'], ['Devices', 'watch · ring']], button: 'Start ↗', progress: 'Syncing…', done: 'Live ✓' });
  const card = s.add(C.el, { x: 540, y: 990 }).in(T.ui, 'pop');
  lq.run(s, C, { toggle: T.ui + 0.3, press: T.ui + 0.6, done: T.ui + 1.0 });
  const cur = lq.cursor(s, [[T.ui + 0.05, 760, 1520], [T.ui + 0.3, 815, 905, true], [T.ui + 0.6, 600, 1190, true]], { travel: 0.22 });
  s.add(lq.pill('pulse · live', { light: true, dot: true }), { x: 820, y: 330 }).in(T.ui + 1.02, 'pop');
  lq.collapse(s, card, T.ui + 1.12, { x: 540, y: 990, hide: [cur] });
});

// fluid: the square melts into metaballs inside a wobbling outline; they merge into one drop
const fluid = scene('fluid', { from: T.fluid, to: T.end }, (s) => {
  lq.ground(s, 'orange'); lq.hit(s, T.fluid, { gain: 0.55, kick: false });
  lq.fluid(s, { at: T.fluid, x: 540, y: 990, r: 300, mergeAt: T.fluid + 0.75 });
});

// end card: the name lands on a swell + a big hit, then everything holds
const end = scene('end', { from: T.end, to: T.out }, (s) => {
  lq.ground(s, 'navy'); lq.swell(s, T.end); lq.hit(s, T.end, { big: true, zoom: 1.03 });
  s.add(lq.endcard({ name: 'Pulse', line: 'feel every *beat*.', tag: 'LAUNCHING · SPRING 2026' }), { x: 540, y: 950 }).in(T.end, 'punch');
  s.add(lq.foot('PULSE · HEART-RATE APP · 60 FPS · 1080×1920'), { x: 540, y: 1480 }).in(T.end + 0.3, 'blur');
});

export default [hud, intro, type, sim, k1, k2, k3, hand, data, flow, ui, fluid, end];
