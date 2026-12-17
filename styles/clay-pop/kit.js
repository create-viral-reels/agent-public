// Clay Pop kit. import * as cp from '/blz/styles/clay-pop/kit.js'
// Plasticine 3D (three.js): soft matte "clay" with fingerprints and lumps, squash-and-stretch, animated on twos (12 fps)
// like real stop-motion, contact shadows, on a pastel HTML backdrop. Text on objects is a canvas texture (any script).
import { world3d, lights, THREE, RoundedBoxGeometry } from '/blz/engine/three-kit.js';
import { h, md } from '/blz/engine/dom.js';
import { clamp, ease, rng } from '/blz/engine/core.js';

try { await Promise.all([document.fonts.load('900 100px Nunito'), document.fonts.load('900 100px Nunito', '₹')]); } catch { }
const RAD = Math.PI / 180;
export const PAL = { peach: '#FFB59A', coral: '#FF7B6B', butter: '#FFD966', mint: '#8FE3C0', sky: '#8CC8FF', lilac: '#C3A6FF', cream: '#FFF3E0', ink: '#2B2340',
  pink: '#FF9EC4', leaf: '#6CCB5F', gold: '#F5B83D', white: '#FFFDF8', brown: '#B07A4F', terracotta: '#C8663B', chai: '#C68B59', orange: '#F4A21D', red: '#E5484D', blue: '#4E7CF6' };
export const SKIN = { light: '#F2C9A8', medium: '#DFA67E', brown: '#B97D55', dark: '#7E5236' };
const shade = (hex, k) => { const c = new THREE.Color(hex); c.multiplyScalar(k); return '#' + c.getHexString(); };

// ── clay surface: fingerprints, tool marks and soft dents (one shared bump texture) ──
let BUMP = null;
function bump() {
  if (BUMP) return BUMP;
  const S = 512, c = document.createElement('canvas'); c.width = c.height = S; const g = c.getContext('2d'), r = rng(42);
  g.fillStyle = '#808080'; g.fillRect(0, 0, S, S);
  const wrap = (fn) => { for (const dx of [-S, 0, S]) for (const dy of [-S, 0, S]) { g.save(); g.translate(dx, dy); fn(); g.restore(); } };   // seamless tiling
  for (let i = 0; i < 220; i++) { const x = r() * S, y = r() * S, rad = 8 + r() * 46, v = r() < 0.5 ? 96 : 160; wrap(() => { const gr = g.createRadialGradient(x, y, 0, x, y, rad); gr.addColorStop(0, `rgba(${v},${v},${v},.30)`); gr.addColorStop(1, 'rgba(128,128,128,0)'); g.fillStyle = gr; g.fillRect(x - rad, y - rad, rad * 2, rad * 2); }); }
  g.lineCap = 'round';
  for (let k = 0; k < 12; k++) { const x = r() * S, y = r() * S, a0 = r() * 6.28, span = 1.4 + r() * 1.8; wrap(() => { for (let j = 0; j < 10; j++) { const v = j % 2 ? 150 : 104; g.strokeStyle = `rgba(${v},${v},${v},.55)`; g.lineWidth = 1.7; g.beginPath(); g.arc(x, y, 7 + j * 4.6, a0, a0 + span); g.stroke(); } }); }
  for (let i = 0; i < 140; i++) { const x = r() * S, y = r() * S, a = r() * 6.28, l = 6 + r() * 20, v = r() < 0.5 ? 98 : 158, w = 1 + r() * 2.4; wrap(() => { g.strokeStyle = `rgba(${v},${v},${v},.42)`; g.lineWidth = w; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke(); }); }
  BUMP = new THREE.CanvasTexture(c); BUMP.wrapS = BUMP.wrapT = THREE.RepeatWrapping; BUMP.repeat.set(2, 2); BUMP.colorSpace = THREE.NoColorSpace; BUMP.anisotropy = 4;
  return BUMP;
}
// clay material. o: {rough, sheen, bump: false, bumpScale, map, glow, side, opacity}
export function mat(color, o = {}) {
  const p = { color: new THREE.Color(color), roughness: o.rough ?? 0.78, metalness: 0, sheen: o.sheen ?? 0.28, sheenRoughness: 0.7, sheenColor: new THREE.Color(color).lerp(new THREE.Color('#ffffff'), 0.6) };
  if (o.bump !== false) { p.bumpMap = bump(); p.bumpScale = o.bumpScale ?? 1.4; }
  if (o.map) p.map = o.map; if (o.glow) { p.emissive = new THREE.Color(o.glow); p.emissiveIntensity = o.glowStrength ?? 0.8; }
  if (o.side) p.side = o.side; if (o.opacity != null) { p.transparent = true; p.opacity = o.opacity; }
  return new THREE.MeshPhysicalMaterial(p);
}
// low-frequency lumps along the normals (hand-made, never perfect)
export function lumpy(geo, amt = 0.04, seed = 1, freq = 1) {
  const r = rng(seed), D = Array.from({ length: 5 }, () => [new THREE.Vector3(r() - 0.5, r() - 0.5, r() - 0.5).normalize().multiplyScalar((1.6 + r() * 2.6) * freq), r() * 6.28]);
  const pos = geo.attributes.position, nor = geo.attributes.normal, p = new THREE.Vector3(), n = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) { p.fromBufferAttribute(pos, i); n.fromBufferAttribute(nor, i); let s = 0; for (const [v, ph] of D) s += Math.sin(p.dot(v) + ph); p.addScaledVector(n, amt * s / D.length); pos.setXYZ(i, p.x, p.y, p.z); }
  geo.computeVertexNormals(); return geo;
}
const mesh = (geo, color, o = {}) => { const m = new THREE.Mesh(geo, o.material ?? mat(color, o)); m.castShadow = true; m.receiveShadow = true; return m; };
const G = (o = {}) => { const g = new THREE.Group(); if (o.at) g.position.set(...o.at); if (o.scale) g.scale.setScalar(o.scale); if (o.turn) g.rotation.y = o.turn * RAD; return g; };
// canvas texture with text / a symbol (works for Hindi, Tamil, ₹, emoji). o: {bg, ink, size, ring, lh, w, h}
export function textTex(text, o = {}) {
  const W = o.w ?? 512, H = o.h ?? 512, c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d');
  g.fillStyle = o.bg ?? '#ffffff'; g.fillRect(0, 0, W, H);
  if (o.ring) { g.strokeStyle = o.ink; g.lineWidth = W * 0.04; g.beginPath(); g.arc(W / 2, H / 2, Math.min(W, H) * 0.4, 0, 7); g.stroke(); }
  g.fillStyle = o.ink ?? PAL.ink; g.textAlign = 'center'; g.textBaseline = 'middle'; const lines = String(text).split('|');
  const fs = o.size ?? Math.min(H * 0.55 / lines.length, W * 0.9 / Math.max(...lines.map(l => l.trim().length)) * 1.7);
  g.font = `900 ${fs}px Nunito, 'Nirmala UI', 'Segoe UI Emoji', sans-serif`;
  lines.forEach((l, i) => g.fillText(l.trim(), W / 2, H / 2 + (i - (lines.length - 1) / 2) * fs * (o.lh ?? 1.1) + fs * 0.04));
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
// a soft round contact shadow texture
let BLOB = null;
const blobTex = () => { if (BLOB) return BLOB; const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d'), gr = g.createRadialGradient(64, 64, 0, 64, 64, 64); gr.addColorStop(0, 'rgba(60,30,20,.55)'); gr.addColorStop(0.55, 'rgba(60,30,20,.22)'); gr.addColorStop(1, 'rgba(60,30,20,0)'); g.fillStyle = gr; g.fillRect(0, 0, 128, 128); BLOB = new THREE.CanvasTexture(c); return BLOB; };

// ── the world ──
// o: {bg: 'cream'|'peach'|'mint'|'sky'|'lilac'|'butter'|'pink', cam, target, fov, stop: 12 (fps of the clay animation; false = smooth)}
export function world(s, o = {}) {
  s.add(h('div', { class: 'cp-bg ' + (o.bg ?? 'cream') }), { x: 0, y: 0, anchor: 'tl' });
  const W = world3d(s, { transparent: true, shadows: true, cam: o.cam ?? [0, 3.0, 13], target: o.target ?? [0, 1.3, 0], fov: o.fov ?? 30, exposure: o.exposure ?? 1.0, envIntensity: 0.32 });
  W.renderer.toneMapping = THREE.NeutralToneMapping;   // keeps the pastel colours rich (ACES washes them out)
  lights(W, { shadows: true, key: 2.6, rim: 0.55, ambient: 0.62, keyPos: [4.5, 10, 8], shadowSize: 8, ground: 0xb89a88 });
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(80, 80), new THREE.ShadowMaterial({ opacity: 0.16, color: new THREE.Color('#5A3020') })); floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; W.add(floor);
  const stop = o.stop === false ? 0 : (o.stop ?? 12), anims = [];
  const hash = (a, b) => { const x = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return x - Math.floor(x) - 0.5; };
  W.every((t) => { const tq = stop ? Math.floor(t * stop + 1e-6) / stop : t, step = stop ? Math.floor(t * stop + 1e-6) : 0; for (const f of anims) f(tq, t, step, hash); });
  const C = { W, THREE, scene: W.scene, s, anims, stop,
    // add an object (a Group from this kit or any THREE object) and get its animator
    add(obj, f = {}) { W.add(obj); const A = animate(C, obj, f); if (f.shadow !== false) contact(C, obj, f); return A; },
    cam(at, p, tg, f) { W.cam(at, p, tg, f); return C; },
    // an HTML label pinned above a 3D point
    label(el, pos, f = {}) { return W.label(el, pos, f); },
  };
  return C;
}
// contact shadow under an object: shrinks and fades while it is in the air, scales with the object
function contact(C, obj, f = {}) {
  const box = new THREE.Box3().setFromObject(obj), sz = box.getSize(new THREE.Vector3()), w = Math.max(sz.x, sz.z) * (f.shadowSize ?? 1.15) + 0.2;
  const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: blobTex(), transparent: true, depthWrite: false })); m.rotation.x = -Math.PI / 2; m.renderOrder = -1; C.W.add(m);
  const baseY = obj.position.y;
  C.anims.push(() => { const k = obj.visible ? (obj.scale.x + obj.scale.z) / 2 / (obj.userData.s0 || 1) : 0, air = clamp((obj.position.y - baseY) / 2.5); m.position.set(obj.position.x, 0.012, obj.position.z); m.scale.setScalar(Math.max(0.001, w * k * (1 - air * 0.45))); m.material.opacity = (1 - air * 0.7) * (k > 0.01 ? 1 : 0); });
}

// ── the animator: pop / drop / hop / spin / move / turn / squash / out + idle wobble / float / sway (+ wave / nod for buddies) ──
function animate(C, obj, f = {}) {
  const s = C.s, P0 = obj.position.clone(), R0 = obj.rotation.clone(), S0 = obj.scale.clone(), T = [], idx = C.anims.length; obj.userData.s0 = S0.x;
  const tr = (k, at, o) => { T.push({ k, t: at == null ? null : s.at(at), ...o }); return A; };
  const A = {
    obj,
    pop: (at, o = {}) => tr('pop', at, { d: o.dur ?? 0.55 }),
    drop: (at, o = {}) => tr('drop', at, { d: o.dur ?? 0.8, h: o.from ?? 7 }),
    hop: (at, o = {}) => tr('hop', at, { d: o.dur ?? 0.42, n: o.n ?? 1, h: o.height ?? 0.9 }),
    spin: (at, o = {}) => tr('spin', at, { d: o.dur ?? 0.9, turns: o.turns ?? 1 }),
    move: (at, to, o = {}) => tr('move', at, { d: o.dur ?? 0.8, to: new THREE.Vector3(...to), arc: o.arc ?? 0 }),
    turn: (at, deg, o = {}) => tr('turn', at, { d: o.dur ?? 0.5, a: deg * RAD }),
    squash: (at, o = {}) => tr('squash', at, { d: o.dur ?? 0.5, amt: o.amount ?? 0.25 }),
    out: (at, o = {}) => tr('out', at, { d: o.dur ?? 0.35 }),
    wave: (at, o = {}) => tr('wave', at, { d: o.dur ?? 1.4 }),
    nod: (at, o = {}) => tr('nod', at, { d: o.dur ?? 0.8 }),
    wobble: (o = {}) => tr('wobble', null, { amp: o.amp ?? 0.035, sp: o.speed ?? 5, ph: o.phase ?? idx }),
    float: (o = {}) => tr('float', null, { amp: o.amp ?? 0.12, sp: o.speed ?? 1.6, ph: o.phase ?? idx }),
    sway: (o = {}) => tr('sway', null, { amp: o.amp ?? 0.06, sp: o.speed ?? 1.3, ph: o.phase ?? idx }),
  };
  const ud = obj.userData;
  C.anims.push((t, tReal, step, hash) => {
    const p = P0.clone(); let ry = R0.y, rz = R0.z, sx = 1, sy = 1, sz = 1, sc = 1, vis = true, armA = 0, headX = 0;
    for (const k of T) {
      if (k.t != null && t < k.t) { if (k.k === 'pop' || k.k === 'drop') { vis = false; sc = 0; } continue; }
      const u = k.t == null ? 0 : clamp((t - k.t) / k.d);
      if (k.k === 'pop') { sc *= ease('out-back')(u); const j = Math.sin(u * Math.PI * 2.2) * (1 - u) * 0.22; sy *= 1 + j; sx *= 1 - j * 0.6; sz *= 1 - j * 0.6; }
      else if (k.k === 'drop') { const fall = 0.5; if (u < fall) { const v = u / fall; p.y += k.h * (1 - v * v); sy *= 1 + 0.12 * v; sx *= 1 - 0.06 * v; sz *= 1 - 0.06 * v; } else { const v = (u - fall) / (1 - fall), sq = Math.sin(Math.PI * Math.min(1, v * 1.6)) * (1 - v); sy *= 1 - 0.3 * sq; sx *= 1 + 0.18 * sq; sz *= 1 + 0.18 * sq; p.y += 0.35 * Math.max(0, Math.sin(Math.PI * clamp((v - 0.25) / 0.5))) * (1 - v); } }
      else if (k.k === 'hop') { const tot = k.d * k.n, q = clamp((t - k.t) / tot); if (q < 1) { const w = (q * k.n) % 1, air = 4 * w * (1 - w); p.y += k.h * air; sy *= 1 + 0.14 * air; sx *= 1 - 0.07 * air; sz *= 1 - 0.07 * air; const land = Math.max(0, 1 - w / 0.14) + Math.max(0, 1 - (1 - w) / 0.14); sy *= 1 - 0.2 * land; sx *= 1 + 0.12 * land; sz *= 1 + 0.12 * land; } }
      else if (k.k === 'spin') ry += k.turns * Math.PI * 2 * ease('in-out-cubic')(u);
      else if (k.k === 'move') { const e = ease('in-out-cubic')(u); const from = p.clone(); p.lerpVectors(from, k.to, e); p.y += k.arc * 4 * e * (1 - e); }
      else if (k.k === 'turn') ry += k.a * ease('out-back')(u);
      else if (k.k === 'squash') { const q = Math.sin(Math.PI * Math.min(1, u * 2)) * (1 - u); sy *= 1 - k.amt * q; sx *= 1 + k.amt * 0.6 * q; sz *= 1 + k.amt * 0.6 * q; }
      else if (k.k === 'out') { sc *= 1 - ease('in-back')(u); if (u >= 1) vis = false; }
      else if (k.k === 'wave') { if (u < 1) armA = Math.sin(Math.min(1, u * 4) * Math.PI / 2) * (1 - Math.max(0, (u - 0.85) / 0.15)); }
      else if (k.k === 'nod') { if (u < 1) headX = Math.sin(u * Math.PI * 2) * 0.22 * (1 - u); }
      else if (k.k === 'wobble') { const w = Math.sin(t * k.sp + k.ph) * k.amp; sx *= 1 + w; sz *= 1 + w; sy *= 1 - w; }
      else if (k.k === 'float') p.y += Math.sin(t * k.sp + k.ph) * k.amp;
      else if (k.k === 'sway') rz += Math.sin(t * k.sp + k.ph) * k.amp;
    }
    if (C.stop && vis) { p.x += hash(idx, step) * 0.012; p.z += hash(idx + 7, step) * 0.012; ry += hash(idx + 3, step) * 0.012; }   // stop-motion "boil"
    obj.position.copy(p); obj.rotation.y = ry; obj.rotation.z = rz; obj.scale.set(S0.x * sx * sc, S0.y * sy * sc, S0.z * sz * sc); obj.visible = vis && sc > 0.001;
    if (ud.armR) { ud.armR.rotation.z = ud.armR.userData.r0 + armA * 2.3 + (armA > 0 ? Math.sin(tReal * 14) * 0.25 * armA : 0); }
    if (ud.head) ud.head.rotation.x = headX;
  });
  return A;
}

// ── objects (each stands on the floor at y = 0, faces the camera at +z) ──
export function blob(o = {}) { const g = G(o), r = o.r ?? 0.9; const m = mesh(lumpy(new THREE.SphereGeometry(r, 64, 48), o.lump ?? r * 0.07, o.seed ?? 3), o.color ?? PAL.peach); m.position.y = r; g.add(m); return g; }
// a coin with ₹ (or any symbol / number) on the face. o: {symbol, color, r, flat}
export function coin(o = {}) {
  const g = G(o), r = o.r ?? 0.8, th = o.th ?? 0.22, col = o.color ?? PAL.gold;
  const face = textTex(o.symbol ?? '₹', { bg: col, ink: shade(col, 0.72), ring: true, size: o.symbolSize ?? 300 });
  face.center.set(0.5, 0.5); face.rotation = Math.PI / 2;   // the cylinder cap maps u to z and v to x: turn the symbol upright
  const side = mat(col, { rough: 0.5, sheen: 0.25 }), top = mat('#ffffff', { map: face, rough: 0.5, sheen: 0.25 });
  const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, th, 64, 1), [side, top, top]); m.castShadow = m.receiveShadow = true;
  if (o.flat) m.position.y = th / 2; else { m.rotation.x = Math.PI / 2; m.position.y = r; }
  g.add(m); return g;
}
// a stack of flat coins
export function stack(o = {}) { const g = G(o), n = o.n ?? 5; for (let i = 0; i < n; i++) { const c = coin({ flat: true, r: o.r ?? 0.7, color: o.color, symbol: o.symbol }); c.position.set((i % 2 ? 0.04 : -0.03), i * 0.23, (i % 3) * 0.02); c.rotation.y = i * 0.7; g.add(c); } return g; }
// a piggy bank (faces right, turned to three-quarters)
export function piggy(o = {}) {
  const g = G(o), c = o.color ?? PAL.pink, d = shade(c, 0.85), inner = new THREE.Group(); g.add(inner);
  const body = mesh(lumpy(new THREE.SphereGeometry(1, 64, 48), 0.03, 7), c); body.scale.set(1.28, 1, 1.05); body.position.y = 1.2; inner.add(body);
  const snout = mesh(new THREE.CylinderGeometry(0.36, 0.42, 0.34, 40), shade(c, 0.95)); snout.rotation.z = Math.PI / 2; snout.position.set(1.32, 1.18, 0); inner.add(snout);
  for (const z of [-0.12, 0.12]) { const n = mesh(new THREE.SphereGeometry(0.07, 16, 12), shade(c, 0.55), { bump: false }); n.position.set(1.5, 1.2, z); inner.add(n); }
  for (const z of [-0.42, 0.42]) { const e = mesh(lumpy(new THREE.ConeGeometry(0.24, 0.42, 24), 0.015, 3), d); e.position.set(0.55, 2.12, z); e.rotation.set(z > 0 ? 0.35 : -0.35, 0, -0.35); inner.add(e); }
  for (const z of [-0.36, 0.36]) { const e = mesh(new THREE.SphereGeometry(0.1, 20, 16), PAL.ink, { bump: false, rough: 0.3 }); e.position.set(1.0, 1.55, z); inner.add(e); const gl = mesh(new THREE.SphereGeometry(0.035, 12, 10), '#ffffff', { bump: false }); gl.position.set(1.07, 1.6, z + (z > 0 ? 0.04 : -0.04)); inner.add(gl); }
  for (const [x, z] of [[0.62, 0.48], [0.62, -0.48], [-0.62, 0.48], [-0.62, -0.48]]) { const l = mesh(new THREE.CylinderGeometry(0.22, 0.24, 0.42, 28), d); l.position.set(x, 0.21, z); inner.add(l); }
  const tail = mesh(new THREE.TorusGeometry(0.12, 0.045, 12, 28, Math.PI * 1.6), d); tail.position.set(-1.3, 1.35, 0); tail.rotation.y = Math.PI / 2; inner.add(tail);
  const slot = mesh(new RoundedBoxGeometry(0.62, 0.08, 0.14, 2, 0.03), shade(c, 0.45), { bump: false }); slot.position.set(-0.05, 2.17, 0); inner.add(slot);
  g.rotation.y = (o.turn ?? -32) * RAD; return g;
}
// a friendly clay buddy. o: {skin, top, pants, hair: 'short'|'bun'|'long'|'cap'|'none', hairColor, glasses, mustache, bindi}
export function buddy(o = {}) {
  const g = G(o), skin = SKIN[o.skin ?? 'brown'] ?? o.skin, top = o.top ?? PAL.sky, pants = o.pants ?? '#3B4A6B', hair = o.hairColor ?? '#2B1B14';
  for (const x of [-0.27, 0.27]) { const l = mesh(new THREE.CapsuleGeometry(0.2, 0.32, 8, 20), pants); l.position.set(x, 0.36, 0); g.add(l); const sh = mesh(new THREE.SphereGeometry(0.23, 24, 16), PAL.ink, { bump: false }); sh.scale.set(1, 0.6, 1.35); sh.position.set(x, 0.1, 0.06); g.add(sh); }
  const body = mesh(lumpy(new THREE.CapsuleGeometry(0.62, 0.62, 10, 40), 0.02, 5), top); body.position.y = 1.32; g.add(body);
  const arm = (side) => { const pv = new THREE.Group(); pv.position.set(side * 0.6, 1.72, 0); const a = mesh(new THREE.CapsuleGeometry(0.16, 0.52, 8, 20), top); a.position.y = -0.38; pv.add(a); const hd = mesh(new THREE.SphereGeometry(0.17, 24, 16), skin); hd.position.y = -0.74; pv.add(hd); pv.rotation.z = side * 0.18; pv.userData.r0 = pv.rotation.z; g.add(pv); return pv; };
  arm(-1); const armR = arm(1);
  // the head group (nods), with face details
  const head = new THREE.Group(); head.position.y = 2.42; g.add(head);
  const hm = mesh(lumpy(new THREE.SphereGeometry(0.64, 48, 36), 0.015, 9), skin); head.add(hm);
  for (const x of [-0.2, 0.2]) { const e = mesh(new THREE.SphereGeometry(0.075, 16, 12), PAL.ink, { bump: false, rough: 0.25 }); e.position.set(x, 0.08, 0.58); head.add(e); const gl = mesh(new THREE.SphereGeometry(0.025, 8, 8), '#ffffff', { bump: false }); gl.position.set(x + 0.025, 0.11, 0.645); head.add(gl); const ck = mesh(new THREE.SphereGeometry(0.1, 16, 12), '#FF8C8C', { bump: false, opacity: 0.55 }); ck.scale.set(1, 0.6, 0.3); ck.position.set(x * 1.75, -0.1, 0.53); head.add(ck); }
  const smile = mesh(new THREE.TorusGeometry(0.13, 0.03, 8, 24, Math.PI), PAL.ink, { bump: false }); smile.rotation.z = Math.PI; smile.position.set(0, -0.08, 0.6); head.add(smile);
  const hs = o.hair ?? 'short', cap = (k = 1.06) => { const c = mesh(lumpy(new THREE.SphereGeometry(0.66, 40, 24, 0, Math.PI * 2, 0, Math.PI * 0.5), 0.02, 4), o.hair === 'cap' ? (o.capColor ?? PAL.coral) : hair); c.scale.set(k, k, k); c.position.set(0, 0.06, -0.03); c.rotation.x = -0.18; return c; };
  if (hs !== 'none') head.add(cap());
  if (hs === 'bun') { const b = mesh(new THREE.SphereGeometry(0.26, 24, 18), hair); b.position.set(0, 0.62, -0.32); head.add(b); }
  if (hs === 'long') { const b = mesh(lumpy(new THREE.CapsuleGeometry(0.5, 0.5, 8, 24), 0.02, 2), hair); b.scale.set(1.25, 1, 0.55); b.position.set(0, -0.3, -0.36); head.add(b); }
  if (hs === 'cap') { const v = mesh(new THREE.CylinderGeometry(0.5, 0.5, 0.06, 32, 1, false, 0, Math.PI), o.capColor ?? PAL.coral); v.position.set(0, 0.16, 0.42); v.rotation.y = -Math.PI / 2; head.add(v); }
  if (o.glasses) { for (const x of [-0.2, 0.2]) { const r = mesh(new THREE.TorusGeometry(0.13, 0.025, 8, 28), PAL.ink, { bump: false }); r.position.set(x, 0.08, 0.6); head.add(r); } const br = mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.14, 8), PAL.ink, { bump: false }); br.rotation.z = Math.PI / 2; br.position.set(0, 0.1, 0.62); head.add(br); }
  if (o.mustache) { const m = mesh(new THREE.CapsuleGeometry(0.05, 0.22, 6, 12), hair); m.rotation.z = Math.PI / 2; m.position.set(0, -0.02, 0.62); head.add(m); }
  if (o.bindi) { const b = mesh(new THREE.SphereGeometry(0.035, 12, 10), PAL.red, { bump: false }); b.position.set(0, 0.3, 0.6); head.add(b); }
  g.userData.armR = armR; g.userData.head = head; return g;
}
// a phone with a screen (text or emoji). o: {text, bg, ink, color, w, h}
export function phone(o = {}) {
  const g = G(o), w = o.w ?? 1.5, hh = o.h ?? 2.9, body = mesh(new RoundedBoxGeometry(w, hh, 0.24, 6, 0.2), o.color ?? PAL.ink); body.position.y = hh / 2 + 0.02; g.add(body);
  const tex = textTex(o.text ?? '₹', { bg: o.bg ?? '#FFFFFF', ink: o.ink ?? PAL.coral, w: 512, h: Math.round(512 * hh / w) });
  const sc = new THREE.Mesh(new THREE.PlaneGeometry(w * 0.84, hh * 0.86), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.35 })); sc.position.set(0, hh / 2 + 0.02, 0.125); g.add(sc);
  g.userData.screen = sc; return g;
}
// clay bars that grow like dough. returns the group (already animated). o: {at (time), pos: [x, y, z], stagger, dur, colors, height, gap}
export function bars(C, vals, o = {}) {
  const g = G({ at: o.pos, scale: o.scale, turn: o.turn }), n = vals.length, gap = o.gap ?? 1.1, max = Math.max(...vals), H = o.height ?? 3, cols = o.colors ?? [PAL.coral, PAL.butter, PAL.mint, PAL.sky, PAL.lilac];
  vals.forEach((v, i) => { const m = mesh(new RoundedBoxGeometry(0.8, 1, 0.8, 4, 0.14), cols[i % cols.length]); m.position.set((i - (n - 1) / 2) * gap, 0.5, 0); m.userData.h = Math.max(0.15, H * v / max); g.add(m); });
  C.W.add(g); const t0 = C.s.at(o.at ?? 's');
  C.anims.push((t) => g.children.forEach((m, i) => { const u = clamp((t - t0 - i * (o.stagger ?? 0.14)) / (o.dur ?? 0.8)), k = ease('out-back')(u), hh = Math.max(0.001, m.userData.h * k); m.scale.set(1 + 0.12 * Math.sin(Math.PI * u) * (1 - u), hh, 1 + 0.12 * Math.sin(Math.PI * u) * (1 - u)); m.position.y = hh / 2; m.visible = u > 0; }));
  return g;
}
// extruded clay icons: heart star check plus cross arrow bolt
const SHAPES = {
  heart: (s) => { s.moveTo(0, -0.95); s.bezierCurveTo(-0.25, -0.65, -1.12, -0.2, -1.12, 0.36); s.bezierCurveTo(-1.12, 0.98, -0.35, 1.18, 0, 0.62); s.bezierCurveTo(0.35, 1.18, 1.12, 0.98, 1.12, 0.36); s.bezierCurveTo(1.12, -0.2, 0.25, -0.65, 0, -0.95); },
  star: (s) => { for (let i = 0; i < 10; i++) { const a = Math.PI / 2 + i * Math.PI / 5, r = i % 2 ? 0.48 : 1.08; const x = Math.cos(a) * r, y = Math.sin(a) * r; i ? s.lineTo(x, y) : s.moveTo(x, y); } s.closePath(); },
  check: (s) => { s.moveTo(-1.0, 0.05); s.lineTo(-0.58, 0.47); s.lineTo(-0.28, 0.15); s.lineTo(0.62, 0.98); s.lineTo(1.02, 0.56); s.lineTo(-0.28, -0.78); s.closePath(); },
  plus: (s) => { const a = 0.28, b = 1; s.moveTo(-a, b); s.lineTo(a, b); s.lineTo(a, a); s.lineTo(b, a); s.lineTo(b, -a); s.lineTo(a, -a); s.lineTo(a, -b); s.lineTo(-a, -b); s.lineTo(-a, -a); s.lineTo(-b, -a); s.lineTo(-b, a); s.lineTo(-a, a); s.closePath(); },
  arrow: (s) => { s.moveTo(0, 1.05); s.lineTo(0.95, 0.05); s.lineTo(0.35, 0.05); s.lineTo(0.35, -1.0); s.lineTo(-0.35, -1.0); s.lineTo(-0.35, 0.05); s.lineTo(-0.95, 0.05); s.closePath(); },
  bolt: (s) => { s.moveTo(0.25, 1.1); s.lineTo(-0.7, -0.1); s.lineTo(-0.05, -0.1); s.lineTo(-0.3, -1.1); s.lineTo(0.75, 0.2); s.lineTo(0.1, 0.2); s.closePath(); },
};
SHAPES.cross = (s) => { const a = 0.27, b = 1; const P = [[-a, b], [a, b], [a, a], [b, a], [b, -a], [a, -a], [a, -b], [-a, -b], [-a, -a], [-b, -a], [-b, a], [-a, a]].map(([x, y]) => [(x - y) * 0.7071, (x + y) * 0.7071]); P.forEach(([x, y], i) => (i ? s.lineTo(x, y) : s.moveTo(x, y))); s.closePath(); };
export function shape(kind = 'heart', o = {}) {
  const g = G(o), sh = new THREE.Shape(); (SHAPES[kind] || SHAPES.heart)(sh);
  const geo = new THREE.ExtrudeGeometry(sh, { depth: o.depth ?? 0.34, bevelEnabled: true, bevelThickness: 0.2, bevelSize: 0.17, bevelSegments: 8, curveSegments: 28 }); geo.center();
  const m = mesh(geo, o.color ?? ({ heart: PAL.coral, star: PAL.butter, check: PAL.mint, plus: PAL.sky, cross: PAL.red, arrow: PAL.mint, bolt: PAL.butter }[kind] ?? PAL.coral)); const k = o.size ?? 0.8; m.scale.setScalar(k); m.position.y = 1.15 * k + 0.05; g.add(m); return g;
}
// a terracotta kulhad of chai with steam
export function chai(C, o = {}) {
  const g = G(o), prof = [[0, 0.02], [0.36, 0], [0.4, 0.05], [0.55, 1.0], [0.6, 1.05], [0.56, 1.09], [0.5, 1.02], [0.36, 0.12], [0, 0.12]].map(([x, y]) => new THREE.Vector2(x, y));
  const cup = mesh(new THREE.LatheGeometry(prof, 48), o.color ?? PAL.terracotta, { side: THREE.DoubleSide }); g.add(cup);
  const tea = mesh(new THREE.CircleGeometry(0.5, 40), PAL.chai, { bump: false, rough: 0.3 }); tea.rotation.x = -Math.PI / 2; tea.position.y = 0.93; g.add(tea);
  // steam: small soft wisps curling up (stretched, see-through, never casting shadows)
  const steam = []; for (let i = 0; i < 5; i++) { const p = new THREE.Mesh(new THREE.SphereGeometry(0.09, 16, 12), new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 1, transparent: true, opacity: 0, depthWrite: false })); g.add(p); steam.push(p); }
  if (C) C.anims.push((t) => steam.forEach((p, i) => { const u = ((t * 0.45 + i / 5) % 1); p.position.set(Math.sin(u * 5 + i * 1.7) * 0.14 + (i % 2 ? 0.08 : -0.08), 1.12 + u * 1.15, 0.05); p.scale.set(0.7 + u * 0.8, 1.2 + u * 1.4, 0.7 + u * 0.8); p.material.opacity = Math.sin(Math.PI * u) * 0.5; }));
  if (o.size) g.scale.setScalar(o.size);
  return g;
}
export function laddoo(o = {}) { const g = G(o), r = o.r ?? 0.55; const m = mesh(lumpy(new THREE.SphereGeometry(r, 64, 48), 0.035, 11, 4), o.color ?? PAL.orange, { bumpScale: 2.4 }); m.position.y = r; g.add(m); return g; }
export function samosa(o = {}) { const g = G(o); const m = mesh(lumpy(new THREE.ConeGeometry(0.75, 1.2, 3, 4), 0.04, 6), o.color ?? '#E0A04A'); m.position.y = 0.6; m.rotation.y = 0.5; g.add(m); return g; }
// a clay diya with a flickering flame
export function diya(C, o = {}) {
  const g = G(o), prof = [[0, 0.02], [0.3, 0], [0.62, 0.18], [0.7, 0.34], [0.64, 0.36], [0.5, 0.24], [0, 0.22]].map(([x, y]) => new THREE.Vector2(x, y));
  g.add(mesh(new THREE.LatheGeometry(prof, 48), o.color ?? PAL.terracotta, { side: THREE.DoubleSide }));
  const fl = mesh(new THREE.SphereGeometry(0.13, 24, 16), '#FFC23A', { bump: false, glow: '#FF9A1F', glowStrength: 1.6 }); fl.scale.set(1, 1.9, 1); fl.position.set(0.5, 0.5, 0); fl.castShadow = false; g.add(fl);
  const light = new THREE.PointLight('#FFB347', 2.2, 4, 2); light.position.set(0.5, 0.6, 0); g.add(light);
  if (C) C.anims.push((t) => { const f = 1 + Math.sin(t * 17) * 0.07 + Math.sin(t * 29) * 0.05; fl.scale.set(f, 1.9 * (2 - f), f); light.intensity = 2.2 * f; });
  return g;
}
export function gift(o = {}) { const g = G(o), c = o.color ?? PAL.lilac, r = o.ribbon ?? PAL.butter; const b = mesh(new RoundedBoxGeometry(1.3, 1.1, 1.3, 4, 0.12), c); b.position.y = 0.55; g.add(b); const lid = mesh(new RoundedBoxGeometry(1.42, 0.28, 1.42, 4, 0.1), shade(c, 0.94)); lid.position.y = 1.2; g.add(lid); for (const rot of [0, Math.PI / 2]) { const rb = mesh(new THREE.BoxGeometry(0.22, 1.36, 1.46), r); rb.position.y = 0.68; rb.rotation.y = rot; g.add(rb); } for (const s of [-1, 1]) { const bow = mesh(new THREE.TorusGeometry(0.2, 0.07, 10, 24), r); bow.position.set(s * 0.18, 1.5, 0); bow.rotation.set(0, 0, s * 0.6); g.add(bow); } return g; }
export function tree(o = {}) { const g = G(o); const tr = mesh(new THREE.CylinderGeometry(0.14, 0.2, 1.0, 16), PAL.brown); tr.position.y = 0.5; g.add(tr); [[0, 1.45, 0, 0.62], [-0.38, 1.15, 0.1, 0.45], [0.36, 1.2, -0.05, 0.48]].forEach(([x, y, z, r], i) => { const m = mesh(lumpy(new THREE.SphereGeometry(r, 32, 24), 0.03, 20 + i), o.color ?? PAL.leaf); m.position.set(x, y, z); g.add(m); }); return g; }
export function cloud(o = {}) { const g = G(o); [[0, 0, 0.55], [-0.55, -0.12, 0.4], [0.55, -0.1, 0.42], [0.25, 0.25, 0.4]].forEach(([x, y, r], i) => { const m = mesh(lumpy(new THREE.SphereGeometry(r, 32, 24), 0.02, 30 + i), '#FFFFFF'); m.position.set(x, y, 0); g.add(m); }); return g; }
export function house(o = {}) { const g = G(o), c = o.color ?? PAL.butter; const b = mesh(new RoundedBoxGeometry(1.5, 1.2, 1.3, 4, 0.1), c); b.position.y = 0.6; g.add(b); const roof = mesh(lumpy(new THREE.ConeGeometry(1.2, 0.9, 4), 0.02, 8), o.roof ?? PAL.coral); roof.position.y = 1.62; roof.rotation.y = Math.PI / 4; g.add(roof); const d = mesh(new RoundedBoxGeometry(0.42, 0.62, 0.08, 3, 0.06), PAL.brown); d.position.set(0, 0.32, 0.66); g.add(d); return g; }
// a rupee note. o: {value: '500', color}
export function note(o = {}) { const g = G(o), c = o.color ?? '#A8C9A0'; const tex = textTex('₹' + (o.value ?? '500'), { bg: c, ink: shade(c, 0.55), w: 768, h: 352 }); const m = new THREE.Mesh(new RoundedBoxGeometry(2.2, 1.0, 0.05, 2, 0.04), [mat(c), mat(c), mat(c), mat(c), mat('#fff', { map: tex }), mat(c)]); m.castShadow = m.receiveShadow = true; m.position.y = 0.55; g.add(m); return g; }
// a signboard on a stick with any text (Hindi works)
export function sign(text, o = {}) { const g = G(o), c = o.color ?? '#FFFFFF'; const pole = mesh(new THREE.CylinderGeometry(0.07, 0.08, 1.6, 16), PAL.brown); pole.position.y = 0.8; g.add(pole); const tex = textTex(text, { bg: c, ink: o.ink ?? PAL.ink, w: 768, h: 384 }); const b = new THREE.Mesh(new RoundedBoxGeometry(2.0, 1.0, 0.16, 3, 0.08), [mat(c), mat(c), mat(c), mat(c), mat('#fff', { map: tex }), mat(c)]); b.castShadow = b.receiveShadow = true; b.position.y = 1.85; g.add(b); return g; }

// ── HTML around the clay ──
export const backdrop = (kind = 'cream') => h('div', { class: 'cp-bg ' + kind });
export const title = (text, o = {}) => h('div', { class: ['cp-title', o.style, o.small && 'small'], html: md(text) });
export const sub = (text) => h('div', { class: 'cp-sub', html: md(text) });
export const tag = (text, color) => h('div', { class: 'cp-tag', style: color ? { '--c': color } : {}, html: md(text) });
export const bubble = (text, o = {}) => h('div', { class: 'cp-bubble', style: o.tail ? { '--tail': o.tail } : {}, html: md(text) });
export const num = (text) => h('div', { class: 'cp-num', text });
export const label = (text) => h('div', { class: 'cp-label', html: md(text) });

export function install(E) {
  // 'clay-pop': HTML pops in with a jelly squash
  E.registerIn('clay-pop', (n, at, o = {}) => { n.from(at, { scale: 0.2, opacity: 0 }, { dur: o.dur ?? 0.5, ease: 'out-back' }); n.from(at, { sx: 1.25, sy: 0.75 }, { dur: 0.7, ease: 'pop' }); if (o.sfx !== false) n.scene.sfx(n.at(at), 'pop', { gain: 0.6 }); });
}
