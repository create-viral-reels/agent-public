// Showroom 3D kit (pure CSS 3D, so posters stay live, crisp DOM). import * as sr from '/blz/styles/showroom-3d/kit.js'
//   const W = sr.world(s);  const ex = W.exhibit(0, sr.number(1, 'Style'));  W.focus(at, 0)  W.focus(at2, 1)
import { h, md } from '/blz/engine/dom.js';
import { icon } from '/blz/engine/icons.js';

export const pill = (t) => h('div', { class: 'sr-pill', html: md(t) });
// poster contents
export const number = (n, label = 'Style') => h('div', { class: 'sr-num' }, h('b', { text: String(n).padStart(2, '0') }), h('small', { text: label.toUpperCase() }), h('i'));
export const preview = (eyebrow, big, o = {}) => h('div', { class: 'sr-pv', style: { background: o.bg, color: o.color } }, h('h6', { text: eyebrow }), h('div', { class: 'big', html: md(big), style: { color: o.color } }), o.icon && icon(o.icon, { size: 160, stroke: 1.6, color: o.iconColor ?? '#151515' }), o.extra);

function box(w, hh, d) { // CSS cube: front, top, right, left faces
  const el = h('div', { class: 'sr-box', style: { width: w + 'px', height: hh + 'px' } });
  const f = (cls, ww, hh2, tf, extra = {}) => el.appendChild(h('div', { class: 'sr-face ' + cls, style: { width: ww + 'px', height: hh2 + 'px', transform: tf, ...extra } }));
  f('sr-front', w, hh, `translateZ(${d / 2}px)`);
  f('sr-top', w, d, `translateY(${-d / 2}px) rotateX(90deg)`);
  f('sr-side', d, hh, `translateX(${w - d / 2}px) rotateY(90deg)`);
  f('sr-side', d, hh, `translateX(${-d / 2}px) rotateY(-90deg)`);
  return el;
}
export function world(s, o = {}) {
  const spacing = o.spacing ?? 820, floorY = o.floorY ?? 1660;
  const worldEl = h('div', { class: 'sr-world', 'data-deco': '' }), stage = h('div', { class: 'sr-stage' }); worldEl.appendChild(stage);
  s.add(worldEl, { x: 0, y: 0, anchor: 'tl', z: o.z ?? 0 });   // titles added later sit above the 3D world
  const cam = s.node(stage); cam.__usesT = true;
  const exs = [];
  const api = {
    el: worldEl, cam, spacing,
    // exhibit i: plinth + acrylic base + lime strip + poster with your content
    exhibit(i, content, e = {}) {
      const pw = e.pw ?? 300, ph = e.ph ?? 380, pd = e.pd ?? 300, postW = e.w ?? 520, postH = e.h ?? 680;
      const ex = h('div', { class: 'sr-ex', style: { left: (540 + i * spacing) + 'px', top: floorY + 'px', width: 0, height: 0 } });
      const sh = h('div', { class: 'sr-floorshadow', style: { width: pw * 1.9 + 'px', height: pd * 1.2 + 'px', left: -pw * 0.95 + 'px', top: -pd * 0.6 + 'px', transform: 'rotateX(90deg)' } });
      const bx = box(pw, ph, pd); bx.style.left = -pw / 2 + 'px'; bx.style.top = -ph + 'px';
      const base = box(pw * 0.9, 24, pd * 0.5); base.style.left = -pw * 0.45 + 'px'; base.style.top = -(ph + 24) + 'px'; [...base.children].forEach(c => { c.style.background = '#2B2B2B'; });
      const strip = h('div', { class: 'sr-strip', style: { width: pw * 0.9 + 'px', left: -pw * 0.45 + 'px', top: -(ph + 30) + 'px', transform: `translateZ(${pd * 0.25 + 1}px)` } });
      const poster = h('div', { class: 'sr-poster', style: { width: postW + 'px', height: postH + 'px', left: -postW / 2 + 'px', top: -(ph + 24 + postH) + 'px', transform: `rotateX(-5deg)` } }, content);
      ex.append(sh, bx, base, strip, poster); stage.appendChild(ex);
      const n = s.node(ex), pn = s.node(poster); exs.push({ n, pn, i });
      return { node: n, poster: pn, el: ex, posterEl: poster };
    },
    // floating tiles around the stage (decor)
    tiles(list = [[-400, 700, -200, false], [430, 620, -400, true], [-300, 1180, 150, false], [460, 1060, 80, false]], i = 0) {
      return list.map(([dx, y, z, lime], k) => { const t = h('div', { class: 'sr-tile' + (lime ? ' lime' : '') }); t.style.left = (540 + i * spacing + dx) + 'px'; t.style.top = y + 'px'; stage.appendChild(t);
        const n = s.node(t); n.base({ z, rx: 55, rotate: 20 + k * 30 }); n.idle('float', { amp: 18, period: 4 + k, phase: k * 0.2, rot: 6 }); return n; });
    },
    // move the camera to exhibit i (dolly + slight orbit). first call can be instant with {dur: 0}
    focus(at, i, f = {}) { const t = s.at(at); const p = { x: -(i * spacing) + (f.dx ?? 0), y: f.dy ?? -120, z: f.z ?? 0, ry: f.ry ?? 0, rx: f.rx ?? 0 };
      if (f.dur === 0) cam.set(t, p); else cam.to(t, p, { dur: f.dur ?? 1.4, ease: f.ease ?? 'glide' }); return api; },
  };
  cam.base({ x: 0, y: -120, z: 0 });
  return api;
}
export function install(E) { }
