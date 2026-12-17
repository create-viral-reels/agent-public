// Tech Grid kit. import * as tg from '/blz/styles/tech-grid/kit.js'
import { h, md } from '/blz/engine/dom.js';
import { icon } from '/blz/engine/icons.js';
import { particles } from '/blz/engine/particles.js';
import { clamp } from '/blz/engine/core.js';

// the world (put it in a layer:'under' scene): stars, a glowing horizon and a neon grid floor that scrolls toward you
export function floor(s, o = {}) {
  particles.stars(s, { area: [0, 0, 1080, 980], count: o.stars ?? 90, z: 0 });
  const plane = h('div', { class: 'tg-plane' });
  s.add(h('div', { class: 'tg-floor', 'data-deco': '' }, h('i', { class: 'tg-horizon' }), plane), { x: 540, y: 960 });
  s.node(plane).fromTo(0, { '--gy': 0 }, { '--gy': (o.speed ?? 160) * 120 }, { dur: 120, ease: 'linear' });
}
export const label = (t) => h('div', { class: 'tg-label', text: `[ ${t} ]` });
// glassy neon card: icon tile, title, value. returns the element (cancel it with tg.cancel)
export const card = (ic, title, value = '') => h('div', { class: 'tg-card' }, h('i', {}, icon(ic, { size: 44, stroke: 2 })), h('b', { html: md(title) }), h('span', { text: value }));
// red CANCELLED stamp lands on a card and dims it
export function cancel(s, cardEl, at, text = 'CANCELLED') {
  const st = h('div', { class: 'b-stamp is-bad', 'data-rot': -8, text }); cardEl.appendChild(st);
  s.node(st).hide().in(at, 'stamp', { sfx: 'stamp' }); s.node(cardEl).on(s.at(at) + 0.2, 'off'); s.sfx(s.at(at) + 0.05, 'glitch', { gain: 0.4 });
  return st;
}
// a status pill with a green live dot
export const pill = (t) => h('div', { class: 'tg-pill' }, h('i'), h('span', { html: md(t) }));

// orbit diagram: a glowing core with satellites that circle it, linked by light beams with data packets flowing in.
// o: {x, y, r, core: [icon, label], nodes: [[icon, label]], at, speed (rad/s), stagger}. returns {core, nodes}
export function orbit(s, o = {}) {
  const X = o.x ?? 540, Y = o.y ?? 1060, R = o.r ?? 290, items = o.nodes ?? [], n = items.length, t0 = s.at(o.at ?? 0), sp = o.speed ?? 0.18, st = o.stagger ?? 0.12;
  const ang = (i, t) => -Math.PI / 2 + (i / n) * Math.PI * 2 + sp * (t - t0);
  s.canvas((g, t) => {
    if (t < t0) return;
    g.save(); g.lineCap = 'round';
    g.strokeStyle = 'rgba(92,225,255,.18)'; g.lineWidth = 2; g.setLineDash([6, 14]);
    const ringU = clamp((t - t0) / 0.8); g.beginPath(); g.arc(X, Y, R, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * ringU); g.stroke(); g.setLineDash([]);
    for (let i = 0; i < n; i++) {
      const u = clamp((t - t0 - 0.3 - i * st) / 0.45); if (u <= 0) continue; const a = ang(i, t), ex = X + Math.cos(a) * R * u, ey = Y + Math.sin(a) * R * u;
      const gr = g.createLinearGradient(X, Y, ex, ey); gr.addColorStop(0, 'rgba(92,225,255,.85)'); gr.addColorStop(1, 'rgba(92,225,255,.25)');
      g.strokeStyle = gr; g.lineWidth = 4; g.shadowColor = '#5CE1FF'; g.shadowBlur = 16; g.beginPath(); g.moveTo(X, Y); g.lineTo(ex, ey); g.stroke();
      if (u >= 1) { for (let k = 0; k < 2; k++) { const f = 1 - (((t - t0) * 0.7 + i / n + k * 0.5) % 1); const px = X + Math.cos(a) * R * f, py = Y + Math.sin(a) * R * f;
        g.fillStyle = '#E9FDFF'; g.shadowBlur = 20; g.beginPath(); g.arc(px, py, 7, 0, 7); g.fill(); } }
    }
    g.restore();
  }, { z: 1 });
  const core = s.add(h('div', { class: 'tg-core' }, icon((o.core || [])[0] ?? 'cpu', { size: 70, stroke: 1.8 }), h('b', { text: (o.core || [])[1] ?? 'CORE' })), { x: X, y: Y, z: 3 });
  core.in(t0, 'pop', { sfx: 'whoosh' }); core.idle('breathe', { amp: 0.03, period: 2.4 });
  const nodes = items.map(([ic, lab], i) => {
    const nd = s.add(h('div', { class: 'tg-sat' }, h('i', {}, icon(ic, { size: 50, stroke: 2 })), h('b', { text: lab })), { x: X, y: Y + 30, z: 2 });
    nd.__fx.push({ from: -1e9, to: 1e9, f: (t) => { const a = ang(i, Math.max(t, t0)); return { x: Math.cos(a) * R, y: Math.sin(a) * R }; } });
    nd.in(t0 + 0.55 + i * st, 'pop'); s.sfx(t0 + 0.55 + i * st, 'click', { gain: 0.5 });
    return nd;
  });
  return { core, nodes };
}
export function install(E) { }
