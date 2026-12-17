// Acid Beat kit. import * as ab from '/blz/styles/acid-beat/kit.js'
import { h, md, svg } from '/blz/engine/dom.js';
import { noise1 } from '/blz/engine/core.js';

export const LIME = '#D4FF3A', PINK = '#FF2E88', BLACK = '#0B0B0B', WHITE = '#FFFFFF';

// full-frame backgrounds: 'lime' | 'black' | 'pink' | 'pastel' (add first, behind everything)
export const bg = (kind = 'black') => h('div', { class: 'ab-bg ' + kind });
// huge condensed lettering. o: {color: 'lime'|'black'|'pink'|'out', size}
export const shout = (text, o = {}) => h('div', { class: 'ab-shout' + (o.color ? ' ' + o.color : ''), html: md(text), style: o.size ? { fontSize: o.size + 'px' } : {} });
// a plain loud statement (Inter 800). o: {color: 'white'|'lime', size, align}
export const say = (text, o = {}) => h('div', { class: 'ab-say' + (o.color ? ' ' + o.color : ''), html: md(text), style: { fontSize: o.size ? o.size + 'px' : undefined, textAlign: o.align ?? 'left' } });
// the little "01 · Music video ━" chip at the top
export const tag = (num, text) => h('div', { class: 'ab-tag' }, h('b', { text: String(num).padStart(2, '0') }), h('span', { text }), h('i'));
export const pill = (text) => h('div', { class: 'ab-pill', html: md(text) });

// glass dashboard (placed): a big number that rushes up, bars with one lime bar, optional stat row
// o: {x, y, at, value, prefix, label, bars: [..0-1], hi, row: [[label, value], ...], format}
export function glass(s, o = {}) {
  const num = h('div', { class: 'num', text: '0' }), bars = (o.bars ?? [0.35, 0.5, 0.42, 0.62, 0.55, 0.7, 0.95]).map((v, i) => h('i', { class: i === (o.hi ?? (o.bars?.length ?? 7) - 1) ? 'hi' : '', style: { height: Math.round(v * 100) + '%' } }));
  const el = h('div', { class: 'ab-glass' }, h('div', { class: 'lbl', html: md(o.label ?? 'Revenue · this week') }), num, h('div', { class: 'bars' }, ...bars),
    o.row ? h('div', { class: 'row' }, ...o.row.map(([l, v]) => h('div', {}, h('small', { text: l }), h('span', { text: v })))) : null);
  const n = s.add(el, { x: o.x ?? 540, y: o.y ?? 860, anchor: 'c' }), t = s.at(o.at ?? 's');
  s.node(num).count(t, o.value ?? 48210, { dur: o.dur ?? 1.1, prefix: o.prefix ?? '₹', format: o.format, ease: 'out-expo' });
  bars.forEach((b, i) => s.node(b).fromTo(t + i * 0.06, { sy: 0 }, { sy: 1 }, { dur: 0.45, ease: 'snap' }));
  return n;
}
// a vinyl record (spin it with ab.spin). o: {size, tone: 'black'|'lime', label, labelTone: 'pink'|'black'}
export const vinyl = (o = {}) => h('div', { class: 'ab-vinyl' + (o.tone === 'lime' ? ' lime' : ''), 'data-deco': '', style: { width: (o.size ?? 760) + 'px', height: (o.size ?? 760) + 'px', fontSize: Math.round((o.size ?? 760) * 0.075) + 'px' } },
  h('div', { class: 'lab' + (o.labelTone === 'black' ? ' black' : '') }, h('b', { text: o.label ?? 'NOVA' })));
export function spin(s, node, at, o = {}) { const t = s.at(at); node.fromTo(t, { rotate: o.from ?? 0 }, { rotate: (o.from ?? 0) + 360 * (o.turns ?? 2) }, { dur: o.dur ?? 6, ease: 'linear' }); return node; }
// a ring of ticks around something that pulses on the beat. o: {x, y, r, n, color, at, bpm, len}
export function ticks(s, o = {}) {
  const r = o.r ?? 470, n = o.n ?? 64, len = o.len ?? 46, S = (r + len) * 2 + 20, c = S / 2;
  const lines = Array.from({ length: n }, (_, i) => { const a = (i / n) * Math.PI * 2; return `<line x1="${(c + Math.cos(a) * r).toFixed(1)}" y1="${(c + Math.sin(a) * r).toFixed(1)}" x2="${(c + Math.cos(a) * (r + len)).toFixed(1)}" y2="${(c + Math.sin(a) * (r + len)).toFixed(1)}" stroke="${o.color ?? PINK}" stroke-width="9" stroke-linecap="round"/>`; }).join('');
  const el = svg(`0 0 ${S} ${S}`, lines, { width: S, height: S });
  const node = s.add(h('div', { class: 'ab-ticks' }, el), { x: o.x ?? 540, y: o.y ?? 1500, anchor: 'c' });
  beats(o.at ?? 0, o.count ?? 16, o.bpm ?? 120).forEach(b => node.to(b, { scale: 1.06 }, { dur: 0.06, ease: 'out-quad' }).to(b + 0.07, { scale: 1 }, { dur: 0.3, ease: 'out-cubic' }));
  return node;
}
// a live waveform (placed). o: {x, y, w, n, color, at, amp, h}
export function wave(s, o = {}) {
  const n = o.n ?? 36, H = o.h ?? 220, bars = Array.from({ length: n }, () => h('i', { style: { height: '20px', background: o.color ?? LIME } }));
  const el = h('div', { class: 'ab-wave', style: { width: (o.w ?? 900) + 'px', height: H + 'px' } }, ...bars);
  const node = s.add(el, { x: o.x ?? 540, y: o.y ?? 1500, anchor: 'c' }), t0 = s.at(o.at ?? 's');
  s.every((t) => { const on = t >= t0 ? 1 : 0.15; bars.forEach((b, i) => { const v = 0.18 + 0.82 * Math.abs(noise1(t * 3.2 + i * 0.37, 7)) * (0.55 + 0.45 * Math.sin(i / n * Math.PI)); b.style.height = Math.max(14, Math.round(v * H * on)) + 'px'; }); });
  return node;
}
// bouncing rounded blocks (placed in a row). o: {x, y, n, gap, size, color, at, height, bpm}
export function blocks(s, o = {}) {
  const n = o.n ?? 6, size = o.size ?? 110, gap = o.gap ?? 40, els = Array.from({ length: n }, () => h('div', { class: 'ab-block', style: { width: size + 'px', height: size + 'px', background: o.color ?? BLACK } }));
  const row = h('div', { style: { display: 'flex', gap: gap + 'px' } }, ...els), node = s.add(row, { x: o.x ?? 540, y: o.y ?? 420, anchor: 'c' }), t0 = s.at(o.at ?? 's'), per = 60 / (o.bpm ?? 120);
  s.every((t) => { els.forEach((e, i) => { const u = Math.max(0, t - t0 - i * 0.07) / per, k = Math.abs(Math.sin(u * Math.PI)); const y = -k * (o.height ?? 110), r = Math.sin(u * Math.PI * 0.5 + i) * 14; e.style.transform = `translateY(${y.toFixed(1)}px) rotate(${r.toFixed(1)}deg) scale(${(1 + (1 - k) * 0.08).toFixed(3)}, ${(1 - (1 - k) * 0.08).toFixed(3)})`; }); });
  return node;
}
// beat times from `at`: 120 bpm = every 0.5 s (the music bed of this style is 120 bpm and starts at 0)
export const beats = (at, n = 8, bpm = 120) => { const t0 = typeof at === 'number' ? at : 0, p = 60 / bpm, first = Math.ceil(t0 / p - 1e-6) * p; return Array.from({ length: n }, (_, i) => +(first + i * p).toFixed(3)); };
// a full-frame colour flash on a beat
export function flash(s, at, color = WHITE, o = {}) { const n = s.add(h('div', { class: 'ab-bg', style: { background: color } }), { x: 0, y: 0, anchor: 'tl', z: 30 }); n.hide(); n.set(at, { opacity: o.peak ?? 0.85 }); n.to(at, { opacity: 0 }, { dur: o.dur ?? 0.25, ease: 'out-quad' }); return n; }

export function install(E) {
  // 'slam-in': text crashes in from big + blurred, lands hard on the beat
  E.registerIn('slam-in', (n, at, o = {}) => { n.from(at, { scale: o.from ?? 1.9, blur: 14 }, { dur: o.dur ?? 0.26, ease: 'snap' }); n.from(at, { opacity: 0 }, { dur: 0.05, ease: 'linear' }); if (o.sfx !== false) n.scene.sfx(n.at(at), o.sound ?? 'impact', { gain: 0.55 }); });
  // 'glitch' transition: RGB split + horizontal jitter, the cut lands in the middle
  E.registerTransition('glitch', (p, A, B) => {
    const k = Math.sin(Math.PI * Math.min(1, p)), show = p < 0.5 ? A : B, hide = p < 0.5 ? B : A, step = Math.floor(p * 24), off = Math.round(k * 34) * (step % 2 ? 1 : -1);
    if (hide) hide.style.opacity = '0'; if (show) show.style.opacity = '1';
    if (show) { show.style.transform = p >= 1 ? '' : `translateX(${(off * 0.5).toFixed(1)}px)`; show.style.filter = p >= 1 || k < 0.04 ? '' : `drop-shadow(${off}px 0 0 rgba(255,46,136,.9)) drop-shadow(${-off}px 0 0 rgba(0,229,255,.9)) contrast(1.15)`; }
    if (p >= 1 && B) { B.style.opacity = ''; B.style.filter = ''; B.style.transform = ''; }
  }, 0.35);
}
