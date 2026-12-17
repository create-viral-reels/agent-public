# /voxel-world · Voxel World (style 31)

> A cosy floating island builds itself block by block. Soft, clay-like rounded cubes drop in with a bounce: first the
> ground rippling out from the centre, then little houses rising floor by floor with stepped roofs, trees, a path
> and a pond. Tiny blocky people stroll around, labels float over each place, clouds drift below, and the camera
> slowly circles the whole diorama on a pastel sky.

**Best for:** explaining a business, system or community as a little world (each place = a part), marketplaces,
cities and travel, education, games and creators, "how it all connects". **Avoid for:** hard data, luxury, news.
**Look at first:** `reference/sheet.jpg`, `reference/preview.mp4`. Needs WebGL (`blz doctor` checks it).

## Look
- **World (`vx.world(s)`):** three.js with soft shadows, a warm key light and a cool rim, rendered transparent over a
  CSS sky gradient (blue at the top to peach at the bottom). The camera orbits slowly (0.11 rad/s).
- **Blocks (`vx.voxels(W)`):** rounded voxels with a matte clay finish, instanced (thousands are fine). Every block has
  its own appear time and drops in from above with a springy bounce.
- **Builders:** `vx.island(V, {r, depth, water})`, `vx.house(V, x, z, {w, d, h, wall, roof})`, `vx.tree(V, x, z)`,
  `vx.path(V, cells)`, `vx.cloud(W, x, y, z)`, `vx.person(W, loop, {shirt, hair})` (walks a loop with swinging limbs).
- **Labels (`W.label(vx.label('Café', colour), [x, y, z])`):** white pills with a pointer that follow a 3D point.
- Palette: grass `#7BC86C`, dirt `#B07A4E`, roofs coral `#E4604E` / honey `#F2A541` / periwinkle `#6C8CE8`,
  walls cream `#F4EBDD`, water `#5EC4E8`, ink `#203047`. Type: Nunito 900.
- An original look: smooth pastel voxels, not any game's textures or characters.

## Motion
- Build order tells the story: ground (0.2-1.4 s) → the first place → the next places → trees and path → people.
- Each place appears on the word that names it, then its label pops (`bubble` sound).
- Camera: a slow dolly in plus the orbit; never cut the camera. Transition: `zoom-in` 0.6 s. Pacing: 1.1 beats/s.

## Signature moves (use 3+ per reel)
1. The island rippling into existence block by block.
2. Houses rising floor by floor, roofs stepping up.
3. Floating labels naming each part of the world.
4. Little people walking between places (the users, the team, the customers).
5. The slow orbit that shows the world from every side.

## Captions
Chunk captions, 3 words, Nunito 900 ink with coral for the current word, at y 1420 below the island.

## Sound
Voice: warm, curious storyteller (x1.0). Music: `playful` at -21 dB. Sound: `bubble` for labels, a soft `pop` when a
place is complete, `chime` for the payoff. Labels are short nouns that translate cleanly; set them in the viewer's language.

## Adapting it to any topic
Map the idea to places. *SaaS:* houses = features (Inbox, Calendar, Billing), people = users moving between them.
*Agency:* places = services. *City guide:* real neighbourhoods. *Course:* each house = a module, the path = the
learning path. Colour each roof with the brand palette (`roof: '#...'`).


### Visual vocabulary (any topic)
| beat | show it as |
|---|---|
| the hook, a big claim | an `island` with a `house` building up |
| a key number | `voxels` stacked to the value |
| a comparison (A vs B) | two islands |
| steps, a list, a process | `path` cells revealing + a `person` walking |
| proof, an example, a quote | a `label` |
| the call to action | `chip(text)` |
For India: write in the reel's language (Hindi, Hinglish, Tamil ...), use ₹ with lakh / crore, Indian names, places and everyday situations,
and research real numbers first (`blizmatt/guides/topic-to-visuals.md`).

## Scene recipes
```js
import { scene, ui } from '/blz/engine/index.js';
import * as vx from '/blz/styles/voxel-world/kit.js';
export default [scene('world', { from: 'w:0' }, s => {
  const W = vx.world(s), V = vx.voxels(W);
  vx.island(V, { r: 7, at: 'w:0' });
  vx.house(V, -4, -3, { at: '"inbox"', roof: '#6C8CE8' });   W.label(vx.label('Inbox', '#6C8CE8'), [-2.5, 7.3, -1.5]).in('"inbox"+0.6', 'pop');
  vx.house(V, -1, 2, { w: 4, h: 4, at: '"billing"', roof: '#F2A541' }); W.label(vx.label('Billing', '#F2A541'), [1, 8.3, 3]).in('"billing"+0.8', 'pop');
  vx.person(W, [[-3, 1], [3, 1], [4, -1], [-2, -1]], { at: '"users"' });
  W.cam('s', [40, 33, 40], [0, 2.2, 0], { dur: 0.01 }).cam('s+0.01', [30, 25, 30], [0, 2.2, 0], { dur: 5, ease: 'out-cubic' });
  s.add(ui.title('Everything in *one place*', { size: 'm', align: 'center', w: 980 }), { x: 540, y: 400 }).words('pop', 'w:0');
})];
```
Coordinates: the island top is y = 0 (blocks stand on y = 1). A house at (x, z) with w, d, h has its roof top at
y ≈ 1 + h + ceil(min(w, d) / 2); put its label about 0.8 above that.

## Kit API (`/blz/styles/voxel-world/kit.js`)
`world(s, {speed, phase, orbit, ...world3d})` → W (`add`, `every`, `cam(at, pos, target, {dur, ease})`, `orbit`, `label`,
`toScreen`) · `voxels(W, {max, round, drop})` → `{add(x, y, z, colour, at, drop), box(x0, y0, z0, w, h, d, colour, at)}` ·
`island(V, {r, depth, at, seed, water})` · `house(V, x, z, {w, d, h, wall, roof, at})` · `tree(V, x, z, {h, at})` ·
`path(V, cells, at, colour)` · `cloud(W, x, y, z, {size, phase})` · `person(W, loop, {shirt, pants, skin, hair, speed, at, phase, scale})` ·
`label(text, colour)` · `chip(text)` · `PAL`. Engine: `/blz/engine/three-kit.js` (`world3d`, `lights`, `THREE`).

## Do / Don't
- Do keep the island to radius 6-8 and 3-5 places; leave sky around it.
- Do name every place with a label when it appears.
- Don't copy any game's block textures, characters or logos; don't cut away from the island mid-build.

---

