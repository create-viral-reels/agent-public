// Utsav Glow kit. import * as ug from '/blz/styles/utsav-glow/kit.js'
// Festive light for every Indian festival: mandala, rangoli, diyas, toran, fireworks, gulal, petals, moon. All drawn in code.
import { h, md } from '/blz/engine/dom.js';
import { clamp, ease, rng, noise1 } from '/blz/engine/core.js';
import { particles } from '/blz/engine/particles.js';

export const COL = { maroon: '#3B0A1E', gold: '#FFC84A', marigold: '#FF9F1C', saffron: '#FF6B1A', magenta: '#E4258E', leaf: '#2F9E44', cream: '#FFF4DC', blue: '#3A86FF', yellow: '#FFD23F', white: '#FFFFFF' };
const NONLATIN = /[ऀ-෿؀-ۿ぀-鿿가-힯]/;

// ── backgrounds: diwali | night | holi | saffron | emerald (Eid) | rose (Rakhi, weddings) | cream ──
export const bg = (kind = 'diwali') => h('div', { class: 'ug-bg ' + kind });

// ── text ──
export const title = (text, o = {}) => h('div', { class: ['ug-title', o.dark && 'dark', NONLATIN.test(text) && 'script'], html: md(text), style: o.size ? { fontSize: o.size + 'px' } : {} });
export const sub = (text, o = {}) => h('div', { class: ['ug-sub', o.dark && 'dark'], html: md(text) });
export const kicker = (text) => h('div', { class: 'ug-kicker', html: md(text) });
export const card = (text) => h('div', { class: 'ug-card', html: md(text) });
export const seal = (big, small) => h('div', { class: 'ug-seal' }, h('div', {}, h('b', { html: md(big) }), small ? h('span', { html: md(small) }) : null));

// ── a gold mandala that draws itself ring by ring and turns slowly. o: {x, y, r, at, dur, color, petals, spin} ──
export function mandala(s, o = {}) {
  const n = o.petals ?? 12, col = o.color ?? '#FFD27A', R = 480, C = 500, P = (r, a) => [C + Math.cos(a) * r, C + Math.sin(a) * r];
  const petal = (r0, r1, a, w) => { const [x0, y0] = P(r0, a), [x1, y1] = P(r1, a), [ca, cb] = [P((r0 + r1) / 2, a - w), P((r0 + r1) / 2, a + w)]; return `M${x0.toFixed(1)} ${y0.toFixed(1)} Q${ca[0].toFixed(1)} ${ca[1].toFixed(1)} ${x1.toFixed(1)} ${y1.toFixed(1)} Q${cb[0].toFixed(1)} ${cb[1].toFixed(1)} ${x0.toFixed(1)} ${y0.toFixed(1)}Z`; };
  const ring = (fn, k) => Array.from({ length: k }, (_, i) => fn((i / k) * Math.PI * 2)).join('');
  const L = [
    `<circle cx="${C}" cy="${C}" r="${R * 0.07}" pathLength="1"/><circle cx="${C}" cy="${C}" r="${R * 0.12}" pathLength="1"/>`,
    ring((a) => `<path pathLength="1" d="${petal(R * 0.12, R * 0.34, a, 0.32)}"/>`, 8),
    `<circle cx="${C}" cy="${C}" r="${R * 0.38}" pathLength="1"/>` + ring((a) => { const [x, y] = P(R * 0.42, a); return `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="7" pathLength="1"/>`; }, n * 2),
    ring((a) => `<path pathLength="1" d="${petal(R * 0.46, R * 0.78, a, 0.22)}"/><path pathLength="1" d="${petal(R * 0.52, R * 0.7, a, 0.11)}"/>`, n),
    ring((a) => `<path pathLength="1" d="${petal(R * 0.5, R * 0.68, a + Math.PI / n, 0.12)}"/>`, n),
    `<circle cx="${C}" cy="${C}" r="${R * 0.82}" pathLength="1"/>` + ring((a) => { const [x0, y0] = P(R * 0.82, a), [x1, y1] = P(R * 0.82, a + Math.PI / (n * 2)), [cx, cy] = P(R * 0.93, a + Math.PI / (n * 4)); return `<path pathLength="1" d="M${x0.toFixed(1)} ${y0.toFixed(1)} Q${cx.toFixed(1)} ${cy.toFixed(1)} ${x1.toFixed(1)} ${y1.toFixed(1)}"/>`; }, n * 2),
    ring((a) => { const [x, y] = P(R * 0.98, a); return `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="5" pathLength="1"/>`; }, n * 4),
  ];
  const box = h('div', { class: 'ug-mandala' }); const node = s.add(box, { x: o.x ?? 540, y: o.y ?? 960, scale: (o.r ?? 420) / 480, z: o.z ?? 1 });
  const t0 = s.at(o.at ?? 's'), dur = o.dur ?? 2.4;
  L.forEach((inner, i) => {
    const sv = h('svg', { class: 'b-draw', viewBox: '0 0 1000 1000', fill: 'none', stroke: col, 'stroke-width': i === 0 || i === 2 ? 5 : 4, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }); sv.innerHTML = inner; box.appendChild(sv);
    s.node(sv).fromTo(t0 + i * dur / (L.length + 1), { draw: 0 }, { draw: 1 }, { dur: dur / (L.length + 1) * 2.2, ease: 'in-out-sine' });
  });
  if (o.spin !== false) node.idle('spin', { speed: o.spin ?? 6 });
  return node;
}

// ── rangoli: coloured powder filling in from the centre, on the floor (tilt) ──
// o: {x, y, r, at, dur, petals, colors, tilt, seed}
export function rangoli(s, o = {}) {
  const x = o.x ?? 540, y = o.y ?? 1260, R = o.r ?? 400, t0 = s.at(o.at ?? 's'), dur = o.dur ?? 2.4, n = o.petals ?? 8, tilt = o.tilt ?? 0.62, r = rng(o.seed ?? 7);
  const c = o.colors ?? ['#E4258E', '#FF9F1C', '#FFD23F', '#2F9E44', '#3A86FF', '#FFFFFF'], D = [];
  const put = (lx, ly, rad, col) => D.push({ x: lx, y: ly, r: rad, c: col, d: Math.hypot(lx, ly) / R + r() * 0.06 });
  const petal = (r0, r1, a, w, col, density) => {
    const area = (r1 - r0) * w * 1.3, cnt = Math.max(8, Math.round(area * density)); let k = 0, tries = 0;
    while (k < cnt && tries++ < cnt * 6) { const u = r(), v = r() * 2 - 1; if (Math.abs(v) > Math.pow(Math.sin(Math.PI * u), 0.75)) continue; const rad = r0 + (r1 - r0) * u, lat = v * w; put(Math.cos(a) * rad - Math.sin(a) * lat, Math.sin(a) * rad + Math.cos(a) * lat, 3.4 + r() * 2.2, col); k++; }
    for (let i = 0; i <= 26; i++) { const u = i / 26, rad = r0 + (r1 - r0) * u, wd = w * Math.pow(Math.sin(Math.PI * u), 0.75); for (const sg of [-1, 1]) put(Math.cos(a) * rad - Math.sin(a) * wd * sg, Math.sin(a) * rad + Math.cos(a) * wd * sg, 3.2, '#FFFFFF'); }
  };
  for (let i = 0; i < 160; i++) { const a = r() * 6.283, q = Math.sqrt(r()) * R * 0.1; put(Math.cos(a) * q, Math.sin(a) * q, 3.5 + r() * 2, c[2]); }
  for (let i = 0; i < 40; i++) { const a = i / 40 * 6.283; put(Math.cos(a) * R * 0.11, Math.sin(a) * R * 0.11, 4, '#FFFFFF'); }
  for (let i = 0; i < n; i++) { const a = i / n * 6.283; petal(R * 0.11, R * 0.36, a, R * 0.1, c[0], 0.0042); petal(R * 0.14, R * 0.3, a, R * 0.045, c[1], 0.006); }
  for (let i = 0; i < n * 3; i++) { const a = i / (n * 3) * 6.283; for (let k = 0; k < 7; k++) { const q = R * 0.4 + (r() - 0.5) * 9, b = a + (r() - 0.5) * 0.04; put(Math.cos(b) * q, Math.sin(b) * q, 4.5, '#FFFFFF'); } }
  for (let i = 0; i < n; i++) { const a = (i + 0.5) / n * 6.283; petal(R * 0.38, R * 0.84, a, R * 0.18, c[1], 0.0026); petal(R * 0.44, R * 0.74, a, R * 0.1, c[2], 0.0034); petal(R * 0.5, R * 0.66, a, R * 0.04, c[3], 0.008); }
  for (let i = 0; i < n; i++) { const a = i / n * 6.283; petal(R * 0.52, R * 0.74, a, R * 0.06, c[4], 0.006); }
  for (let i = 0; i < n * 8; i++) { const a = i / (n * 8) * 6.283; put(Math.cos(a) * R * 0.9, Math.sin(a) * R * 0.9, 5, i % 2 ? c[0] : '#FFFFFF'); put(Math.cos(a + 0.02) * R * 0.97, Math.sin(a + 0.02) * R * 0.97, 3.4, c[2]); }
  D.sort((a, b) => a.d - b.d);
  return s.canvas((g, t) => {
    const u = (t - t0) / dur; if (u <= 0) return;
    for (const p of D) { const k = clamp((u - p.d * 0.9) / 0.08); if (k <= 0) break; g.fillStyle = p.c; g.globalAlpha = 0.95; g.beginPath(); g.ellipse(x + p.x, y + p.y * tilt, p.r * (0.4 + 0.6 * k), p.r * (0.4 + 0.6 * k) * (0.6 + 0.4 * tilt), 0, 0, 7); g.fill(); }
    g.globalAlpha = 1;
  }, { z: o.z ?? 1 });
}

// ── diyas: clay lamps that light up one by one (flames flicker, glow on the floor) ──
// o: {y, n, at, stagger, x0, x1, size, light: false (unlit until at)}
export function diyas(s, o = {}) {
  const n = o.n ?? 5, y = o.y ?? 1500, x0 = o.x0 ?? 150, x1 = o.x1 ?? 930, sz = o.size ?? 1, t0 = s.at(o.at ?? 's'), st = o.stagger ?? 0.35;
  const X = Array.from({ length: n }, (_, i) => (n === 1 ? (x0 + x1) / 2 : x0 + (x1 - x0) * i / (n - 1)));
  for (let i = 0; i < n; i++) s.sfx(t0 + i * st, 'chime', { gain: 0.25 });
  return s.canvas((g, t) => {
    X.forEach((x, i) => {
      const lit = clamp((t - t0 - i * st) / 0.25), sc = sz * (o.sizes ? o.sizes[i] : 1);
      if (lit > 0) { const gl = g.createRadialGradient(x, y - 40 * sc, 0, x, y - 40 * sc, 260 * sc); gl.addColorStop(0, `rgba(255,180,70,${0.42 * lit})`); gl.addColorStop(1, 'rgba(255,140,40,0)'); g.fillStyle = gl; g.fillRect(x - 280 * sc, y - 320 * sc, 560 * sc, 560 * sc); }
      drawDiya(g, x, y, sc);
      if (lit > 0) drawFlame(g, x + 74 * sc, y - 44 * sc, sc * (0.5 + 0.5 * ease('out-back')(lit)), t, i);
    });
  }, { z: o.z ?? 3 });
}
function drawDiya(g, x, y, s) {
  const bowl = g.createLinearGradient(0, y - 40 * s, 0, y + 14 * s); bowl.addColorStop(0, '#D9783F'); bowl.addColorStop(1, '#7E2F14');
  g.fillStyle = bowl; g.beginPath(); g.moveTo(x - 78 * s, y - 34 * s); g.quadraticCurveTo(x - 66 * s, y + 12 * s, x, y + 14 * s); g.quadraticCurveTo(x + 60 * s, y + 12 * s, x + 78 * s, y - 30 * s); g.lineTo(x + 92 * s, y - 42 * s); g.lineTo(x + 70 * s, y - 38 * s); g.closePath(); g.fill();
  g.fillStyle = '#5E1F0C'; g.beginPath(); g.ellipse(x, y - 34 * s, 76 * s, 13 * s, 0, 0, 7); g.fill();
  g.fillStyle = '#C9902E'; g.beginPath(); g.ellipse(x, y - 33 * s, 64 * s, 9 * s, 0, 0, 7); g.fill();
  g.fillStyle = '#FFD27A'; for (let k = -3; k <= 3; k++) { g.beginPath(); g.arc(x + k * 17 * s, y - 6 * s + Math.abs(k) * 2.4 * s, 4 * s, 0, 7); g.fill(); }
}
function drawFlame(g, x, y, s, t, seed) {
  const f = 1 + noise1(t * 7 + seed * 3.1, seed) * 0.12, sway = noise1(t * 3 + seed, seed + 9) * 6 * s, hh = 64 * s * f, w = 18 * s;
  const glow = g.createRadialGradient(x, y - hh * 0.4, 0, x, y - hh * 0.4, 90 * s); glow.addColorStop(0, 'rgba(255,220,140,.55)'); glow.addColorStop(1, 'rgba(255,150,50,0)'); g.fillStyle = glow; g.beginPath(); g.arc(x, y - hh * 0.4, 90 * s, 0, 7); g.fill();
  const fl = g.createLinearGradient(0, y, 0, y - hh); fl.addColorStop(0, '#FFFFFF'); fl.addColorStop(0.25, '#FFF2A8'); fl.addColorStop(0.6, '#FFB52E'); fl.addColorStop(1, 'rgba(255,90,20,.9)');
  g.fillStyle = fl; g.beginPath(); g.moveTo(x + sway, y - hh); g.bezierCurveTo(x + w * 1.1, y - hh * 0.45, x + w, y, x, y + 2 * s); g.bezierCurveTo(x - w, y, x - w * 1.1, y - hh * 0.45, x + sway, y - hh); g.fill();
}

// ── toran: a marigold garland with mango leaves across the top, swaying. o: {y, at, flowers, sag} ──
export function toran(s, o = {}) {
  const y0 = o.y ?? 26, sag = o.sag ?? 70, n = o.flowers ?? 11, t0 = s.at(o.at ?? 's');
  const Q = (u) => { const x = -30 + 1140 * u, y = y0 + sag * 4 * u * (1 - u); return [x, y]; };
  return s.canvas((g, t) => {
    const drop = t < t0 ? -400 : -260 * (1 - ease('out-back')(clamp((t - t0) / 0.7)));
    g.save(); g.translate(0, drop);
    g.strokeStyle = '#7A4A1C'; g.lineWidth = 4; g.beginPath(); for (let i = 0; i <= 40; i++) { const [x, y] = Q(i / 40); i ? g.lineTo(x, y) : g.moveTo(x, y); } g.stroke();
    for (let i = 0; i < n; i++) {
      const u = (i + 0.5) / n, [x, y] = Q(u), sw = Math.sin(t * 1.4 + i * 0.8) * 0.07;
      // a hanging strand of 3 flowers and a leaf pair
      g.save(); g.translate(x, y); g.rotate(sw);
      g.strokeStyle = '#7A4A1C'; g.lineWidth = 3; g.beginPath(); g.moveTo(0, 0); g.lineTo(0, 150); g.stroke();
      [[0, 34, 26], [0, 86, 22], [0, 130, 18]].forEach(([fx, fy, fr], k) => marigold(g, fx, fy, fr, (i + k) % 2 ? '#FFB703' : '#FB8500'));
      leaf(g, -14, 168, 0.5); leaf(g, 14, 168, -0.5);
      g.restore();
      if (i < n - 1) { const [lx, ly] = Q((i + 1) / n); leaf(g, lx, ly + 12, Math.sin(t * 1.6 + i) * 0.12); }
    }
    g.restore();
  }, { z: o.z ?? 8 });
}
function marigold(g, x, y, r, col) {
  const dark = col === '#FFB703' ? '#E89B00' : '#D96C00';
  for (const [k, cnt, rr] of [[1, 14, 1], [0.7, 11, 0.72], [0.42, 8, 0.45]]) { for (let i = 0; i < cnt; i++) { const a = i / cnt * 6.283 + k; g.fillStyle = i % 2 ? col : dark; g.beginPath(); g.ellipse(x + Math.cos(a) * r * rr * 0.55, y + Math.sin(a) * r * rr * 0.55, r * rr * 0.5, r * rr * 0.28, a, 0, 7); g.fill(); } }
  g.fillStyle = '#B85A00'; g.beginPath(); g.arc(x, y, r * 0.18, 0, 7); g.fill();
}
function leaf(g, x, y, rot) { g.save(); g.translate(x, y); g.rotate(rot); const lg = g.createLinearGradient(0, 0, 0, 70); lg.addColorStop(0, '#3FAE4F'); lg.addColorStop(1, '#1E7A31'); g.fillStyle = lg; g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(22, 30, 0, 72); g.quadraticCurveTo(-22, 30, 0, 0); g.fill(); g.strokeStyle = 'rgba(255,255,255,.35)'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(0, 4); g.lineTo(0, 66); g.stroke(); g.restore(); }

// ── fireworks: rockets rise and burst. o: {at, count, every, colors, area: [x0, y0, x1, y1], seed, sound} ──
export function fireworks(s, o = {}) {
  const t0 = s.at(o.at ?? 's'), n = o.count ?? 6, every = o.every ?? 0.45, r = rng(o.seed ?? 21), A = o.area ?? [140, 240, 940, 860];
  const cols = o.colors ?? ['#FFD23F', '#FF5D8F', '#4CC9F0', '#B5179E', '#80ED99', '#FF9F1C'], rise = 0.72;
  const shots = Array.from({ length: n }, (_, i) => { const P = 60 + Math.floor(r() * 40); return { t: t0 + i * every + r() * 0.15, x: A[0] + r() * (A[2] - A[0]), y: A[1] + r() * (A[3] - A[1]), c: cols[i % cols.length], c2: cols[(i + 2) % cols.length], R: 200 + r() * 150,
    P: Array.from({ length: P }, (_, k) => ({ a: k / P * 6.283 + r() * 0.08, v: 0.75 + r() * 0.3, tw: r() * 9 })) }; });
  if (o.sound !== false) shots.forEach((sh) => s.sfx(sh.t, 'firework', { gain: 0.5 }));
  return s.canvas((g, t) => {
    g.save(); g.globalCompositeOperation = 'lighter';
    for (const sh of shots) {
      const u = t - sh.t; if (u < 0) continue;
      if (u < rise) { const e = ease('out-cubic')(u / rise), yy = 1980 + (sh.y - 1980) * e; g.strokeStyle = 'rgba(255,220,160,.8)'; g.lineWidth = 4; g.beginPath(); g.moveTo(sh.x, yy); g.lineTo(sh.x, yy + 70); g.stroke(); g.fillStyle = '#FFF4D0'; g.beginPath(); g.arc(sh.x, yy, 5, 0, 7); g.fill(); continue; }
      const e = u - rise; if (e > 2.2) continue; const fade = clamp(1 - e / 2.0);
      if (e < 0.14) { const fl = g.createRadialGradient(sh.x, sh.y, 0, sh.x, sh.y, 160); fl.addColorStop(0, `rgba(255,255,255,${0.9 * (1 - e / 0.14)})`); fl.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = fl; g.beginPath(); g.arc(sh.x, sh.y, 160, 0, 7); g.fill(); }
      sh.P.forEach((p, k) => {
        const d = sh.R * p.v * (1 - Math.exp(-3.2 * e)), d0 = sh.R * p.v * (1 - Math.exp(-3.2 * Math.max(0, e - 0.06))), gy = 70 * e * e;
        const x = sh.x + Math.cos(p.a) * d, y = sh.y + Math.sin(p.a) * d + gy, xa = sh.x + Math.cos(p.a) * d0, ya = sh.y + Math.sin(p.a) * d0 + 70 * Math.max(0, e - 0.06) ** 2;
        const tw = e > 1 ? 0.5 + 0.5 * Math.sin(t * 30 + p.tw) : 1, col = k % 2 ? sh.c : sh.c2;
        g.strokeStyle = col; g.globalAlpha = fade * tw; g.lineWidth = 3.2; g.beginPath(); g.moveTo(xa, ya); g.lineTo(x, y); g.stroke(); g.fillStyle = '#FFFFFF'; g.beginPath(); g.arc(x, y, 2.6, 0, 7); g.fill();
      });
      g.globalAlpha = 1;
    }
    g.restore();
  }, { z: o.z ?? 2 });
}

// ── gulal: Holi colour powder bursting in soft clouds. o: {bursts: [{at, x, y, color}], spread} ──
export function gulal(s, o = {}) {
  const r = rng(o.seed ?? 33), B = (o.bursts ?? [{ at: o.at ?? 's', x: o.x ?? 540, y: o.y ?? 900, color: o.color ?? COL.magenta }]).map((b) => ({
    t: s.at(b.at ?? 's'), x: b.x ?? 540, y: b.y ?? 900, c: b.color ?? COL.magenta, R: b.r ?? o.spread ?? 380,
    clouds: Array.from({ length: 18 }, () => ({ a: r() * 6.283, d: 0.3 + r() * 0.7, s: 0.5 + r() * 0.8 })), grains: Array.from({ length: 140 }, () => ({ a: r() * 6.283, v: 0.4 + r() * 1.0, s: 2 + r() * 3 })) }));
  B.forEach((b) => s.sfx(b.t, 'whoosh', { gain: 0.5 }));
  const rgb = (hex) => { const n = parseInt(hex.slice(1), 16); return `${n >> 16 & 255},${n >> 8 & 255},${n & 255}`; };
  return s.canvas((g, t) => {
    for (const b of B) {
      const u = t - b.t; if (u < 0) continue; const ex = 1 - Math.exp(-4 * u), fade = clamp(1 - (u - 1.6) / 1.4), c = rgb(b.c);
      for (const cl of b.clouds) { const d = b.R * cl.d * ex, x = b.x + Math.cos(cl.a) * d, y = b.y + Math.sin(cl.a) * d * 0.8 + u * 20, rad = (60 + 140 * ex) * cl.s; const gr = g.createRadialGradient(x, y, 0, x, y, rad); gr.addColorStop(0, `rgba(${c},${0.55 * fade})`); gr.addColorStop(1, `rgba(${c},0)`); g.fillStyle = gr; g.beginPath(); g.arc(x, y, rad, 0, 7); g.fill(); }
      g.fillStyle = `rgba(${c},${0.85 * fade})`; for (const gr2 of b.grains) { const d = b.R * 1.25 * gr2.v * ex; g.beginPath(); g.arc(b.x + Math.cos(gr2.a) * d, b.y + Math.sin(gr2.a) * d + 90 * u * u, gr2.s, 0, 7); g.fill(); }
    }
  }, { z: o.z ?? 2 });
}

// ── falling petals (marigold and rose). o: {from, count, colors, size} ──
export function petals(s, o = {}) {
  const cols = o.colors ?? ['#FF9F1C', '#FFB703', '#E4258E', '#FF5D8F'];
  return particles.rain(s, { from: o.from ?? 's', count: o.count ?? 34, size: o.size ?? 34, spread: o.spread ?? 2.2, z: o.z ?? 7,
    draw: (g, sz, u) => { g.fillStyle = cols[Math.floor((sz * 7.3) % cols.length)]; g.beginPath(); g.ellipse(0, 0, sz * 0.5, sz * 0.28 * Math.abs(Math.cos(u * 3)) + 2, 0, 0, 7); g.fill(); } });
}
export const sparkles = (s, o = {}) => particles.sparkles(s, { count: 30, color: '#FFE3A1', size: 16, ...o });

// ── a crescent moon and star (Eid). o: {x, y, r, at} ──
export function moon(s, o = {}) {
  const x = o.x ?? 760, y = o.y ?? 360, R = o.r ?? 120, t0 = s.at(o.at ?? 's');
  return s.canvas((g, t) => {
    const a = clamp((t - t0) / 0.8); if (a <= 0) return; g.globalAlpha = a;
    const gl = g.createRadialGradient(x, y, R * 0.6, x, y, R * 2.4); gl.addColorStop(0, 'rgba(255,225,150,.45)'); gl.addColorStop(1, 'rgba(255,200,100,0)'); g.fillStyle = gl; g.beginPath(); g.arc(x, y, R * 2.4, 0, 7); g.fill();
    g.fillStyle = '#FFE7A8'; g.beginPath(); g.arc(x, y, R, 0, 7); g.fill(); g.globalCompositeOperation = 'destination-out'; g.beginPath(); g.arc(x + R * 0.42, y - R * 0.16, R * 0.88, 0, 7); g.fill(); g.globalCompositeOperation = 'source-over';
    const sx = x + R * 0.7, sy = y - R * 0.35, sr = R * 0.26; g.fillStyle = '#FFE7A8'; g.beginPath(); for (let i = 0; i < 10; i++) { const aa = -Math.PI / 2 + i * Math.PI / 5, rr = i % 2 ? sr * 0.45 : sr; g.lineTo(sx + Math.cos(aa) * rr, sy + Math.sin(aa) * rr); } g.closePath(); g.fill();
    g.globalAlpha = 1;
  }, { z: o.z ?? 1 });
}

export function install(E) {
  // 'glow-in': text arrives out of a warm glow
  E.registerIn('glow-in', (n, at, o = {}) => { n.from(at, { opacity: 0, blur: o.blur ?? 18, bright: 2.2, scale: o.from ?? 1.08 }, { dur: o.dur ?? 0.9, ease: 'swift' }); if (o.sfx !== false) n.scene.sfx(n.at(at), 'sparkle', { gain: 0.4 }); });
}
