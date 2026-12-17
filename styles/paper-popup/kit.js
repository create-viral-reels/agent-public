// Paper Pop-up kit: an open book in CSS 3D; layers fold up from the page. import * as pp from '/blz/styles/paper-popup/kit.js'
//   const B = pp.book(s);  B.layer(pp.shapes.hills(260), { depth: 140, h: 260, at: 1.0 });  B.hang(pp.moon(), { x: 760, y: 360, at: 1.6 })
import { h, md } from '/blz/engine/dom.js';
import { rng } from '/blz/engine/core.js';

const TILT = 58;   // the book lies tilted back by this much; layers stand up by rotating -TILT around their bottom edge
const svgWrap = (inner, w, hh) => { const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); s.setAttribute('viewBox', `0 0 ${w} ${hh}`); s.setAttribute('width', w); s.setAttribute('height', hh); s.innerHTML = inner; return s; };

// paper shapes (SVG markup in a 900-wide layer). Colours are flat paper tones; seeds vary the silhouettes.
export const shapes = {
  sky(hh = 900, o = {}) { const r = rng(o.seed ?? 4); let stars = ''; for (let i = 0; i < 40; i++) stars += `<circle cx="${(r() * 900).toFixed(0)}" cy="${(r() * hh * 0.7).toFixed(0)}" r="${(1.5 + r() * 3).toFixed(1)}" fill="#FFF6D8" opacity="${(0.5 + r() * 0.5).toFixed(2)}"/>`;
    const top = o.top ?? '#1F2550', bot = o.bottom ?? '#3A2F6B'; return `<defs><linearGradient id="ppsky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${top}"/><stop offset="1" stop-color="${bot}"/></linearGradient></defs><rect x="0" y="0" width="900" height="${hh}" rx="14" fill="url(#ppsky)"/>${o.stars === false ? '' : stars}`; },
  hills(hh = 260, o = {}) { const r = rng(o.seed ?? 2); let d = `M0 ${hh}`; for (let x = 0; x <= 900; x += 150) d += ` Q${x + 75} ${(hh * (0.05 + r() * 0.35)).toFixed(0)} ${x + 150} ${(hh * (0.3 + r() * 0.3)).toFixed(0)}`; return `<path d="${d} L900 ${hh} Z" fill="${o.color ?? '#4C9A6A'}"/>`; },
  pines(hh = 240, o = {}) { const r = rng(o.seed ?? 7), n = o.count ?? 9; let g = ''; for (let i = 0; i < n; i++) { const x = 30 + (i / (n - 1)) * 840 + (r() - 0.5) * 40, th = hh * (0.55 + r() * 0.45), w = th * 0.45; g += `<path d="M${x} ${hh - th} L${x + w / 2} ${hh} L${x - w / 2} ${hh} Z" fill="${i % 2 ? (o.color ?? '#2F7552') : (o.color2 ?? '#3D8C60')}"/>`; } return g; },
  house(hh = 300, o = {}) { const x = o.x ?? 450, w = o.w ?? 300, wall = o.wall ?? '#F5EEDF', roof = o.roof ?? '#D9534F', bh = hh * 0.55;
    return `<rect x="${x - w / 2}" y="${hh - bh}" width="${w}" height="${bh}" fill="${wall}"/><path d="M${x - w / 2 - 24} ${hh - bh + 6} L${x} ${hh - bh - hh * 0.38} L${x + w / 2 + 24} ${hh - bh + 6} Z" fill="${roof}"/><rect x="${x - 36}" y="${hh - 110}" width="72" height="110" rx="8" fill="#8A5A3C"/><rect x="${x - w / 2 + 34}" y="${hh - bh + 34}" width="66" height="56" rx="6" fill="#FFD66E"/><rect x="${x + w / 2 - 100}" y="${hh - bh + 34}" width="66" height="56" rx="6" fill="#FFD66E"/>`; },
  city(hh = 320, o = {}) { const r = rng(o.seed ?? 9); let g = '', x = 0; while (x < 900) { const w = 70 + r() * 90, bh = hh * (0.4 + r() * 0.6); g += `<rect x="${x.toFixed(0)}" y="${(hh - bh).toFixed(0)}" width="${w.toFixed(0)}" height="${bh.toFixed(0)}" fill="${r() > 0.5 ? (o.color ?? '#5B4E8C') : (o.color2 ?? '#6D60A0')}"/>`; for (let wy = hh - bh + 20; wy < hh - 20; wy += 38) for (let wx = x + 14; wx < x + w - 20; wx += 30) if (r() > 0.45) g += `<rect x="${wx.toFixed(0)}" y="${wy.toFixed(0)}" width="12" height="16" fill="#FFE08A"/>`; x += w + 8; } return g; },
  grass(hh = 120, o = {}) { let d = `M0 ${hh}`; for (let x = 0; x <= 900; x += 30) d += ` L${x} ${hh * 0.35 + (x / 30 % 2) * 26} L${x + 15} ${hh * 0.15}`; return `<path d="${d} L900 ${hh} Z" fill="${o.color ?? '#6DB37E'}"/>`; },
};
export const sign = (text) => h('div', { class: 'pp-sign', html: md(text) });
export const banner = (text) => h('div', { class: 'pp-banner', html: md(text) });
// paper moon / cloud / sun to hang on threads
export const moon = (o = {}) => svgWrap(`<line x1="70" y1="-400" x2="70" y2="6" stroke="#E8E0CC" stroke-width="3"/><path d="M110 70 A60 60 0 1 1 60 10 A48 48 0 1 0 110 70 Z" fill="${o.color ?? '#FFE8A3'}"/>`, 140, 140);
export const cloud = (o = {}) => svgWrap(`<line x1="${o.w ?? 220}" y1="-300" x2="${(o.w ?? 220) / 2}" y2="10" stroke="#E8E0CC" stroke-width="3" transform="translate(${-(o.w ?? 220) / 2} 0)"/><path d="M20 90 Q10 50 50 50 Q60 10 110 25 Q150 0 175 45 Q215 45 205 90 Z" fill="${o.color ?? '#F5EEDF'}"/>`, o.w ?? 220, 100);

export function book(s, o = {}) {
  const world = h('div', { class: 'pp-world', 'data-deco': '' }), bk = h('div', { class: 'pp-book' }), stage = h('div', { class: 'pp-stage' });
  bk.append(h('div', { class: 'pp-cover' }), h('div', { class: 'pp-page l' }), h('div', { class: 'pp-page r' }), stage); world.appendChild(bk);
  if (o.y != null) bk.style.top = o.y + 'px';
  s.add(world, { x: 0, y: 0, anchor: 'tl', z: o.z ?? 1 });
  const api = {
    world, stage,
    // a layer standing at `depth` px from the back edge of the page (0 = back, 360 = front). content = SVG markup or element
    layer(content, l = {}) {
      const hh = l.h ?? 300, depth = l.depth ?? 200;
      const el = h('div', { class: 'pp-layer', style: { top: (depth - hh) + 'px', height: hh + 'px' } }, typeof content === 'string' ? svgWrap(content, 900, hh) : content);
      if (typeof content !== 'string') { el.style.display = 'flex'; el.style.justifyContent = 'center'; el.style.alignItems = l.align === 'top' ? 'flex-start' : l.align === 'middle' ? 'center' : 'flex-end'; }
      stage.appendChild(el); const n = s.node(el); n.base({ rx: -TILT }); n.__usesT = true;
      if (l.at != null) { n.from(l.at, { rx: 0 }, { dur: l.dur ?? 0.9, ease: l.ease ?? 'pop' }); s.sfx(l.at, 'pop', { gain: 0.5 }); }
      return n;
    },
    // hang an element on a thread above the book (screen coords); it drops in and sways
    hang(elx, g = {}) { const n = s.add(h('div', { 'data-deco': '' }, elx), { x: g.x ?? 760, y: g.y ?? 420, anchor: 'tc', z: 2 }); n.origin('50% -300px'); n.idle('sway', { angle: g.sway ?? 3, period: g.period ?? 3.4, phase: g.phase ?? 0 }); if (g.at != null) n.from(g.at, { y: -700 }, { dur: 1.0, ease: 'bouncy' }); return n; },
  };
  return api;
}
export function install(E) { }
