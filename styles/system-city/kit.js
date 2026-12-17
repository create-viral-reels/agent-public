// System City kit (three.js). import * as sc from '/blz/styles/system-city/kit.js'
// One 3D dusk city lives in a layer:'under' scene for the whole reel; the camera cuts between shots on the words.
//   const C = sc.city(s, { lanes: 8 })                    the world: highway, toll plaza, bank tower, skyline, street lights
//   C.shot(at, { pos, look, to: { pos, look }, fov })    a camera shot from `at` until the next shot (to = slow move)
//   C.shot(at, { follow: car, off: [x, y, z], lookOff })  a camera that rides with a car
//   const hero = C.car({ lane: 4, kind: 'sedan', color: '#E9E9E6', keys: [[at, z, ease], ...], gate: [[at, 1|0], ...] })
//   C.traffic({ jam: [[from, to], ...] })                 flowing traffic (lanes with a visible scripted car stay clear)
//   C.pin(s2, el, [x, y, z] | (t) => [x, y, z], { offset, anchor })   an HTML element that follows a 3D point (any scene)
//   C.laneX(i) · C.islandX(i) · C.BANK (bank front centre) · C.BOOTH(i)
// 2D layer: sc.tag(series, right) · sc.cap(md, {sub, color}) · sc.kick(term) · sc.pill(md, {tone}) · sc.ticket(o)
//           sc.board(title, rows, {sub, foot}) · sc.phone(o) · sc.count(text, sub) · sc.end(o)
import { world3d, THREE, RoundedBoxGeometry } from '/blz/engine/three-kit.js';
import { RectAreaLightUniformsLib } from 'three/addons/lights/RectAreaLightUniformsLib.js';
import { rng, clamp, ease, smoothstep, lerp } from '/blz/engine/core.js';
import { h, md } from '/blz/engine/dom.js';

export const PAL = { sky: '#4A5A8C', dusk: '#E8A98A', road: '#2B2D33', yellow: '#FFC233', green: '#3DDC84', red: '#FF4D4D', blue: '#2F6BFF', card: '#111318' };
const V3 = (a) => new THREE.Vector3(...a);

// ---------- canvas textures (redrawn once the fonts are ready, so text never renders in a fallback font) ----------
const TEX = [];
function ctex(w, hh, draw, o = {}) {
  const c = document.createElement('canvas'); c.width = w; c.height = hh; const g = c.getContext('2d');
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  if (o.repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(...o.repeat); }
  const redraw = () => { g.clearRect(0, 0, w, hh); draw(g, w, hh); t.needsUpdate = true; };
  redraw(); if (o.text) TEX.push(redraw); return t;
}
let fontsDone = false;
function fontsTick() { if (fontsDone) return; if (document.fonts && document.fonts.check('800 40px Inter') && document.fonts.check('700 40px "JetBrains Mono"')) { fontsDone = true; TEX.forEach(f => f()); } }

const blobTex = () => ctex(128, 128, (g) => { const r = g.createRadialGradient(64, 64, 4, 64, 64, 64); r.addColorStop(0, 'rgba(0,0,0,1)'); r.addColorStop(0.55, 'rgba(0,0,0,.55)'); r.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = r; g.fillRect(0, 0, 128, 128); });
const glowTex = (col) => ctex(128, 128, (g) => { const r = g.createRadialGradient(64, 64, 2, 64, 64, 64); r.addColorStop(0, col); r.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = r; g.fillRect(0, 0, 128, 128); });
const beamTex = () => ctex(64, 256, (g) => { const r = g.createLinearGradient(0, 256, 0, 0); r.addColorStop(0, 'rgba(255,236,200,.9)'); r.addColorStop(1, 'rgba(255,236,200,0)'); g.fillStyle = r; g.beginPath(); g.moveTo(22, 256); g.lineTo(42, 256); g.lineTo(64, 0); g.lineTo(0, 0); g.fill(); });
const stripeTex = (a, b, n = 8, vertical = false) => ctex(256, 32, (g) => { for (let i = 0; i < n; i++) { g.fillStyle = i % 2 ? b : a; g.fillRect(i * 256 / n, 0, 256 / n, 32); } });
function signTex(text, o = {}) {
  const w = o.w ?? 2048, hh = o.h ?? 160;
  return ctex(w, hh, (g) => {
    g.fillStyle = o.bg ?? '#1E8C3A'; g.fillRect(0, 0, w, hh);
    if (o.edge) { g.fillStyle = o.edge; g.fillRect(0, 0, w, 8); g.fillRect(0, hh - 8, w, 8); }
    g.fillStyle = o.color ?? '#fff'; g.font = `800 ${o.size ?? 96}px Inter, Arial`; g.textAlign = 'center'; g.textBaseline = 'middle';
    if (o.ls) g.letterSpacing = o.ls + 'px';
    let cx = w / 2;
    if (o.bank) { const tw = g.measureText(text).width, ic = hh * 0.5, x0 = w / 2 - (tw + ic * 1.3) / 2, y0 = hh / 2 - ic / 2; cx = x0 + ic * 1.3 + tw / 2;
      g.beginPath(); g.moveTo(x0, y0 + ic * 0.32); g.lineTo(x0 + ic / 2, y0); g.lineTo(x0 + ic, y0 + ic * 0.32); g.closePath(); g.fill();
      for (let k = 0; k < 4; k++) g.fillRect(x0 + ic * (0.08 + k * 0.25), y0 + ic * 0.4, ic * 0.12, ic * 0.44); g.fillRect(x0, y0 + ic * 0.88, ic, ic * 0.12); }
    g.fillText(text, cx, hh / 2 + 4);
    if (o.small) { g.font = `700 ${o.smallSize ?? 40}px Inter, Arial`; g.fillStyle = o.smallColor ?? '#FFC233'; g.fillText(o.small, w / 2, hh * 0.8); }
  }, { text: true });
}
function windowsTex(seed, o = {}) {
  const r = rng(seed); const cols = o.cols ?? 8, rows = o.rows ?? 16, cw = 32, rh = 32;
  return ctex(cols * cw, rows * rh, (g, w, hh) => {
    g.fillStyle = '#000'; g.fillRect(0, 0, w, hh);
    for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
      const on = r() < (o.lit ?? 0.42); if (!on) continue; const warm = r() < 0.75;
      g.fillStyle = warm ? `rgba(255,${200 + Math.floor(r() * 40)},${140 + Math.floor(r() * 60)},${0.55 + r() * 0.45})` : `rgba(170,210,255,${0.5 + r() * 0.4})`;
      g.fillRect(x * cw + 7, y * rh + 8, cw - 14, rh - 14);
    }
  });
}

// ---------- materials ----------
const MATS = {};
const mat = (key, make) => MATS[key] || (MATS[key] = make());
const std = (c, o = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: o.r ?? 0.8, metalness: o.m ?? 0, ...o.x });
const emi = (c, k = 2) => new THREE.MeshStandardMaterial({ color: '#000', emissive: c, emissiveIntensity: k, roughness: 1 });
const paint = (c) => mat('paint' + c, () => new THREE.MeshPhysicalMaterial({ color: c, roughness: 0.55, metalness: 0.2, clearcoat: 0.25, clearcoatRoughness: 0.5, envMapIntensity: 0.8 }));

// ---------- cars ----------
const KINDS = {
  sedan: { L: 4.6, W: 1.82, bh: 0.62, cl: 2.4, ch: 0.58, co: 0.25 },
  suv: { L: 4.5, W: 1.92, bh: 0.86, cl: 2.9, ch: 0.68, co: 0.15 },
  hatch: { L: 3.9, W: 1.74, bh: 0.66, cl: 2.2, ch: 0.62, co: 0.35 },
  van: { L: 4.6, W: 1.85, bh: 1.0, cl: 3.6, ch: 0.85, co: 0.2 },
};
const GEO = {};
function carGeo(kind) {
  if (GEO[kind]) return GEO[kind]; const k = KINDS[kind];
  return (GEO[kind] = {
    body: new RoundedBoxGeometry(k.W, k.bh, k.L, 3, 0.2),
    cab: new RoundedBoxGeometry(k.W * 0.88, k.ch, k.cl, 3, 0.22),
    roof: new RoundedBoxGeometry(k.W * 0.84, 0.06, k.cl * 0.84, 2, 0.03),
    wheel: new THREE.CylinderGeometry(0.36, 0.36, 0.26, 20).rotateZ(Math.PI / 2),
    hub: new THREE.CylinderGeometry(0.2, 0.2, 0.28, 12).rotateZ(Math.PI / 2),
    lampF: new THREE.PlaneGeometry(0.42, 0.13).rotateY(Math.PI), lampB: new THREE.PlaneGeometry(0.42, 0.13), plate: new THREE.BoxGeometry(0.52, 0.13, 0.03),
  });
}
let BLOB, BEAM;
export function carMesh(kind = 'sedan', color = '#E9E9E6', o = {}) {
  const k = KINDS[kind], G = carGeo(kind), g = new THREE.Group(), gc = 0.3;
  const add = (geo, m, x, y, z) => { const me = new THREE.Mesh(geo, m); me.position.set(x, y, z); g.add(me); return me; };
  add(G.body, paint(color), 0, gc + k.bh / 2, 0);
  add(G.cab, mat('glass', () => std('#0A0E15', { r: 0.22, m: 0.3, x: { envMapIntensity: 0.45 } })), 0, gc + k.bh + k.ch / 2 - 0.06, k.co);
  add(G.roof, paint(color), 0, gc + k.bh + k.ch - 0.06, k.co);
  const wheels = [];
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const w = add(G.wheel, mat('tyre', () => std('#0B0B0C', { r: 0.9 })), sx * (k.W / 2 - 0.1), 0.36, sz * (k.L / 2 - 0.85)); wheels.push(w);
    add(G.hub, mat('hub', () => std('#9AA0A8', { r: 0.3, m: 0.8 })), sx * (k.W / 2 - 0.1), 0.36, sz * (k.L / 2 - 0.85));
  }
  for (const sx of [-1, 1]) {
    add(G.lampF, mat('head', () => emi('#FFF2D6', 2.4)), sx * (k.W / 2 - 0.32), gc + k.bh * 0.6, -k.L / 2 - 0.03);
    add(G.lampB, mat('tail', () => emi('#FF2626', 3.2)), sx * (k.W / 2 - 0.3), gc + k.bh * 0.66, k.L / 2 + 0.03);
  }
  add(G.plate, mat('plate', () => std('#EDEDE6', { r: 0.6 })), 0, gc + 0.22, k.L / 2 + 0.02);
  BLOB = BLOB || blobTex(); BEAM = BEAM || beamTex();
  const sh = new THREE.Mesh(new THREE.PlaneGeometry(k.W * 1.35, k.L * 1.15), new THREE.MeshBasicMaterial({ map: BLOB, transparent: true, opacity: 0.75, depthWrite: false }));
  sh.rotation.x = -Math.PI / 2; sh.position.y = 0.025; g.add(sh);
  if (o.beam !== false) {
    const b = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 11), new THREE.MeshBasicMaterial({ map: BEAM, transparent: true, opacity: 0.1, depthWrite: false, blending: THREE.AdditiveBlending }));
    b.rotation.x = -Math.PI / 2; b.position.set(0, 0.03, -k.L / 2 - 5.4); g.add(b);
  }
  g.userData = { wheels, kind, L: k.L, H: gc + k.bh + k.ch };
  return g;
}

// ---------- the city ----------
export function city(s, o = {}) {
  RectAreaLightUniformsLib.init();
  const N = o.lanes ?? 8, LW = o.laneW ?? 4.6, roadW = N * LW + 9;
  const W = world3d(s, { cam: [0, 10, 40], target: [0, 0, 0], fov: 40, transparent: true, envIntensity: 0.16, exposure: o.exposure ?? 0.92,
    fog: [o.fog ?? 0x6c6a8e, 90, 620], bloom: { strength: o.bloom ?? 0.32, radius: 0.45, threshold: 0.96 } });
  const T = W.THREE, R = rng(o.seed ?? 7);
  const laneX = (i) => (i - (N - 1) / 2) * LW, islandX = (i) => (i - N / 2) * LW;
  const C = { W, s, N, LW, laneX, islandX, cars: [], shots: [], gates: {}, locks: [] };

  // light: dusk sky + low warm sun behind the city + cool fill + the canopy panel
  W.add(new T.HemisphereLight(0x95a6d8, 0x2a2420, 0.85));
  const sun = new T.DirectionalLight(0xffb48a, 0.55); sun.position.set(-60, 40, -300); W.add(sun);
  const fill = new T.DirectionalLight(0x9fb4ff, 0.55); fill.position.set(40, 60, 120); W.add(fill);
  const panel = new T.RectAreaLight(0xfff0dc, 0.3, N * LW + 2, 10); panel.position.set(0, 6.4, 0); panel.lookAt(0, 0, 0); W.add(panel);

  // ground and road
  const ground = new T.Mesh(new T.PlaneGeometry(2400, 2400), std('#1E211C', { r: 1 })); ground.rotation.x = -Math.PI / 2; ground.position.y = -0.02; W.add(ground);
  const asphalt = ctex(512, 512, (g) => { const r = rng(3); g.fillStyle = '#2A2C31'; g.fillRect(0, 0, 512, 512); for (let i = 0; i < 9000; i++) { const v = 30 + Math.floor(r() * 30); g.fillStyle = `rgba(${v},${v},${v + 4},.5)`; g.fillRect(r() * 512, r() * 512, 2, 2); } }, { repeat: [roadW / 8, 900 / 8] });
  const road = new T.Mesh(new T.PlaneGeometry(roadW, 900), std('#ffffff', { r: 0.92, x: { map: asphalt } })); road.rotation.x = -Math.PI / 2; road.position.set(0, 0, -250); W.add(road);
  // lane dashes (instanced) and edge lines
  const dashGeo = new T.PlaneGeometry(0.16, 3.2).rotateX(-Math.PI / 2), dashMat = std('#D9D9D2', { r: 0.6, x: { emissive: '#3a3a36' } });
  const zs = []; for (let z = 14; z < 190; z += 9) zs.push(z); for (let z = -14; z > -700; z -= 9) zs.push(z);
  const dashes = new T.InstancedMesh(dashGeo, dashMat, (N - 1) * zs.length); let di = 0; const m4 = new T.Matrix4();
  for (let i = 1; i < N; i++) for (const z of zs) { m4.makeTranslation(islandX(i), 0.012, z); dashes.setMatrixAt(di++, m4); } W.add(dashes);
  for (const sx of [-1, 1]) { const e = new T.Mesh(new T.PlaneGeometry(0.22, 900).rotateX(-Math.PI / 2), dashMat); e.position.set(sx * (N * LW / 2 + 0.6), 0.012, -250); W.add(e); }
  // stop line before the barriers
  const stop = new T.Mesh(new T.PlaneGeometry(N * LW, 0.4).rotateX(-Math.PI / 2), dashMat); stop.position.set(0, 0.013, 1.2); W.add(stop);

  // ---- toll plaza ----
  const yb = stripeTex('#F2C230', '#151515', 10); yb.wrapS = T.RepeatWrapping;
  const rw = stripeTex('#E23A2E', '#F4F4F0', 8);
  const concrete = std('#BDBAB2', { r: 0.9 });
  const islandMat = std('#ffffff', { r: 0.7, x: { map: yb } });
  const boothGlass = std('#1B2430', { r: 0.1, m: 0.3, x: { emissive: '#FFDFAE', emissiveIntensity: 0.18 } });
  const boothWhite = std('#C9C9C4', { r: 0.6 });
  const boothBlue = std('#2357C8', { r: 0.5 });
  C.BOOTH = (i) => [islandX(i), 1.8, 3.2];
  const barriers = [], lamps = [];
  for (let i = 0; i <= N; i++) {
    const x = islandX(i), edge = i === 0 || i === N;
    const isl = new T.Mesh(new RoundedBoxGeometry(1.4, 0.32, 16, 2, 0.08), concrete); isl.position.set(x, 0.16, 0); W.add(isl);
    const nose = new T.Mesh(new T.BoxGeometry(1.42, 0.5, 2.2), islandMat); nose.position.set(x, 0.25, 8.6); W.add(nose);
    const bol = new T.Mesh(new T.CylinderGeometry(0.18, 0.18, 1.1, 14), islandMat); bol.position.set(x, 0.8, 7.2); W.add(bol);
    if (!edge || true) {
      // booth: white body, glass band, blue roof cap
      const bg = new T.Group(); bg.position.set(x, 0.32, 3.4); W.add(bg);
      const b1 = new T.Mesh(new T.BoxGeometry(1.15, 0.9, 2.2), boothWhite); b1.position.y = 0.45; bg.add(b1);
      const b2 = new T.Mesh(new T.BoxGeometry(1.1, 1.2, 2.1), boothGlass); b2.position.y = 1.5; bg.add(b2);
      const b3 = new T.Mesh(new T.BoxGeometry(1.3, 0.22, 2.4), boothBlue); b3.position.y = 2.2; bg.add(b3);
    }
    // traffic light on the island (lane i, on its left island)
    if (i < N) {
      const pole = new T.Mesh(new T.CylinderGeometry(0.06, 0.06, 2.6, 8), std('#2A2A2A')); pole.position.set(x + 0.45, 1.6, -0.6); W.add(pole);
      const head = new T.Mesh(new T.BoxGeometry(0.34, 0.6, 0.3), std('#111')); head.position.set(x + 0.45, 2.9, -0.6); W.add(head);
      const red = new T.Mesh(new T.CircleGeometry(0.1, 16), emi('#FF2B2B', 0)); red.position.set(x + 0.45, 3.05, -0.44); W.add(red);
      const grn = new T.Mesh(new T.CircleGeometry(0.1, 16), emi('#38FF7A', 0)); grn.position.set(x + 0.45, 2.75, -0.44); W.add(grn);
      lamps.push({ red, grn });
      // barrier: post + striped arm pivoting up
      const post = new T.Mesh(new T.BoxGeometry(0.4, 1.1, 0.4), std('#F2C230', { r: 0.6 })); post.position.set(x + 0.55, 0.85, 0); W.add(post);
      const piv = new T.Group(); piv.position.set(x + 0.6, 1.25, 0); W.add(piv);
      const arm = new T.Mesh(new T.BoxGeometry(LW - 1.1, 0.13, 0.12), std('#ffffff', { r: 0.5, x: { map: rw } })); arm.position.x = (LW - 1.1) / 2; piv.add(arm);
      barriers.push(piv);
    }
  }
  // canopy, columns, fascia signs, lane boards
  const cw = N * LW + 3;
  const canopy = new T.Mesh(new T.BoxGeometry(cw, 0.7, 13), std('#C9CCD2', { r: 0.6, m: 0.2 })); canopy.position.set(0, 7.2, 0); W.add(canopy);
  const under = new T.Mesh(new T.PlaneGeometry(cw - 1, 12).rotateX(Math.PI / 2), std('#000', { x: { emissive: '#FFF1DA', emissiveIntensity: 0.28 } })); under.position.set(0, 6.84, 0); W.add(under);
  for (let i = 1; i < N; i += 2) { const col = new T.Mesh(new T.CylinderGeometry(0.28, 0.28, 7, 14), std('#9FA6B0', { r: 0.4, m: 0.6 })); col.position.set(islandX(i), 3.5, -4.5); W.add(col); }
  const front = new T.Mesh(new T.PlaneGeometry(cw, 1.6), std('#fff', { r: 0.6, x: { map: signTex('NATIONAL HIGHWAY  ·  TOLL PLAZA', { w: 4096, h: 200, size: 120, edge: '#F2F2F2', ls: 6 }), emissive: '#ffffff', emissiveIntensity: 0.12 } }));
  front.position.set(0, 7.4, 6.52); W.add(front);
  front.material.emissiveMap = front.material.map;
  const back = new T.Mesh(new T.PlaneGeometry(cw, 1.6), std('#fff', { r: 0.6, x: { map: signTex('THANK YOU  ·  HAPPY JOURNEY', { w: 4096, h: 200, size: 120, edge: '#F2F2F2', ls: 6 }), emissive: '#ffffff', emissiveIntensity: 0.12 } }));
  back.material.emissiveMap = back.material.map; back.rotation.y = Math.PI; back.position.set(0, 7.4, -6.52); W.add(back);
  for (let i = 0; i < N; i++) {
    const t = signTex(`LANE ${i + 1}`, { w: 512, h: 256, size: 92, small: 'FASTag ONLY', smallSize: 46, smallColor: '#FFD54A' });
    const sg = new T.Mesh(new T.PlaneGeometry(2.4, 1.2), std('#fff', { x: { map: t, emissive: '#fff', emissiveMap: t, emissiveIntensity: 0.3 } }));
    sg.position.set(laneX(i), 6.0, 6.3); W.add(sg);
  }

  // street lights with light pools on the road
  const poolTex = glowTex('rgba(255,214,150,.45)'), lampHead = emi('#FFE2B0', 3), poleMat = std('#3A3F47', { r: 0.5, m: 0.6 });
  for (let z = 70; z > -520; z -= 34) for (const sx of [-1, 1]) {
    if (Math.abs(z) < 12) continue;
    const x = sx * (roadW / 2 + 1.5);
    const p = new T.Mesh(new T.CylinderGeometry(0.12, 0.16, 10, 8), poleMat); p.position.set(x, 5, z); W.add(p);
    const arm = new T.Mesh(new T.BoxGeometry(2.6, 0.12, 0.12), poleMat); arm.position.set(x - sx * 1.2, 10, z); W.add(arm);
    const hd = new T.Mesh(new T.BoxGeometry(0.8, 0.14, 0.4), lampHead); hd.position.set(x - sx * 2.3, 9.9, z); W.add(hd);
    const pool = new T.Mesh(new T.PlaneGeometry(18, 18).rotateX(-Math.PI / 2), new T.MeshBasicMaterial({ map: poolTex, transparent: true, depthWrite: false, blending: T.AdditiveBlending, opacity: 0.55 }));
    pool.position.set(x - sx * 4, 0.02, z); W.add(pool);
  }
  // roadside trees
  const treeMat = std('#1F3A26', { r: 1 }), trunk = std('#3B2B20');
  for (let z = 60; z > -400; z -= 11) for (const sx of [-1, 1]) {
    if (R() < 0.35) continue; const x = sx * (roadW / 2 + 9 + R() * 18); if (sx > 0 && z < 0 && z > -130) continue;
    const s = 0.8 + R() * 0.9; const tr = new T.Mesh(new T.CylinderGeometry(0.15 * s, 0.2 * s, 2 * s, 6), trunk); tr.position.set(x, s, z); W.add(tr);
    const cr = new T.Mesh(new T.SphereGeometry(1.7 * s, 10, 8), treeMat); cr.position.set(x, 2.6 * s + 0.6, z); cr.scale.y = 1.15; W.add(cr);
  }

  // ---- the bank tower (right of the highway) ----
  const BX = o.bankX ?? 50, BZ = o.bankZ ?? -82;
  C.BANK = [BX, 6, BZ + 12];
  const facadeTex = ctex(512, 1024, (g, w, hh) => {
    g.fillStyle = '#16306E'; g.fillRect(0, 0, w, hh); const r = rng(11);
    for (let y = 0; y < 32; y++) for (let x = 0; x < 12; x++) { const on = r() < 0.55; g.fillStyle = on ? `rgba(170,200,255,${0.35 + r() * 0.35})` : 'rgba(30,55,120,.95)'; g.fillRect(x * 42 + 6, y * 32 + 6, 32, 22); }
    g.fillStyle = 'rgba(255,255,255,.18)'; for (let x = 0; x < 13; x++) g.fillRect(x * 42, 0, 3, hh);
  });
  const tower = new T.Mesh(new T.BoxGeometry(28, 40, 18), [std('#1A2E66', { r: 0.3, m: 0.5 }), std('#1A2E66', { r: 0.3, m: 0.5 }), std('#1A2E66'), std('#1A2E66'),
    std('#7E8CB4', { r: 0.25, m: 0.3, x: { map: facadeTex, emissive: '#ffffff', emissiveMap: facadeTex, emissiveIntensity: 0.16 } }), std('#1A2E66')]);
  tower.position.set(BX, 20 + 6, BZ); W.add(tower);
  const podium = new T.Mesh(new T.BoxGeometry(34, 6, 22), std('#1E4BB8', { r: 0.4, m: 0.3 })); podium.position.set(BX, 3, BZ + 1); W.add(podium);
  const bankSign = signTex('YOUR BANK', { bank: true, w: 2048, h: 360, size: 210, bg: '#2452D6', edge: '#7FA3FF' });
  const sign = new T.Mesh(new T.PlaneGeometry(26, 4.6), std('#fff', { x: { map: bankSign, emissive: '#fff', emissiveMap: bankSign, emissiveIntensity: 0.18 } })); sign.position.set(BX, 8.2, BZ + 12.05); W.add(sign);
  const doorT = signTex('YOUR BANK', { w: 512, h: 128, size: 70, bg: '#1C3FA8' });
  const door = new T.Mesh(new T.PlaneGeometry(6, 4.6), std('#000', { x: { emissive: '#CFE2FF', emissiveIntensity: 0.45 } })); door.position.set(BX, 2.3, BZ + 12.06); W.add(door);
  const doorSign = new T.Mesh(new T.PlaneGeometry(6, 1.4), std('#fff', { x: { map: doorT, emissive: '#fff', emissiveMap: doorT, emissiveIntensity: 0.3 } })); doorSign.position.set(BX, 5.1, BZ + 12.07); W.add(doorSign);
  const paver = ctex(256, 256, (g) => { g.fillStyle = '#6E6A66'; g.fillRect(0, 0, 256, 256); g.strokeStyle = 'rgba(30,28,26,.6)'; g.lineWidth = 2; for (let y = 0; y < 8; y++) for (let x = 0; x < 4; x++) g.strokeRect(x * 64 + (y % 2) * 32, y * 32, 64, 32); }, { repeat: [10, 6] });
  const plaza = new T.Mesh(new T.PlaneGeometry(44, 30).rotateX(-Math.PI / 2), std('#fff', { r: 0.85, x: { map: paver } })); plaza.position.set(BX, 0.03, BZ + 26); W.add(plaza);
  for (let k = -3; k <= 3; k++) { if (!k) continue; const b = new T.Mesh(new T.CylinderGeometry(0.2, 0.2, 1, 10), std('#8C939C', { m: 0.6, r: 0.4 })); b.position.set(BX + k * 4, 0.5, BZ + 20); W.add(b); }
  const bankPool = new T.Mesh(new T.PlaneGeometry(30, 18).rotateX(-Math.PI / 2), new T.MeshBasicMaterial({ map: glowTex('rgba(150,190,255,.6)'), transparent: true, depthWrite: false, blending: T.AdditiveBlending, opacity: 0.6 }));
  bankPool.position.set(BX, 0.05, BZ + 18); W.add(bankPool);

  // ---- skyline ----
  const skyMats = [0, 1, 2, 3].map((i) => windowsTex(20 + i, { lit: 0.35 + i * 0.05 }));
  for (let i = 0; i < 46; i++) {
    const x = -300 + i * 13.5 + R() * 6, z = -470 - R() * 120, w = 10 + R() * 16, d = 10 + R() * 14, hh = 18 + R() * 70;
    if (Math.abs(x - BX) < 20 && z > -480) continue;
    const t = skyMats[i % 4].clone(); t.needsUpdate = true; t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(w / 10, hh / 18);
    const b = new T.Mesh(new T.BoxGeometry(w, hh, d), std('#141A2B', { r: 0.7, x: { emissive: '#ffffff', emissiveMap: t, emissiveIntensity: 0.9 } }));
    b.position.set(x, hh / 2, z); W.add(b);
  }

  // ---- traffic, scripted cars, gates ----
  const DUR = (a) => s.at(a);
  C.car = (c) => {
    const g = carMesh(c.kind ?? 'sedan', c.color ?? '#E9E9E6', { beam: c.beam ?? false }); W.add(g); g.visible = false;
    const keys = (c.keys ?? []).map(([a, z, e]) => ({ t: DUR(a), z, e: ease(e ?? 'in-out-cubic') }));
    const x = c.x ?? laneX(c.lane);
    const zAt = (t) => {
      if (!keys.length || t < keys[0].t) return null;
      for (let i = keys.length - 1; i >= 0; i--) if (t >= keys[i].t) {
        const a = keys[i], b = keys[i + 1]; if (a.z == null) return null; if (!b) return c.hold === false ? null : a.z;
        if (b.z == null || b.t === a.t) return a.z; return lerp(a.z, b.z, b.e(clamp((t - a.t) / (b.t - a.t))));
      }
      return null;
    };
    const car = { g, lane: c.lane, x, zAt, visible: (t) => zAt(t) != null, pos: (t, dy = 0) => [x, (g.userData.H) + dy, zAt(t) ?? 0] };
    if (c.gate) C.gates[c.lane] = (C.gates[c.lane] || []).concat(c.gate.map(([a, v]) => ({ t: DUR(a), v })));
    C.cars.push(car); return car;
  };
  C.lock = (lane, from, to) => { C.locks.push({ lane, a: DUR(from), b: DUR(to) }); return C; };
  let TR = null;
  C.traffic = (tr = {}) => {
    const per = tr.perLane ?? 18, speed = tr.speed ?? 10, span = 330, pool = [];
    const kinds = ['sedan', 'sedan', 'hatch', 'suv', 'sedan', 'van', 'hatch', 'suv'];
    const cols = ['#E9E9E6', '#B8BCC2', '#6E737B', '#1D2433', '#8E1E22', '#F2F0EA', '#2B4C7E', '#3A3A3C', '#C9B79A', '#D7D9DC'];
    for (let lane = 0; lane < N; lane++) for (let k = 0; k < per; k++) {
      const r = rng(lane * 97 + k * 13 + 5);
      const g = carMesh(kinds[Math.floor(r() * kinds.length)], cols[Math.floor(r() * cols.length)], { beam: r() < 0.6 }); g.visible = false; W.add(g);
      pool.push({ g, lane, k, off: r() * 9, jam: r() * 1.4 });
    }
    const jams = (tr.jam ?? []).map(([a, b]) => [DUR(a), DUR(b)]);
    TR = { pool, speed, span, per, jams, flowEvery: tr.flowEvery ?? 2, offset: tr.offset ?? 0 }; return C;
  };
  const inJam = (t) => TR && TR.jams.some(([a, b]) => t >= a && t < b);
  const laneBusy = (lane, t) => C.cars.some((c) => c.lane === lane && c.visible(t));

  // ---- camera shots ----
  C.shot = (at, sh) => { C.shots.push({ t: DUR(at), ...sh, ez: ease(sh.ease ?? 'in-out-quad') }); C.shots.sort((a, b) => a.t - b.t); return C; };
  const camAt = (t) => {
    let i = -1; for (let k = 0; k < C.shots.length; k++) if (C.shots[k].t <= t) i = k;
    const sh = C.shots[Math.max(0, i)]; if (!sh) return { p: V3([0, 10, 40]), l: V3([0, 0, 0]), fov: 40 };
    const next = C.shots[i + 1], t1 = sh.until != null ? DUR(sh.until) : (next ? next.t : sh.t + 6);
    if (sh.follow) { const c = sh.follow; const z = c.zAt(t) ?? 0; const base = V3([c.x, 0, z]); return { p: base.clone().add(V3(sh.off ?? [1.5, 2.4, 9])), l: base.clone().add(V3(sh.lookOff ?? [0, 1, -6])), fov: sh.fov ?? 40 }; }
    const u = sh.to ? sh.ez(clamp((t - sh.t) / Math.max(0.01, t1 - sh.t))) : 0;
    const p = V3(sh.pos), l = V3(sh.look); if (sh.to) { p.lerp(V3(sh.to.pos ?? sh.pos), u); l.lerp(V3(sh.to.look ?? sh.look), u); }
    let fov = sh.fov ?? 40; if (sh.to?.fov) fov = lerp(fov, sh.to.fov, u);
    if (sh.orbit) { const a = sh.orbit * (t - sh.t); const d = p.clone().sub(l); d.applyAxisAngle(V3([0, 1, 0]), a); p.copy(l).add(d); }
    return { p, l, fov };
  };
  const proj = new T.PerspectiveCamera(40, 1080 / 1920, 0.1, 2000);
  C.toScreen = (pt, t) => { const { p, l, fov } = camAt(t); proj.fov = fov; proj.position.copy(p); proj.lookAt(l); proj.updateMatrixWorld(); proj.updateProjectionMatrix(); const v = V3(pt).project(proj); return { x: (v.x + 1) / 2 * 1080, y: (1 - v.y) / 2 * 1920, behind: v.z > 1 }; };
  C.pin = (s2, el, pt, c = {}) => {
    const n = s2.add(el, { x: 0, y: 0, anchor: c.anchor ?? 'bc', z: c.z ?? 6 }); const off = c.offset ?? [0, -18];
    n.__fx.push({ from: -1e9, to: 1e9, f: (t) => { const q = C.toScreen(typeof pt === 'function' ? pt(t) : pt, t); return { x: q.x + off[0], y: q.y + off[1] }; } });
    return n;
  };

  // ---- per frame ----
  const gateOpen = (lane, t, cars) => {
    if (C.locks.some((k) => k.lane === lane && t >= k.a && t < k.b)) return 0;
    const ks = C.gates[lane];
    if (ks && laneBusy(lane, t)) { let v = 0, from = 0, t0 = -1e9; for (const k of ks) if (t >= k.t) { from = v; v = k.v; t0 = k.t; } return lerp(from, v, ease('in-out-cubic')(clamp((t - t0) / 0.75))); }
    let o = 0; for (const z of cars) o = Math.max(o, smoothstep(20, 11, z) * smoothstep(-13, -5, z)); return o;
  };
  W.every((t) => {
    fontsTick();
    const laneZ = Array.from({ length: N }, () => []);
    for (const c of C.cars) { const z = c.zAt(t); c.g.visible = z != null; if (z == null) continue; c.g.position.set(c.x, 0, z); for (const w of c.g.userData.wheels) w.rotation.x = -z / 0.36; }
    if (TR) {
      const jam = inJam(t);
      for (const p of TR.pool) {
        const busy = laneBusy(p.lane, t); let z = null;
        if (!busy) {
          if (jam) { z = 4.2 + 2.3 + p.k * 6.3 + p.jam; }
          else if (p.k % TR.flowEvery === 0) { const gap = TR.span / (TR.per / TR.flowEvery); const ph = ((t + TR.offset) * TR.speed * (0.92 + (p.lane % 3) * 0.05) + (p.k / TR.flowEvery) * gap + p.lane * 11.7 + p.off) % TR.span; z = 95 - ph; }
        }
        p.g.visible = z != null; if (z != null) { p.g.position.set(laneX(p.lane), 0, z); for (const w of p.g.userData.wheels) w.rotation.x = -z / 0.36; if (!jam) laneZ[p.lane].push(z); }
      }
    }
    barriers.forEach((b, i) => {
      const op = inJam(t) && !laneBusy(i, t) ? 0 : gateOpen(i, t, laneZ[i]);
      b.rotation.z = op * 1.38; lamps[i].grn.material = op > 0.5 ? mat('gOn', () => emi('#38FF7A', 4)) : mat('gOff', () => emi('#0d3d1d', 0.3)); lamps[i].red.material = op > 0.5 ? mat('rOff', () => emi('#3d0d0d', 0.3)) : mat('rOn', () => emi('#FF2B2B', 4));
    });
    const { p, l, fov } = camAt(t); W.camera.fov = fov; W.camera.updateProjectionMatrix(); W.camera.position.copy(p); W.camera.lookAt(l);
  });
  return C;
}

// ---------- the 2D layer ----------
export const sky = () => h('div', { class: 'sc-sky' });
export function tag(series = 'SYSTEM DESIGN · 001', right = '') {
  const [a, b] = series.split(/·/); return h('div', { class: 'sc-tag' }, h('span', { class: 'sc-tag-l', html: b ? `${a.trim()} · <b>${b.trim()}</b>` : series }), h('span', { class: 'sc-tag-r', text: right }));
}
export const cap = (src, o = {}) => h('div', { class: ['sc-cap', o.cls], 'data-c': o.color ?? '' }, h('div', { class: 'sc-cap-main', html: md(src) }), o.sub ? h('div', { class: 'sc-cap-sub', html: md(o.sub) }) : null);
export const kick = (term, o = {}) => h('div', { class: 'sc-kick-wrap' }, h('div', { class: 'sc-kick', text: o.kicker ?? 'ISE KEHTE HAIN' }), h('div', { class: 'sc-term', html: md(term) }));
export const pill = (src, o = {}) => h('div', { class: ['sc-pill', o.tone ? 'sc-' + o.tone : null, o.cls], html: md(src) });
export function ticket(o = {}) {
  const row = (k, v, cls) => h('div', { class: ['sc-tk-row', cls] }, h('div', { class: 'sc-tk-k', text: k }), h('div', { class: 'sc-tk-v', text: v }));
  return h('div', { class: 'sc-ticket' },
    h('div', { class: 'sc-tk-head' }, h('span', { class: 'sc-tk-brand', text: o.brand ?? 'FASTag' }), h('span', { class: 'sc-tk-kind', text: o.kind ?? 'ENTRY' })),
    row('TAG', o.tag ?? '34161FA8 7C21'), row('PLAZA', o.plaza ?? 'PLAZA 118 · LANE 5'), row('TIME', o.time ?? '19:42:07'),
    h('div', { class: 'sc-tk-id' }, h('div', { class: 'sc-tk-k', text: 'ENTRY ID' }), h('div', { class: 'sc-tk-v', text: o.id ?? '118-05-194207' })),
    h('div', { class: 'sc-tk-stamp', text: o.stamp ?? '' }));
}
export function board(title, rows, o = {}) {
  return h('div', { class: ['sc-board', o.cls] },
    h('div', { class: 'sc-bd-title', text: title }), h('div', { class: 'sc-bd-sub', text: o.sub ?? 'FASTAG NUMBERS NOT TO LET THROUGH' }),
    h('div', { class: 'sc-bd-rows' }, ...rows.map((r) => h('div', { class: 'sc-bd-row', text: r }))),
    o.foot ? h('div', { class: 'sc-bd-foot', html: md(o.foot) }) : null);
}
export function phone(o = {}) {
  return h('div', { class: 'sc-phone' }, h('div', { class: 'sc-ph-screen' },
    h('div', { class: 'sc-ph-time', text: o.time ?? '7:43' }),
    h('div', { class: 'sc-ph-note' }, h('div', { class: 'sc-ph-app' }, h('i'), h('span', { text: o.app ?? 'YOUR BANK' }), h('em', { text: 'now' })),
      h('div', { class: 'sc-ph-amt', text: o.amt ?? '₹95 debited' }), h('div', { class: 'sc-ph-msg', text: o.msg ?? 'from your FASTag · toll plaza 118' }))));
}
export const count = (text, sub) => h('div', { class: 'sc-count' }, h('div', { class: 'sc-count-n', text }), sub ? h('div', { class: 'sc-count-sub', text: sub }) : null);
export function end(o = {}) {
  return h('div', { class: 'sc-end' }, h('div', { class: 'sc-end-k', text: o.kicker ?? 'SYSTEM DESIGN · 001' }), h('div', { class: 'sc-end-t', html: md(o.title ?? 'FOLLOW') }), h('div', { class: 'sc-end-s', html: md(o.sub ?? 'har din ek naya system') }));
}
export function install(E) { }
