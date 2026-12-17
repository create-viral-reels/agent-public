// Cinematic 3D kit (three.js). import * as c3 from '/blz/styles/cinematic-3d/kit.js'
//   const W = c3.stage(s)                       dark reflective stage, warm key spot, cool rim, bloom
//   c3.bars(W, [[x, y, z, at], ...])            gold bars that drop in with a thud (c3.pyramid(...) builds a 3-2-1 stack)
//   c3.coins(W, {at, count, area})              a rain of gold coins that spin, land and settle
//   c3.hero(W, mesh, {at})                       any mesh on a slow turntable (or c3.coin() as a hero)
//   c3.letterbox(s, {at, h})                    cinema bars (put in a layer:'over' scene)
import { world3d, THREE } from '/blz/engine/three-kit.js';
import { h, md } from '/blz/engine/dom.js';
import { rng, clamp, ease } from '/blz/engine/core.js';

export const GOLD = 0xF2C14E;
export const gold = (o = {}) => new THREE.MeshStandardMaterial({ color: o.color ?? GOLD, metalness: 1, roughness: o.rough ?? 0.2, envMapIntensity: o.env ?? 1.2 });

export function stage(s, o = {}) {
  const W = world3d(s, { cam: o.cam ?? [9, 3.2, 20], target: o.target ?? [0, 2.0, 0], fov: o.fov ?? 30, shadows: true, bg: o.bg ?? '#050505', fog: [o.bg ?? 0x050505, 16, 42],
    bloom: o.bloom === false ? null : { strength: o.bloom ?? 0.45, radius: 0.5, threshold: 0.82 }, envIntensity: o.env ?? 0.8, exposure: o.exposure ?? 1.0, scale: o.scale ?? 1 });
  const floor = new THREE.Mesh(new THREE.CircleGeometry(60, 64), new THREE.MeshStandardMaterial({ color: 0x070707, metalness: 0, roughness: 0.88, envMapIntensity: 0.08 }));
  floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; W.add(floor);
  const key = new THREE.SpotLight(0xffe2b0, o.key ?? 900, 80, 0.45, 0.6, 1.5); key.position.set(5, 16, 9); key.target.position.set(0, 0.5, 0);
  key.castShadow = true; key.shadow.mapSize.set(2048, 2048); key.shadow.bias = -0.0002; key.shadow.radius = 6; W.add(key, key.target);
  const rim = new THREE.DirectionalLight(0x9fb8ff, o.rim ?? 0.9); rim.position.set(-7, 6, -9); W.add(rim);
  W.add(new THREE.HemisphereLight(0x2a2a35, 0x000000, 0.5));
  W.shake = (at, amp = 0.08, dur = 0.35) => { const t0 = s.at(at); W.every((t) => { const u = (t - t0) / dur; if (u < 0 || u > 1) return; const a = amp * (1 - u); W.camera.position.x += Math.sin(t * 90) * a; W.camera.position.y += Math.cos(t * 77) * a; }); return W; };
  return W;
}
// a gold bar (trapezoid profile, bevelled)
export function barGeometry(o = {}) {
  const b = (o.w ?? 1.6) / 2, t = (o.top ?? 1.22) / 2, hh = o.h ?? 0.5, L = o.length ?? 3.0, sh = new THREE.Shape();
  sh.moveTo(-b, 0); sh.lineTo(b, 0); sh.lineTo(t, hh); sh.lineTo(-t, hh); sh.closePath();
  const g = new THREE.ExtrudeGeometry(sh, { depth: L, bevelEnabled: true, bevelThickness: 0.05, bevelSize: 0.05, bevelSegments: 3, curveSegments: 1 });
  g.translate(0, 0, -L / 2); g.computeVertexNormals(); return g;
}
// bars dropping into place: spots [[x, y, z, at, rotY]]. Each lands with a thud (and a small camera shake)
export function bars(W, spots, o = {}) {
  const geo = barGeometry(o), mat = gold(o), s = W.node.scene;
  return spots.map(([x, y, z, at, ry]) => {
    const m = new THREE.Mesh(geo, mat); m.castShadow = true; m.receiveShadow = true; m.rotation.y = ry ?? 0; W.add(m);
    const t0 = s.at(at), fall = o.fall ?? 0.42, drop = o.drop ?? 7;
    W.every((t) => { const u = (t - t0) / fall; m.visible = u >= 0; if (u < 0) return; const k = clamp(u); let yy = y + drop * (1 - k * k); if (u > 1) yy = y + Math.max(0, Math.sin(Math.min(1, (u - 1) * 3) * Math.PI) * 0.07 * Math.exp(-(u - 1) * 4)); m.position.set(x, yy, z); });
    s.sfx(t0 + fall, 'thump', { gain: 0.9 }); s.sfx(t0 + fall, 'impact', { gain: 0.35 }); if (o.shake !== false) W.shake(t0 + fall, 0.06);
    return m;
  });
}
// a 3-2-1 pyramid of bars centred at (x, z), starting at `at`, one every `gap` seconds
export function pyramid(W, at, o = {}) {
  const s = W.node.scene, t = s.at(at), gap = o.gap ?? 0.32, w = (o.w ?? 1.6) + 0.12, hh = (o.h ?? 0.5) + 0.06, X = o.x ?? 0, Z = o.z ?? 0, rows = o.rows ?? 3; const spots = []; let k = 0;
  for (let r = 0; r < rows; r++) { const n = rows - r; for (let i = 0; i < n; i++) spots.push([X + (i - (n - 1) / 2) * w, r * hh, Z, t + (k++) * gap]); }
  return bars(W, spots, o);
}
// one coin (lying flat, axis up)
export function coin(o = {}) {
  const g = new THREE.Group(), R = o.r ?? 0.55, mat = gold({ rough: 0.18 }), inner = gold({ rough: 0.38, color: 0xE8B440 });
  const body = new THREE.Mesh(new THREE.CylinderGeometry(R, R, 0.12, 64), mat); body.castShadow = true; g.add(body);
  const face = new THREE.Mesh(new THREE.CylinderGeometry(R * 0.78, R * 0.78, 0.125, 64), inner); g.add(face);
  const rim = new THREE.Mesh(new THREE.TorusGeometry(R * 0.86, 0.025, 8, 64), mat); rim.rotation.x = Math.PI / 2; rim.position.y = 0.065; g.add(rim);
  const rim2 = rim.clone(); rim2.position.y = -0.065; g.add(rim2);
  return g;
}
// a rain of coins that tumble, land on the floor and settle. o: {at, count, spread (s), area: [x0, x1, z0, z1], avoid: [x0, x1, z0, z1], seed}
export function coins(W, o = {}) {
  const s = W.node.scene, r = rng(o.seed ?? 11), n = o.count ?? 26, t0 = s.at(o.at ?? 0), A = o.area ?? [-6, 6, -3, 4], X = o.avoid ?? [-2.8, 2.8, -1.9, 1.9], g = 22;
  const list = [];
  for (let i = 0; i < n; i++) {
    let x, z; do { x = A[0] + r() * (A[1] - A[0]); z = A[2] + r() * (A[3] - A[2]); } while (x > X[0] && x < X[1] && z > X[2] && z < X[3]);
    const c = coin(); W.add(c); const d = t0 + r() * (o.spread ?? 1.6), y0 = 10 + r() * 4, tl = Math.sqrt(2 * (y0 - 0.06) / g), sx = (r() - 0.5) * 14, sz = (r() - 0.5) * 10, ry = r() * 6;
    list.push({ c, x, z, d, y0, tl, sx, sz, ry });
    s.sfx(d + tl, 'coin', { gain: 0.25 + r() * 0.2, pan: x / 8 });
  }
  W.every((t) => { for (const k of list) { const u = t - k.d; k.c.visible = u >= 0; if (u < 0) continue;
    if (u < k.tl) { k.c.position.set(k.x, k.y0 - 0.5 * g * u * u, k.z); k.c.rotation.set(k.sx * u, k.ry, k.sz * u); }
    else { const v = u - k.tl, b = 0.5 * Math.exp(-v * 5) * Math.abs(Math.sin(v * 12)); k.c.position.set(k.x, 0.06 + b, k.z); const f = Math.exp(-v * 7); k.c.rotation.set(Math.sin(v * 18) * 0.5 * f, k.ry, Math.cos(v * 15) * 0.4 * f); } } });
  return list;
}
// put any object on a slow turntable that rises into place at `at`
export function hero(W, obj, o = {}) {
  const s = W.node.scene, t0 = s.at(o.at ?? 0), y = o.y ?? 1.5; W.add(obj);
  W.every((t) => { const u = clamp((t - t0) / (o.dur ?? 1.4)); obj.visible = t >= t0; obj.position.set(o.x ?? 0, y - (1 - ease('glide')(u)) * 2, o.z ?? 0); obj.rotation.y = (t - t0) * (o.spin ?? 0.7); if (o.tilt != null) obj.rotation.x = o.tilt; });
  return obj;
}
// cinema bars top and bottom (put them in a layer:'over' scene)
export function letterbox(s, o = {}) {
  const H = o.h ?? 150, t = s.at(o.at ?? 0);
  const top = s.add(h('div', { class: 'c3-bar', style: { height: H + 'px' } }), { x: 540, y: H / 2, z: 30 }), bot = s.add(h('div', { class: 'c3-bar', style: { height: H + 'px' } }), { x: 540, y: 1920 - H / 2, z: 30 });
  top.fromTo(t, { y: -H }, { y: 0 }, { dur: 0.8, ease: 'glide' }); bot.fromTo(t, { y: H }, { y: 0 }, { dur: 0.8, ease: 'glide' });
  return { top, bot };
}
export const kicker = (t) => h('div', { class: 'c3-kicker', text: t });
export const sub = (t) => h('div', { class: 'c3-sub', html: md(t) });
export const tag = (t) => h('div', { class: 'c3-tag', text: t });
export function install(E) { }
