# /clay-pop · Clay Pop (style 45)

> Claymation in 3D. Soft plasticine objects with fingerprints and lumps squash, stretch, drop and bounce on a pastel
> backdrop, animated "on twos" (12 fps) with a tiny hand-made jitter like real stop-motion. Coins stack up, a piggy bank
> wobbles, a kulhad of chai steams, a little clay buddy waves, bars grow like dough, chunky clay titles pop on top.

**Best for:** money and saving tips, personal finance for beginners, food and recipes, kids and parenting, health and
daily habits, productivity tips, simple explainers of any idea, friendly product features, festive greetings (diya,
gifts, laddoo), cute brand stories, "did you know" facts.
**Avoid for:** serious news, luxury, dense data, anything that needs real footage.
**Look at first:** `reference/sheet.jpg`, `reference/preview.mp4`.

## Look
- **World (`cp.world(s, {bg, cam, target, stop})`):** a pastel backdrop (`cream peach mint sky lilac butter pink`), soft
  key light with real shadows, contact shadows under every object. `stop: 12` (default) animates on twos; `stop: false`
  is smooth. One world per scene; change the backdrop colour per scene.
- **Objects** (all stand on the floor and face the camera; `at: [x, y, z]`, `scale`, `turn` in degrees): `blob` · `coin`
  (₹ or any symbol, upright or `flat`) · `stack` · `piggy` · `buddy` (skin `light|medium|brown|dark`, `top`, `pants`, `hair:
  short|bun|long|cap|none`, `glasses`, `mustache`, `bindi`) · `phone({text})` · `note({value})` (rupee note) ·
  `sign(text)` (signboard, any language) · `chai` (kulhad with steam) · `laddoo` · `samosa` · `diya` (flickering flame) ·
  `gift` · `house` · `tree` · `cloud` · `shape(kind)` (`heart star check plus cross arrow bolt`) · `cp.bars(C, values, {at})`.
  The visible frame is about 4 units wide: keep `x` between -1.6 and 1.6.
- **Text:** `cp.title(md, {style: 'white'|'coral', small})` (chunky clay letters with a slab shadow), `cp.sub`,
  `cp.num` (big number: use `.count()`), `cp.tag`, `cp.bubble(md, {tail})`, `cp.label` (use `C.label(el, [x, y, z])` to pin
  it to a 3D point). Text on objects is a canvas texture, so Hindi and every script work.

## Motion
`const A = C.add(object)` then chain: `.drop(at, {from})` (falls, squashes, bounces) · `.pop(at)` (jelly pop) ·
`.hop(at, {n, height})` · `.spin(at, {turns})` · `.move(at, [x, y, z], {arc})` · `.turn(at, deg)` · `.squash(at)` ·
`.out(at)` · `.wave(at)` and `.nod(at)` (buddy) · idle `.wobble()` `.float()` `.sway()`. HTML enters with `'clay-pop'`.
Cut scenes with `slide-up`. Camera: `C.cam(at, [x, y, z], [tx, ty, tz], {dur})` for a slow push.

## Signature moves (use 3+ per reel)
1. The hero object drops in and squashes on the first word.
2. Coins (or items) dropping one by one into a growing stack, a `coin` sound each.
3. The clay buddy waving or hopping while a speech bubble says the point.
4. Something flying in an arc into something else (coins into the piggy, a laddoo into a box).
5. Bars growing like dough with a star popping on the winner.

## Visual vocabulary: any topic in clay
| idea | clay object |
|---|---|
| money, price, saving | `coin`, `stack`, `note`, `piggy`, `bars` |
| a habit, a daily thing | the object itself in clay (`chai`, `phone`, food) dropping in on the beat |
| a person, you, the customer | `buddy` (match skin, clothes, hair to the story) |
| right / wrong, yes / no | `shape('check')` / `shape('cross')`, a `hop` for yes, a `squash` for no |
| love, rating, energy, growth | `heart`, `star`, `bolt`, `arrow` |
| home, nature, weather | `house`, `tree`, `cloud` |
| festivals | `diya`, `gift`, `laddoo`, colours from the festival |
| a name, a word, a rule | `sign('...')` held up in the scene |
Research the topic and turn every key noun into one clay object; 2-4 objects per scene, never a crowd.

## Captions
Chunked captions at y 1420 in white clay pills. Titles sit at y 300-360 (just under the app's header); big numbers, subs and tags go at y 1150-1320 above the captions, or turn the captions off while they show (`s.captions(false, from, to)`). Nothing below y 1540 (the app covers it).

## Sound
Voice: warm, smiling, a little playful (x1.05). Music: `playful` at -19 dB. Sounds: `coin` for coins, `pop` (automatic on
`clay-pop`), `thump` on drops, `jump` on hops, `bubble` on speech bubbles, `success` on the payoff.

## Scene recipe
```js
import { scene } from '/blz/engine/index.js';
import * as cp from '/blz/styles/clay-pop/kit.js';
export default [scene('save', { from: 'w:0' }, s => {
  const C = cp.world(s, { bg: 'mint' });
  C.add(cp.piggy({ at: [0.4, 0, 0], scale: 0.85 })).drop('"gullak"').wobble();
  C.add(cp.buddy({ at: [-1.15, 0, 0.45], scale: 0.74, top: cp.PAL.coral })).pop('"aap"').wave('"aap"+0.3');
  C.add(cp.coin({ r: 0.38, at: [1.2, 0, 0.8] }), { shadow: false }).pop('"daalo"').move('"daalo"+0.3', [0.38, 2.05, 0], { arc: 1.1 }).out('"daalo"+0.9');
  s.add(cp.title('Har din *₹10*'), { x: 540, y: 320 }).in('w:0', 'clay-pop');
})];
```

## Kit API (`/blz/styles/clay-pop/kit.js`)
`world(s, {bg, cam, target, fov, stop, exposure})` → `C` with `add(object, {shadow, shadowSize})` → animator, `cam(at, p, target, {dur})`, `label(el, pos, {anchor})` ·
objects `blob coin stack piggy buddy phone note sign chai(C) laddoo samosa diya(C) gift house tree cloud shape(kind)` · `bars(C, values, {at, pos, height, gap, colors, stagger})` ·
materials `mat(color, {rough, sheen, bump, map, glow})`, `lumpy(geometry, amount, seed)`, `textTex(text, {bg, ink})` ·
HTML `title sub num tag bubble label backdrop` · colours `PAL`, skin tones `SKIN` · IN preset `'clay-pop'`.

## Do / Don't
- Do use 2-4 objects per scene, big and close; let them squash and settle before the next one arrives.
- Do keep the palette pastel and one strong accent per scene (coral, butter or mint).
- Don't use real brand logos on the clay; don't fill the screen with tiny objects.

---

