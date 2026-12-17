// Map Story kit. import * as mp from '/blz/styles/map-story/kit.js'
// Map data: Natural Earth (public domain). India is always drawn with its official boundary (all of J&K and Ladakh).
// One projection for everything: an orthographic globe. Far away it is a planet; zoomed in it is a flat map, so a single
// fly() goes from space down to a state.
import { h, md } from '/blz/engine/dom.js';
import { clamp, ease } from '/blz/engine/core.js';
import { icon } from '/blz/engine/icons.js';

const D = await fetch(new URL('./assets/map-data.json', import.meta.url)).then(r => r.json());
const RAD = Math.PI / 180;

// ── regions (countries, Indian states) ──
const REG = new Map(), ALIAS = new Map();
function prep(o) {
  let a = 999, b = 999, c = -999, d = -999, shift = false;
  for (const poly of o.p) for (let k = 0; k < poly[0].length; k += 2) { const x = poly[0][k]; if (x < -150) shift = true; }
  const X = (x) => (shift && x < 0 ? x + 360 : x);
  for (const poly of o.p) { const r = poly[0]; for (let k = 0; k < r.length; k += 2) { const x = X(r[k]), y = r[k + 1]; if (x < a) a = x; if (x > c) c = x; if (y < b) b = y; if (y > d) d = y; } }
  if (!o.p.length) { a = c = o.l[0]; b = d = o.l[1]; }
  o.bb = [a, b, c, d]; o.c = [((a + c) / 2 + 540) % 360 - 180, (b + d) / 2];
  o.r = Math.max(0.3, Math.hypot((c - a) / 2 * Math.cos(o.c[1] * RAD), (d - b) / 2));
}
for (const c of D.countries) { prep(c); REG.set(c.id, c); ALIAS.set(c.id.toLowerCase(), c.id); if (c.iso2 && c.iso2 !== '-99') ALIAS.set(c.iso2.toLowerCase(), c.id); for (const v of Object.values(c.n)) ALIAS.set(String(v).toLowerCase(), c.id); }
for (const s of D.states) { prep(s); REG.set(s.id, s); ALIAS.set(s.id.toLowerCase(), s.id); for (const v of Object.values(s.n)) ALIAS.set(String(v).toLowerCase(), s.id); }
// India as one unit with its official claims (drawn on top of every neighbour)
const INDIA = { id: 'IND+', p: [...REG.get('IND').p, ...D.claims.flatMap(c => c.p)] };
ALIAS.set('india', 'IND'); ALIAS.set('bharat', 'IND'); ALIAS.set('hindustan', 'IND');
export const region = (q) => (q && REG.get(ALIAS.get(String(q).toLowerCase()) || q)) || null;
export const STATES = D.states.map(s => s.id);

// ── places: [lon, lat, Hindi name] ──
export const PLACES = {
  delhi: [77.21, 28.61, 'दिल्ली'], 'new delhi': [77.21, 28.61, 'नई दिल्ली'], mumbai: [72.88, 19.08, 'मुंबई'], bengaluru: [77.59, 12.97, 'बेंगलुरु'], bangalore: [77.59, 12.97, 'बेंगलुरु'],
  kolkata: [88.36, 22.57, 'कोलकाता'], chennai: [80.27, 13.08, 'चेन्नई'], hyderabad: [78.49, 17.39, 'हैदराबाद'], pune: [73.86, 18.52, 'पुणे'], ahmedabad: [72.57, 23.02, 'अहमदाबाद'],
  jaipur: [75.79, 26.91, 'जयपुर'], lucknow: [80.95, 26.85, 'लखनऊ'], kanpur: [80.33, 26.45, 'कानपुर'], nagpur: [79.09, 21.15, 'नागपुर'], indore: [75.86, 22.72, 'इंदौर'],
  bhopal: [77.41, 23.26, 'भोपाल'], patna: [85.14, 25.59, 'पटना'], surat: [72.83, 21.17, 'सूरत'], vadodara: [73.18, 22.31, 'वडोदरा'], chandigarh: [76.78, 30.73, 'चंडीगढ़'],
  amritsar: [74.87, 31.63, 'अमृतसर'], ludhiana: [75.86, 30.9, 'लुधियाना'], srinagar: [74.8, 34.08, 'श्रीनगर'], jammu: [74.86, 32.73, 'जम्मू'], leh: [77.58, 34.15, 'लेह'],
  shimla: [77.17, 31.1, 'शिमला'], dehradun: [78.03, 30.32, 'देहरादून'], varanasi: [83.01, 25.32, 'वाराणसी'], prayagraj: [81.85, 25.44, 'प्रयागराज'], agra: [78.01, 27.18, 'आगरा'],
  ayodhya: [82.2, 26.79, 'अयोध्या'], rishikesh: [78.27, 30.09, 'ऋषिकेश'], guwahati: [91.74, 26.14, 'गुवाहाटी'], shillong: [91.89, 25.58, 'शिलांग'], imphal: [93.94, 24.82, 'इम्फाल'],
  gangtok: [88.61, 27.33, 'गंगटोक'], itanagar: [93.61, 27.08, 'ईटानगर'], agartala: [91.28, 23.83, 'अगरतला'], aizawl: [92.72, 23.73, 'आइज़ोल'], kohima: [94.11, 25.67, 'कोहिमा'],
  bhubaneswar: [85.82, 20.3, 'भुवनेश्वर'], raipur: [81.63, 21.25, 'रायपुर'], ranchi: [85.31, 23.34, 'रांची'], visakhapatnam: [83.22, 17.69, 'विशाखापत्तनम'], vijayawada: [80.65, 16.51, 'विजयवाड़ा'],
  tirupati: [79.42, 13.63, 'तिरुपति'], kochi: [76.27, 9.93, 'कोच्चि'], thiruvananthapuram: [76.94, 8.52, 'तिरुवनंतपुरम'], kozhikode: [75.78, 11.26, 'कोझिकोड'], coimbatore: [76.96, 11.02, 'कोयंबटूर'],
  madurai: [78.12, 9.93, 'मदुरै'], mysuru: [76.64, 12.3, 'मैसूरु'], mangaluru: [74.86, 12.91, 'मंगलुरु'], panaji: [73.83, 15.49, 'पणजी'], goa: [73.83, 15.49, 'गोवा'],
  nashik: [73.79, 20.0, 'नासिक'], 'chhatrapati sambhajinagar': [75.34, 19.88, 'छत्रपति संभाजीनगर'], rajkot: [70.8, 22.3, 'राजकोट'], jodhpur: [73.02, 26.24, 'जोधपुर'], udaipur: [73.71, 24.59, 'उदयपुर'],
  gwalior: [78.18, 26.22, 'ग्वालियर'], jabalpur: [79.99, 23.18, 'जबलपुर'], meerut: [77.71, 28.98, 'मेरठ'], noida: [77.39, 28.54, 'नोएडा'], gurugram: [77.03, 28.46, 'गुरुग्राम'],
  puducherry: [79.81, 11.94, 'पुडुचेरी'], 'port blair': [92.73, 11.62, 'पोर्ट ब्लेयर'], kanyakumari: [77.54, 8.09, 'कन्याकुमारी'], siliguri: [88.4, 26.73, 'सिलीगुड़ी'],
  london: [-0.13, 51.51, 'लंदन'], 'new york': [-74.01, 40.71, 'न्यूयॉर्क'], dubai: [55.27, 25.2, 'दुबई'], singapore: [103.82, 1.35, 'सिंगापुर'], tokyo: [139.69, 35.68, 'टोक्यो'],
  beijing: [116.4, 39.9, 'बीजिंग'], shanghai: [121.47, 31.23, 'शंघाई'], 'hong kong': [114.17, 22.32, 'हांगकांग'], sydney: [151.21, -33.87, 'सिडनी'], melbourne: [144.96, -37.81, 'मेलबर्न'],
  toronto: [-79.38, 43.65, 'टोरंटो'], vancouver: [-123.12, 49.28, 'वैंकूवर'], 'san francisco': [-122.42, 37.77, 'सैन फ्रांसिस्को'], 'los angeles': [-118.24, 34.05, 'लॉस एंजिल्स'], chicago: [-87.63, 41.88, 'शिकागो'],
  washington: [-77.04, 38.91, 'वॉशिंगटन'], paris: [2.35, 48.86, 'पेरिस'], berlin: [13.4, 52.52, 'बर्लिन'], moscow: [37.62, 55.76, 'मॉस्को'], rome: [12.5, 41.9, 'रोम'],
  madrid: [-3.7, 40.42, 'मैड्रिड'], amsterdam: [4.9, 52.37, 'एम्स्टर्डम'], zurich: [8.54, 47.38, 'ज़्यूरिख'], istanbul: [28.98, 41.01, 'इस्तांबुल'], cairo: [31.24, 30.04, 'काहिरा'],
  nairobi: [36.82, -1.29, 'नैरोबी'], johannesburg: [28.05, -26.2, 'जोहान्सबर्ग'], lagos: [3.38, 6.52, 'लागोस'], 'sao paulo': [-46.63, -23.55, 'साओ पाउलो'], 'mexico city': [-99.13, 19.43, 'मेक्सिको सिटी'],
  kathmandu: [85.32, 27.72, 'काठमांडू'], dhaka: [90.41, 23.81, 'ढाका'], colombo: [79.86, 6.93, 'कोलंबो'], thimphu: [89.64, 27.47, 'थिम्पू'], male: [73.51, 4.18, 'माले'],
  karachi: [67.01, 24.86, 'कराची'], lahore: [74.34, 31.55, 'लाहौर'], islamabad: [73.05, 33.68, 'इस्लामाबाद'], kabul: [69.21, 34.56, 'काबुल'], tehran: [51.39, 35.69, 'तेहरान'],
  riyadh: [46.68, 24.71, 'रियाद'], doha: [51.53, 25.29, 'दोहा'], 'abu dhabi': [54.38, 24.45, 'अबू धाबी'], muscat: [58.41, 23.59, 'मस्कट'], mecca: [39.86, 21.39, 'मक्का'],
  bangkok: [100.5, 13.76, 'बैंकॉक'], 'kuala lumpur': [101.69, 3.14, 'कुआलालंपुर'], jakarta: [106.85, -6.21, 'जकार्ता'], bali: [115.19, -8.65, 'बाली'], seoul: [126.98, 37.57, 'सियोल'],
  yangon: [96.17, 16.84, 'यांगून'], hanoi: [105.85, 21.03, 'हनोई'], manila: [120.98, 14.6, 'मनीला'], taipei: [121.57, 25.03, 'ताइपे'], auckland: [174.76, -36.85, 'ऑकलैंड'],
};
for (const [k, v] of Object.entries(PLACES)) ALIAS.set(v[2], 'place:' + k);
// [lon, lat] of a city name, a region (its label point) or [lon, lat]
export function place(q) {
  if (Array.isArray(q)) return q;
  const k = String(q).toLowerCase(), a = ALIAS.get(k) || ALIAS.get(String(q));
  if (PLACES[k]) return PLACES[k].slice(0, 2);
  if (a && a.startsWith('place:')) return PLACES[a.slice(6)].slice(0, 2);
  const r = region(q); if (r) return r.l;
  console.warn(`[warn] map-story: unknown place "${q}" (use a city from mp.PLACES, a state / country, or [lon, lat])`); return [78, 22];
}
// a name in the reel's language (Natural Earth names; Marathi falls back to Hindi)
export function nameOf(q, lang = 'en') {
  const L = String(lang).split('-')[0], k = String(q).toLowerCase();
  if (PLACES[k]) return /^(hi|mr)$/.test(L) && !String(lang).includes('Latn') ? PLACES[k][2] : String(q).replace(/\b\w/g, c => c.toUpperCase());
  const r = region(q); if (!r) return String(q);
  const n = r.n || {}; if (String(lang).includes('Latn')) return n.en || r.id;
  return n[L] || (L === 'mr' ? n.hi : null) || n.en || r.id;
}

// ── themes ──
export const THEMES = {
  paper: { space: ['#EAF3F8', '#CFE3EE'], sea: '#BFDCEB', sea2: '#A9CFE3', land: '#FBF7EF', border: '#C9B79C', grid: 'rgba(40,90,130,.10)', india: '#FFF1DB', state: 'rgba(170,120,60,.55)', glow: 'rgba(80,140,190,.35)', ink: '#1D2433', hi: '#FF7A1A', dim: '#E7E2D8' },
  night: { space: ['#050B18', '#0B1A33'], sea: '#0B1D3A', sea2: '#08162E', land: '#1C2E52', border: '#3D5A92', grid: 'rgba(120,170,255,.10)', india: '#26406E', state: 'rgba(160,200,255,.45)', glow: 'rgba(60,160,255,.45)', ink: '#F2F6FF', hi: '#FFB347', dim: '#16233F' },
};
// colours as '#rgb', '#rrggbb' or 'rgb(r,g,b)'; mix() always returns '#rrggbb' so results can be mixed again
const rgbOf = (c) => {
  const s = String(c).trim(); let m = /^rgba?\(([^)]+)\)/.exec(s); if (m) return m[1].split(',').slice(0, 3).map(v => parseFloat(v));
  let x = s.replace('#', ''); if (x.length === 3) x = [...x].map(ch => ch + ch).join(''); const n = parseInt(x.slice(0, 6), 16) || 0; return [n >> 16 & 255, n >> 8 & 255, n & 255];
};
const toHex = (A) => '#' + A.map(v => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('');
const mix = (a, b, u) => { const A = rgbOf(a), B = rgbOf(b); return toHex(A.map((v, i) => v + (B[i] - v) * u)); };

// ── the map ──
// o: {view, theme: 'paper'|'night', lang, y (map centre on screen), z}
export function map(s, o = {}) {
  const T = THEMES[o.theme] || THEMES.paper, lang = o.lang ?? s.engine.lang?.code ?? 'en', W = 1080, Hh = 1920;
  const view = (v, y) => ({ ...viewOf(v, o), cy: y ?? o.y ?? 1000 });
  const flies = [], HL = new Map(), dimK = [], statesK = [], rings = [], routes = [], bubbles = [], traces = [], labels = [];
  let v0 = view(o.view ?? 'globe');
  // z 0 keeps the map, then labels and pins, under any card added after the map
  const overlay = s.add(h('div', { class: 'mp-overlay' }), { x: 0, y: 0, anchor: 'tl', z: o.z ?? 0 });
  // time helpers
  const keyed = (list, t, def = 0) => { let v = def; for (const k of list) { if (t < k.t) break; const u = clamp((t - k.t) / (k.d || 1e-6)); v = k.from + (k.to - k.from) * ease(k.e || 'swift')(u); if (u < 1) break; } return v; };
  const push = (list, t, to, d, e) => { const from = list.length ? list[list.length - 1].to : 0; list.push({ t, to, d, e, from }); };
  function cam(t) {
    let cur = v0;
    for (const f of flies) {
      if (t < f.t) break;
      const u = clamp((t - f.t) / f.d), e = ease(f.e)(u), A = cur, B = f.to;
      const dl = ((B.lon - A.lon + 540) % 360) - 180, dist = Math.hypot(dl * Math.cos(A.lat * RAD), B.lat - A.lat);
      const bump = Math.min(A.R, B.R) > 900 ? clamp(dist / 50) * 0.6 : clamp(dist / 90) * 0.2;
      cur = { lon: A.lon + dl * e, lat: A.lat + (B.lat - A.lat) * e, R: Math.exp(Math.log(A.R) + (Math.log(B.R) - Math.log(A.R)) * e) * (1 - bump * Math.sin(Math.PI * e)), cy: A.cy + (B.cy - A.cy) * e };
      if (u < 1) break;
    }
    return cur;
  }
  // projection for the current camera
  let PJ = null;
  const setCam = (V) => {
    const l0 = V.lon * RAD, p0 = V.lat * RAD, sp0 = Math.sin(p0), cp0 = Math.cos(p0), sl0 = Math.sin(l0), cl0 = Math.cos(l0), R = V.R, cx = W / 2, cy = V.cy;
    PJ = { V, R, cx, cy,
      v3(X, Y, Z) { return [cx + R * (Y * cl0 - X * sl0), cy - R * (cp0 * Z - sp0 * (X * cl0 + Y * sl0)), sp0 * Z + cp0 * (X * cl0 + Y * sl0)]; },
      p(lon, lat) { const l = lon * RAD, p = lat * RAD, cp = Math.cos(p); return this.v3(cp * Math.cos(l), cp * Math.sin(l), Math.sin(p)); },
      dist(lon, lat) { const l = lon * RAD - l0, p = lat * RAD; return Math.acos(clamp(sp0 * Math.sin(p) + cp0 * Math.cos(p) * Math.cos(l), -1, 1)) / RAD; },
    };
  };
  const visible = (r) => { if (!r.p.length) return false; const d = PJ.dist(r.c[0], r.c[1]); if (d - r.r > 92) return false; if (PJ.R * Math.sin(Math.min(d, 90) * RAD) - PJ.R * Math.sin(Math.min(r.r * 1.2 + 2, 90) * RAD) > 1500) return false; return true; };
  const ringPath = (g, ring) => {
    for (let k = 0; k < ring.length; k += 2) {
      let [x, y, z] = PJ.p(ring[k], ring[k + 1]);
      if (z < 0) { const dx = x - PJ.cx, dy = y - PJ.cy, m = PJ.R / (Math.hypot(dx, dy) || 1); x = PJ.cx + dx * m; y = PJ.cy + dy * m; }
      if (k === 0) g.moveTo(x, y); else g.lineTo(x, y);
    }
    g.closePath();
  };
  const regionPath = (g, r) => { g.beginPath(); for (const poly of r.p) for (const ring of poly) ringPath(g, ring); };
  const hlAt = (id, t) => { const L = HL.get(id); if (!L) return null; let a = 0, col = null; for (const k of L) { if (t < k.t) break; const u = clamp((t - k.t) / k.d); a = k.a0 + (k.a1 - k.a0) * ease('swift')(u); col = k.color; } return a > 0.001 ? [col, a] : null; };

  const canvas = s.canvas((g, t) => {
    setCam(cam(t)); const { R, cx, cy } = PJ, globe = R < 1500;
    const dimA = keyed(dimK, t), stA = keyed(statesK, t);
    // space + globe (or open sea when zoomed in)
    if (globe) {
      const bg = g.createLinearGradient(0, 0, 0, Hh); bg.addColorStop(0, T.space[0]); bg.addColorStop(1, T.space[1]); g.fillStyle = bg; g.fillRect(0, 0, W, Hh);
      g.save(); g.shadowColor = T.glow; g.shadowBlur = 80; g.fillStyle = T.sea; g.beginPath(); g.arc(cx, cy, R, 0, 7); g.fill(); g.restore();
      const sg = g.createRadialGradient(cx - R * 0.35, cy - R * 0.4, R * 0.1, cx, cy, R); sg.addColorStop(0, T.sea); sg.addColorStop(1, T.sea2); g.fillStyle = sg; g.beginPath(); g.arc(cx, cy, R, 0, 7); g.fill();
    } else { const bg = g.createLinearGradient(0, 0, 0, Hh); bg.addColorStop(0, T.sea); bg.addColorStop(1, T.sea2); g.fillStyle = bg; g.fillRect(0, 0, W, Hh); }
    // graticule
    g.strokeStyle = T.grid; g.lineWidth = 1.2; const step = R > 4000 ? 2 : R > 1500 ? 5 : 15;
    for (let lon = -180; lon < 180; lon += step) { g.beginPath(); let on = false; for (let lat = -85; lat <= 85; lat += 2.5) { const [x, y, z] = PJ.p(lon, lat); if (z < 0.02) { on = false; continue; } if (on) g.lineTo(x, y); else g.moveTo(x, y); on = true; } g.stroke(); }
    for (let lat = -80; lat <= 80; lat += step) { g.beginPath(); let on = false; for (let lon = -180; lon <= 180; lon += 2.5) { const [x, y, z] = PJ.p(lon, lat); if (z < 0.02) { on = false; continue; } if (on) g.lineTo(x, y); else g.moveTo(x, y); on = true; } g.stroke(); }
    // countries
    g.lineJoin = 'round'; g.lineWidth = R > 3000 ? 1.6 : 1.1;
    const glows = [];
    for (const c of D.countries) {
      if (c.id === 'IND' || !visible(c)) continue;
      const hl = hlAt(c.id, t); let fill = T.land; if (dimA > 0 && !hl) fill = mix(T.land, T.dim, dimA); if (hl) { fill = mix(fill, hl[0], hl[1]); glows.push([c, hl]); }
      regionPath(g, c); g.fillStyle = fill; g.fill('evenodd'); g.strokeStyle = T.border; g.stroke();
    }
    // tiny island nations: a dot when highlighted
    for (const c of D.countries) { if (c.p.length) continue; const hl = hlAt(c.id, t); if (!hl) continue; const [x, y, z] = PJ.p(c.l[0], c.l[1]); if (z < 0) continue; g.fillStyle = hl[0]; g.globalAlpha = hl[1]; g.beginPath(); g.arc(x, y, 9, 0, 7); g.fill(); g.globalAlpha = 1; }
    // India, official boundary: outline underneath, fill on top (inner seams disappear)
    if (visible(REG.get('IND'))) {
      const hl = hlAt('IND', t); let fill = mix(T.land, T.india, 1); if (dimA > 0 && !hl) fill = mix(fill, T.dim, dimA * 0.6); if (hl) { fill = mix(fill, hl[0], hl[1]); glows.push([INDIA, hl]); }
      regionPath(g, INDIA); g.strokeStyle = T.border; g.lineWidth = (R > 3000 ? 1.6 : 1.1) * 2.2; g.stroke(); g.fillStyle = fill; g.fill('nonzero'); g.strokeStyle = fill; g.lineWidth = 1; g.stroke();
      // states: highlight fills + borders
      if (R > 900) {
        for (const st of D.states) { const hl2 = hlAt(st.id, t); if (!hl2) continue; regionPath(g, st); g.fillStyle = mix(fill, hl2[0], hl2[1]); g.fill('nonzero'); g.strokeStyle = g.fillStyle; g.lineWidth = 1; g.stroke(); glows.push([st, hl2, true]); }
        if (stA > 0) { g.globalAlpha = stA; g.strokeStyle = T.state; g.lineWidth = R > 4000 ? 2 : 1.3; for (const st of D.states) { if (!visible(st)) continue; regionPath(g, st); g.stroke(); } g.globalAlpha = 1; }
      }
    }
    // glow around highlighted regions
    for (const [r, hl, isState] of glows) { if (hl[1] < 0.3) continue; g.save(); g.shadowColor = hl[0]; g.shadowBlur = 26 * hl[1]; regionPath(g, r); g.strokeStyle = isState ? 'rgba(255,255,255,.9)' : hl[0]; g.lineWidth = isState ? 2.4 : 2; g.stroke(); g.restore(); }
    // traced outlines (draw-on)
    for (const tr of traces) {
      const u = clamp((t - tr.t) / tr.d); if (u <= 0) continue; const r = tr.r;
      g.save(); g.shadowColor = tr.color; g.shadowBlur = 18; g.strokeStyle = tr.color; g.lineWidth = tr.w; g.lineCap = 'round';
      for (const poly of r.p) { const ring = poly[0]; const pts = []; for (let k = 0; k < ring.length; k += 2) pts.push(PJ.p(ring[k], ring[k + 1])); let L = 0; for (let i = 1; i < pts.length; i++) L += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]); if (L < 4) continue; g.setLineDash([L * u, L + 10]); g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.stroke(); }
      g.restore();
    }
    // rings (radar pulses) and bubbles
    for (const rg of rings) {
      if (t < rg.t || (rg.until != null && t > rg.until)) continue; const [x, y, z] = PJ.p(rg.at[0], rg.at[1]); if (z < 0.05) continue;
      for (let i = 0; i < rg.n; i++) { const u = (((t - rg.t) / rg.period + i / rg.n) % 1); g.strokeStyle = rg.color; g.globalAlpha = (1 - u) * 0.9; g.lineWidth = 4; g.beginPath(); g.arc(x, y, 14 + u * rg.r, 0, 7); g.stroke(); }
      g.globalAlpha = 1; g.fillStyle = rg.color; g.beginPath(); g.arc(x, y, 10, 0, 7); g.fill();
    }
    for (const b of bubbles) {
      const u = clamp((t - b.t) / 0.6); if (u <= 0) continue; const [x, y, z] = PJ.p(b.at[0], b.at[1]); if (z < 0.05) continue; const r = b.r * ease('out-back')(u);
      g.fillStyle = b.color; g.globalAlpha = 0.28; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); g.globalAlpha = 1; g.strokeStyle = b.color; g.lineWidth = 4; g.stroke();
    }
    // routes
    for (const rt of routes) {
      const u = clamp((t - rt.t) / rt.d); if (u <= 0) continue; const e = ease('in-out-cubic')(u), N = rt.pts.length - 1, last = Math.max(1, Math.round(N * e));
      const P = []; for (let i = 0; i <= last; i++) { const [X, Y, Z, k] = rt.pts[i]; P.push(PJ.v3(X * k, Y * k, Z * k)); }
      g.save(); g.lineCap = 'round'; g.lineJoin = 'round';
      if (rt.dash) g.setLineDash(rt.dash);
      g.shadowColor = rt.color; g.shadowBlur = 14; g.strokeStyle = rt.color; g.lineWidth = rt.w; g.beginPath(); let on = false;
      for (const [x, y, z] of P) { if (z < -0.02) { on = false; continue; } if (on) g.lineTo(x, y); else g.moveTo(x, y); on = true; } g.stroke(); g.restore();
      // endpoints + the moving icon
      for (const end of [rt.pts[0], u >= 1 ? rt.pts[N] : null]) { if (!end) continue; const [x, y, z] = PJ.v3(end[0], end[1], end[2]); if (z < 0) continue; g.fillStyle = '#fff'; g.beginPath(); g.arc(x, y, 9, 0, 7); g.fill(); g.fillStyle = rt.color; g.beginPath(); g.arc(x, y, 6, 0, 7); g.fill(); }
      if (rt.icon !== 'none' && u < 1 && P.length > 1) { const [x, y, z] = P[P.length - 1], [px, py] = P[P.length - 2]; if (z > 0) { g.save(); g.translate(x, y); g.rotate(Math.atan2(y - py, x - px)); drawIcon(g, rt.icon, rt.color, rt.size); g.restore(); } }
    }
    // DOM labels and pins follow the map
    for (const lb of labels) {
      const [x, y, z] = PJ.p(lb.at[0], lb.at[1]), u = clamp((t - lb.t) / 0.45), out = lb.until != null ? clamp((t - lb.until) / 0.3) : 0;
      const show = z > 0.05 && t >= lb.t && out < 1, sc = lb.pin ? 0.6 + 0.4 * ease('out-back')(u) : 0.7 + 0.3 * ease('out-back')(u), drop = lb.pin ? (1 - ease('bouncy')(u)) * -90 : 0;
      lb.el.style.opacity = show ? String(clamp(u * 2.2) * (1 - out)) : '0';
      lb.el.style.transform = `translate(${x.toFixed(1)}px, ${(y + drop).toFixed(1)}px) translate(-50%, ${lb.pin ? '-100%' : '-50%'}) scale(${sc.toFixed(3)})`;
    }
  }, { z: o.z ?? 0 });
  overlay.el.parentNode.appendChild(overlay.el);   // labels above the map canvas

  function drawIcon(g, kind, color, size = 1) {
    g.scale(size, size); g.fillStyle = '#fff'; g.strokeStyle = color; g.lineWidth = 3;
    if (kind === 'train' || kind === 'car' || kind === 'ship') { g.beginPath(); g.roundRect(-22, -13, 44, 26, 8); g.fill(); g.stroke(); g.fillStyle = color; g.fillRect(-12, -6, 9, 8); g.fillRect(3, -6, 9, 8); return; }
    // plane, nose to +x
    g.beginPath(); g.moveTo(26, 0); g.quadraticCurveTo(22, -5, 12, -5); g.lineTo(-2, -5); g.lineTo(-12, -24); g.lineTo(-20, -24); g.lineTo(-12, -5); g.lineTo(-22, -5); g.lineTo(-27, -13); g.lineTo(-32, -13); g.lineTo(-28, 0);
    g.lineTo(-32, 13); g.lineTo(-27, 13); g.lineTo(-22, 5); g.lineTo(-12, 5); g.lineTo(-20, 24); g.lineTo(-12, 24); g.lineTo(-2, 5); g.lineTo(12, 5); g.quadraticCurveTo(22, 5, 26, 0); g.closePath(); g.fill(); g.stroke();
  }
  const tm = (at) => s.at(at);
  const M = {
    canvas, overlay, lang, theme: T,
    // fly the camera: 'globe' | 'world' | 'india' | 'south-asia' | a state or country ('Maharashtra', 'IN-MH', 'JPN') | a city | [lon, lat, R] | {lon, lat, span}
    fly(at, to, f = {}) { flies.push({ t: tm(at), d: f.dur ?? 2.2, e: f.ease ?? 'in-out-cubic', to: view(to, f.y) }); flies.sort((a, b) => a.t - b.t); return M; },
    set(to, f = {}) { v0 = view(to, f.y); return M; },
    // fill a region (country / state / list) with a colour; o: {color, dur, alpha}; at: 'until' to remove later via clear()
    highlight(at, ids, f = {}) { for (const id of [].concat(ids)) { const r = region(id); if (!r) { console.warn(`[warn] map-story: unknown region "${id}"`); continue; } const k = r.id; if (!HL.has(k)) HL.set(k, []); const L = HL.get(k); const prev = L.length ? L[L.length - 1].a1 : 0; L.push({ t: tm(at) + (f.delay || 0), d: f.dur ?? 0.5, a0: prev, a1: f.alpha ?? 1, color: f.color ?? T.hi }); } return M; },
    clear(at, ids, f = {}) { return M.highlight(at, ids, { ...f, alpha: 0, color: f.color }); },
    // grey out everything not highlighted
    dim(at, on = true, f = {}) { push(dimK, tm(at), on ? (f.amount ?? 1) : 0, f.dur ?? 0.6); return M; },
    // fade the Indian state borders in / out
    states(at, on = true, f = {}) { push(statesK, tm(at), on ? 1 : 0, f.dur ?? 0.8); return M; },
    // draw an outline on (India's border tracing itself)
    trace(at, id = 'india', f = {}) { const r = /^(ind|india|bharat|भारत)$/i.test(id) ? INDIA : region(id); if (r) traces.push({ t: tm(at), d: f.dur ?? 2.4, r, color: f.color ?? T.hi, w: f.width ?? 5 }); return M; },
    // a heat map: values {id: number}; o: {from, to, stagger, dur, order: 'west'|'value', min, max}
    choropleth(at, values, f = {}) {
      const ent = Object.entries(values).map(([id, v]) => [region(id), v]).filter(([r]) => r); const vs = ent.map(e => e[1]), lo = f.min ?? Math.min(...vs), hi = f.max ?? Math.max(...vs);
      ent.sort((a, b) => (f.order === 'value' ? b[1] - a[1] : a[0].c[0] - b[0].c[0]));
      ent.forEach(([r, v], i) => M.highlight(tm(at) + i * (f.stagger ?? 0.06), r.id, { color: mix(f.from ?? '#FFE2B8', f.to ?? '#D9480F', hi > lo ? (v - lo) / (hi - lo) : 1), dur: f.dur ?? 0.5 }));
      return M;
    },
    // a radar pulse at a place; o: {color, r, n, period, until}
    ring(at, where, f = {}) { rings.push({ t: tm(at), at: place(where), color: f.color ?? T.hi, r: f.r ?? 90, n: f.n ?? 3, period: f.period ?? 1.6, until: f.until != null ? tm(f.until) : null }); return M; },
    bubble(at, where, f = {}) { bubbles.push({ t: tm(at), at: place(where), r: f.r ?? 60, color: f.color ?? T.hi }); if (f.label) M.label(at, where, f.label, { dy: 0 }); return M; },
    // an arc between two places with a plane (or 'train' / 'none'); o: {dur, color, lift, dash, width, icon, size}
    route(at, from, to, f = {}) {
      const A = place(from), B = place(to), v = (p) => { const l = p[0] * RAD, q = p[1] * RAD; return [Math.cos(q) * Math.cos(l), Math.cos(q) * Math.sin(l), Math.sin(q)]; };
      const a = v(A), b = v(B), om = Math.acos(clamp(a[0] * b[0] + a[1] * b[1] + a[2] * b[2], -1, 1)), lift = f.lift ?? clamp(om / RAD / 40) * 0.2 + 0.02, pts = [];
      for (let i = 0; i <= 64; i++) { const u = i / 64, s1 = om < 1e-6 ? 1 - u : Math.sin((1 - u) * om) / Math.sin(om), s2 = om < 1e-6 ? u : Math.sin(u * om) / Math.sin(om); pts.push([a[0] * s1 + b[0] * s2, a[1] * s1 + b[1] * s2, a[2] * s1 + b[2] * s2, 1 + lift * Math.sin(Math.PI * u)]); }
      routes.push({ t: tm(at), d: f.dur ?? 1.6, pts, color: f.color ?? T.hi, w: f.width ?? 6, dash: f.dash ?? null, icon: f.icon ?? 'plane', size: f.size ?? 1.1 });
      s.sfx(at, 'whoosh', { gain: 0.5 }); return M;
    },
    // a text label pinned to a place / region (follows the camera). o: {cls, size, color, until}
    label(at, where, text, f = {}) {
      const el = h('div', { class: ['mp-label', f.cls], html: md(text ?? nameOf(where, lang)) }); if (f.size) el.style.fontSize = f.size + 'px'; if (f.color) el.style.color = f.color;
      overlay.el.appendChild(el); labels.push({ el, at: place(where), t: tm(at), until: f.until != null ? tm(f.until) : null }); return M;
    },
    // a map pin with a name tag. o: {label, color, icon, until}
    pin(at, where, f = {}) {
      const el = h('div', { class: 'mp-pin' }, h('div', { class: 'tag', html: md(f.label ?? nameOf(where, lang)) }), h('div', { class: 'drop', style: { background: f.color ?? T.hi } }, f.icon ? icon(f.icon, { size: 34, color: '#fff', stroke: 2.4 }) : h('i')));
      overlay.el.appendChild(el); labels.push({ el, at: place(where), t: tm(at), pin: true, until: f.until != null ? tm(f.until) : null }); s.sfx(at, 'pop', { gain: 0.5 }); return M;
    },
    // name labels for many regions at once ('countries' near the view, or a list of ids)
    names(at, ids, f = {}) { [].concat(ids).forEach((id, i) => M.label(tm(at) + i * (f.stagger ?? 0.05), id, null, f)); return M; },
  };
  return M;
}

function viewOf(v, o = {}) {
  const fit = (bb, pad = 0.86) => {
    const lat = (bb[1] + bb[3]) / 2, sx = Math.max(0.4, (bb[2] - bb[0]) * Math.cos(lat * RAD)), sy = Math.max(0.4, bb[3] - bb[1]);
    const R = Math.min((1080 * pad / 2) / Math.sin(Math.min(89, sx / 2) * RAD), (1240 * pad / 2) / Math.sin(Math.min(89, sy / 2) * RAD));
    return { lon: ((bb[0] + bb[2]) / 2 + 540) % 360 - 180, lat, R };
  };
  if (Array.isArray(v)) return { lon: v[0], lat: v[1], R: v[2] ?? 2200 };
  if (v && typeof v === 'object') return { lon: v.lon, lat: v.lat, R: v.R ?? fit([v.lon - (v.span ?? 30) / 2, v.lat - (v.spanY ?? v.span ?? 30) / 2, v.lon + (v.span ?? 30) / 2, v.lat + (v.spanY ?? v.span ?? 30) / 2]).R };
  const k = String(v).toLowerCase();
  if (k === 'globe' || k === 'world') return { lon: o.lon ?? 78, lat: o.lat ?? 16, R: 450 };
  if (k === 'india') return fit([68.1, 6.6, 97.4, 37.1], 0.9);
  if (k === 'south-asia') return fit([60, 4, 100, 40], 0.92);
  if (PLACES[k]) return { lon: PLACES[k][0], lat: PLACES[k][1], R: 16000 };
  const r = region(v); if (r) return fit(r.bb);
  console.warn(`[warn] map-story: unknown view "${v}"`); return { lon: 78, lat: 16, R: 450 };
}

// ── cards around the map ──
export const head = (text, kicker) => h('div', { class: 'mp-head' }, kicker ? h('div', { class: 'k', html: md(kicker) }) : null, h('div', { class: 't', html: md(text) }));
export const stat = (value, label, o = {}) => h('div', { class: 'mp-stat', style: o.color ? { '--c': o.color } : {} }, h('b', { html: md(value) }), h('span', { html: md(label) }));
export const legend = (items, title) => h('div', { class: 'mp-legend' }, title ? h('div', { class: 'lt', html: md(title) }) : null, ...items.map(([c, l]) => h('div', { class: 'li' }, h('i', { style: { background: c } }), h('span', { html: md(l) }))));
export const chip = (text, color) => h('div', { class: 'mp-chip', style: color ? { background: color } : {}, html: md(text) });
export const source = (text) => h('div', { class: 'mp-source', html: md(text) });
// a heat-map scale bar: from colour -> to colour with end labels
export const scale = (lo, hi, o = {}) => h('div', { class: 'mp-scale' }, h('span', { text: lo }), h('i', { style: { background: `linear-gradient(90deg, ${o.from ?? '#FFE2B8'}, ${o.to ?? '#D9480F'})` } }), h('span', { text: hi }));

export function install(E) {
  // 'map-pop': cards pop up from below with a little overshoot
  E.registerIn('map-pop', (n, at, o = {}) => { n.from(at, { y: o.dist ?? 60, scale: 0.92, opacity: 0 }, { dur: o.dur ?? 0.5, ease: 'out-back' }); });
}
