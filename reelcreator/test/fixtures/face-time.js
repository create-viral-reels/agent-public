// The time map of a face reel, as the engine has it in studio/engine/face-time.js (only what the agent uses).
export const FPS = 30;
const f = (t) => Math.round(t * FPS), r3 = (t) => Math.round(t * 1000) / 1000;
export function segsOf(cuts, dur) {
  const off = (cuts || []).filter((c) => c.on !== false && c.e > c.s).map((c) => [f(c.s), f(c.e)]).sort((a, b) => a[0] - b[0]), end = Math.floor(dur * FPS + 1e-3), out = [];
  let a = 0;
  for (const [s, e] of off) { if (s > a) out.push([a, Math.min(s, end)]); a = Math.max(a, e); }
  if (a < end) out.push([a, end]);
  return out.map(([s, e]) => [r3(s / FPS), r3(e / FPS)]);
}
export const framesOf = (segs) => segs.reduce((n, [s, e]) => n + f(e) - f(s), 0);
