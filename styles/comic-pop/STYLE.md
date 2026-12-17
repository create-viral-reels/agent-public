# /comic-pop · Comic Pop (style 29)

> Pop-art comic pages. Thick black panel borders with hard shadows, Ben-Day halftone shading and sunburst rays,
> speech bubbles, starburst sound effects that smash in with speed lines, yellow caption boxes and an original hero
> reacting in every panel: surprised, then celebrating.

**Best for:** funny stories and skits, problem → solution hooks, relatable pain points, before/after, kids and
education, gaming, turning a meme format into something premium. **Avoid for:** serious finance, health, grief.
**Look at first:** `reference/sheet.jpg`, `reference/preview.mp4`.
**Fonts:** best with Bangers (`blz fonts install Bangers`); without it, Anton with a skew does the shouting.

## Look
- **Page:** cream `#FFF6DF` with fine red halftone dots.
- **Panels (`cp.panel({w, h, bg, rays})`):** 9 px black border, 10 px hard shadow, halftone shading fading in from one
  corner, optional sunburst rays. Put things inside with `P.slot` (or `cp.hero(s, P, ...)`).
- **Hero (`cp.hero(s, P, {x, y, scale, pose})`):** the shared original narrator in a red-and-yellow outfit, clipped
  by the panel. Poses: idle, surprised, celebrate, facepalm, think, point-*, thumbs-up, shrug...
- **Lettering:** `cp.bubble(text, {tail, shout})`, `cp.caption('Monday, 9:02 a.m.')`, `cp.burst('WHAT?!', {color})`,
  `cp.word('POW!', {color})` (outlined, hard shadow), `cp.icon(name)` with a comic shadow.
- Palette: yellow `#FFD43B`, red `#FF3B30`, blue `#2E7CF6`, magenta `#FF3EA5`, cyan `#2EC4F1`, ink `#111`.

## Motion
- Panels `zoom` in; bubbles, bursts and words `smash` in (registered by this kit: from tiny with a twist and a
  springy overshoot, plus an `impact`). Speed lines (`cp.speed`) burst behind every sound effect.
- The hero changes pose on the beat (`.pose(at, 'surprised')`).
- Transition: `push-left` 0.45 s (turning to the next page). Pacing: 1.5 beats/s, punchy comic timing.

## Signature moves (use 3+ per reel)
1. A panel with a caption box setting the scene.
2. The hero's reaction pose + a speech bubble.
3. A starburst sound effect smashing in with speed lines.
4. A split page: problem panel next to solution panel.
5. A giant outlined "POW!" word for the payoff.

## Captions
Chunk captions, 3 words, Nunito 900 caps, ink with red for the current word, at y 1420 (below the panels).

## Sound
Voice: expressive storyteller with comic timing (x1.05-1.1); pauses before the punchline. Music: `playful` at -20 dB.
Sound: `impact` for bursts, `pop` for bubbles, `whoosh` for panels, `jump` for icons, `stamp` for short words.
Sound-effect words are fun to localise: "POW!", "BAM!" (en), "ドン!" (ja), "ZAS!" (es).

## Adapting it to any topic
Problem panel → reaction → solution panel → POW. *SaaS:* "My spreadsheet crashed?!" → the app → "SAVED!".
*Fitness:* "Stairs?!" → 30 days later → "EASY!". *Personal finance:* "Where did my money go?!" → budget app → "+$400".
Recolour the hero (`top`, `top2`, `skin`, `hair`, `hairStyle`, `glasses`) to match the creator.


### Visual vocabulary (any topic)
| beat | show it as |
|---|---|
| the hook, a big claim | a `panel` + `burst('BOOM')` |
| a key number | a big `word` + `speed` lines |
| a comparison (A vs B) | two `panel`s |
| steps, a list, a process | a `panel` per step with a `caption` |
| proof, an example, a quote | a `bubble` from the `hero` |
| the call to action | `burst('FOLLOW!')` |
For India: write in the reel's language (Hindi, Hinglish, Tamil ...), use ₹ with lakh / crore, Indian names, places and everyday situations,
and research real numbers first (`blizmatt/guides/topic-to-visuals.md`).

## Scene recipes
```js
import { scene } from '/blz/engine/index.js';
import * as cp from '/blz/styles/comic-pop/kit.js';
const problem = scene('problem', { from: 'w:0', to: '"then"' }, s => {
  const P = cp.panel({ w: 1000, h: 820, bg: cp.CYAN, rays: true }); s.add(P, { x: 540, y: 820 }).in('w:0', 'zoom');
  cp.hero(s, P, { x: 330, y: 880, scale: 0.92 }).pose('"crashed"', 'surprised');
  s.add(cp.bubble('My spreadsheet *crashed?!*', { tail: 'bl', w: 470 }), { x: 720, y: 640 }).in('"spreadsheet"', 'smash');
  s.add(cp.burst('NOOO!', { color: cp.YELLOW }), { x: 790, y: 1360 }).in('"crashed"+0.3', 'smash'); cp.speed(s, 790, 1360, '"crashed"+0.3');
});
const fix = scene('fix', { from: '"then"' }, s => {
  s.add(cp.word('SAVED!', { color: cp.YELLOW, size: 180 }), { x: 540, y: 960 }).in('"saved"', 'smash');
});
export default [problem, fix];
```

## Kit API (`/blz/styles/comic-pop/kit.js`)
`panel({w, h, bg, rays})` → `{el, slot}` · `bubble(md, {tail: 'bl'|'br'|'b'|'tl'|'tr', w, shout})` ·
`burst(text, {color, size, points, font, ink})` · `caption(md)` · `word(text, {color, size})` · `icon(name, {size, stroke})` ·
`hero(s, panel, {x, y, scale, pose, top, top2, look})` → narrator `{pose(at, name), in, out}` ·
`speed(s, x, y, at, {color, count, r0, dur, width})` · IN preset `'smash'` `{from, twist, dur, sound, sfx}` ·
colours `YELLOW RED BLUE MAGENTA CYAN`.

## Do / Don't
- Do keep 1-2 panels per page and one sound effect per beat.
- Do use the hero's face for the emotion; keep bubbles to 6 words.
- Don't copy existing comic characters, logos or famous panels; don't stack more than 2 bursts at once.

---

