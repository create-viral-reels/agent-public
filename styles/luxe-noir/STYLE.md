# /luxe-noir · Luxe Noir (style 36)

> Quiet luxury. Deep black with a soft spotlight, champagne gold and ivory, a thin elegant serif and wide-spaced
> capitals. The product rises out of the dark with its reflection, the name appears in gold foil that catches a
> slow sweep of light, thin gold rules open from the centre, and the price is said once, calmly.

**Best for:** luxury and fashion, perfume and jewellery, watches and cars, real estate, hotels and fine dining,
premium coaching, high-ticket offers. **Avoid for:** discounts and "SALE!!!", kids, memes, dense information.
**Look at first:** `reference/sheet.jpg`, `reference/preview.mp4`.

## Look
- **Stage (`ln.stage(s)` in a `layer: 'under' scene):** near-black with a warm top spotlight and a faint floor line,
  vignette .55, grain .05. Lots of empty black.
- **Type:** Instrument Serif for titles and words; gold italic for `*emphasis*`. Labels: `ln.mono('Maison · Paris')`
  Inter 500 caps with .55 em spacing. Never more than 7 words on screen (style rule).
- **Gold foil (`ln.foil('Noir *No. 7*', {size})` + `ln.shine(s, node, at)`):** a metallic gradient that a slow band
  of light sweeps across. **Rules (`ln.rule(s, x, y, at)`):** thin gold lines opening from the centre.
- **Product (`ln.product(url | 'bottle', {w})`):** the user's product cut-out (PNG with transparency) with a soft
  floor reflection and shadow; the built-in perfume bottle is for demos.
- **Offer:** `ln.notes([...])` with gold diamonds, `ln.price('From', '€240')`, `ln.cta('Discover')` outlined in gold.
- Palette: black `#070707`, charcoal `#141414`, gold `#D4AF5F`, champagne `#F3E3B5`, ivory `#F5F1E8`, smoke `#8C8579`.

## Motion
- Slow and sure: 0.7 beats/s, `silk` ease, 1-1.8 s entrances (`mask-up`, `blur`, `fade`, slow `rise`).
- The camera settles from zoom 1.08 over the whole first scene. Foil shines once per scene.
- Transition: `fade` 0.9 s. No shakes, flashes, stamps or confetti (style rule).

## Signature moves (use 3+ per reel)
1. The product rising out of the dark into the spotlight, with its reflection.
2. The gold foil name with a sweep of light.
3. Wide-spaced capitals with a thin gold rule opening under them.
4. Three notes or features separated by small gold diamonds.
5. An outlined gold CTA, said once.

## Captions
Chunk captions, 3 words, Instrument Serif ivory with gold for the current word, `blur` animation, at y 1420.
Often better off: let the few on-screen words carry it.

## Sound
Voice: low, slow and assured, few words (x0.9-0.95), long pauses are fine. Music: `luxe` at -20 dB. Sound: a soft
`sparkle` for the shine, `whoosh-soft` for reveals, one `chime` for the CTA. Prices in the local currency and format
(€240 / 240 € / ¥38,000); keep brand names untranslated.

## Adapting it to any topic
Find the one object or place and give it the stage. *Real estate:* the product slot holds the house photo in a thin
gold frame (`ln-frame` class), notes = "4 beds · Sea view · 2 acres". *Coach:* foil = the programme name, notes = the 3
outcomes, CTA = "Apply". *Restaurant:* product = the signature dish, mono = the city. *Watch:* notes = the movement specs.


### Visual vocabulary (any topic)
| beat | show it as |
|---|---|
| the hook, a big claim | `foil(md)` + `shine` |
| a key number | `price(label, value)` |
| a comparison (A vs B) | two `notes` columns |
| steps, a list, a process | `notes([...])` with `rule`s |
| proof, an example, a quote | the `product` + `mono` details |
| the call to action | `cta(text)` |
For India: write in the reel's language (Hindi, Hinglish, Tamil ...), use ₹ with lakh / crore, Indian names, places and everyday situations,
and research real numbers first (`blizmatt/guides/topic-to-visuals.md`).

## Scene recipes
```js
import { scene } from '/blz/engine/index.js';
import * as ln from '/blz/styles/luxe-noir/kit.js';
const room = scene('room', { layer: 'under' }, s => ln.stage(s));
const hero = scene('hero', { from: 'w:0', to: '"crafted"' }, s => {
  s.add(ln.product('images/watch.png', { w: 420 }), { x: 540, y: 980 }).in('w:0', 'rise', { dur: 1.8, ease: 'silk', dist: 60 });
  const F = s.add(ln.foil('Atelier *One*', { size: 140 }), { x: 540, y: 1480 }); F.in('"atelier"', 'mask-up', { dur: 1.1 }); ln.shine(s, F, '"one"');
  s.camera.from('s', { zoom: 1.08 }, { dur: 4, ease: 'silk' });
});
const offer = scene('offer', { from: '"crafted"' }, s => {
  s.add(ln.notes(['Swiss', 'Hand-finished', '72 h']), { x: 540, y: 700 }).in('s', 'blur', { dur: 1.2 });
  ln.rule(s, 540, 860, '"hand"', { w: 420 });
  s.add(ln.cta('Reserve'), { x: 540, y: 1250 }).in('"reserve"', 'fade', { dur: 1 });
});
export default [room, hero, offer];
```

## Kit API (`/blz/styles/luxe-noir/kit.js`)
`stage(s, {floor, floorY})` · `mono(text)` · `foil(md, {size})` · `shine(s, node, at, {dur, ease})` ·
`rule(s, x, y, at, {w, dur})` · `notes([text])` · `price(label, value)` · `cta(text)` · `product(url | 'bottle', {w})`.

## Do / Don't
- Do leave at least half the frame black; one object, one name, one line.
- Do use the user's own product photos (cut-out PNGs look best).
- Don't use bright colours, emojis, exclamation marks or more than one CTA.

---

