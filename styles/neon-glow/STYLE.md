# /neon-glow · Neon Glow (style 30)

> Night-time neon on a dark brick wall. A violet tube frame draws itself on, signs flicker to life one by one like
> real glass tubes in pink, cyan and gold, line icons trace themselves in light, and each sign throws a soft coloured
> glow onto the bricks behind it.

**Best for:** nightlife, music and events, food and drinks, gaming, creators' personal brands, "open 24/7" and
always-on messages, quotes and mottos. **Avoid for:** finance and legal, healthcare, very long text.
**Look at first:** `reference/sheet.jpg`, `reference/preview.mp4`.

## Look
- **Wall (`ng.wall(s)` in a `layer: 'under'` scene):** dark aubergine bricks `#1A0F27` with deep mortar lines,
  vignette .55, grain .05. Nothing else is bright except the neon.
- **Signs (`ng.sign(text, {color, size, tube, script})`):** a near-white core with a 5-layer coloured glow. `tube: true`
  is an outlined glass tube; `script: true` is an italic serif for the small "handwritten" lines.
- **Icons (`ng.icon(name, {color})`), frames (`ng.frame({w, h, color})`), tags (`ng.tag(text)`):** the same tube light.
- **Light spill (`ng.light(s, x, y, {w, h, color, alpha, at})`):** a soft pool of colour on the bricks behind a sign;
  add it before the sign so it sits underneath, and give it the same `at` so it switches on with the sign.
- Palette: wall `#120A1E`, pink `#FF3EA5`, cyan `#3EF0FF`, gold `#FFD23E`, green `#3EFF8B`, violet `#A35CFF`.

## Motion
- Signs switch on with `flicker` (registered by this kit; or `ng.flicker(s, node, at)`): a few uneven blinks over 0.4 s
  with a quiet electric `glitch`, then steady. Lit signs `hum` (tiny brightness wobble).
- Frames and icons draw on along their tubes (`ng.drawOn`, 0.7-1.0 s).
- Slow and moody: 1.1 beats/s. Transition: `dip` to black 0.5 s, as if the lights went off.

## Signature moves (use 3+ per reel)
1. The tube frame drawing itself on.
2. A big word flickering on, then humming.
3. Small italic "script" lines in gold above the main sign.
4. Line icons tracing themselves in light.
5. Coloured light spilling onto the bricks as each sign turns on.

## Captions
Chunk captions, 3 words, Nunito 800 with a pink glow, cyan for the current word, at y 1420.

## Sound
Voice: smooth late-night radio host (x0.95-1.0). Music: `synthwave` at -20 dB. Sound: a quiet `glitch` buzz per
flicker, `whoosh-soft` for drawing tubes, `chime` for a tag. Short words work best on signs in any language;
for CJK use 2-4 characters per sign.

## Adapting it to any topic
Put the key words on signs. *Restaurant:* "OPEN" + "late-night ramen". *Musician:* the song title in pink, the date
in cyan tube. *Gym:* "NO DAYS OFF" + bolt icon. *SaaS:* "Always on" + icons for features. Keep 1-3 signs per scene.


### Visual vocabulary (any topic)
| beat | show it as |
|---|---|
| the hook, a big claim | a `sign(text)` flickering on |
| a key number | `sign('₹99', {color})` |
| a comparison (A vs B) | two `frame`s in different colours |
| steps, a list, a process | `item(icon, label, color)` lighting one by one |
| proof, an example, a quote | a `tag` |
| the call to action | `sign('Open now')` |
For India: write in the reel's language (Hindi, Hinglish, Tamil ...), use ₹ with lakh / crore, Indian names, places and everyday situations,
and research real numbers first (`blizmatt/guides/topic-to-visuals.md`).

## Scene recipes
```js
import { scene } from '/blz/engine/index.js';
import * as ng from '/blz/styles/neon-glow/kit.js';
const wall = scene('wall', { layer: 'under' }, s => ng.wall(s));
const open = scene('open', { from: 'w:0', to: '"menu"' }, s => {
  ng.light(s, 540, 800, { color: ng.PINK, alpha: 0.6, at: '"ramen"' });
  s.add(ng.sign('late-night', { color: ng.GOLD, size: 70, script: true }), { x: 540, y: 620 }).in('w:0', 'flicker');
  ng.hum(ng.flicker(s, s.add(ng.sign('RAMEN', { color: ng.PINK, size: 220 }), { x: 540, y: 800 }), '"ramen"'));
});
const menu = scene('menu', { from: '"menu"' }, s => {
  const it = ng.item('fire', 'Spicy', ng.PINK); s.add(it, { x: 540, y: 900 });
  ng.drawOn(s, s.node(it.querySelector('svg')), '"spicy"');
});
export default [wall, open, menu];
```

## Kit API (`/blz/styles/neon-glow/kit.js`)
`wall(s)` · `light(s, x, y, {w, h, color, alpha, at})` · `sign(text, {color, size, tube, script})` ·
`icon(name, {color, size, stroke})` · `frame({w, h, r, color})` · `tag(text, {color})` · `item(icon, label, color)` ·
`flicker(s, node, at, {seq, sfx})` · `drawOn(s, node, at, {dur})` · `hum(node)` · IN preset `'flicker'` ·
colours `PINK CYAN GOLD GREEN VIOLET`.

## Do / Don't
- Do keep the wall dark and let only the tubes glow; 2-3 colours per scene.
- Do flicker each sign once only, never the whole frame (photosensitive viewers).
- Don't use long sentences on signs; don't put neon on light backgrounds.

---

