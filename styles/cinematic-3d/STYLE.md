# /cinematic-3d · Cinematic 3D (style 32)

> A movie-trailer look in real 3D. Polished gold bars drop out of the dark one by one and land with a heavy thud,
> building a pyramid under a warm spotlight; a rain of gold coins tumbles, bounces and settles; true metal reflections
> and a soft bloom make the highlights glow. Letterbox bars, a slow camera dolly and trailer type in Playfair with a
> gold italic word.

**Best for:** money and finance education, investing, premium products, "the secret to…", big claims and reveals,
launches and trailers, awards. **Avoid for:** playful brands, kids, quick tips with lots of text.
**Look at first:** `reference/sheet.jpg`, `reference/preview.mp4`. Needs WebGL (`blz doctor` checks it).

## Look
- **Stage (`c3.stage(s)`):** black with fog, a matte dark floor that catches soft shadows, a warm key spotlight from
  above-front, a cool rim light from behind, PBR reflections from a studio environment and an Unreal bloom pass.
- **Gold (`c3.gold()`):** metalness 1, roughness .2, warm `#F2C14E`. Ready-made: `c3.pyramid(W, at)` (3-2-1 bar stack),
  `c3.bars(W, spots)`, `c3.coin()`, `c3.coins(W, {at, count})`. Any three.js mesh works with `c3.hero(W, mesh, {at})`.
- **Frame:** `c3.letterbox(s)` cinema bars in a `layer: 'over'` scene, grain .07, vignette .5.
- **Type:** Playfair Display 600 ivory; `*word*` in a gold metallic gradient. `c3.kicker('Episode 01 · Wealth')`
  wide caps, `c3.sub(text)` Inter 500, `c3.tag(text)` outlined gold.
- Palette: black `#050505`, gold `#F2C14E`, amber `#FFB547`, steel rim `#9FB8FF`, ivory `#F5F0E6`.

## Motion
- Heavy objects fall fast (accelerating) and land with a `thump` + low `impact` and a small camera shake.
- Coins tumble with random spin, land with a `coin` clink each (panned left/right by position) and settle.
- The camera always moves: a slow dolly in (`W.cam(...)`, 6-8 s, `glide`). Never static, never fast.
- Text enters with `blur`; transitions `dip` to black 0.6 s. Pacing: 0.9 beats/s; weighty.

## Signature moves (use 3+ per reel)
1. Gold bars dropping in one by one with thuds.
2. The coin rain that bounces and settles.
3. Letterbox bars + kicker + Playfair title with a gold word.
4. A slow dolly toward the hero object.
5. A hero object on a turntable for the final claim.

## Captions
Chunk captions, 3 words, Playfair 600 ivory with gold for the current word, `blur` animation, at y 1420 (inside
the letterbox).

## Sound
Voice: deep trailer narrator, slow and weighty (x0.9-0.95). Music: `cinematic` at -19 dB with a `riser` into the
reveal. Sound: `thump` + `impact` for landings, `coin` clinks, `whoosh` for the camera. Keep money claims honest and
add a risk note for investing topics where your market requires it.

## Adapting it to any topic
Replace gold with the hero object. *Product:* load the user's GLB model (three.js GLTFLoader from
`three/addons/loaders/GLTFLoader.js`) into `c3.hero`. *Awards:* a trophy built from cylinders. *Tech:* chrome
(`c3.gold({color: 0xdddddd})`). *Savings:* coins only, counting with an HTML number. Keep 1 hero per scene.


### Visual vocabulary (any topic)
| beat | show it as |
|---|---|
| the hook, a big claim | `hero(W, mesh)` + `kicker` |
| a key number | `coins` raining or a `pyramid` of `bars` |
| a comparison (A vs B) | two `bars` stacks |
| steps, a list, a process | `kicker` + `sub` per step with camera moves |
| proof, an example, a quote | a `tag` |
| the call to action | `letterbox` + `tag('Link in bio')` |
For India: write in the reel's language (Hindi, Hinglish, Tamil ...), use ₹ with lakh / crore, Indian names, places and everyday situations,
and research real numbers first (`blizmatt/guides/topic-to-visuals.md`).

## Scene recipes
```js
import { scene, ui } from '/blz/engine/index.js';
import * as c3 from '/blz/styles/cinematic-3d/kit.js';
const bars = scene('bars', { layer: 'over' }, s => c3.letterbox(s));
const hook = scene('hook', { from: 'w:0' }, s => {
  const W = c3.stage(s);
  c3.pyramid(W, '"gold"', { gap: 0.3 });
  c3.coins(W, { at: '"interest"', count: 24 });
  W.cam('s', [10, 3, 21], [0, 2.3, 0], { dur: 0.01 }).cam('s+0.01', [6.2, 4.6, 15.5], [0, 2.1, 0], { dur: 7.5, ease: 'glide' });
  s.add(ui.title('Your savings|*multiply.*', { size: 'l', align: 'center', w: 980 }), { x: 540, y: 470 }).words('blur', 'w:0');
});
export default [bars, hook];
```

## Kit API (`/blz/styles/cinematic-3d/kit.js`)
`stage(s, {cam, target, fov, bg, bloom, env, exposure, key, rim, scale})` → W (+ `W.shake(at, amp, dur)`) ·
`gold({color, rough, env})` · `barGeometry({w, top, h, length})` · `bars(W, [[x, y, z, at, rotY]], {fall, drop, shake})` ·
`pyramid(W, at, {gap, rows, x, z})` · `coin({r})` · `coins(W, {at, count, spread, area, avoid, seed})` ·
`hero(W, mesh, {at, x, y, z, spin, tilt, dur})` · `letterbox(s, {at, h})` · `kicker(text)` · `sub(md)` · `tag(text)`.
Engine: `/blz/engine/three-kit.js` (`world3d`, `lights`, `THREE`, `RoundedBoxGeometry`).

## Do / Don't
- Do keep the background black and let the metal catch the light; one warm key, one cool rim.
- Do keep text inside the letterbox and away from the object's brightest highlights.
- Don't promise returns or show fake earnings; don't add more than ~40 coins (keep it elegant and fast to render).

---

