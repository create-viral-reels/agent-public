# /cut-paper · Cut-Paper Land (style 40)

> A little world cut from coloured paper. Layered hills slide up with soft paper shadows, a smiling sun rises, houses,
> towers, trees and a temple pop up, a paper plane loops along a dotted trail, birds flap, and every idea arrives on a
> hand-cut paper sign.

**Best for:** stories and journeys, kids and education, small businesses and towns, travel and places, gentle explainers,
festivals and seasons, "how it started" stories, nature and environment, calm brand films.
**Avoid for:** hard data, tech dashboards, hype, luxury.
**Look at first:** `reference/sheet.jpg`, `reference/preview.mp4`.

## Look
- **Paper:** cream `#F3EBDD` with fibre texture (the `paper` layer). Teal `#3FA796`, mint `#8FD3C2`, green `#7CC36E`,
  deep `#2D6F64`, sun `#FFC93C`, red `#E8553F`, ink `#2E2A24`.
- **The land (`cp2.land(s, {...})`):** far / mid / near hills with paper shadows, a winding white road, a town row
  (houses + towers), trees, an optional temple, the sun with a face, drifting clouds. One call builds it; options
  switch parts off or recolour the hills (`far`, `mid`, `near`, `seed` for a different skyline).
- **Pieces:** `cp2.sun`, `cp2.cloud`, `cp2.house`, `cp2.tower`, `cp2.temple`, `cp2.tree`, `cp2.hill`, `cp2.road`,
  `cp2.birds`, `cp2.plane` (flies a curve and leaves a dotted trail).
- **Words:** `cp2.sign` (hand-cut paper strip: cream, `red` or `teal`, one *word* coloured), `cp2.tag` (arrow-cut
  label), `cp2.num` (big paper number), and `cp2.badge(icon)` to turn ANY idea into a paper disc with a line icon.

## Motion
- Layers enter with `'paper-up'` (slide up from below with a tiny overshoot), staggered back to front; the sun rises
  and its rays turn slowly; clouds drift; birds flap; the plane loops through the scene.
- Transition `slide-up` 0.5 s. Pacing ~1.1 beats/s: gentle, storybook.

## Signature moves (use 3+ per reel)
1. The land builds itself layer by layer under a paper sign ("Once upon a *tiny* town").
2. The paper plane loops across the sky, leaving a dotted trail.
3. Three paper badges pop up in a row for three ideas.
4. A big paper number lands on the hills for the payoff.
5. The sun with a face rises on the happy moment.

## Visual vocabulary: telling any topic in paper
| idea in the script | show it as |
|---|---|
| a place, town, village, city | `cp2.land` (towers for a city, houses + temple for a town, trees for a village) |
| a journey, travel, growth over time | `cp2.plane` across the land; `cp2.tag('Day 1 → Day 100')` |
| an idea, tool, product, feeling | `cp2.badge('<icon>')` (bulb, heart, store, book, rocket, leaf ...) |
| a number or result | `cp2.num` on the hills + a sign with the context |
| a festival or season | recolour hills (autumn oranges, monsoon blues), temple + flags, the sun or a moon (`sun({color: '#F4F1E8', face: false})`) |
| the lesson / moral | a `red` sign at the top, the sun smiling |
Read the topic, then choose real places and objects from it (a school, a shop, a farm, a factory = towers); keep the
words on signs short (3-6).

## Captions
Chunk, 3 words, Nunito 900 ink on a cream paper strip (slightly tilted), current word red, at y 1420.

## Sound
Voice: warm storyteller, gentle and smiling (x1.0). Music: `playful` at -21 dB. Sounds: `pageflip` for layers, `pop` for
signs and badges, `sparkle` for the sun, `whoosh-soft` for the plane, `chime` for the payoff.

## Scene recipes
```js
import { scene } from '/blz/engine/index.js';
import * as cp2 from '/blz/styles/cut-paper/kit.js';
const town = scene('town', { from: 'w:0', to: '"idea"' }, s => {
  cp2.land(s, { at: 'w:0', temple: true });
  s.add(cp2.sign('Once upon a *tiny* town'), { x: 540, y: 300, rotate: -2 }).in('"town"', 'pop');
  cp2.plane(s, { at: '"journey"', dur: 2.6 });
});
const idea = scene('idea', { from: '"idea"', tr: 'slide-up' }, s => {
  cp2.land(s, { at: 's', sun: false, town: false, seed: 9 });
  s.add(cp2.badge('bulb', { color: cp2.SUN }), { x: 540, y: 760 }).in('"idea"', 'pop');
});
export default [town, idea];
```

## Kit API (`/blz/styles/cut-paper/kit.js`)
`land(s, {at, sun, town, temple, templeX, trees, road, clouds, seed, far, mid, near, sunX, sunY, sunSize})` → `{sun, far, mid, near}` ·
`hill({y, amp, bumps, seed, color})` · `road({x0, color, width})` · `sun({size, face, color})` · `cloud({w, color})` ·
`house({w, color, roof, door})` · `tower({w, h, color})` · `temple({w, color, body})` · `tree({h, color})` · `sign(md, {tone, small})` ·
`tag(md, {icon})` · `badge(icon, {color, size})` · `num(text)` · `birds(s, {x, y, n, at})` → node · `plane(s, {at, dur, from, c1, c2, to, size, trail})` ·
IN preset `'paper-up'` (`{dist, dur, sfx}`) · colours `PAPER TEAL LIGHT DEEP GREEN SUN RED SKY INK CREAM`.

## Do / Don't
- Do build the land once per scene and change only one or two things per beat.
- Do keep signs short and the palette soft; add a temple, mosque, church or gurudwara only when it fits the story.
- Don't crowd the sky; don't use photos in this style (it is all paper).

---

