// Stadium Live kit. import * as sl from '/blz/styles/stadium-live/kit.js'
// An original cricket broadcast package (no real broadcaster's or league's look): scorebug, cards, stingers, ball tracker,
// wagon wheel, Manhattan, worm, win predictor, ticker. Every topic can be a match: give teams any 2-4 letter code.
import { h, md } from '/blz/engine/dom.js';
import { clamp, ease } from '/blz/engine/core.js';
import { particles } from '/blz/engine/particles.js';

export const COL = { navy: '#0A1230', blue: '#1E5BFF', lime: '#C6FF3D', coral: '#FF4D6D', gold: '#FFC530', field: '#1E7A3C', white: '#F4F7FF', muted: '#8C9AC7' };
// team colours by code (national colours only; any other code falls back to blue): pass {color} for your own teams
export const TEAMS = { IND: '#1E5BFF', AUS: '#E8B400', ENG: '#1B3D8F', PAK: '#14853B', SA: '#0B7A43', NZ: '#20242C', SL: '#1C3F94', BAN: '#0A7A4A', AFG: '#1F5BC6', WI: '#7B1C2E', NEP: '#C8102E', IRE: '#169B62', ZIM: '#D40000', NED: '#F36C21' };
const teamColor = (code, c) => c ?? TEAMS[String(code).toUpperCase()] ?? COL.blue;

// ── backgrounds: 'stadium' (night, floodlights, field) | 'studio' (blue grid) | 'field' (top-down grass) ──
export const bg = (kind = 'stadium') => h('div', { class: 'sl-bg ' + kind });
// floodlight glints and the crowd's bokeh (call after bg)
export function lights(s, o = {}) {
  particles.bokeh(s, { count: o.count ?? 22, colors: ['210,225,255', '255,240,210', '140,170,255'], size: 46, z: 0 });
  return s.canvas((g, t) => {
    for (const [x, y, ph] of [[96, 78, 0], [984, 78, 1.7]]) {
      const tw = 0.82 + 0.18 * Math.sin(t * 2.3 + ph); g.save(); g.globalCompositeOperation = 'lighter';
      const rg = g.createRadialGradient(x, y, 0, x, y, 200); rg.addColorStop(0, `rgba(255,255,255,${0.95 * tw})`); rg.addColorStop(0.15, `rgba(200,220,255,${0.45 * tw})`); rg.addColorStop(1, 'rgba(120,160,255,0)'); g.fillStyle = rg; g.beginPath(); g.arc(x, y, 200, 0, 7); g.fill();
      g.fillStyle = `rgba(230,240,255,${0.7 * tw})`; for (const [w, hh] of [[520, 3], [3, 260]]) g.fillRect(x - w / 2, y - hh / 2, w, hh);
      g.restore();
    }
  }, { z: 0 });
}

// ── scorebug ──
// o: {team, color, score, overs, info, y, live}. Returns {node, set(at, {score, overs, info}), in(at)}
export function scorebug(s, o = {}) {
  const dot = h('i'), el = h('div', { class: 'sl-bug' },
    h('div', { class: 'tm', style: { '--c': teamColor(o.team ?? 'IND', o.color) } }, h('b', { text: o.team ?? 'IND' })),
    h('div', { class: 'sc' }, h('b', { text: o.score ?? '0/0' }), h('small', { text: o.overs ?? '0.0 ov' })),
    h('div', { class: 'info', html: md(o.info ?? '') }),
    o.live === false ? null : h('div', { class: 'sl-live' }, dot, h('span', { text: o.liveText ?? 'LIVE' })));
  const node = s.add(el, { x: 540, y: o.y ?? 290, z: 20 });   // below the app's header (top 210 px)
  const score = s.node(el.querySelector('.sc b')), overs = s.node(el.querySelector('.sc small')), info = s.node(el.querySelector('.info'));
  s.every((t) => { dot.style.opacity = (t % 1) < 0.6 ? '1' : '0.25'; });
  const bump = (n, at) => { n.set(at, { y: -16, opacity: 0.15 }); n.to(at, { y: 0, opacity: 1 }, { dur: 0.28, ease: 'snap' }); };
  const api = {
    node, el,
    set(at, v = {}) { if (v.score != null) { score.set(at, { text: v.score }); bump(score, at); } if (v.overs != null) overs.set(at, { text: v.overs }); if (v.info != null) { info.set(at, { text: v.info }); bump(info, at); } return api; },
    in(at, preset = 'skew-in', opt) { node.in(at, preset, opt); return api; },
    out(at, preset = 'fade', opt) { node.out(at, preset, opt); return api; },
  };
  return api;
}

// ── cards ──
// a player / anything card. o: {name, role, no, color, stats: [[value, label], ...]}
export const player = (o = {}) => h('div', { class: 'sl-card', style: { '--c': o.color ?? COL.blue } },
  h('div', { class: 'no', text: o.no ?? '' }),
  h('div', {}, h('div', { class: 'nm', html: md(o.name ?? '') }), h('div', { class: 'rl', html: md(o.role ?? '') }),
    h('div', { class: 'st' }, ...(o.stats ?? []).map(([v, l]) => h('div', {}, h('b', { text: v }), h('span', { text: l }))))));
export const stat = (value, label, o = {}) => h('div', { class: 'sl-stat', style: o.color ? { '--c': o.color } : {} }, h('b', { text: value }), h('span', { html: md(label) }));
export const tag = (text, o = {}) => h('div', { class: 'sl-tag', style: { ...(o.color ? { '--c': o.color } : {}), ...(o.ink ? { '--i': o.ink } : {}) }, html: md(text) });
export const head = (text) => h('div', { class: 'sl-head', html: md(text) });
export const panel = (title, ...kids) => h('div', { class: 'sl-panel' }, h('div', { class: 'pt', html: md(title) }), ...kids);

// ── stinger: SIX! / FOUR! / WICKET! / OUT! / any word slams across a team-coloured band ──
// o: {color, color2, dur, sound, crowd, flash, y}
export function sting(s, at, text, o = {}) {
  const t = s.at(at), d = o.dur ?? 1.2, y = o.y ?? 960;
  const band = s.add(h('div', { class: 'sl-band', style: { '--c': o.color ?? COL.blue, '--c2': o.color2 ?? COL.lime } }), { x: 540, y, z: 30 });
  band.set(-1, { x: -1700 }); band.to(t, { x: 0 }, { dur: 0.16, ease: 'snap' }); band.to(t + d, { x: 1700 }, { dur: 0.22, ease: 'exit' });
  const word = s.add(h('div', { class: 'sl-sting', 'data-marquee': '', html: md(text) }), { x: 540, y: y - 10, z: 31 });   // a sweep: it crosses the frame on purpose
  word.hide(); word.set(t + 0.05, { opacity: 1 }); word.from(t + 0.05, { scale: 2.4, blur: 14 }, { dur: 0.3, ease: 'snap' }); word.to(t + d, { x: 1500 }, { dur: 0.22, ease: 'exit' });
  particles.burst(s, { at: t + 0.06, x: 540, y, color: '#FFFFFF', count: 28, r0: 260, width: 10, dur: 0.5, z: 29 });
  if (o.flash !== false) { const f = s.add(h('div', { style: { width: '1080px', height: '1920px', background: '#fff' } }), { x: 0, y: 0, anchor: 'tl', z: 40 }); f.hide(); f.set(t, { opacity: 0.7 }); f.to(t, { opacity: 0 }, { dur: 0.25, ease: 'out-quad' }); }
  s.camera.shake(t + 0.05, { amp: 14, dur: 0.35 });
  s.sfx(t, o.sound ?? 'impact', { gain: 0.8 }); if (o.crowd !== false) s.sfx(t + 0.05, 'crowd', { gain: 0.55 });
  return { band, word };
}

// ── ball tracker: the ball down the pitch from behind the bowler, bounce mark, verdict at the stumps ──
// o: {at, dur, length (0.55 short .. 0.95 yorker), line: [release x, bounce x, stumps x] in metres (0 = middle stump), hit (height at the stumps, m),
//     verdict: 'HITTING' | 'MISSING' | 'UMPIRE\'S CALL', color, y}
export function tracker(s, o = {}) {
  const t0 = s.at(o.at ?? 's'), dur = o.dur ?? 1.5, col = o.color ?? COL.lime, f = 1866, cy = 300 + (o.y ?? 0), cx = 540, Hc = 6;
  const P = (X, Y, Z) => [cx + f * X / Z, cy + f * (Hc - Y) / Z];
  const Zr = 9.2, Zb = 8 + 20.12 * (o.length ?? 0.78), Zs = 28.12, [x0, xb, x1] = o.line ?? [0.25, 0.05, -0.02], Y0 = o.release ?? 1.7, Yh = o.hit ?? 0.42, hitting = (o.verdict ?? 'HITTING') !== 'MISSING';
  const path = (u) => { // u 0..1 over the whole delivery: 58% to the bounce
    if (u < 0.58) { const v = u / 0.58; return [x0 + (xb - x0) * v, Y0 * (1 - v) * (1 + 0.25 * v), Zr + (Zb - Zr) * v]; }
    const v = (u - 0.58) / 0.42; return [xb + (x1 - xb) * v, Yh * (2 * v - v * v), Zb + (Zs - Zb) * v];
  };
  const c = s.canvas((g, t) => {
    // the pitch, creases and stumps
    const corners = [P(-1.52, 0, 7.4), P(1.52, 0, 7.4), P(1.52, 0, 29.4), P(-1.52, 0, 29.4)];
    const pg = g.createLinearGradient(0, corners[2][1], 0, corners[0][1]); pg.addColorStop(0, '#B9A06A'); pg.addColorStop(1, '#D8C38C');
    g.fillStyle = pg; g.beginPath(); corners.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath(); g.fill();
    g.strokeStyle = 'rgba(255,255,255,.92)'; g.lineWidth = 3;
    for (const Z of [8, 9.22, 28.12, 26.9]) { const [a, ay] = P(-1.32, 0, Z), [b] = P(1.32, 0, Z); g.beginPath(); g.moveTo(a, ay); g.lineTo(b, ay); g.stroke(); }
    for (const X of [-1.32, 1.32]) { const [a, ay] = P(X, 0, 26.9), [b, by] = P(X, 0, 28.6); g.beginPath(); g.moveTo(a, ay); g.lineTo(b, by); g.stroke(); }
    // the wicket zone (stumps' width), red when the ball is hitting, after impact
    const u = clamp((t - t0) / dur), done = t >= t0 + dur;
    const zx0 = P(-0.115, 0, Zs)[0], zx1 = P(0.115, 0, Zs)[0], zy0 = P(0, 0, Zs)[1], zy1 = P(0, 0.71 * 1.9, Zs)[1];
    if (done) { const a = clamp((t - t0 - dur) / 0.25); g.fillStyle = hitting ? `rgba(255,77,109,${0.38 * a})` : `rgba(198,255,61,${0.22 * a})`; g.fillRect(zx0 - 6, zy1, zx1 - zx0 + 12, zy0 - zy1); }
    for (const X of [-0.11, 0, 0.11]) { const [x, y] = P(X, 0, Zs), [, yt] = P(X, 0.71 * 1.9, Zs); g.fillStyle = '#F4F1E6'; g.fillRect(x - 4, yt, 8, y - yt); }
    g.fillStyle = '#F4F1E6'; g.fillRect(zx0 - 4, zy1 - 6, zx1 - zx0 + 8, 5);
    if (u <= 0) return;
    // the trail
    const pts = []; for (let i = 0; i <= 80; i++) { const q = i / 80 * u; pts.push(P(...path(q))); }
    g.save(); g.lineCap = 'round'; g.lineJoin = 'round'; g.shadowColor = col; g.shadowBlur = 18; g.strokeStyle = col; g.globalAlpha = 0.85;
    for (let i = 1; i < pts.length; i++) { const z = path(i / 80 * u)[2]; g.lineWidth = Math.max(4, 260 / z); g.beginPath(); g.moveTo(...pts[i - 1]); g.lineTo(...pts[i]); g.stroke(); }
    g.restore();
    // the bounce mark
    if (u >= 0.58) { const [bx, by] = P(xb, 0, Zb), a = clamp((t - t0 - dur * 0.58) / 0.3); g.save(); g.strokeStyle = '#fff'; g.lineWidth = 4; g.globalAlpha = 1 - a * 0.4; g.beginPath(); g.ellipse(bx, by, 18 + a * 26, (18 + a * 26) * 0.35, 0, 0, 7); g.stroke(); g.fillStyle = col; g.beginPath(); g.ellipse(bx, by, 14, 5, 0, 0, 7); g.fill(); g.restore(); }
    // the ball
    const [bx, by] = pts[pts.length - 1], z = path(u)[2], r = Math.max(9, 420 / z);
    const bg2 = g.createRadialGradient(bx - r * 0.3, by - r * 0.3, 1, bx, by, r); bg2.addColorStop(0, '#FFFFFF'); bg2.addColorStop(0.5, '#FF6B6B'); bg2.addColorStop(1, '#A3121F');
    g.save(); g.shadowColor = '#FF4D6D'; g.shadowBlur = 20; g.fillStyle = bg2; g.beginPath(); g.arc(bx, by, r, 0, 7); g.fill(); g.restore();
  }, { z: o.z ?? 2 });
  // the verdict
  const v = s.add(tag(o.verdict ?? 'HITTING', { color: hitting ? COL.coral : COL.lime, ink: hitting ? '#fff' : COL.navy }), { x: 540, y: P(0, 0.71 * 1.9, Zs)[1] - 80, z: 6 });
  v.in(t0 + dur + 0.05, 'pop'); s.sfx(t0, 'whoosh', { gain: 0.4 }); s.sfx(t0 + dur * 0.58, 'thump', { gain: 0.5 }); if (hitting) s.sfx(t0 + dur, 'stumps', { gain: 0.8 });
  return { canvas: c, verdict: v };
}

// ── wagon wheel: shots from the batter. shots: [[angle deg (0 = straight down the ground, + = off side), distance 0..1, runs], ...] ──
export function wagon(s, shots, o = {}) {
  const t0 = s.at(o.at ?? 's'), cx = o.x ?? 540, cy = o.y ?? 1000, R = o.r ?? 430, st = o.stagger ?? 0.12;
  return s.canvas((g, t) => {
    g.save(); g.fillStyle = '#1F7A3D'; g.beginPath(); g.ellipse(cx, cy, R, R * 1.1, 0, 0, 7); g.fill();
    g.save(); g.clip(); for (let i = -6; i <= 6; i++) { g.fillStyle = i % 2 ? 'rgba(255,255,255,.04)' : 'rgba(0,0,0,.04)'; g.fillRect(cx - R + (i + 6) * R / 6, cy - R * 1.1, R / 6, R * 2.2); } g.restore();
    g.strokeStyle = 'rgba(255,255,255,.9)'; g.lineWidth = 5; g.beginPath(); g.ellipse(cx, cy, R, R * 1.1, 0, 0, 7); g.stroke();
    g.setLineDash([12, 12]); g.strokeStyle = 'rgba(255,255,255,.45)'; g.lineWidth = 3; g.beginPath(); g.ellipse(cx, cy, R * 0.55, R * 0.6, 0, 0, 7); g.stroke(); g.setLineDash([]);
    g.fillStyle = '#D8C38C'; g.fillRect(cx - 16, cy - 70, 32, 140);
    shots.forEach(([ang, dist, runs], i) => {
      const u = clamp((t - t0 - i * st) / 0.35); if (u <= 0) return; const a = (ang + 180) * Math.PI / 180, L = R * dist * ease('out-cubic')(u);
      const x = cx + Math.sin(a) * L, y = cy + 40 - Math.cos(a) * L * 1.1, c2 = runs >= 6 ? COL.coral : runs === 4 ? COL.lime : '#FFFFFF';
      g.strokeStyle = c2; g.lineWidth = runs >= 4 ? 6 : 3; g.shadowColor = c2; g.shadowBlur = runs >= 4 ? 14 : 0; g.beginPath(); g.moveTo(cx, cy + 40); g.lineTo(x, y); g.stroke(); g.shadowBlur = 0;
      g.fillStyle = c2; g.beginPath(); g.arc(x, y, runs >= 4 ? 10 : 6, 0, 7); g.fill();
    });
    g.restore();
  }, { z: o.z ?? 2 });
}

// ── Manhattan (runs per over, wickets as red dots) and worm (cumulative runs) ──
export function manhattan(s, overs, o = {}) {
  const t0 = s.at(o.at ?? 's'), x0 = o.x ?? 90, y0 = o.y ?? 1350, W = o.w ?? 900, H = o.h ?? 520, max = o.max ?? Math.max(...overs.map(v => (Array.isArray(v) ? v[0] : v))), n = overs.length, bw = W / n;
  return s.canvas((g, t) => {
    g.strokeStyle = 'rgba(140,170,255,.25)'; g.lineWidth = 2; for (let k = 0; k <= 4; k++) { const y = y0 - H * k / 4; g.beginPath(); g.moveTo(x0, y); g.lineTo(x0 + W, y); g.stroke(); }
    overs.forEach((v, i) => {
      const [runs, wk] = Array.isArray(v) ? v : [v, 0], u = clamp((t - t0 - i * (o.stagger ?? 0.04)) / 0.4); if (u <= 0) return;
      const hh = H * runs / max * ease('out-back')(u), x = x0 + i * bw + bw * 0.14, w = bw * 0.72, c2 = (o.highlight ?? []).includes(i + 1) ? COL.lime : (o.color ?? COL.blue);
      const gr = g.createLinearGradient(0, y0 - hh, 0, y0); gr.addColorStop(0, c2); gr.addColorStop(1, 'rgba(30,91,255,.35)'); g.fillStyle = gr; g.fillRect(x, y0 - hh, w, hh);
      for (let k = 0; k < wk; k++) { g.fillStyle = COL.coral; g.beginPath(); g.arc(x + w / 2, y0 - hh - 16 - k * 26, 10, 0, 7); g.fill(); }
    });
  }, { z: o.z ?? 2 });
}
export function worm(s, series, o = {}) {
  const t0 = s.at(o.at ?? 's'), d = o.dur ?? 2, x0 = o.x ?? 90, y0 = o.y ?? 1350, W = o.w ?? 900, H = o.h ?? 520, cols = o.colors ?? [COL.blue, COL.coral];
  const all = series.map(sr => sr.reduce((acc, v) => (acc.push((acc.at(-1) ?? 0) + v), acc), [])), max = o.max ?? Math.max(...all.flat()), n = Math.max(...all.map(a => a.length));
  return s.canvas((g, t) => {
    const u = clamp((t - t0) / d);
    g.strokeStyle = 'rgba(140,170,255,.25)'; g.lineWidth = 2; for (let k = 0; k <= 4; k++) { const y = y0 - H * k / 4; g.beginPath(); g.moveTo(x0, y); g.lineTo(x0 + W, y); g.stroke(); }
    all.forEach((a, si) => {
      const last = u * (a.length - 1); g.save(); g.strokeStyle = cols[si % cols.length]; g.lineWidth = 7; g.lineJoin = 'round'; g.shadowColor = g.strokeStyle; g.shadowBlur = 16; g.beginPath(); g.moveTo(x0, y0);
      for (let i = 0; i <= Math.floor(last); i++) g.lineTo(x0 + W * (i + 1) / n, y0 - H * a[i] / max);
      const fi = Math.floor(last), fr = last - fi; if (fi + 1 < a.length) { const xa = x0 + W * (fi + 1) / n, ya = y0 - H * a[fi] / max, xb2 = x0 + W * (fi + 2) / n, yb = y0 - H * a[fi + 1] / max; g.lineTo(xa + (xb2 - xa) * fr, ya + (yb - ya) * fr); }
      g.stroke(); g.restore();
    });
  }, { z: o.z ?? 2 });
}

// ── win predictor: o: {a: {team, color, pct}, b: {team, color}, title, w, y}. Returns {node, set(at, pct)} ──
export function predictor(s, o = {}) {
  const A = o.a ?? { team: 'IND' }, B = o.b ?? { team: 'AUS' }, ca = teamColor(A.team, A.color), cb = teamColor(B.team, B.color);
  const la = h('span', { text: `${A.team} ${A.pct ?? 50}%` }), lb = h('span', { text: `${100 - (A.pct ?? 50)}% ${B.team}` }), fill = h('i');
  const W = o.w ?? 800;   // 800 px keeps the right label clear of the app's buttons
  const el = h('div', { class: 'sl-pred', style: { '--a': ca, '--b': cb, width: W + 'px' } }, h('div', { class: 'lab' }, la, lb), h('div', { class: 'bar' }, fill), h('div', { class: 'ttl', html: md(o.title ?? 'Win predictor') }));
  const node = s.add(el, { x: 540, y: o.y ?? 1500, z: 10 }), F = s.node(fill), LA = s.node(la), LB = s.node(lb);
  F.set(-1, { w: W * (A.pct ?? 50) / 100 });
  const api = { node, el,
    set(at, pct, f = {}) { const t = s.at(at), from = f.from ?? 50; F.to(t, { w: W * pct / 100 }, { dur: f.dur ?? 0.9, ease: 'snap' });
      s.every((tt) => { const u = ease('snap')(clamp((tt - t) / (f.dur ?? 0.9))); if (tt < t) return; const p = Math.round(from + (pct - from) * u); la.textContent = `${A.team} ${p}%`; lb.textContent = `${100 - p}% ${B.team}`; }); return api; },
    in(at, preset = 'skew-in', opt) { node.in(at, preset, opt); return api; } };
  return api;
}
// ── versus intro: two team halves slam in ──
export function versus(s, at, a = 'IND', b = 'AUS', o = {}) {
  const t = s.at(at), el = h('div', { class: 'sl-vs', style: { '--a': teamColor(a, o.colorA), '--b': teamColor(b, o.colorB) } });
  const ha = h('div', { class: 'half a' }, h('div', { class: 'code', html: md(o.nameA ?? a) })), hb = h('div', { class: 'half b' }, h('div', { class: 'code', html: md(o.nameB ?? b) })); el.append(ha, hb);
  const node = s.add(el, { x: 0, y: 0, anchor: 'tl', z: 3 }), A = s.node(ha), B = s.node(hb);
  A.from(t, { x: -900 }, { dur: 0.45, ease: 'snap' }); B.from(t, { x: 900 }, { dur: 0.45, ease: 'snap' });
  const vs = s.add(h('div', { class: 'sl-vsx', text: o.vs ?? 'VS' }), { x: 540, y: 960, z: 4 }); vs.in(t + 0.35, 'zoom', { from: 2.2 });
  s.sfx(t, 'swoosh', { gain: 0.7 }); s.sfx(t + 0.35, 'impact', { gain: 0.7 });
  return { node, vs };
}
// ── ticker along the bottom. o: {y, label, speed} ──
export function ticker(s, text, o = {}) {
  const run = h('div', { class: 'run', html: md(text) }), el = h('div', { class: 'sl-ticker', 'data-marquee': '' }, h('div', { class: 'tag', text: o.label ?? 'LIVE' }), run);
  const node = s.add(el, { x: 540, y: o.y ?? 1490, z: 20 }), t0 = s.at(o.at ?? 's');   // above the app's caption area (bottom 380 px)
  s.every((t) => { run.style.transform = `translateX(${(-(Math.max(0, t - t0)) * (o.speed ?? 160)).toFixed(1)}px)`; });
  return node;
}

export function install(E) {
  // 'skew-in': a broadcast panel slides in from the left, leaning
  E.registerIn('skew-in', (n, at, o = {}) => { n.from(at, { x: o.dist ?? -1300, skx: 18, opacity: 0 }, { dur: o.dur ?? 0.45, ease: 'snap' }); if (o.sfx !== false) n.scene.sfx(n.at(at), 'swoosh', { gain: 0.5 }); });
  // 'stinger': a slanted wipe between scenes
  E.registerTransition('stinger', (p, A, B) => { const x = -420 + p * 1920; B.style.clipPath = p >= 0.999 ? '' : `polygon(-10px 0, ${x + 380}px 0, ${x}px 1920px, -10px 1920px)`; A.style.filter = `brightness(${1 - 0.45 * p})`; }, 0.5);
}
