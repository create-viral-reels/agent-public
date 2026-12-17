// Pixel RPG kit: an original pixel world drawn per frame on canvas. import * as px from '/blz/styles/pixel-rpg/kit.js'
//   const W = px.world(s, { day: 1, level: 29 });  W.hero.run(0, 2).jump(1.2);  W.coin(1.4, 620);  W.levelUp(2.2)
import { h, md } from '/blz/engine/dom.js';
import { clamp } from '/blz/engine/core.js';

let S = 9;                                       // one game pixel = S screen pixels (world(s, {px}) sets it; 9 -> 120 x 213 game pixels)
const PAL = { H: '#2A1D1A', O: '#FF8A2A', S: '#F2C29B', E: '#1A1418', M: '#C2564A', T: '#21B3A8', t: '#178C84', B: '#3554B8', K: '#1D1A2E', W: '#FFFFFF', Y: '#FFD447', y: '#E8A321', R: '#E2453B', r: '#9E2A2A', G: '#2F8F5B', g: '#246F47', D: '#8A4A2C', d: '#5E2F1C', L: '#B8663B', C: '#E9E4FF' };
const HERO_TOP = ['....HHHH....', '...HHHHHH...', '..OHSSSSHO..', '..OSESSESO..', '..OSSSSSSO..', '...SSMMSS...', '....SSSS....', '...TTTTTT...', '..TTTTTTTT..', '..STTTTTTS..', '..TTttttTT..', '...TTTTTT...'];
const LEGS = { a: ['...BB..BB...', '...BB..BB...', '..KKK..KKK..'], b: ['....BBBB....', '...BB.BB....', '..KKK.KKK...'], c: ['....BBBB....', '....BB.BB...', '...KKK.KKK..'], j: ['..BB....BB..', '.BB......BB.', 'KKK......KKK'] };
const HEART = ['.RR.RR.', 'RRRRRRR', 'RRRRRRR', '.RRRRR.', '..RRR..', '...R...'];
const COIN = [['..YYYY..', '.YyYYYY.', 'YyYYYYYY', 'YyYYYYYY', 'YyYYYYYY', 'YyYYYYYY', '.YyYYYY.', '..YYYY..'], ['...YY...', '..YyYY..', '..YyYY..', '..YyYY..', '..YyYY..', '..YyYY..', '..YyYY..', '...YY...'], ['...Y....', '...y....', '...y....', '...y....', '...y....', '...y....', '...y....', '...Y....']];
function spr(g, rows, x, y, flip = false) { rows.forEach((row, j) => { [...row].forEach((c, i) => { if (c === '.') return; g.fillStyle = PAL[c]; g.fillRect(Math.round(x + (flip ? row.length - 1 - i : i)) * S, Math.round(y + j) * S, S, S); }); }); }
const rect = (g, x, y, w, hh, c) => { g.fillStyle = c; g.fillRect(Math.round(x) * S, Math.round(y) * S, Math.round(w) * S, Math.round(hh) * S); };

export function world(s, o = {}) {
  S = o.px ?? 9; const GW = Math.ceil(1080 / S), GH = Math.ceil(1920 / S);
  const groundY = o.groundY ?? Math.round(GH * 0.79), runs = [], jumps = [], coins = [], ups = [];
  let scrollRuns = [];
  const scrollAt = (t) => { let x = 0; for (const [a, b, sp] of scrollRuns) { if (t > a) x += (Math.min(t, b) - a) * sp; } return x; };
  const c = s.canvas((g, t) => {
    g.imageSmoothingEnabled = false;
    const sx = scrollAt(t);
    // sky bands (dusk), stars, moon
    ['#25265E', '#2E2B6E', '#3A3080', '#45398F', '#5A43A0', '#7A55B4'].forEach((col, i) => rect(g, 0, i * Math.ceil(groundY / 6), GW, Math.ceil(groundY / 6) + 1, col));
    for (let i = 0; i < 26; i++) { const x = (i * 37 + 11) % GW, y = (i * 23) % Math.round(groundY * 0.55); if ((Math.floor(t * 3) + i) % 7) rect(g, x, y, 1, 1, '#E9E4FF'); }
    for (let my = -7; my <= 7; my++) for (let mx = -7; mx <= 7; mx++) { if (mx * mx + my * my <= 49 && (mx - 4) * (mx - 4) + (my + 2) * (my + 2) > 36) rect(g, GW - 26 + mx, 26 + my, 1, 1, '#FFF3C4'); }
    // clouds + hills parallax
    for (let k = 0; k < 4; k++) { const x = ((k * 70 - sx * 0.2) % 280 + 280) % 280 - 50, y = 60 + (k % 2) * 30; rect(g, x, y, 24, 6, '#C9C2F2'); rect(g, x + 5, y - 4, 14, 4, '#C9C2F2'); }
    for (let k = 0; k < 5; k++) { const x = ((k * 64 - sx * 0.5) % 320 + 320) % 320 - 70; for (let st = 0; st < 6; st++) rect(g, x + st * 4, groundY - 8 - st * 5, 56 - st * 8, 8 + st * 5, st % 2 ? '#2F8F5B' : '#2A8052'); }
    // ground bricks
    rect(g, 0, groundY, GW, GH - groundY, '#5E2F1C');
    for (let row = 0; row < Math.ceil((GH - groundY) / 10); row++) for (let col = -1; col < GW / 12 + 2; col++) { const x = col * 12 + (row % 2) * 6 - (sx % 12); rect(g, x + 1, groundY + row * 10 + 1, 10, 8, row ? '#8A4A2C' : '#B8663B'); }
    rect(g, 0, groundY, GW, 2, '#3BC27A');
    // coins
    for (const cn of coins) { const u = t - cn.t; if (u < -0.6) { spr(g, COIN[Math.floor(t * 8) % 3 === 2 ? 1 : Math.floor(t * 8) % 3], cn.x / S - sx * 0 - 4, cn.y / S - 4); continue; } if (u < 0) { spr(g, COIN[Math.floor(t * 10) % 3], cn.x / S - 4, cn.y / S - 4); continue; } if (u < 0.5) spr(g, COIN[Math.floor(u * 20) % 3], cn.x / S - 4, cn.y / S - 4 - u * 40); }
    // hero
    let hx = (o.heroX ?? Math.round(GW * 0.28)), hy = groundY - 15, moving = false;
    for (const [a, b] of runs) if (t >= a && t < b) moving = true;
    let air = 0; for (const [a, d] of jumps) { const u = (t - a) / d; if (u >= 0 && u < 1) air = Math.sin(Math.PI * u) * 34; }
    const legs = air > 0 ? LEGS.j : moving ? [LEGS.a, LEGS.b, LEGS.c, LEGS.b][Math.floor(t * 12) % 4] : LEGS.a;
    rect(g, hx + 2, groundY - 1, 8, 1, 'rgba(0,0,0,.35)');
    spr(g, [...HERO_TOP, ...legs], hx, hy - air);
    // level-up sparkle ring
    for (const lt of ups) { const u = (t - lt) / 0.8; if (u < 0 || u > 1) continue; for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2, r = 6 + u * 30; rect(g, hx + 6 + Math.cos(a) * r, hy + 6 - air + Math.sin(a) * r, 2, 2, u < 0.5 ? '#FFD447' : '#FFFFFF'); } }
  }, { z: 0 });
  c.cls('px-canvas');
  // HUD (DOM, pixel font)
  const day = h('div', { class: 'day', text: `DAY ${String(o.day ?? 1).padStart(2, '0')}` }), lv = h('div', { class: 'lv', text: `LV ${o.level ?? 1}` });
  const coinTxt = h('div', { class: 'coins', text: `◆ x${String(o.coins ?? 0).padStart(2, '0')}` });
  const hearts = h('canvas', { width: 3 * 8 * S, height: 6 * S, class: 'px-canvas' }); const hg = hearts.getContext('2d'); [0, 1, 2].forEach(i => spr(hg, HEART, i * 8, 0));
  // below the platform header (top 210 px)
  s.add(h('div', { class: 'px-hud' }, h('div', {}, day, lv), h('div', { class: 'right' }, hearts, coinTxt)), { x: 60, y: o.hudY ?? 230, anchor: 'tl', z: 3 });
  let coinCount = o.coins ?? 0; const coinEvents = [];
  s.every((t) => { const n = coinCount + coinEvents.filter(e => t >= e).length; const txt = `◆ x${String(n).padStart(2, '0')}`; if (coinTxt.textContent !== txt) coinTxt.textContent = txt; });
  const api = {
    canvas: c, day, lv,
    hero: { run(from, to, speed = 60) { const a = s.at(from), b = s.at(to); runs.push([a, b]); scrollRuns.push([a, b, speed]); return api.hero; }, jump(at, d = 0.55) { jumps.push([s.at(at), d]); s.sfx(at, 'jump', { gain: 0.6 }); return api.hero; } },
    coin(at, x = 340, y = 1300) { const t = s.at(at); coins.push({ t, x, y }); coinEvents.push(t); s.sfx(t, 'coin', { gain: 0.7 }); const p = s.add(h('div', { class: 'px-pop', text: '+1' }), { x, y: y - 40, z: 4 }); p.hide(); p.set(t, { opacity: 1 }).to(t, { y: -70 }, { dur: 0.5, ease: 'out-quad' }).to(t + 0.5, { opacity: 0 }, { dur: 0.2 }); return api; },
    levelUp(at, text = 'LEVEL UP!') { const t = s.at(at); ups.push(t); s.sfx(t, 'success'); const b = s.add(h('div', { class: 'px-title', html: md(text) }), { x: 540, y: 700, z: 5 }); b.in(t, 'pop', { ease: 'steps(5)', dur: 0.4 }); return b; },
    setDay(at, d) { s.node(day).set(at, { text: `DAY ${String(d).padStart(2, '0')}` }); return api; },
    setLevel(at, l) { s.node(lv).set(at, { text: `LV ${l}` }); return api; },
  };
  return api;
}
export const dialog = (src) => h('div', { class: 'px-dialog', html: md(src) });
export const tag = (src) => h('div', { class: 'px-tag', html: md(src) });
export const title = (src) => h('div', { class: 'px-title', html: md(src) });
export function install(E) { }
