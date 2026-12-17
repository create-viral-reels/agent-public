// Case File kit. import * as cf from '/blz/styles/case-file/kit.js'
import { h, md } from '/blz/engine/dom.js';
import { rng } from '/blz/engine/core.js';
import { sketchPad } from '/blz/engine/sketch.js';

// halftone canvas from an image url (your photo / screenshot) or a built-in silhouette. Dots sized by darkness.
export function halftone(src = 'silhouette', o = {}) {
  const W = o.w ?? 300, H = o.h ?? 360, cell = o.cell ?? 10, c = h('canvas', { width: W, height: H }), g = c.getContext('2d');
  const draw = (img) => {
    const off = document.createElement('canvas'); off.width = W; off.height = H; const og = off.getContext('2d');
    if (img) { const sc = Math.max(W / img.width, H / img.height); og.drawImage(img, (W - img.width * sc) / 2, (H - img.height * sc) / 2, img.width * sc, img.height * sc); }
    else { og.fillStyle = '#fff'; og.fillRect(0, 0, W, H); const gr = og.createRadialGradient(W / 2, H * 0.36, 10, W / 2, H * 0.36, W * 0.36); gr.addColorStop(0, '#222'); gr.addColorStop(1, '#888'); og.fillStyle = gr; og.beginPath(); og.ellipse(W / 2, H * 0.38, W * 0.2, H * 0.21, 0, 0, 7); og.fill(); og.fillStyle = '#333'; og.beginPath(); og.ellipse(W / 2, H * 1.02, W * 0.46, H * 0.4, 0, 0, 7); og.fill(); }
    const d = og.getImageData(0, 0, W, H).data; g.fillStyle = o.paper ?? '#F4EEE1'; g.fillRect(0, 0, W, H); g.fillStyle = o.ink ?? '#1E1A16';
    for (let y = cell / 2; y < H; y += cell) for (let x = cell / 2 + ((y / cell) % 2) * cell / 2; x < W; x += cell) { const i = (Math.floor(y) * W + Math.floor(x)) * 4; const lum = (d[i] * 0.3 + d[i + 1] * 0.59 + d[i + 2] * 0.11) / 255; const r = (1 - lum) * cell * 0.62; if (r > 0.3) { g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); } }
  };
  if (src === 'silhouette') draw(null); else { const im = new Image(); im.onload = () => draw(im); im.src = src; c.__ready = new Promise(r => { im.addEventListener('load', r); im.addEventListener('error', r); }); }
  return c;
}
// manila folder: rows [[label, value]] where value can use [redacted] markup; slot for extra content
export function folder(o = {}) {
  const body = h('div', { style: { display: 'flex', gap: '34px', alignItems: 'flex-start' } });
  const rows = h('div', { style: { flex: 1 } }, (o.rows || []).map(([k, v]) => h('div', { class: 'cf-row' }, h('span', { text: k }), h('b', { html: md(v) }))));
  if (o.portrait !== false) body.appendChild(h('div', { class: 'cf-portrait' }, halftone(o.portrait || 'silhouette'))); body.appendChild(rows);
  const el = h('div', { class: 'cf-folder' }, h('div', { class: 'cf-tag', text: o.tag ?? 'FILE 08-A · ARCHIVE' }), h('h3', {}, h('span', { text: o.title ?? 'Case file' }), h('b', { text: o.num ?? '08' })), body);
  return { el, slot: body, rows };
}
export const note = (src) => h('div', { class: 'cf-note', html: md(src) });
export const polaroid = (caption, src = 'silhouette') => h('div', { class: 'cf-polaroid' }, h('div', { class: 'ph' }, halftone(src, { w: 294, h: 300, cell: 9 })), h('div', { class: 'cap', html: md(caption) }));
export const pin = () => h('div', { class: 'cf-pin' });
// redaction: every [word] in a node's text becomes a black bar that slams across at `at`
export function redact(s, node, at) { node.findAll('mark').forEach((m, i) => { m.origin('0% 50%'); m.from(s.at(at) + i * 0.15, { sx: 0 }, { dur: 0.22, ease: 'out-quad' }); }); s.sfx(at, 'thump', { gain: 0.5 }); }
// red string between pins (drawn on)
export function string(s, pts, at, o = {}) { const P = sketchPad(s, { stroke: '#C8302A', width: o.width ?? 5, rough: 0.5, z: o.z ?? 4, seed: o.seed ?? 5 }); const n = P.path('M' + pts.map(p => p.join(' ')).join(' L')); n.draw(at, { dur: o.dur ?? 0.8, ease: 'in-out-quad' }); return n; }
export function install(E) { }
