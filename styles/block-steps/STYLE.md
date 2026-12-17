# /block-steps · Block Steps (style 41)

> A sunny block-built hillside in real 3D with a blocky guide standing on the grass in front: waving, jumping, walking.
> Clean white app cards float in the sky, chunky pixel numbers count the steps, purple-pink breaks rain pixel confetti,
> and pixel-dissolve cuts move from one idea to the next.

**Best for:** step-by-step tutorials and setups, tool and app guides, "how I made this" reels, gaming and creator tips,
kids and teen education, challenges and level-ups, fun product explainers.
**Avoid for:** luxury, serious news, sensitive topics, finance-heavy data (use data-story or rupee-cards).
**Look at first:** `reference/sheet.jpg`, `reference/preview.mp4`. Needs WebGL (3D), like voxel-world.

## Look
- **The world (`bs.hillside(s, {at})`):** terraces of rounded grass blocks rising away from a low camera, dirt edges,
  flowers, block trees, block clouds, a blue sky. It builds itself front to back in ~1 s.
- **The guide (`bs.guide(W, {...})`):** an original blocky character on the grass in the foreground (purple hoodie;
  recolour with `hoodie`, `pants`, `skin`, `hair`). Moves: `wave(at, dur)`, `jump(at)`, `walk(from, to)`, `turn(at, deg)`.
  For flat beats, give the guide its own small world (`world(s, {...})` from voxel-world) in a corner.
- **Overlays:** `bs.head` (white Inter 800 with a soft shadow, one *word* yellow; `{dark: true}` on light pages),
  `bs.mini` (small app card with an icon), `bs.app` (Claude-style window with a file chip and an input), `bs.chip`,
  `bs.step(n, title)` (pixel number + title), `bs.pixNum('₹0')` (5×7 pixel digits, ₹ $ % + x K), `bs.dots(n, i)`.
- **Flat pages (`bs.bg`):** `dream` (purple → pink) for "wow" beats, `lilac` (fine grid) for step pages.

## Motion
- Cards `pop`, pixel numbers `pop-big`, headlines pop word by word, confetti on the "wow" beat (`bs.confetti`).
- Transition: `pixels` 0.6 s (purple squares fill the frame at random, the cut happens under them, then they clear).
- Pacing ~1.4 beats/s, playful and bouncy. The guide waves on hello, jumps on the win, walks during "let's go".

## Signature moves (use 3+ per reel)
1. The hillside builds itself while the guide pops up and waves under the headline.
2. Three mini cards float in the sky in a row ("you type · it writes · it animates").
3. A pixel-dissolve cut to a purple-pink page with a giant pixel number and confetti.
4. Step pages: pixel "01" + the step title, the app window with the real action, the guide in the corner.
5. The guide jumps on the payoff.

## Visual vocabulary: any topic as a game-like guide
| idea in the script | show it as |
|---|---|
| steps, a setup, a recipe | `bs.step(n, ...)` pages on `lilac` + `bs.app` / `bs.mini` with the real step |
| a price, a number, a score | `bs.pixNum` on `dream` + confetti (`₹0`, `100%`, `3x`) |
| a tool / an app / a website | `bs.app` with its name and the actual input |
| "it's easy / you can too" | the guide waves or jumps on the hillside |
| a list of features | 3 `bs.mini` cards in the sky |
| progress / levels | `bs.dots(n, i)` + "01 → 02 → 03" pixel numbers |
Understand the real steps of the topic first; every card shows real words (file names, buttons, results), not placeholders.

## Captions
Chunk, 3 words, Inter 800 white with a dark shadow, current word yellow, at y 1180 (between the sky cards and the guide).
On light pages use short captions or turn them off for that scene.

## Sound
Voice: upbeat young creator, clear and quick (x1.05-1.1). Music: `chip` at -22 dB. Sounds: `pop` for cards, `jump` for the
guide's jump, `coin` / `success` for wins, `bubble` for small chips, `click` for buttons.

## Scene recipes
```js
import { scene } from '/blz/engine/index.js';
import { world } from '/blz/styles/voxel-world/kit.js';
import * as bs from '/blz/styles/block-steps/kit.js';
const hill = scene('hill', { from: 'w:0', to: '"free"' }, s => {
  const W = bs.hillside(s, { at: 'w:0' }); bs.guide(W, { at: 0.5 }).wave('"hey"', 1.4).jump('"easy"');
  s.add(bs.head("everyone's making *motion graphics*"), { x: 540, y: 330 }).words('pop', 'w:0');
});
const step1 = scene('step1', { from: '"first"', tr: 'pixels' }, s => {
  s.add(bs.bg('lilac'), { x: 0, y: 0, anchor: 'tl' });
  s.add(bs.step(1, 'upload the *skill file*'), { x: 90, y: 360, anchor: 'cl' }).in('s+0.2', 'slide-left');
  const A = bs.app({ file: 'SKILL.md', input: 'What are we making today?' }); s.add(A.el, { x: 540, y: 820 }).in('s+0.4', 'pop');
  const W2 = world(s, { cam: [0, 1.4, 8], target: [0, 1.1, 0], orbit: false }); bs.guide(W2, { x: -1.15, z: 0, y: -1.35, scale: 0.85 });
});
export default [hill, step1];
```

## Kit API (`/blz/styles/block-steps/kit.js`)
`hillside(s, {at, seed, rows, flowers, trees, clouds, world})` → world `W` (three-kit world: `W.cam`, `W.every`, `W.add`) ·
`guide(W, {at, x, y, z, scale, hoodie, pants, skin, hair})` → `{wave(at, dur), jump(at), walk(from, to), turn(at, deg), group}` ·
`bg('dream'|'lilac')` · `head(md, {dark, size})` · `mini(title, icon)` · `app({title, file, input})` → `{el, body, input, txt}` ·
`chip(md, {tone: 'y'|'p', icon})` · `dots(n, i)` · `pixNum(text, {cell, color})` · `step(n, md, {cell, color})` · `confetti(s, at, {x, y, count})` ·
transition `'pixels'` (`{type: 'pixels', color}`) · colours `PURPLE PINK YELLOW INK WHITE`.

## Do / Don't
- Do keep the guide in every block scene and change what it does on the key words.
- Do keep cards in the sky (y 600-950) so they never cover the guide.
- Don't recreate a real game's characters, textures, logos or UI; this world and guide are original.

---

