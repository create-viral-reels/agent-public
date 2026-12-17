// Collage Zine kit. import * as cz from '/blz/styles/collage-zine/kit.js'
// A scrapbook that builds itself: ransom letters, torn strips, tape, photo cut-outs, stickers, stamps, marker doodles,
// slapped down on paper and "boiling" on 8 fps like stop-motion. All randomness is seeded (same frame, same collage).
import { h, md } from '/blz/engine/dom.js';
import { rng } from '/blz/engine/core.js';
import { graphemes } from '/blz/engine/languages.js';

export const COL = { kraft: '#C9A57A', paper: '#F4ECD8', ink: '#151515', red: '#E63946', yellow: '#FFE14D', pink: '#FF5C8A', blue: '#3D7BFF', green: '#B6F09C', orange: '#FF6B2C', lilac: '#E8E1F7', white: '#FFFFFF' };
let SEED = 11; const nextSeed = () => (SEED = (SEED * 48271) % 2147483647);

// paper grain and stamp-ink textures (generated once, deterministic)
(() => {
  const mk = (fn) => { const c = document.createElement('canvas'); c.width = c.height = 256; fn(c.getContext('2d'), rng(5)); return `url(${c.toDataURL()})`; };
  const grain = mk((g, r) => { const im = g.createImageData(256, 256); for (let i = 0; i < im.data.length; i += 4) { const v = 150 + r() * 105; im.data[i] = im.data[i + 1] = im.data[i + 2] = v; im.data[i + 3] = 26 + r() * 30; } g.putImageData(im, 0, 0); });
  const stamp = mk((g, r) => { g.fillStyle = '#000'; g.fillRect(0, 0, 256, 256); g.globalCompositeOperation = 'destination-out'; for (let i = 0; i < 900; i++) { g.globalAlpha = 0.25 + r() * 0.75; g.beginPath(); g.arc(r() * 256, r() * 256, 0.6 + r() * 2.6, 0, 7); g.fill(); } });
  document.documentElement.style.setProperty('--cz-grain', grain); document.documentElement.style.setProperty('--cz-stamp', stamp);
})();

// a torn edge as a clip-path. edges: which sides are torn ('lr' = left and right), jag in px
export function torn(edges = 'lrtb', jag = 7, seed = nextSeed()) {
  const r = rng(seed), P = [], N = 14, J = (on) => (on ? (r() * jag).toFixed(1) : '0');
  for (let i = 0; i <= N; i++) P.push(`${(i / N * 100).toFixed(1)}% ${J(edges.includes('t'))}px`);
  for (let i = 1; i <= N; i++) P.push(`calc(100% - ${J(edges.includes('r'))}px) ${(i / N * 100).toFixed(1)}%`);
  for (let i = N - 1; i >= 0; i--) P.push(`${(i / N * 100).toFixed(1)}% calc(100% - ${J(edges.includes('b'))}px)`);
  for (let i = N - 1; i >= 1; i--) P.push(`${J(edges.includes('l'))}px ${(i / N * 100).toFixed(1)}%`);
  return `polygon(${P.join(', ')})`;
}

// ── backgrounds: kraft | notebook | newsprint | grid | cork | black ──
export const bg = (kind = 'kraft') => h('div', { class: 'cz-bg ' + kind });

// ── ransom-note letters: every letter cut from a different paper. o: {size, seed, papers, fonts, plain} ──
const FONTS = [['Anton', 400, false], ['Playfair Display', 900, false], ['Barlow Condensed', 800, false], ['Instrument Serif', 400, true], ['IBM Plex Mono', 600, false], ['VT323', 400, false], ['Nunito', 900, false], ['Space Grotesk', 700, false], ['Inter', 800, false], ['Playfair Display', 900, true]];
const PAPERS = [['#FFFFFF', '#151515'], ['#151515', '#FFFFFF'], ['#FFE14D', '#151515'], ['#FF5C8A', '#FFFFFF'], ['#3D7BFF', '#FFFFFF'], ['#F4ECD8', '#151515'], ['#FF6B2C', '#151515'], ['#B6F09C', '#151515'], ['#E8E1F7', '#5B2A86'], ['#E63946', '#FFFFFF']];
export function ransom(text, o = {}) {
  const r = rng(o.seed ?? nextSeed()), size = o.size ?? 120, papers = o.papers ?? PAPERS, el = h('div', { class: 'cz-ransom' });
  for (const word of String(text).split(/(\s+|\|)/)) {
    if (word === '|') { el.appendChild(h('div', { style: { flexBasis: '100%', height: '0' } })); continue; }
    if (/^\s+$/.test(word)) { el.appendChild(h('span', { class: 'cz-gap', style: { fontSize: size + 'px' } })); continue; }
    for (const ch of graphemes(word)) {
      const [fam, wt, it] = FONTS[Math.floor(r() * FONTS.length)], [bgc, ink] = papers[Math.floor(r() * papers.length)], k = 0.86 + r() * 0.3;
      el.appendChild(h('span', { class: 'cz-l', text: o.upper === false ? ch : ch.toUpperCase(), style: { fontFamily: `'${fam}', 'Nirmala UI', sans-serif`, fontWeight: wt, fontStyle: it ? 'italic' : 'normal', fontSize: (size * k).toFixed(0) + 'px', background: bgc, color: ink, transform: `rotate(${((r() - 0.5) * 14).toFixed(1)}deg) translateY(${((r() - 0.5) * 12).toFixed(0)}px)`, clipPath: torn('lrtb', 4, Math.floor(r() * 1e6)) } }));
    }
  }
  return el;
}
// ── paper pieces ──
export const scrap = (text, o = {}) => h('div', { class: 'cz-scrap', html: md(text), style: { '--c': o.color ?? COL.paper, '--i': o.ink ?? COL.ink, clipPath: torn(o.edges ?? 'lr', o.jag ?? 9), ...(o.size ? { fontSize: o.size + 'px' } : {}) } });
export const type = (text, o = {}) => h('div', { class: 'cz-type', html: md(text), style: { clipPath: torn('lr', 5) } });
export const note = (text) => h('div', { class: 'cz-note', html: md(text) });
export const stamp = (text, o = {}) => h('div', { class: 'cz-stamp', html: md(text), style: o.color ? { '--c': o.color } : {} });
export const sticker = (text, o = {}) => h('div', { class: ['cz-sticker', o.shape], html: md(text), style: { ...(o.color ? { '--c': o.color } : {}), ...(o.ink ? { '--i': o.ink } : {}) } });
export const tape = (o = {}) => h('div', { class: 'cz-tape', style: { width: (o.w ?? 190) + 'px', clipPath: 'polygon(0 8%, 4% 0, 8% 10%, 12% 0, 88% 0, 92% 10%, 96% 0, 100% 8%, 100% 92%, 96% 100%, 92% 90%, 88% 100%, 12% 100%, 8% 90%, 4% 100%, 0 92%)', ...(o.color ? { background: o.color } : {}) } });
// a polaroid / photo cut-out: your photo (src) as a halftone print, or an emoji / symbol on a halftone colour
export const photo = (o = {}) => h('div', { class: 'cz-photo' },
  h('div', { class: 'img', style: { '--c': o.color ?? COL.blue, '--w': (o.w ?? 520) + 'px', '--h': (o.h ?? 520) + 'px' } }, o.src ? h('img', { src: o.src, alt: '' }) : h('div', { class: 'ic', text: o.icon ?? '★' })),
  o.caption ? h('div', { class: 'cap', html: md(o.caption) }) : null);
// marker doodles that draw themselves: circle arrow underline star heart squiggle sparkle crown x check
const DOODLES = {
  circle: ['0 0 220 130', 'M30 70 C 24 22, 196 10, 205 58 C 214 104, 50 122, 28 78 C 20 56, 70 30, 128 28'],
  arrow: ['0 0 200 110', 'M10 90 C 60 26, 124 22, 176 52 M152 30 L178 54 L150 70'],
  underline: ['0 0 220 40', 'M6 26 C 60 10, 150 34, 214 16'],
  star: ['0 0 120 120', 'M60 8 L74 44 L112 46 L82 70 L94 108 L60 86 L26 108 L38 70 L8 46 L46 44 Z'],
  heart: ['0 0 200 190', 'M100 172 C 20 112, 8 52, 58 40 C 84 34, 100 54, 100 70 C 100 54, 116 34, 142 40 C 192 52, 180 112, 100 172 Z'],
  squiggle: ['0 0 180 60', 'M5 30 Q 25 5, 45 30 T 85 30 T 125 30 T 165 30'],
  sparkle: ['0 0 100 100', 'M50 4 L50 30 M50 70 L50 96 M4 50 L30 50 M70 50 L96 50 M18 18 L32 32 M68 68 L82 82 M82 18 L68 32 M32 68 L18 82'],
  crown: ['0 0 160 100', 'M10 88 L20 30 L52 62 L80 18 L108 62 L140 30 L150 88 Z'],
  x: ['0 0 100 100', 'M12 12 L88 88 M88 12 L12 88'],
  check: ['0 0 110 100', 'M10 56 L42 88 L100 12'],
};
export function doodle(kind = 'circle', o = {}) {
  const [vb, d] = DOODLES[kind] || DOODLES.circle, [, , w, hh] = vb.split(' ').map(Number), k = (o.w ?? w * 2) / w;
  const sv = h('svg', { class: 'cz-doodle b-draw', viewBox: vb, width: (w * k).toFixed(0), height: (hh * k).toFixed(0), fill: 'none', stroke: o.color ?? COL.red, 'stroke-width': (o.stroke ?? 7) / k * 2, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' });
  sv.innerHTML = d.split(/(?=M)/).map(p => `<path pathLength="1" d="${p.trim()}"/>`).join(''); return sv;
}

// ── place a piece: slapped down at a tilt, then boiling like stop-motion. o: {x, y, rot, at, z, anchor, boil, sound} ──
export function put(s, el, o = {}) {
  const r = rng(nextSeed()), rot = o.rot ?? (r() - 0.5) * 8;
  const n = s.add(el, { x: o.x ?? 540, y: o.y ?? 960, anchor: o.anchor ?? 'c', rotate: rot, z: o.z });
  if (o.at != null) n.in(o.at, o.enter ?? 'slap', { sound: o.sound });
  if (o.boil !== false) n.idle('boil', { seed: Math.floor(r() * 1000) });
  return n;
}
// draw a doodle on at a time (marker sound). o: {x, y, rot, dur, color, w}
export function draw(s, kind, at, o = {}) {
  const n = s.add(doodle(kind, o), { x: o.x ?? 540, y: o.y ?? 960, rotate: o.rot ?? 0, z: o.z ?? 6 });
  n.fromTo(at, { draw: 0 }, { draw: 1 }, { dur: o.dur ?? 0.5, ease: 'in-out-sine' }); s.sfx(at, 'marker', { gain: 0.5 });
  if (o.boil !== false) n.idle('boil', { seed: nextSeed() % 1000, amp: 1 });
  return n;
}

export function install(E) {
  // stop-motion boil: tiny jumps 8 times a second
  E.registerIdle('boil', (o = {}) => { const fps = o.fps ?? 8, a = o.amp ?? 1.6, rr = o.rot ?? 0.7, sd = o.seed ?? 1; const hs = (k) => { const x = Math.sin(k * 127.1 + sd * 311.7) * 43758.5453; return (x - Math.floor(x)) * 2 - 1; };
    return (t) => { const k = Math.floor(t * fps); return { x: hs(k) * a, y: hs(k + 99) * a, rotate: hs(k + 7) * rr }; }; });
  // 'slap': a paper piece lands from a little above, a bit bigger, and settles
  E.registerIn('slap', (n, at, o = {}) => { n.from(at, { scale: o.from ?? 1.32, y: -40 }, { dur: o.dur ?? 0.42, ease: 'pop' }); n.from(at, { opacity: 0 }, { dur: 0.06, ease: 'linear' }); n.scene.sfx(n.at(at), o.sound ?? 'pageflip', { gain: 0.45 }); });
  // 'stamp-in': pressed down hard
  E.registerIn('stamp-in', (n, at, o = {}) => { n.from(at, { scale: 1.8, opacity: 0 }, { dur: 0.16, ease: 'in-quad' }); n.scene.sfx(n.at(at) + 0.14, 'stamp', { gain: 0.8 }); n.scene.camera.shake(n.at(at) + 0.15, { amp: 6, dur: 0.2 }); });
  // 'tear': the next scene is revealed behind a torn paper edge
  E.registerTransition('tear', (p, A, B) => {
    if (p >= 0.999) { B.style.clipPath = ''; return; } const x = 1180 - p * 1400, P = [];
    for (let i = 0; i <= 24; i++) { const y = i / 24 * 1920, j = Math.sin(i * 12.9898) * 43758.5453; P.push(`${(x + (j - Math.floor(j)) * 46 + (i % 2) * 18).toFixed(0)}px ${y.toFixed(0)}px`); }
    B.style.clipPath = `polygon(${P.join(', ')}, 1100px 1920px, 1100px 0px)`; A.style.filter = `brightness(${1 - 0.25 * p})`;
  }, 0.5);
}
