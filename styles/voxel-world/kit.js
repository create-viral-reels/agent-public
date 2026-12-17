// Voxel World kit (three.js). import * as vx from '/blz/styles/voxel-world/kit.js'
//   const W = vx.world(s)            camera, lights, soft shadows on a pastel sky
//   const V = vx.voxels(W)           block builder (blocks drop in with a bounce at their own time)
//   vx.island(V, {r, at}); vx.house(V, x, z, {at, roof}); vx.tree(V, x, z, {at}); vx.person(W, path, {at, shirt})
//   W.label(vx.label('Café'), [x, y, z])
import { world3d, lights, THREE, RoundedBoxGeometry } from '/blz/engine/three-kit.js';
import { rng, clamp, ease } from '/blz/engine/core.js';
import { h } from '/blz/engine/dom.js';

export const PAL = { grass: '#7BC86C', grass2: '#6DBB5F', dirt: '#B07A4E', dirt2: '#9A6842', stone: '#BDB7AE', water: '#5EC4E8', water2: '#7FD3F0', wood: '#8A5A3B', leaf: '#4FAF5A', leaf2: '#7BD36B', roof: '#E4604E', roof2: '#F2A541', roof3: '#6C8CE8', wall: '#F4EBDD', wall2: '#FFE2B8', glass: '#A9DDF3', door: '#7A4A2E', path: '#EBD7AE', flower: '#FF8FB1', cloud: '#FFFFFF' };

// the world: transparent WebGL over the CSS sky, soft shadows, slow orbit. o: world3d options + {orbit}
export function world(s, o = {}) {
  const W = world3d(s, { cam: [26, 21, 26], target: [0, 2.6, 0], fov: 34, shadows: true, transparent: true, envIntensity: 0.45, exposure: 1.05, ...o });
  lights(W, { shadows: true, key: 2.4, ambient: 1.1, sky: 0xdff2ff, ground: 0xd9b48a, keyPos: [10, 18, 6], shadowSize: 14 });
  if (o.orbit !== false) W.orbit({ speed: o.speed ?? 0.11, phase: o.phase ?? 0 });
  return W;
}

// instanced rounded voxels. Each block: add(x, y, z, colour, at). It drops from `drop` blocks above with a bounce.
export function voxels(W, o = {}) {
  const max = o.max ?? 6000, geo = new RoundedBoxGeometry(1, 1, 1, 2, o.round ?? 0.09);
  const mesh = new THREE.InstancedMesh(geo, new THREE.MeshStandardMaterial({ roughness: 0.82, metalness: 0 }), max);
  mesh.castShadow = true; mesh.receiveShadow = true; mesh.count = 0; mesh.frustumCulled = false; W.add(mesh);
  const list = [], m = new THREE.Matrix4(), q = new THREE.Quaternion(), sc = new THREE.Vector3(), p = new THREE.Vector3(), col = new THREE.Color(), pop = ease('pop');
  let dirtyCol = true;
  const api = { mesh, list,
    add(x, y, z, color, at = 0, drop = o.drop ?? 5) { const i = list.length; if (i >= max) return api; list.push({ x, y, z, at, drop }); col.set(color); mesh.setColorAt(i, col); mesh.count = list.length; dirtyCol = true; return api; },
    // a filled box of blocks (x0..x0+w-1, y0.., z0..), appearing bottom-up row by row from `at`
    box(x0, y0, z0, w, hh, d, color, at = 0, step = 0.05) { for (let y = 0; y < hh; y++) for (let x = 0; x < w; x++) for (let z = 0; z < d; z++) api.add(x0 + x, y0 + y, z0 + z, typeof color === 'function' ? color(x, y, z) : color, at + y * step * 2 + (x + z) * step * 0.25); return api; },
  };
  W.every((t) => {
    for (let i = 0; i < list.length; i++) {
      const v = list[i], u = (t - v.at) / 0.42;
      if (u <= 0) { sc.setScalar(0.0001); p.set(v.x, v.y, v.z); }
      else { const k = clamp(u); sc.setScalar(0.55 + 0.45 * Math.min(1, k * 2)); p.set(v.x, v.y + v.drop * (1 - pop(k)), v.z); }
      m.compose(p, q, sc); mesh.setMatrixAt(i, m);
    }
    mesh.instanceMatrix.needsUpdate = true; if (dirtyCol && mesh.instanceColor) { mesh.instanceColor.needsUpdate = true; dirtyCol = false; }
  });
  return api;
}

// a floating island: grass top, dirt layers tapering underneath. Grows from the centre out. o: {r, depth, at, seed, holes: [[x, z]] (water)}
export function island(V, o = {}) {
  const R = o.r ?? 7, r = rng(o.seed ?? 4), at = o.at ?? 0, D = o.depth ?? 4, water = new Set((o.water ?? []).map(([x, z]) => x + ',' + z));
  for (let y = 0; y > -D - 1; y--) {
    const rr = R - (-y) * (R / (D + 1.2));
    for (let x = -R; x <= R; x++) for (let z = -R; z <= R; z++) {
      const d = Math.hypot(x, z), jag = (r() - 0.5) * 1.1; if (d > rr + jag * (y === 0 ? 0.35 : 1)) continue;
      const isW = y === 0 && water.has(x + ',' + z);
      V.add(x, isW ? -0.25 : y, z, y === 0 ? (isW ? (r() < 0.5 ? PAL.water : PAL.water2) : (r() < 0.55 ? PAL.grass : PAL.grass2)) : (r() < 0.5 ? PAL.dirt : PAL.dirt2), at + d * 0.045 + (-y) * 0.06, 4);
    }
  }
}
// a little house at (x, z) on the island top (y = 1). o: {w, d, h, wall, roof, at, door: 'z'|'x'}
export function house(V, x, z, o = {}) {
  const w = o.w ?? 3, d = o.d ?? 3, hh = o.h ?? 3, at = o.at ?? 0, wall = o.wall ?? PAL.wall, roof = o.roof ?? PAL.roof;
  for (let y = 0; y < hh; y++) for (let i = 0; i < w; i++) for (let j = 0; j < d; j++) {
    const front = j === d - 1, mid = i === Math.floor(w / 2);
    let c = wall; if (front && mid && y === 0) c = PAL.door; else if (front && y === 1 && !mid) c = PAL.glass; else if (i === 0 && y === 1 && j === 1) c = PAL.glass;
    V.add(x + i, 1 + y, z + j, c, at + y * 0.12 + (i + j) * 0.015, 5);
  }
  // stepped roof
  for (let k = 0; k <= Math.ceil(Math.min(w, d) / 2); k++) for (let i = -1 + k; i <= w - k; i++) for (let j = -1 + k; j <= d - k; j++) V.add(x + i, 1 + hh + k, z + j, roof, at + hh * 0.12 + 0.1 + k * 0.12, 5);
}
export function tree(V, x, z, o = {}) {
  const at = o.at ?? 0, hh = o.h ?? 2; for (let y = 0; y < hh; y++) V.add(x, 1 + y, z, PAL.wood, at + y * 0.08, 4);
  for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (let y = 0; y < 2; y++) if (!(Math.abs(i) + Math.abs(j) === 2 && y === 1)) V.add(x + i, 1 + hh + y, z + j, (i + j + y) % 2 ? PAL.leaf : PAL.leaf2, at + 0.2 + y * 0.1, 4);
  V.add(x, 3 + hh, z, PAL.leaf2, at + 0.45, 4);
}
// a path of flat stones / flowers: cells [[x, z]]
export const path = (V, cells, at = 0, color = PAL.path) => cells.forEach(([x, z], i) => V.add(x, 0.55, z, color, at + i * 0.04, 3));
// a drifting voxel cloud
export function cloud(W, x, y, z, o = {}) {
  const g = new THREE.Group(), geo = new RoundedBoxGeometry(1, 1, 1, 2, 0.2), mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1 });
  for (const [a, b, c] of [[0, 0, 0], [1, 0, 0], [-1, 0, 0], [0, 0, 1], [1, 0, 1], [0, 1, 0], [2, 0, 1], [-1, 0, 1]]) { const m = new THREE.Mesh(geo, mat); m.position.set(a, b, c); g.add(m); }
  g.scale.setScalar(o.size ?? 1.2); W.add(g);
  W.every((t) => { g.position.set(x + Math.sin(t * 0.25 + (o.phase ?? 0)) * 1.5, y + Math.sin(t * 0.6 + (o.phase ?? 0)) * 0.2, z); });
  return g;
}
// a tiny blocky person walking a closed loop of points [[x, z], ...] on the island top. o: {shirt, pants, skin, hair, speed, at}
export function person(W, loop, o = {}) {
  const g = new THREE.Group(), M = (c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.8 }), B = (w, hh, d, c, x, y, z) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, hh, d), M(c)); m.position.set(x, y, z); m.castShadow = true; g.add(m); return m; };
  const legL = B(0.22, 0.5, 0.24, o.pants ?? '#3B4A6B', -0.13, 0.25, 0), legR = B(0.22, 0.5, 0.24, o.pants ?? '#3B4A6B', 0.13, 0.25, 0);
  B(0.56, 0.55, 0.32, o.shirt ?? '#E4604E', 0, 0.78, 0);
  const armL = B(0.16, 0.48, 0.18, o.skin ?? '#F2C6A0', -0.37, 0.8, 0), armR = B(0.16, 0.48, 0.18, o.skin ?? '#F2C6A0', 0.37, 0.8, 0);
  B(0.42, 0.42, 0.42, o.skin ?? '#F2C6A0', 0, 1.27, 0); B(0.46, 0.14, 0.46, o.hair ?? '#3A2A20', 0, 1.5, 0);
  g.scale.setScalar(o.scale ?? 1.25); W.add(g);
  const pts = loop.map(([x, z]) => new THREE.Vector3(x, 0.5, z)); const curve = new THREE.CatmullRomCurve3(pts, true); const L = curve.getLength(), sp = o.speed ?? 1.1, t0 = o.at ?? 0;
  W.every((t) => {
    const show = t >= t0; g.visible = show; if (!show) return;
    const u = (((t - t0) * sp / L) + (o.phase ?? 0)) % 1, p = curve.getPointAt(u), tg = curve.getTangentAt(u);
    g.position.copy(p); g.rotation.y = Math.atan2(tg.x, tg.z); const sw = Math.sin((t - t0) * 9) * 0.6;
    legL.rotation.x = sw; legR.rotation.x = -sw; armL.rotation.x = -sw * 0.8; armR.rotation.x = sw * 0.8; g.position.y = 0.5 + Math.abs(Math.sin((t - t0) * 9)) * 0.06;
  });
  return g;
}
// a floating HTML label (pin it with W.label(vx.label('Café'), [x, y, z]))
export const label = (text, color = PAL.roof) => h('div', { class: 'vx-label', style: { '--c': color } }, h('i'), h('span', { text }));
export const chip = (text) => h('div', { class: 'vx-chip', text });
export function install(E) { }
