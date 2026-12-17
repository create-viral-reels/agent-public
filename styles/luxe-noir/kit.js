// Luxe Noir kit. import * as ln from '/blz/styles/luxe-noir/kit.js'
import { h, md, svg } from '/blz/engine/dom.js';

// the stage (put it in a layer:'under' scene): a soft top spotlight and a faint floor line. o.floorY
export function stage(s, o = {}) {
  s.add(h('div', { class: 'ln-spot', 'data-deco': '' }), { x: 540, y: 960 });
  if (o.floor !== false) s.add(h('div', { class: 'ln-floor', 'data-deco': '' }), { x: 540, y: (o.floorY ?? 1330) + 350 });
}
// wide-spaced capitals ("MAISON · PARIS")
export const mono = (t) => h('div', { class: 'ln-mono', text: t });
// gold foil text; make it catch the light with ln.shine(s, node, at). o.size (px)
export const foil = (src, o = {}) => h('div', { class: 'ln-foil', html: md(src), style: { fontSize: (o.size ?? 150) + 'px' } });
export function shine(s, node, at, o = {}) { node.fromTo(at, { '--sh': 1.15 }, { '--sh': -0.15 }, { dur: o.dur ?? 1.8, ease: o.ease ?? 'in-out-sine' }); if (o.sfx !== false) s.sfx(at, 'sparkle', { gain: 0.35 }); return node; }
// a thin gold line that opens from the centre
export function rule(s, x, y, at, o = {}) { const n = s.add(h('div', { class: 'ln-rule', style: { width: (o.w ?? 520) + 'px' } }), { x, y }); n.fromTo(at, { sx: 0 }, { sx: 1 }, { dur: o.dur ?? 1.2, ease: 'silk' }); return n; }
export const notes = (items) => h('div', { class: 'ln-notes' }, items.flatMap((t, i) => i ? [h('i'), h('span', { text: t })] : [h('span', { text: t })]));
export const price = (label, value) => h('div', { class: 'ln-price' }, h('span', { text: label }), h('b', { text: value }));
export const cta = (t = 'Discover') => h('div', { class: 'ln-cta', text: t });
// a product with a soft reflection: an image URL, or 'bottle' for the built-in perfume bottle. o: {w}
export function product(src = 'bottle', o = {}) {
  const w = o.w ?? 300;
  if (src !== 'bottle') return h('img', { class: 'ln-product', src, style: { width: w + 'px' } });
  return svg('0 0 300 460', `<defs><linearGradient id="lnGold" x1="0" x2="1"><stop offset="0" stop-color="#7A5A22"/><stop offset=".3" stop-color="#E7C77A"/><stop offset=".5" stop-color="#FFF3CF"/><stop offset=".7" stop-color="#D4AF5F"/><stop offset="1" stop-color="#6E501E"/></linearGradient>
<linearGradient id="lnGlass" x1="0" x2="1"><stop offset="0" stop-color="#0C0C0E"/><stop offset=".14" stop-color="#2C2C33"/><stop offset=".5" stop-color="#0F0F12"/><stop offset=".86" stop-color="#34343C"/><stop offset="1" stop-color="#0A0A0C"/></linearGradient></defs>
<rect x="108" y="16" width="84" height="74" rx="6" fill="url(#lnGold)"/><rect x="108" y="16" width="84" height="8" rx="3" fill="#FFF3CF" opacity=".5"/>
<rect x="124" y="88" width="52" height="22" fill="#9C7A35"/>
<rect x="38" y="108" width="224" height="334" rx="28" fill="url(#lnGlass)" stroke="#44444C" stroke-width="2"/>
<rect x="54" y="126" width="14" height="296" rx="7" fill="#fff" opacity=".13"/><rect x="232" y="140" width="6" height="250" rx="3" fill="#fff" opacity=".07"/>
<rect x="88" y="226" width="124" height="96" rx="2" fill="none" stroke="url(#lnGold)" stroke-width="2"/>
<text x="150" y="270" text-anchor="middle" font-family="Playfair Display" font-weight="500" font-size="28" letter-spacing="5" fill="url(#lnGold)">NOIR</text>
<text x="150" y="303" text-anchor="middle" font-family="Instrument Serif" font-style="italic" font-size="22" fill="#CDB98A">No. 7</text>`, { class: 'ln-product', width: w, height: Math.round(w * 460 / 300) });
}
export function install(E) { }
