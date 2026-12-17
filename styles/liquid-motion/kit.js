// Liquid Motion kit: the 60 fps "made in code" showreel. import * as lq from '/blz/styles/liquid-motion/kit.js'
// A reel = 6-10 short chapters, each one technique, all inside lq.hud(). Times are seconds or word cues.
import { h, md, svg } from '/blz/engine/dom.js';
import { ui } from '/blz/engine/ui.js';
import { clamp, ease, rng, noise1, hash } from '/blz/engine/core.js';
import { liquidLayer, blobPath } from '/blz/engine/liquid.js';

export const NAVY = '#0F1426', ORANGE = '#FF5B1F', BLUE = '#2E4BFF', PAPER = '#EEF0F3', INK = '#0B0B0E', CREAM = '#FFE9DC';
const GROUNDS = { navy: 'lq-navy', orange: 'lq-orange', blue: 'lq-blue', paper: 'lq-paper', dark: 'lq-dark', black: 'lq-black' };
const HUD_INK = { navy: 'rgba(255,255,255,.5)', dark: 'rgba(255,255,255,.45)', black: 'rgba(255,255,255,.45)', blue: 'rgba(255,255,255,.62)', orange: 'rgba(25,10,4,.5)', paper: 'rgba(11,11,14,.45)', sim: 'rgba(255,255,255,.55)' };

// the scene's ground colour: 'navy' | 'orange' | 'blue' | 'paper' | 'dark' | 'black'
export const ground = (s, name) => s.backdrop(GROUNDS[name] ?? name);

// ── the viewfinder HUD (put it in a layer:'over' scene) ──
// chapters: [[at, ground, topLabel, chapterLabel], ...]  e.g. [0, 'navy', 'CLAUDE / REEL 01', '01 / INTRO']
// one entry per cut; consecutive entries with the same chapterLabel are one chapter (the SC number holds, the HUD ink
// follows the ground). Shows corner brackets, the top label, "SC 03 / 10", the chapter label, a live timecode (hh:mm:ss:ff)
export function hud(s, chapters, o = {}) {
  const t1 = h('span', { class: 't1' }), t2 = h('span', { class: 't2' }), b1 = h('span', { class: 'b1' }), b2 = h('span', { class: 'b2' });
  const el = h('div', { class: 'lq-hud', 'data-deco': '' }, h('i', { class: 'tl' }), h('i', { class: 'tr' }), h('i', { class: 'bl' }), h('i', { class: 'br' }), t1, t2, b1, b2);
  s.add(el, { x: 540, y: 960, z: 60 });
  const fps = o.fps ?? s.engine.cfg.fps ?? 60, pad = (v) => String(v).padStart(2, '0');
  let n = 0, prev = null; const keys = chapters.map(([at, g, top, ch]) => { if (ch !== prev) { n++; prev = ch; } return { t: s.at(at), g, top, ch, n }; });
  const total = o.total ?? n; keys.forEach(k => { k.sc = `SC ${pad(k.n)} / ${pad(total)}`; });
  let last = null;
  s.every((t) => {
    let k = keys[0]; for (const c of keys) if (c.t <= t + 1e-6) k = c;
    if (k !== last) { t1.textContent = k.top; t2.textContent = k.sc; b1.textContent = k.ch; el.style.setProperty('--hud', HUD_INK[k.g] ?? HUD_INK.navy); last = k; }
    const f = Math.floor(t * fps + 1e-6); b2.textContent = `00:00:${pad(Math.floor(f / fps))}:${pad(f % fps)}`;
  });
  return el;
}

// ── light ──
// a glowing point of light that blooms in and breathes
export function spark(s, x, y, at, o = {}) {
  const n = s.add(h('div', { class: 'lq-spark', 'data-deco': '' }), { x, y }), t0 = s.at(at);
  n.hide().set(t0, { opacity: 1 }).fromTo(t0, { scale: 0.04 }, { scale: o.scale ?? 1 }, { dur: o.dur ?? 1.1, ease: 'out-cubic' });
  n.__fx.push({ from: t0, to: 1e9, f: (t) => ({ scale: 0.05 * Math.sin((t - t0) * 8) }) });
  if (o.sfx) s.sfx(t0, o.sfx === true ? 'cc0/swell' : o.sfx, { gain: 0.6 });   // silent by default: the streak's riser covers an intro
  return n;
}
// a horizontal light streak that stretches across the frame (use it right before a cut).
// Its riser ENDS when the streak ends, so it builds into the hit on the next chapter.
export function streak(s, at, o = {}) {
  const t0 = s.at(at), d = o.dur ?? 0.38, n = s.add(h('div', { class: 'lq-streak', 'data-deco': '' }), { x: 540, y: o.y ?? 960, z: 20 });
  n.hide().set(t0, { opacity: 1 }).fromTo(t0, { sx: 0.02, sy: 0.35 }, { sx: 1, sy: 1 }, { dur: d, ease: 'out-cubic' }).to(t0 + d, { sy: 4, opacity: 0 }, { dur: 0.18, ease: 'in-quad' });
  if (o.sfx !== false) s.sfx(t0 + d + (o.lead ?? 0), o.sfx && o.sfx !== true ? o.sfx : 'cc0/riser', { gain: o.gain ?? 0.8, end: true });
  return n;
}
// a short white flash over the frame (max one per 2 s; keep it soft for photosensitive viewers)
export function flash(s, at, o = {}) { const n = s.add(h('div', { class: 'lq-flash', 'data-deco': '' }), { x: 540, y: 960, z: 40 }); n.hide().fromTo(at, { opacity: o.max ?? 0.8 }, { opacity: 0 }, { dur: o.dur ?? 0.26, ease: 'out-quad' }); return n; }
// a beat accent: an impact sound + a tiny camera kick
// {big: true} layers a sub drop under it (first hit, the end card)
export function hit(s, at, o = {}) { s.sfx(at, o.sound ?? 'cc0/hit', { gain: o.gain ?? 0.75 }); if (o.big) s.sfx(at, 'cc0/sub', { gain: o.subGain ?? 0.4 }); if (o.kick !== false) s.camera.kick(at, { zoom: o.zoom ?? 1.025 }); }
// a reverse-crash swell that ENDS exactly at `at` (lands a reveal, an end card)
export const swell = (s, at, o = {}) => s.sfx(at, 'cc0/swell', { gain: o.gain ?? 0.6, end: true });

// ── type ──
// heavy wide wordmark ("CLAUDE."); letters are separate so lq.wave() can ripple their weight.
// o.fit (px, default 800): the word shrinks to never run wider than this, whichever font is installed; 800 keeps a
// centred word clear of the right-hand buttons (like/comment/share) even during a camera kick
export function word(text, o = {}) {
  const chars = [...text].map(c => h('span', { class: 'ch', text: c }));
  const el = h('div', { class: 'lq-word' + (o.rgb ? ' lq-rgb' : ''), 'data-fit': o.fit ?? 800, style: { fontSize: (o.size ?? 200) + 'px', '--c': o.color ?? INK } }, h('span', { class: 'wd' }, chars));
  el.__chars = chars; return el;
}
// per-letter weight ripple: a light band travels across the word (heavy -> light -> heavy)
export function wave(s, el, at, o = {}) {
  const root = el.el || el, chars = root.__chars || [...root.querySelectorAll('.ch')], t0 = s.at(at), dur = o.dur ?? 1.3, lo = o.min ?? 300, hi = o.max ?? 900, n = chars.length;
  s.every((t) => { const u = (t - t0) / dur; chars.forEach((c, i) => { let w = hi; if (u > 0 && u < 1) { const k = clamp(1 - Math.abs(u * (n + 2) - 1 - i) / 1.4); w = hi - (hi - lo) * Math.sin(k * Math.PI / 2); } c.style.fontWeight = String(Math.round(w)); }); });
}
// RGB split jitter on a word made with {rgb: true}
export function rgb(s, node, at, o = {}) { const t0 = s.at(at), d = o.dur ?? 0.5, amp = o.amp ?? 9; (node.el || node).classList.add('lq-rgb'); s.every((t) => { const u = (t - t0) / d; const v = u < 0 || u > 1 ? 0 : amp * (1 - u) * (0.6 + 0.4 * Math.sin(t * 90)); (node.el || node).style.setProperty('--rgb', v.toFixed(2)); }); s.sfx(t0, 'cc0/glitch', { gain: 0.6 }); }
// italic serif line ("made this reel", "just code.")
export const serif = (text, o = {}) => h('div', { class: 'lq-serif', html: md(text), style: { fontSize: (o.size ?? 92) + 'px', '--c': o.color ?? CREAM } });
// mono caps label / caption
export const mono = (text, o = {}) => h('div', { class: 'lq-mono', text, style: { '--c': o.color ?? 'rgba(11,11,14,.55)', fontSize: o.size ? o.size + 'px' : undefined } });
// decode-style text reveal: random characters settle into the text, left to right
export function scramble(s, el, at, o = {}) {
  const target = (el.el || el).textContent, t0 = s.at(at), d = o.dur ?? 0.7, CH = '01#/\\_<>=+*ABCDEFGHKLMNPRSTVXYZ'; const host = el.el || el;
  s.every((t) => { const u = clamp((t - t0) / d), f = Math.floor(t * 30); host.textContent = u >= 1 ? target : [...target].map((c, i) => (c === ' ' || i / target.length < u) ? c : CH[Math.floor(hash(i * 13.7 + f) * CH.length) % CH.length]).join(''); });
}
// a hand-drawn underline that writes itself (frame coords of its centre)
export function underline(s, x, y, w, at, o = {}) {
  const el = svg(`0 0 ${w} 44`, `<path d="M6 30 C ${w * 0.28} 14, ${w * 0.55} 38, ${w - 8} 16" pathLength="1"/>`, { class: 'lq-ul', width: w, height: 44 }); el.style.setProperty('--c', o.color ?? CREAM);
  const n = s.add(el, { x, y }); n.fromTo(at, { draw: 0 }, { draw: 1 }, { dur: o.dur ?? 0.45, ease: 'in-out-sine' }); s.sfx(at, 'marker', { gain: 0.5 }); return n;
}
// rows of outlined repeated words scrolling in alternate directions (kinetic-type texture behind a big word)
export function rows(s, text, o = {}) {
  const n = o.rows ?? 15, t0 = s.at(o.at ?? 's'), sp = o.speed ?? 240, els = [];
  for (let i = 0; i < n; i++) els.push(h('div', { text: (text + ' ').repeat(o.repeat ?? 7) }));
  const node = s.add(h('div', { class: 'lq-rows', 'data-deco': '', style: { '--c': o.color ?? 'rgba(255,255,255,.1)' } }, els), { x: 540, y: 960 });
  els.forEach((r, i) => { const dir = i % 2 ? 1 : -1, off = ((i * 137) % 400) - 200; s.node(r).__fx.push({ from: -1e9, to: 1e9, f: (t) => ({ x: off + dir * sp * (t - t0) }) }); });
  return node;
}
// camera viewfinder around the hero word: brackets, REC dot, spec line
export const viewfinder = (o = {}) => h('div', { class: 'lq-vf', 'data-deco': '', style: { width: (o.w ?? 880) + 'px', height: (o.h ?? 470) + 'px' } }, h('i', { class: 'a' }), h('i', { class: 'b' }), h('i', { class: 'c' }), h('i', { class: 'd' }), h('div', { class: 'rec', text: o.rec ?? 'REC' }), h('div', { class: 'spec', text: o.spec ?? '60 FPS · 1080×1920' }));

// ── data ──
// label + huge number + coloured sub line. returns {el, num}
export function stat(label, value = '0', sub = '') { const num = h('div', { class: 'lq-num', text: value }); return { el: h('div', { class: 'lq-stat' }, mono(label), num, sub && h('div', { class: 'lq-sub', html: md(sub) })), num }; }
// roll a number up with motion blur while it moves
// ticks follow the count: fast at the start, slowing as the number settles ({ticks: 0} for silence)
export function roll(s, numEl, at, to, o = {}) {
  const n = s.node(numEl), d = o.dur ?? 1.4, t0 = s.at(at), k = o.ticks ?? 12;
  n.count(at, to, { from: o.from ?? 0, dur: d, ease: o.ease ?? 'out-cubic', format: o.format, locale: o.locale ?? 'en-US' }); n.fromTo(at, { blur: o.blur ?? 9 }, { blur: 0 }, { dur: d, ease: 'in-cubic' });
  for (let i = 0; i < k; i++) { const f = i / k, u = 1 - Math.cbrt(1 - f); s.sfx(t0 + u * d, 'cc0/tick', { gain: 0.5 - 0.25 * f, pan: i % 2 ? 0.15 : -0.15 }); }
}
// ring gauge with a number inside. returns {el, ring, num}
export function gauge(unit = 'fps', o = {}) {
  const S = o.size ?? 250, sw = o.width ?? 24, r = (S - sw) / 2;
  const ring = svg(`0 0 ${S} ${S}`, `<circle class="tr" cx="${S / 2}" cy="${S / 2}" r="${r}" stroke-width="${sw}"/><circle class="ar" cx="${S / 2}" cy="${S / 2}" r="${r}" stroke-width="${sw}" pathLength="1" transform="rotate(-90 ${S / 2} ${S / 2})"/>`, { width: S, height: S });
  const num = h('span', { text: '0' });
  return { el: h('div', { class: 'lq-gauge', style: { width: S + 'px', height: S + 'px' } }, ring, h('b', {}, num, h('small', { text: unit }))), ring, num };
}
export function fillGauge(s, G, at, value, max, o = {}) { const d = o.dur ?? 1.2; s.node(G.ring).fromTo(at, { '--p': 0 }, { '--p': value / max }, { dur: d, ease: 'out-cubic' }); s.node(G.num).count(at, value, { dur: d, ease: 'out-cubic' }); }
// legend rows [[colour, text]]
export const legend = (items) => h('div', { class: 'lq-legend' }, items.map(([c, t]) => h('div', {}, h('i', { style: { background: c } }), h('span', { text: t }))));
// bar chart (black bars, last one orange) with a blue line over the tops. returns {el, bars, line}
export function chart(values, o = {}) {
  const W = o.w ?? 600, H = o.h ?? 320, n = values.length, gap = o.gap ?? 14, bw = (W - gap * (n - 1)) / n, max = Math.max(...values);
  const bars = values.map((v, i) => h('i', { class: 'bar' + (i === n - 1 ? ' hi' : ''), style: { left: (i * (bw + gap)) + 'px', width: bw + 'px', height: Math.round(v / max * H) + 'px' } }));
  const pts = values.map((v, i) => [i * (bw + gap) + bw / 2, H - v / max * H - 34 - (i % 2 ? 0 : 14)]);
  const line = svg(`0 0 ${W} ${H}`, `<polyline points="${pts.map(p => p.map(Math.round).join(',')).join(' ')}" pathLength="1"/>` + pts.map(([x, y]) => `<circle cx="${Math.round(x)}" cy="${Math.round(y)}" r="7"/>`).join(''), { width: W, height: H });
  return { el: h('div', { class: 'lq-chart', style: { width: W + 'px', height: H + 'px' } }, bars, line), bars, line };
}
export function growChart(s, C, at, o = {}) { const t = s.at(at), g = o.gap ?? 0.05; C.bars.forEach((b, i) => s.node(b).fromTo(t + i * g, { sy: 0 }, { sy: 1 }, { dur: 0.5, ease: 'out-back' })); s.node(C.line).hide().set(t + 0.25, { opacity: 1 }).fromTo(t + 0.25, { draw: 0 }, { draw: 1 }, { dur: o.dur ?? 0.9, ease: 'in-out-sine' }); }
// small pill ("render ✓ done", "● reel.mp4 · ready")
export const pill = (text, o = {}) => h('div', { class: 'lq-pill' + (o.light ? ' light' : '') }, o.dot && h('i', { class: 'dot' }), h('span', { text }));

// ── particles: a flow field of light streaks that can collapse into concentric dotted rings ──
// o: {at, ringsAt, ringDur, count, seed, rings: [radii], x, y}
export function flow(s, o = {}) {
  const N = o.count ?? 1400, r = rng(o.seed ?? 3), t0 = s.at(o.at ?? 's'), ringAt = o.ringsAt != null ? s.at(o.ringsAt) : null, rings = o.rings ?? [90, 165, 240, 315, 390], CX = o.x ?? 540, CY = o.y ?? 960, TL = o.trail ?? 10;
  const P = Array.from({ length: N }, (_, i) => ({ x: r() * 1300 - 110, y: r() * 2140 - 110, life: 0.7 + r() * 1.2, off: r() * 3, ring: rings[i % rings.length] + (r() - 0.5) * 12, ang: r() * Math.PI * 2, red: r() < 0.07 }));
  const field = (x, y, t) => (noise1(x * 0.0024 + t * 0.12, 1) + noise1(y * 0.0021 - t * 0.09, 2)) * Math.PI * 1.7;
  return s.canvas((g, t) => {
    const lt = t - t0; if (lt < 0) return;
    const m = ringAt == null ? 0 : ease('in-out-cubic')(clamp((t - ringAt) / (o.ringDur ?? 0.8))), fadeIn = clamp(lt / 0.12);
    g.lineCap = 'round'; g.lineWidth = 2.4;
    for (const p of P) {
      const age = (lt + 0.6 + p.off) % p.life, steps = Math.min(40, 2 + Math.floor(age * 30)); let x = p.x, y = p.y; const tr = [];
      for (let k = 0; k < steps; k++) { const a = field(x, y, t); x += Math.cos(a) * 8.5; y += Math.sin(a) * 8.5; if (k >= steps - TL) tr.push([x, y]); }
      const dir = (p.ring / 75) % 2 > 1 ? 1 : -1, base = p.ang + dir * t * 0.55;
      const alpha = (0.25 + 0.75 * Math.sin(Math.PI * age / p.life)) * fadeIn * (1 - m * 0.15);
      g.strokeStyle = p.red ? `rgba(255,96,64,${(0.9 * alpha).toFixed(3)})` : `rgba(236,241,255,${(0.82 * alpha).toFixed(3)})`;
      // as the field settles into rings the trails shorten to sparkly dots (dotted rings, not solid lines)
      const keep = Math.max(2, Math.round(tr.length * (1 - 0.8 * m))), seg = tr.slice(tr.length - keep);
      g.beginPath();
      seg.forEach(([fx, fy], j) => { const a = base - (seg.length - 1 - j) * 0.018, rx = CX + Math.cos(a) * p.ring, ry = CY + Math.sin(a) * p.ring; const X = fx + (rx - fx) * m, Y = fy + (ry - fy) * m; j ? g.lineTo(X, Y) : g.moveTo(X, Y); });
      g.stroke();
    }
  }, { z: o.z ?? 1 });
}

// ── product UI: a render card that runs (toggle, press, progress, done) ──
export function card(o = {}) {
  const toggle = h('div', { class: 'row' }, h('span', { text: o.toggle ?? 'Motion blur' }), h('i', { class: 'lq-toggle' }));
  const rowsEl = (o.rows ?? [['Frame rate', '60 fps'], ['Size', '1080 × 1920']]).map(([a, b]) => h('div', { class: 'row' }, h('span', { text: a }), h('b', { text: b })));
  const label = h('span', { text: o.button ?? 'Render ↗' }), fill = h('i', { class: 'fill' }), btn = h('div', { class: 'lq-btn' }, fill, label);
  const el = h('div', { class: 'lq-card' }, h('div', { class: 'top' }, h('span', { text: o.file ?? 'render.mjs' }), h('span', { text: '● ● ●' })), h('h4', { text: o.title ?? 'Render this reel' }), toggle, ...rowsEl, btn);
  return { el, toggle, btn, label, fill, idle: o.button ?? 'Render ↗', doneText: o.done ?? 'Done ✓', progressText: o.progress ?? 'Rendering…' };
}
// times: {toggle, press, done}; o.frames shows "Done ✓ 960 frames"
export function run(s, C, o = {}) {
  const tt = s.at(o.toggle), tp = s.at(o.press), td = s.at(o.done), doneText = o.frames ? `${C.doneText} ${o.frames} frames` : C.doneText;
  s.node(C.toggle).on(tt, 'on'); s.sfx(tt, 'cc0/click');
  s.node(C.btn).set(tp, { scale: 0.96 }).to(tp + 0.06, { scale: 1 }, { dur: 0.2, ease: 'out-back' }); s.sfx(tp, 'cc0/click');
  s.node(C.fill).fromTo(tp + 0.08, { '--p': 0 }, { '--p': 1 }, { dur: Math.max(0.2, td - tp - 0.1), ease: 'in-out-sine' });
  s.node(C.btn).on(td, 'done'); s.sfx(td, 'cc0/success', { gain: 0.8 });
  s.every((t) => { C.label.textContent = t < tp ? C.idle : t < td ? `${C.progressText} ${Math.round(clamp((t - tp - 0.08) / Math.max(0.2, td - tp - 0.1)) * 100)}%` : doneText; });
}
// the arrow cursor gliding to frame points and clicking: path [[at, x, y], ...]
export function cursor(s, path, o = {}) {
  const [[a0, x0, y0]] = path, n = s.add(ui.cursor({ kind: 'arrow' }), { x: x0, y: y0, z: 30 }); n.hide().set(a0, { opacity: 1 });
  path.slice(1).forEach(([at, x, y, click]) => { n.to(s.at(at) - (o.travel ?? 0.35), { x: x - x0, y: y - y0 }, { dur: o.travel ?? 0.35, ease: 'in-out-cubic' }); if (click) n.set(at, { scale: 0.85 }).to(s.at(at) + 0.04, { scale: 1 }, { dur: 0.15 }); });
  return n;
}

// the black rounded square with a pink glow (a card collapses into it; lq.fluid melts it)
export const square = () => h('div', { class: 'lq-square', 'data-deco': '' });
// a card condenses into the glowing square at (x, y): the card shrinks away while the square settles from its size
export function collapse(s, cardNode, at, o = {}) {
  const t = s.at(at); cardNode.to(t, { scale: 0.7, opacity: 0 }, { dur: 0.12, ease: 'in-quad' });
  for (const x of o.hide ?? []) x.to(t, { opacity: 0 }, { dur: 0.1 });   // e.g. the cursor
  const n = s.add(square(), { x: o.x ?? 540, y: o.y ?? 990, z: 5 }); n.hide().fromTo(t, { opacity: 0, scale: 1.5, radius: 30 }, { opacity: 1, scale: 1, radius: 70 }, { dur: 0.24, ease: 'out-cubic' });
  s.sfx(t, 'cc0/swipe', { gain: 0.5 }); return n;
}

// ── fluid: a rounded square melts into metaballs inside a wobbling outline, then they merge into one drop ──
// o: {at, x, y, r, count, mergeAt, seed, finalScale}
export function fluid(s, o = {}) {
  // o.pace < 1 compresses the whole move for short chapters (0.6 fits ~1 s); o.mergeDur sets how long the merge takes
  const k = o.pace ?? 1, t0 = s.at(o.at ?? 's'), X = o.x ?? 540, Y = o.y ?? 1000, R = o.r ?? 300, mergeAt = o.mergeAt != null ? s.at(o.mergeAt) : t0 + 1.3 * k, md = o.mergeDur ?? 0.9 * k, n = o.count ?? 7;
  const sq = s.add(square(), { x: X, y: Y, z: 2 });
  sq.fromTo(t0, { scale: 1, radius: 70 }, { scale: 0.34, radius: 215 }, { dur: 0.42 * k, ease: 'in-out-cubic' }).to(t0 + 0.42 * k, { opacity: 0 }, { dur: 0.1 });
  const out = svg('0 0 1080 1920', '<path class="lq-outline"/>', { width: 1080, height: 1920 }), op = out.querySelector('path');
  const on = s.add(out, { x: 540, y: 960, z: 1 }); on.hide().fromTo(t0 + 0.3 * k, { opacity: 0, scale: 0.6 }, { opacity: 1, scale: 1 }, { dur: 0.5 * k, ease: 'out-cubic' }).to(mergeAt + md / 3, { opacity: 0 }, { dur: md * 0.55 });
  s.every((t) => { const w = clamp((t - t0 - 0.55 * k) / (0.8 * k)) * 0.3; op.setAttribute('d', blobPath(X, Y, R, t * 1.5, { points: 9, wobble: w, speed: 0.9, seed: 5 })); });
  const L = liquidLayer(s, { goo: o.goo ?? 22, z: 3 }), r = rng(o.seed ?? 9), ez = ease('in-out-cubic');
  for (let i = 0; i < n; i++) {
    const b = { a: r() * Math.PI * 2, d: 70 + r() * (R - 120), sp: (r() - 0.5) * 2.4, rad: 24 + r() * 22, ph: r() * 6 };
    L.ball(X, Y, b.rad, { fill: INK, motion: (t) => {
      const born = clamp((t - t0 - 0.32 * k) / (0.5 * k)), e = 1 - (1 - born) ** 3, m = ez(clamp((t - mergeAt) / md));
      const a = b.a + b.sp * (t - t0), d = (b.d * e + Math.sin(t * 2.3 + b.ph) * 16) * (1 - m);
      return { x: X + Math.cos(a) * d, y: Y + Math.sin(a) * d, s: (0.15 + 0.85 * e) * (1 + m * (o.finalScale ?? 1.5)) };
    } });
  }
  s.sfx(t0 + 0.35 * k, 'cc0/blob', { gain: 0.8 }); s.sfx(mergeAt + md * 0.45, 'cc0/blob', { gain: 0.7 });
  return { square: sq, outline: on, layer: L };
}

// ── end card ──
export const endcard = (o = {}) => h('div', { class: 'lq-end' }, h('div', { class: 'name' }, h('i'), h('span', { text: o.name ?? 'Claude' })), h('div', { class: 'serif', html: md(o.line ?? 'made this reel.') }), h('i', { class: 'rule' }), h('div', { class: 'tag', text: o.tag ?? 'EVERY FRAME · WRITTEN IN CODE' }));
export const foot = (t) => h('div', { class: 'lq-foot', text: t });

// ── 3D simulation: a glossy sphere bouncing over a field of cubes that rise around it (three.js) ──
// o: {at, bg, bloom, nx, nz}
export async function sim(s, o = {}) {
  const { world3d, THREE, RoundedBoxGeometry } = await import('/blz/engine/three-kit.js');
  const bg = o.bg ?? '#140F33';
  const W = world3d(s, { cam: o.cam ?? [0, 6.4, 11.5], target: o.target ?? [0, 2.0, -2.4], fov: o.fov ?? 46, bloom: { strength: o.bloom ?? 0.45, radius: 0.5, threshold: 0.8 }, bg, fog: [bg, 12, 30], envIntensity: 0.55, exposure: 0.95 });
  W.add(new THREE.HemisphereLight(0xb7c0ff, 0x150c2e, 1.2)); const key = new THREE.DirectionalLight(0xffffff, 1.6); key.position.set(-4, 9, 7); W.add(key);
  const nx = o.nx ?? 15, nz = o.nz ?? 24, gx = (nx - 1) / 2;
  const grid = new THREE.InstancedMesh(new RoundedBoxGeometry(0.9, 1, 0.9, 2, 0.08), new THREE.MeshStandardMaterial({ roughness: 0.32, metalness: 0.15 }), nx * nz); grid.frustumCulled = false; W.add(grid);
  const c1 = new THREE.Color('#3826D8'), c2 = new THREE.Color('#5B2FFF'), hot = new THREE.Color('#FF3D7F'), col = new THREE.Color(), m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), p3 = new THREE.Vector3(), sc = new THREE.Vector3();
  const sph = new THREE.Mesh(new THREE.SphereGeometry(1.15, 64, 48), new THREE.MeshPhysicalMaterial({ color: 0x7a9cf0, metalness: 0.35, roughness: 0.08, clearcoat: 1, clearcoatRoughness: 0.05 })); W.add(sph);
  const ring = new THREE.Group(); W.add(ring);
  ring.add(new THREE.Mesh(new THREE.TorusGeometry(1.85, 0.014, 8, 160), new THREE.MeshBasicMaterial({ color: 0xffb37a })));
  const comet = new THREE.Mesh(new THREE.TorusGeometry(1.85, 0.03, 8, 64, 0.9), new THREE.MeshBasicMaterial({ color: 0xfff1e0 })); ring.add(comet);
  const t0 = s.at(o.at ?? 's');
  W.every((t) => {
    // the sphere bounces on a pedestal: the cubes under it rise to its underside (never through it)
    const R = 1.15, u = t - t0, sx = -0.5 + Math.sin(u * 0.9) * 1.4, sz = -2.6 + Math.cos(u * 0.7) * 1.1, bounce = Math.abs(Math.sin(u * 2.6)), sy = 2.3 + bounce * 0.9, bottom = sy - R;
    sph.position.set(sx, sy, sz); ring.position.copy(sph.position); ring.rotation.set(1.1 + Math.sin(u) * 0.25, u * 0.5, 0.45); comet.rotation.z = u * 5.5;
    let k = 0;
    for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) {
      const x = i - gx, z = 4 - j, d2 = (x - sx) ** 2 + (z - sz) ** 2, w = Math.exp(-d2 / 3.2);
      let top = w * (bottom - 0.04) + (1 - w) * 0.1 * Math.sin(u * 2.4 - (i + j) * 0.45); if (d2 < R * R) top = Math.min(top, sy - Math.sqrt(R * R - d2) - 0.04);
      const hgt = 0.35 + Math.max(0, top);
      p3.set(x, hgt / 2 - 0.35, z); sc.set(1, hgt, 1); m4.compose(p3, q, sc); grid.setMatrixAt(k, m4);
      col.copy((i + j) % 2 ? c1 : c2).lerp(hot, Math.min(1, w * 1.25)); grid.setColorAt(k, col); k++;
    }
    grid.instanceMatrix.needsUpdate = true; if (grid.instanceColor) grid.instanceColor.needsUpdate = true;
  });
  return W;
}

export function install(E) {
  // 'smear': a fast horizontal slide with a motion trail (kinetic type)
  E.registerIn('smear', (n, at, o = {}) => {
    const d = o.dur ?? 0.3, dir = o.dir ?? 1; n.el.classList.add('lq-mb');
    n.from(at, { x: dir * (o.dist ?? 760) }, { dur: d, ease: 'out-expo' }); n.fromTo(at, { '--mb': -dir * 80 }, { '--mb': 0 }, { dur: d * 1.3, ease: 'out-quad' }); n.from(at, { opacity: 0 }, { dur: 0.04, ease: 'linear' });
    if (o.sfx !== false) n.scene.sfx(n.at(at), 'cc0/whoosh', { gain: 0.8 });
  });
  // 'punch': lands from slightly big and blurred
  E.registerIn('punch', (n, at, o = {}) => { const d = o.dur ?? 0.24; n.from(at, { scale: o.from ?? 1.28, blur: 14 }, { dur: d, ease: 'out-cubic' }); n.from(at, { opacity: 0 }, { dur: 0.05, ease: 'linear' }); });
  // 'slit': the next scene opens from a horizontal line (pairs with lq.streak)
  E.registerTransition('slit', (p, A, B) => { const g = (1 - p) * 50; B.style.clipPath = p >= 0.999 ? '' : `inset(${g}% 0 ${g}% 0)`; }, 0.35);
  // wordmarks: if the wide font (Archivo) is not installed, widen the fallback a little
  E.hooks.ready.push(async () => {
    let wide = false; for (const f of [...document.fonts].filter(f => f.family.replace(/["']/g, '') === 'Archivo')) { try { await f.load(); wide = true; } catch { } }
    if (!wide) document.body.classList.add('lq-nowide');
    await document.fonts.ready;
    // fit wordmarks to their max width: measure an off-screen copy (scenes may be hidden now), at full weight
    const box = h('div', { style: { position: 'absolute', left: '-20000px', top: '0', visibility: 'hidden' } }); document.body.appendChild(box);
    for (const el of document.querySelectorAll('.lq-word[data-fit]')) {
      const c = el.cloneNode(true); c.removeAttribute('style'); c.style.fontSize = el.style.fontSize; box.appendChild(c);
      const w = c.getBoundingClientRect().width * (wide ? 1 : 1.13), max = +el.dataset.fit; c.remove();
      if (w > max) el.style.fontSize = (parseFloat(el.style.fontSize) * max / w).toFixed(1) + 'px';
    }
    box.remove();
  });
}
