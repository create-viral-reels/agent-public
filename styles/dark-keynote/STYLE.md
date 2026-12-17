# /dark-keynote · Dark Keynote (style 17)

> A black stage, one spotlight, a glowing product orb rising onto a reflective floor, and quiet huge type:
> "Introducing...". Launch-day drama with restraint.

**Best for:** launches and announcements, new features, product reveals, big news, countdowns, "this changes
everything" moments. **Avoid for:** tutorials with many steps, cosy or playful topics.
**Look at first:** `reference/sheet.jpg`, `reference/preview.mp4`.

## Look
- **Stage (`dk.stage(s, {at, floorY})`):** pure black `#050507`, a soft spotlight cone from above (switches on at
  `at`), a reflective floor with a faint horizon line, slow dust, heavy vignette.
- **Hero (`dk.orb(s, x, y, {size, color, floor, at})`):** a glowing sphere (violet `#7C6CFF` by default, any colour or
  `"accent": "cyan" | "gold" | "red"`) with a swirling inner highlight, a glowing ring on the floor and a blurred
  reflection. Swap the orb for the user's product image (`ui.img`) when they have one.
- **Type:** *Inter* 700, white, very tight; a grey "Introducing" (`dk.intro()`), the name huge (`size: 'xl'`), a grey
  tagline with one coloured phrase. Specs as thin-ruled rows (`dk.spec('Battery', '*20 hours*')`). Countdown numerals
  (`dk.count(3)`).

## Motion
- Slow and deliberate (`glide`): light on → "Introducing" blurs in → orb rises (riser sound) → NAME blurs in on an
  `impact` → tagline fades. 0.7 beats per second.
- Specs fade in one by one (0.3 s apart). Camera: a constant slow push (zoom 1.06 over the scene).
- Transition: `dip` 0.7 s (fade through black). Never fast cuts.

## Signature moves (use 3+ per reel)
1. Spotlight switching on in silence.
2. Orb rising from the floor with its ring and reflection.
3. Name reveal with a low `impact`.
4. Spec rows ruling in.
5. "Available today." with a soft chime.

## Captions
Chunks of up to 3 words, `blur` entrance, at y 1420, in this style's caption look (`--cap-font`, `--cap-ink`, current word `--cap-now` in style.css).
Hide them while a title shows the same words (`s.captions(false, from, to)`); music-only reels: `"captions": {"mode": "off"}`.

## Sound
Voice: calm, deep, deliberate keynote presenter (x0.95-1.0), pauses before the name. Music: `cinematic` -16 dB.
Sound: `riser` (before the reveal), `impact` (name), `whoosh-soft`, `chime` (CTA).

## Adapting it to any topic
Everything can be "launched": a feature, a course, a recipe, a personal milestone. *SaaS:* orb = the new feature,
specs = speed / price / integrations. *Fitness:* "Introducing... the 10-minute plan". *Event:* countdown 3-2-1 →
"Doors open Friday".


### Visual vocabulary (any topic)
| beat | show it as |
|---|---|
| the hook, a big claim | `intro(text)` on the `stage` |
| a key number | `count(n)` |
| a comparison (A vs B) | two `spec(key, value)`s |
| steps, a list, a process | a `spec` per step, an `orb` moving |
| proof, an example, a quote | a `spec` list |
| the call to action | `intro('Available now')` |
For India: write in the reel's language (Hindi, Hinglish, Tamil ...), use ₹ with lakh / crore, Indian names, places and everyday situations,
and research real numbers first (`blizmatt/guides/topic-to-visuals.md`).

## Scene recipes
```js
import { scene, ui } from '/blz/engine/index.js';
import * as dk from '/blz/styles/dark-keynote/kit.js';
scene('reveal', { from: 'w:0' }, s => {
  dk.stage(s, { at: 'w:0' });
  s.add(dk.intro(), { x: 540, y: 380 }).in('"introducing"', 'blur');
  dk.orb(s, 540, 900, { at: '"introducing"+0.3' });
  s.add(ui.title('Nova', { size: 'xl', align: 'center' }), { x: 540, y: 1360 }).in('"nova"', 'blur', { sfx: 'impact' });
  s.camera.to('w:0', { zoom: 1.06 }, { dur: 4, ease: 'linear' });
});
```

## Kit API (`/blz/styles/dark-keynote/kit.js`)
`stage(s, {at, dur, floorY, dust})` · `orb(s, x, y, {size, color, floor, at})` → `{ball, ring, ref}` · `intro(text)` ·
`spec(key, value)` · `count(n)` · reel.json `"accent"`

## Do / Don't
- Do keep the frame mostly black; one light, one hero, one line of type at a time.
- Don't use more than one accent colour, busy backgrounds, or upbeat bouncy motion.

---

