// Filmy Poster kit. import * as fp from '/blz/styles/filmy-poster/kit.js'
import { h, md } from '/blz/engine/dom.js';
import { particles } from '/blz/engine/particles.js';

export const GOLD = '#F2B233', FLAME = '#FF7A1A', CREAM = '#FFF1D0', CRIMSON = '#C0122C';

// the poster sky: 'fire' | 'gold' | 'night' | 'rose' | 'black' (add first)
export const sky = (kind = 'fire') => h('div', { class: 'fp-sky ' + kind });
// the giant title. o: {style: 'gold'|'fire'|'chrome', serif, size}. Hindi / any Indian script gets a bold face and taller lines.
const NONLATIN = /[ऀ-෿؀-ۿ぀-鿿가-힯]/;
export const title = (text, o = {}) => h('div', { class: ['fp-title', o.serif && 'serif', o.style && o.style !== 'gold' && o.style, NONLATIN.test(text) && 'script'], html: md(text), style: o.size ? { fontSize: o.size + 'px' } : {} });
export const sub = (text) => h('div', { class: 'fp-sub', html: md(text) });
// a trailer title card ("EK AADMI. | EK *SAPNA*.") on black between shots
export const card = (text) => h('div', { class: 'fp-card', html: md(text) });
export const tag = (text) => h('div', { class: 'fp-tag', html: md(text) });
// the credits block at the bottom of every poster. lines: ['<b>A Blizmatt Film</b>', ...]
export const billing = (lines) => h('div', { class: 'fp-billing' }, ...(lines ?? ['<b>A Blizmatt Film</b>', 'Starring <b>You</b> · Music <b>Your Voice</b> · Story <b>Your Idea</b>', '<small>Produced with a laptop and a lot of chai</small>']).map(l => h('div', { html: l })));
export const release = (top = 'In cinemas', big = 'This Friday') => h('div', { class: 'fp-release' }, h('small', { text: top }), h('b', { text: big }));
export const stars = (n = 5, label = 'Critics') => h('div', { class: 'fp-stars' }, h('div', { class: 's', text: '★'.repeat(n) + '☆'.repeat(Math.max(0, 5 - n)) }), h('small', { text: label }));
export const quote = (text, by) => h('div', { class: 'fp-quote', html: md(text) }, by ? h('small', { text: '— ' + by }) : null);
// festival laurels around a line ("Official selection | Family group chat")
const LAUREL = (() => {
  let s = '<svg viewBox="0 0 140 230" width="84" height="138"><path d="M113 208 A100 100 0 0 1 96 16" fill="none" stroke="currentColor" stroke-width="5" stroke-linecap="round"/>';
  for (let i = 0; i < 8; i++) {
    const th = (108 + i * 19) * Math.PI / 180, px = 130 + 100 * Math.cos(th), py = 110 + 100 * Math.sin(th), phi = Math.atan2(Math.cos(th), -Math.sin(th)) * 180 / Math.PI;
    for (const tilt of [-34, 34]) { const r = (phi + tilt) * Math.PI / 180, cx = (px + Math.cos(r) * 16).toFixed(1), cy = (py + Math.sin(r) * 16).toFixed(1); s += `<ellipse cx="${cx}" cy="${cy}" rx="7" ry="17" fill="currentColor" transform="rotate(${(phi + tilt - 90).toFixed(1)} ${cx} ${cy})"/>`; }
  }
  return s + '</svg>';
})();
export const laurel = (text) => h('div', { class: 'fp-laurel' }, h('span', { class: 'lf', html: LAUREL }), h('div', { class: 'tx', html: md(text) }), h('span', { class: 'lf r', html: LAUREL }));

// ── the hero: realistic backlit silhouettes (CC0 humans rendered in Blender: blizmatt/blender/silhouettes.py) ──
const HERO_DIR = new URL('./assets/heroes/', import.meta.url).href;
const BOX = await fetch(HERO_DIR + 'heroes.json').then(r => r.json()).catch(() => ({}));
export const HEROES = Object.keys(BOX);    // man-stand man-open man-fist man-hips man-point woman-stand woman-open woman-hips duo family
const MAN = BOX['man-stand'] ? BOX['man-stand'].feet - BOX['man-stand'].top : 1324;   // a grown man's height in the renders (px)
// rim light colour per sky: the white Blender rim is tinted, the glow matches
const RIM = { fire: ['sepia(1) saturate(4) hue-rotate(-14deg)', '255,140,50'], gold: ['sepia(1) saturate(2.6)', '242,178,51'], night: ['sepia(1) saturate(4) hue-rotate(170deg)', '90,160,255'],
  rose: ['sepia(1) saturate(4) hue-rotate(-48deg)', '255,90,140'], white: ['', '255,255,255'] };
// o: {who, x, y (feet line), height (a grown man's height in px, default 1150), rim: 'fire'|'gold'|'night'|'rose'|'white', flip}
// Returns {node, el, top, swap(at, who, dur), in(at, preset, o), out(at, preset, o)}; `top` = where the head is (for layout).
export function hero(s, o = {}) {
  const who = BOX[o.who] ? o.who : 'man-stand', k = (o.height ?? 1150) / MAN, x = o.x ?? 540, y = o.y ?? 1990, [tint, glow] = RIM[o.rim ?? 'fire'] || RIM.fire;
  const box = h('div', { class: 'fp-hero', 'data-deco': '' });
  const node = s.add(box, { x: 0, y: 0, anchor: 'tl' }); node.el.style.transformOrigin = `${x}px ${y}px`;
  const img = (name) => {
    const b = BOX[name] || BOX[who];
    const el = h('img', { src: HERO_DIR + name + '.webp', alt: '', class: 'fp-hero-img', style: { width: (b.w * k).toFixed(1) + 'px', height: (b.h * k).toFixed(1) + 'px', left: (x - b.w * k / 2).toFixed(1) + 'px', top: (y - b.feet * k).toFixed(1) + 'px',
      filter: `${tint} drop-shadow(0 0 2px rgba(${glow},.85)) drop-shadow(0 0 30px rgba(${glow},.45))`, transform: o.flip ? 'scaleX(-1)' : '' } });
    box.appendChild(el); if (el.decode) s.engine.wait(el.decode().catch(() => 0)); return s.node(el);
  };
  let cur = img(who);
  const b0 = BOX[who] || { feet: 1514, top: 190 };
  const api = {
    node, el: box, top: y - (b0.feet - b0.top) * k,
    // change pose / figure with a quick dissolve (all figures share one scale and feet line)
    swap(at, name, dur = 0.3) { const n = img(name); n.hide(); n.to(at, { opacity: 1 }, { dur, ease: 'linear' }); cur.to(at, { opacity: 0 }, { dur, ease: 'linear' }); cur = n; return api; },
    in(at, preset = 'rise', opt) { node.in(at, preset, { dist: 200, ...opt }); return api; },
    out(at, preset = 'fade', opt) { node.out(at, preset, opt); return api; },
  };
  return api;
}

// an anamorphic lens flare sweeping across. o: {x, y, at, dur, color, sweep}
export function flare(s, o = {}) {
  const t0 = s.at(o.at ?? 's'), dur = o.dur ?? 1.6, col = o.color ?? '255,170,80', y0 = o.y ?? 860, sweep = o.sweep ?? 520;
  return s.canvas((g, t) => {
    const u = (t - t0) / dur; if (u < 0 || u > 1) return; const a = Math.sin(Math.PI * u), x = (o.x ?? 540) - sweep / 2 + sweep * u;
    g.save(); g.globalCompositeOperation = 'lighter';
    let gr = g.createLinearGradient(0, y0, 1080, y0); gr.addColorStop(0, `rgba(${col},0)`); gr.addColorStop(Math.max(0.01, Math.min(0.99, x / 1080)), `rgba(${col},${0.85 * a})`); gr.addColorStop(1, `rgba(${col},0)`);
    g.fillStyle = gr; g.fillRect(0, y0 - 6, 1080, 12); g.fillStyle = `rgba(255,255,255,${0.9 * a})`; g.fillRect(x - 220, y0 - 2, 440, 4);
    const rg = g.createRadialGradient(x, y0, 0, x, y0, 260); rg.addColorStop(0, `rgba(255,255,255,${0.9 * a})`); rg.addColorStop(0.25, `rgba(${col},${0.5 * a})`); rg.addColorStop(1, `rgba(${col},0)`); g.fillStyle = rg; g.beginPath(); g.arc(x, y0, 260, 0, Math.PI * 2); g.fill();
    for (const [k, r, al] of [[0.6, 40, 0.25], [1.4, 70, 0.15], [1.9, 26, 0.3]]) { const gx = 540 + (540 - x) * k * 0.5, gy = y0 + (960 - y0) * 0.2 * k; g.fillStyle = `rgba(${col},${al * a})`; g.beginPath(); g.arc(gx, gy, r, 0, Math.PI * 2); g.fill(); }
    g.restore();
  }, { z: 6 });
}
// drifting embers / dust in the light (color as 'r,g,b')
export const dust = (s, o = {}) => particles.dust(s, { count: 70, color: '255,200,140', size: 3, z: 4, ...o });
// god rays from behind the hero's head
export const rays = (s, o = {}) => particles.rays(s, { x: 540, y: 1180, color: '255,170,90', alpha: 0.16, count: 18, speed: 0.03, len: 1500, z: 1, ...o });
// slow trailer push-in for the whole scene
export const push = (s, from = 's', dur = 4, zoom = 1.08) => s.camera.to(from, { zoom }, { dur, ease: 'linear' });
// a warm camera flash on a hit (o: {color, strength, sfx})
export function flash(s, at, o = {}) { const n = s.add(h('div', { style: { width: '1080px', height: '1920px', background: o.color ?? '#FFE9C2' } }), { x: 0, y: 0, anchor: 'tl', z: 40 }); n.hide(); n.set(at, { opacity: o.strength ?? 0.75 }); n.to(at, { opacity: 0 }, { dur: 0.3, ease: 'out-quad' }); if (o.sfx !== false) s.sfx(at, o.sfx ?? 'impact', { gain: 0.6 }); return n; }

export function install(E) {
  // 'title-slam': the title punches in from big, bright and blurred, with a boom
  E.registerIn('title-slam', (n, at, o = {}) => { n.from(at, { scale: o.from ?? 1.4, blur: 16, bright: 2.2 }, { dur: o.dur ?? 0.55, ease: 'out-cubic' }); n.from(at, { opacity: 0 }, { dur: 0.08, ease: 'linear' }); if (o.sfx !== false) n.scene.sfx(n.at(at), o.sound ?? 'boom', { gain: 0.7 }); });
}
