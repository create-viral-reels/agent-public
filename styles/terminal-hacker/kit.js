// Terminal Hacker kit. import * as th from '/blz/styles/terminal-hacker/kit.js'
import { h } from '/blz/engine/dom.js';
import { rng } from '/blz/engine/core.js';

// hex-code rain on a canvas (put it in a layer:'under' scene). o: {color, alpha, cols, speed, seed}
export function rain(s, o = {}) {
  const r = rng(o.seed ?? 7), cols = o.cols ?? 36, cw = 1080 / cols, CH = '0123456789ABCDEF<>/{}[]=+*#$', col = o.color ?? (getComputedStyle(document.documentElement).getPropertyValue('--ph').trim() || '#39FF7A');
  const C = Array.from({ length: cols }, () => ({ sp: 160 + r() * 340, off: r() * 1920, len: 8 + Math.floor(r() * 18), seed: Math.floor(r() * 1e6) }));
  return s.canvas((g, t) => {
    g.font = `600 ${Math.round(cw * 0.9)}px "JetBrains Mono", monospace`; g.textAlign = 'center';
    C.forEach((c, i) => { const head = (c.off + t * c.sp * (o.speed ?? 1)) % (1920 + c.len * cw) ; for (let k = 0; k < c.len; k++) {
      const y = head - k * cw; if (y < -cw || y > 1960) continue; const ch = CH[(c.seed + k * 7 + Math.floor(t * 12 + k)) % CH.length];
      g.globalAlpha = (k === 0 ? 1 : (1 - k / c.len) * 0.75) * (o.alpha ?? 0.35); g.fillStyle = k === 0 ? '#E8FFE9' : col; g.fillText(ch, i * cw + cw / 2, y); } });
    g.globalAlpha = 1;
  }, { z: 0 });
}
// a terminal window with a scripted session. returns {el, node(s), cmd, out, prog, caret}
//   T.cmd(at, 'npm run build', {cps})   types a command after the prompt
//   T.out(at, 'text', 'ok'|'dim'|'err')  prints a line instantly (with a tick)
//   T.prog(at, 'Sorting', dur)            an ASCII progress bar that fills [#####-----] 50%
export function term(s, o = {}) {
  const body = h('div', { class: 'th-body' });
  const el = h('div', { class: 'th-term', style: { width: (o.w ?? 960) + 'px' } }, h('div', { class: 'th-bar' }, h('i'), h('i'), h('i'), h('span', { text: o.title ?? '~/projects — zsh' })), body);
  const N = s.add(el, { x: o.x ?? 540, y: o.y ?? 960, anchor: o.anchor ?? 'c' });
  const line = (cls) => { const l = h('div', { class: 'th-line ' + cls }); body.appendChild(l); return l; };
  const api = { el, node: N,
    cmd(at, text, op = {}) { const l = line('cmd'); const n = s.node(l); n.hide().set(at, { opacity: 1 }); n.type(at, text, { cps: op.cps ?? 22, caret: true }); s.sfx(at, 'type'); return api; },
    out(at, text, kind = '', op = {}) { const l = line(kind); l.textContent = text; s.node(l).hide().set(at, { opacity: 1 }); if (op.sfx !== false) s.sfx(at, kind === 'err' ? 'error' : 'tick', { gain: 0.5 }); return api; },
    prog(at, label, dur = 1.2, op = {}) { const l = line('prog'); const n = s.node(l); const w = op.width ?? 20, t0 = s.at(at);
      n.hide().set(t0, { opacity: 1 }); const steps = op.steps ?? 20;
      for (let k = 0; k <= steps; k++) { const f = k / steps, fill = Math.round(f * w); n.set(t0 + f * dur, { text: `${label} [${'#'.repeat(fill)}${'-'.repeat(w - fill)}] ${Math.round(f * 100)}%` }); }
      return api; },
  };
  return api;
}
// big glowing pixel text that can glitch
export const big = (text, o = {}) => h('div', { class: 'th-big', text, style: o.size ? { fontSize: o.size + 'px' } : {} });
export const banner = (title, sub) => h('div', { class: 'th-banner' }, h('b', { text: title }), sub && h('span', { text: sub }));
export const tag = (t) => h('div', { class: 'th-tag', text: t });
// RGB-split glitch with jitter for ~dur seconds (deterministic)
export function glitch(s, node, at, o = {}) {
  const t0 = s.at(at), dur = o.dur ?? 0.35, r = rng(o.seed ?? 3), n = Math.round(dur / 0.04);
  for (let k = 0; k < n; k++) { const tt = t0 + k * 0.04, a = (r() - 0.5) * (o.amp ?? 18); node.set(tt, { '--gx': a, x: (r() - 0.5) * (o.jitter ?? 16) }); }
  node.set(t0 + dur, { '--gx': 0, x: 0 }); s.sfx(t0, 'glitch', { gain: 0.5 }); return node;
}
export function install(E) { }
