// Aurora Glass kit. import * as ag from '/blz/styles/aurora-glass/kit.js'
import { h, md, svg } from '/blz/engine/dom.js';
import { icon } from '/blz/engine/icons.js';

const PALETTES = {
  aurora: ['#2DE2C6', '#8B5CF6', '#5AB8FF', '#FF7AB6', '#1E3A8A'],
  sunset: ['#FF9A62', '#FF5E8A', '#B45CFF', '#FFD36E', '#3B1E6E'],
  ocean: ['#33D1FF', '#2DE2C6', '#3B82F6', '#A5F3FC', '#0B3A6E'],
  forest: ['#7CF29A', '#2DE2C6', '#C6F36B', '#3BA37A', '#0F3D2E'],
};
// the aurora (put it in a layer:'under' scene): soft colour fields drifting slowly. o: {palette: name | [colours], speed, base}
export function aurora(s, o = {}) {
  const cols = Array.isArray(o.palette) ? o.palette : PALETTES[o.palette ?? 'aurora'], sp = o.speed ?? 1;
  const blobs = cols.map((c, i) => ({ c, ax: 300 + i * 40, ay: 420 + i * 60, fx: 0.05 + i * 0.013, fy: 0.04 + i * 0.011, ph: i * 1.7, r: 520 + (i % 3) * 140, cx: [300, 800, 540, 200, 700][i % 5], cy: [500, 760, 1200, 1500, 300][i % 5] }));
  return s.canvas((g, t) => {
    g.fillStyle = o.base ?? '#0B1026'; g.fillRect(0, 0, 1080, 1920); g.globalCompositeOperation = 'lighter';
    for (const b of blobs) {
      const x = b.cx + Math.sin(t * b.fx * 6.28 * sp + b.ph) * b.ax * 0.6, y = b.cy + Math.cos(t * b.fy * 6.28 * sp + b.ph) * b.ay * 0.4;
      const gr = g.createRadialGradient(x, y, 0, x, y, b.r); gr.addColorStop(0, b.c + 'AA'); gr.addColorStop(0.5, b.c + '44'); gr.addColorStop(1, b.c + '00');
      g.fillStyle = gr; g.beginPath(); g.ellipse(x, y, b.r * 1.3, b.r * 0.8, Math.sin(t * 0.07 + b.ph) * 0.8, 0, 7); g.fill();
    }
    // a slow ribbon band across the sky
    g.globalCompositeOperation = 'screen';
    const yb = 700 + Math.sin(t * 0.25) * 120; const rb = g.createLinearGradient(0, yb - 200, 1080, yb + 200);
    rb.addColorStop(0, cols[0] + '00'); rb.addColorStop(0.4, cols[0] + '55'); rb.addColorStop(0.7, cols[1] + '44'); rb.addColorStop(1, cols[1] + '00');
    g.fillStyle = rb; g.beginPath(); g.moveTo(-100, yb); for (let x = -100; x <= 1180; x += 60) g.lineTo(x, yb + Math.sin(x * 0.006 + t * 0.6) * 90 - 120); for (let x = 1180; x >= -100; x -= 60) g.lineTo(x, yb + Math.sin(x * 0.006 + t * 0.6 + 0.6) * 90 + 120); g.fill();
    g.globalCompositeOperation = 'source-over';
  }, { dpr: 0.22, z: 0 });
}
// frosted glass card. returns {el, slot}
export function glass(o = {}) { const el = h('div', { class: 'ag-glass', style: { width: (o.w ?? 900) + 'px' } }); return { el, slot: el }; }
export const label = (t) => h('div', { class: 'ag-label', html: md(t) });
// a big gliding number. returns {el, num}; count it with s.node(B.num).count(at, to, {...})
export function big(value, unit = '') { const num = h('span', { text: value }); return { el: h('div', { class: 'ag-big' }, num, unit && h('small', { text: unit })), num }; }
export const delta = (t, ic = 'arrow-up-right') => h('div', { class: 'ag-delta' }, icon(ic, { size: 26, stroke: 2.6 }), h('span', { text: t }));
// rows with iOS-style switches. items: [[icon, label]]. returns {el, rows}; flip with s.node(rows[i]).on(at, 'on')
export function switches(items) { const rows = items.map(([ic, t]) => h('div', { class: 'ag-row' }, h('i', {}, icon(ic, { size: 34, stroke: 2 })), h('span', { text: t }), h('div', { class: 'ag-sw' }))); return { el: h('div', { class: 'ag-rows' }, rows), rows }; }
// progress ring (0..1) with a gradient stroke; draw it with ag.fillRing. returns {el, ring, inner}
export function ring(p = 0.72, o = {}) {
  const S = o.size ?? 520, sw = o.width ?? 44, r = (S - sw) / 2;
  const el = svg(`0 0 ${S} ${S}`, `<defs><linearGradient id="agGrad" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#2DE2C6"/><stop offset="1" stop-color="#8B5CF6"/></linearGradient></defs>
<circle class="tr" cx="${S / 2}" cy="${S / 2}" r="${r}" stroke-width="${sw}"/><circle class="pr" cx="${S / 2}" cy="${S / 2}" r="${r}" stroke-width="${sw}" pathLength="1" transform="rotate(-90 ${S / 2} ${S / 2})"/>`, { class: 'ag-ring', width: S, height: S });
  el.style.setProperty('--p', p); const inner = h('div', {}, o.content ?? null);
  return { el: h('div', { class: 'ag-ringbox' }, el, inner), ring: el, inner };
}
export function fillRing(s, R, at, o = {}) { s.node(R.ring).fromTo(at, { draw: 0 }, { draw: 1 }, { dur: o.dur ?? 1.6, ease: o.ease ?? 'silk' }); s.sfx(at, 'whoosh-soft', { gain: 0.5 }); }
// a glass notification banner
export const note = (title, body, o = {}) => h('div', { class: 'ag-note' }, h('i', {}, icon(o.icon ?? 'sparkle', { size: 40, stroke: 2.2 })), h('div', {}, h('b', { text: title }), h('span', { text: body })), h('small', { text: o.time ?? 'now' }));
export function install(E) { }
