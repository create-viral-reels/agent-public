// Block Steps kit. import * as bs from '/blz/styles/block-steps/kit.js'
//   const W = bs.hillside(s, {at})        sunny block terraces in real 3D (three.js), camera low and steady
//   const G = bs.guide(W, {at})           the blocky guide in front: G.wave(at), G.jump(at), G.walk(from, to), G.turn(at, deg)
import { h, md } from '/blz/engine/dom.js';
import { icon } from '/blz/engine/icons.js';
import { rng } from '/blz/engine/core.js';
import { particles } from '/blz/engine/particles.js';
import { THREE } from '/blz/engine/three-kit.js';
import { world, voxels, cloud, PAL } from '/blz/styles/voxel-world/kit.js';

export const PURPLE = '#6B5BFF', PINK = '#FF5FA2', YELLOW = '#FFD43B', INK = '#1E1B3A', WHITE = '#FFFFFF';

// sunny block terraces rising away from the camera. o: {at, seed, rows, flowers, trees, clouds}
export function hillside(s, o = {}) {
  const W = world(s, { cam: [0, 7.2, 19], target: [0, 4.2, -12], fov: 42, orbit: false, ...(o.world || {}) });
  const V = voxels(W, { max: 7000, drop: 3 }), r = rng(o.seed ?? 5), at = s.at(o.at ?? 's'), rows = o.rows ?? 44;
  const hgt = (z) => Math.max(0, Math.floor((4 - z) / 4));
  for (let z = 12; z > 12 - rows; z--) {
    const y = hgt(z), front = hgt(z + 1);
    for (let x = -18; x <= 18; x++) {
      const t = at + (12 - z) * 0.016 + Math.abs(x) * 0.004;
      V.add(x, y, z, r() < 0.55 ? PAL.grass : PAL.grass2, t);
      if (y > front) V.add(x, y - 1, z, r() < 0.5 ? PAL.dirt : PAL.dirt2, t);
      if ((o.flowers ?? true) && r() < 0.035 && Math.abs(x) > 2) V.add(x, y + 0.55, z, r() < 0.5 ? PAL.flower : '#FFE066', t + 0.2, 2);
    }
  }
  // a few trees on the terraces
  for (const [x, z] of (o.trees ?? [[-9, -6], [8, -9], [-5, -17], [11, -21], [-13, -25], [4, -28]])) {
    const y = hgt(z) + 1, t = at + (4 - z) * 0.018 + 0.3;
    for (let k = 0; k < 2; k++) V.add(x, y + k, z, PAL.wood, t + k * 0.05);
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (let k = 0; k < 2; k++) if (!(Math.abs(i) + Math.abs(j) === 2 && k === 1)) V.add(x + i, y + 2 + k, z + j, (i + j + k) % 2 ? PAL.leaf : PAL.leaf2, t + 0.15 + k * 0.05);
  }
  if (o.clouds !== false) { cloud(W, -9, 17, -22, { phase: 0, size: 1.6 }); cloud(W, 8, 19, -26, { phase: 2, size: 1.4 }); cloud(W, 2, 22, -34, { phase: 4, size: 1.8 }); }
  W.hgt = hgt; return W;
}

// the blocky guide (front-facing, in the foreground). o: {at, x, z, scale, hoodie, pants, skin, hair}
export function guide(W, o = {}) {
  const g = new THREE.Group(), M = (c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.75 });
  const B = (w, hh, d, c, x, y, z, parent = g) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, hh, d), M(c)); m.position.set(x, y, z); m.castShadow = true; parent.add(m); return m; };
  const pivot = (x, y) => { const p = new THREE.Group(); p.position.set(x, y, 0); g.add(p); return p; };
  const skin = o.skin ?? '#C98D69', hood = o.hoodie ?? '#5B4BDB', pants = o.pants ?? '#2B2D42';
  const legL = pivot(-0.14, 0.62), legR = pivot(0.14, 0.62); B(0.26, 0.62, 0.28, pants, 0, -0.31, 0, legL); B(0.26, 0.62, 0.28, pants, 0, -0.31, 0, legR);
  B(0.26, 0.08, 0.32, '#F2F2F2', 0, -0.62, 0.02, legL); B(0.26, 0.08, 0.32, '#F2F2F2', 0, -0.62, 0.02, legR);
  B(0.64, 0.66, 0.36, hood, 0, 0.95, 0); B(0.3, 0.18, 0.05, '#FFFFFF', 0, 1.0, 0.185);
  const armL = pivot(-0.42, 1.22), armR = pivot(0.42, 1.22);
  B(0.2, 0.56, 0.22, hood, 0, -0.26, 0, armL); B(0.2, 0.56, 0.22, hood, 0, -0.26, 0, armR); B(0.18, 0.14, 0.2, skin, 0, -0.6, 0, armL); B(0.18, 0.14, 0.2, skin, 0, -0.6, 0, armR);
  const headG = pivot(0, 1.3); B(0.54, 0.54, 0.54, skin, 0, 0.27, 0, headG); B(0.58, 0.16, 0.58, o.hair ?? '#24170F', 0, 0.55, 0, headG); B(0.58, 0.3, 0.12, o.hair ?? '#24170F', 0, 0.4, -0.24, headG);
  B(0.08, 0.1, 0.02, '#1E1B3A', -0.12, 0.3, 0.275, headG); B(0.08, 0.1, 0.02, '#1E1B3A', 0.12, 0.3, 0.275, headG); B(0.18, 0.04, 0.02, '#9C4A3A', 0, 0.14, 0.275, headG);
  const sc = o.scale ?? 1.7, z0 = o.z ?? 4.5, x0 = o.x ?? 0, y0 = (o.y ?? 0.55) ; g.scale.setScalar(sc); g.position.set(x0, y0, z0); W.add(g);
  const acts = [], t0 = o.at ?? 0;
  const api = { group: g,
    wave(at, dur = 1.4) { acts.push({ k: 'wave', a: at, b: at + dur }); return api; },
    jump(at) { acts.push({ k: 'jump', a: at, b: at + 0.55 }); return api; },
    walk(from, to) { acts.push({ k: 'walk', a: from, b: to }); return api; },
    turn(at, deg = 25) { acts.push({ k: 'turn', a: at, b: at + 99, v: deg }); return api; },
  };
  W.every((t) => {
    g.visible = t >= t0; if (!g.visible) return;
    const inU = Math.min(1, (t - t0) / 0.5), pop = 1 - Math.pow(1 - inU, 3);
    let y = y0 - (1 - pop) * 1.2, armRz = 0.12, armLz = -0.12, legSw = 0, rotY = 0;
    const breath = Math.sin(t * 2.4) * 0.03;
    for (const a of acts) {
      if (t < a.a || t > a.b) continue; const u = (t - a.a) / Math.max(0.001, a.b - a.a);
      if (a.k === 'wave') armRz = -2.6 + Math.sin(t * 11) * 0.35;
      if (a.k === 'jump') y += Math.sin(Math.PI * u) * 0.9;
      if (a.k === 'walk') legSw = Math.sin(t * 9) * 0.55;
      if (a.k === 'turn') rotY = Math.min(1, u * 99 / 0.4) * (a.v * Math.PI / 180);
    }
    g.position.y = y + breath; g.rotation.y = rotY;
    armR.rotation.z = armRz; armL.rotation.z = armLz; armL.rotation.x = -legSw * 0.8; armR.rotation.x = armRz < -1 ? 0 : legSw * 0.8;
    legL.rotation.x = legSw; legR.rotation.x = -legSw; headG.rotation.z = Math.sin(t * 1.3) * 0.04;
  });
  return api;
}

// full-frame flat backgrounds for 2D beats: 'dream' (purple-pink) | 'lilac' (grid)
export const bg = (kind = 'lilac') => h('div', { class: 'bs-bg ' + kind });
export const head = (text, o = {}) => h('div', { class: 'bs-head' + (o.dark ? ' dark' : ''), html: md(text), style: o.size ? { fontSize: o.size + 'px' } : {} });
export const mini = (title, iconName = 'sparkle') => h('div', { class: 'bs-card bs-mini' }, h('div', { class: 'ic' }, icon(iconName, { size: 36, stroke: 2.6 })), h('b', { text: title }), h('i', { style: { width: '90%' } }), h('i', { style: { width: '64%' } }));
export function app(o = {}) {
  const txt = h('span'), input = o.input != null ? h('div', { class: 'bs-input' }, h('span', { class: 'ph', text: o.input, style: { color: '#B8B4D8' } }), txt) : null;
  const body = h('div', { class: 'body' }, o.file ? h('div', { class: 'bs-file' }, h('i'), h('span', { text: o.file })) : null, input);
  return { el: h('div', { class: 'bs-card bs-app' }, h('div', { class: 'bar' }, h('i'), h('i'), h('i'), h('span', { text: o.title ?? 'Claude' })), body), body, input, txt };
}
export const chip = (text, o = {}) => h('div', { class: 'bs-chip' + (o.tone ? ' ' + o.tone : '') }, o.icon ? icon(o.icon, { size: 34, stroke: 2.8 }) : null, h('span', { html: md(text) }));
export const dots = (n = 3, i = 0) => h('div', { class: 'bs-dots' }, ...Array.from({ length: n }, (_, k) => h('i', { class: k <= i ? 'on' : '' })));

// chunky pixel digits (5x7 bitmap): pixNum('01'), pixNum('₹0', {cell: 26, color: '#FFD43B'})
const FONT = { '0': '01110100011001110101110011000101110', '1': '00100011000010000100001000010001110', '2': '01110100010000100010001000100011111', '3': '11110000010000101110000010000111110', '4': '00010001100101010010111110001000010',
  '5': '11111100001111000001000011000101110', '6': '00110010001000011110100011000101110', '7': '11111000010001000100010000100001000', '8': '01110100011000101110100011000101110', '9': '01110100011000101111000010001001100',
  '$': '00100011111010001110001011111000100', '₹': '11111000101111111000011000011000011', '%': '11001110100001000100010000101110011', '+': '00000001000010011111001000010000000', 'x': '00000100010101000100010101000100000', 'K': '10001100101010011000101001001010001' };
export function pixNum(text, o = {}) {
  const cell = o.cell ?? 16, col = o.color ?? PURPLE;
  const glyph = (ch) => { const bits = FONT[ch] || FONT['0']; return h('div', { class: 'bs-pix', style: { gridTemplateColumns: `repeat(5, ${cell}px)`, '--c': cell + 'px', '--col': col, '--g': Math.max(1, Math.round(cell / 6)) + 'px' } }, ...[...bits].map(b => h('i', { class: b === '1' ? '' : 'o' }))); };
  return h('div', { class: 'bs-pixnum', style: { '--c': cell + 'px' } }, ...[...String(text)].map(glyph));
}
// a step header: pixel number + title. o: {cell, color}
export const step = (n, title, o = {}) => h('div', { class: 'bs-step' }, pixNum(String(n).padStart(2, '0'), { cell: o.cell ?? 18, color: o.color ?? PURPLE }), h('div', { class: 't', html: md(title) }));
export const confetti = (s, at, o = {}) => particles.confetti(s, { at, x: o.x ?? 540, y: o.y ?? 1100, count: o.count ?? 120, colors: [YELLOW, '#FFFFFF', PINK, '#7CE0FF', '#9DFF7A'] });

export function install(E) {
  // 'pixels' transition: purple squares fill the frame at random, the cut happens under them, then they clear
  let grid = null, cells = [], shown = -1;
  E.registerTransition('pixels', (p, A, B, opts) => {
    const host = (B || A).parentNode; if (!grid || grid.parentNode !== host) { grid = document.createElement('div'); grid.className = 'bs-pixgrid'; const r = rng(7); cells = []; for (let i = 0; i < 252; i++) { const c = document.createElement('i'); c.__k = r(); if (opts?.color) c.style.setProperty('--pc', opts.color); grid.appendChild(c); cells.push(c); } host.appendChild(grid); }
    const q = p < 0.5 ? p / 0.5 : (1 - p) / 0.5; A.style.opacity = p < 0.5 ? '1' : '0'; B.style.opacity = p < 0.5 ? '0' : '1';
    for (const c of cells) c.style.opacity = c.__k < q * 1.08 ? '1' : '0'; shown = E.t;
  }, 0.6);
  E.hooks.frame.push((t) => { if (grid && shown !== t) { for (const c of cells) c.style.opacity = '0'; } });
}
