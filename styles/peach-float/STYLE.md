# /peach-float · Peach Float (style 07)

> Soft peach gradient with a faint dot grid, floating cream cards, a heavy black headline with a coral italic tail,
> rolling counters and a tiny pixel critter ("Pip") hopping on the cards. Friendly, light, very shareable.

**Best for:** "did you know" hooks, creator growth stories, results and stats, tool/app reveals, friendly tech, tips.
**Avoid for:** serious, dark or premium-luxury topics.
**Look at first:** `reference/sheet.jpg`, `reference/preview.mp4`.

## Look
- **Ground:** `#F6E8DE` with warm corner glows and a 30 px dot grid. Very light grain.
- **Type:** *Inter* 800, very tight (-0.05em), ink `#1D1D1D`; the tail of the headline in *Instrument Serif* italic,
  coral `#E2603F`, slightly larger (`*30 days of posts?*`). Eyebrow `pf.eyebrow('Did you know')` (coral mono + dot).
- **Cards:** cream `#FFFBF8`, radius 34, soft warm shadows; floating (`.float`). Dark chips `pf.chip('reels:', 87)`
  (mono, `#2B2B2B`). Coral highlight box `pf.hl('"PLAN"')` for the one word that matters.
- **Content:** a chain file → core → counter (`pf.file`, `pf.link`, `pf.core`, `pf.chip`), fans of thumbnails
  (`pf.fan`, use the user's own screenshots/reels when available), stat cards (`pf.stat('views')` + `.count`).
- **Mascot:** `pf.pip(s, {x, y})` an original 8×6 pixel critter: `.hop(at, n)`, `.walk(from, to, x)`. Sit it on card
  corners; it reacts to big moments.

## Motion
- Entrances `pop` (spring) for cards and chips, `rise` for headline words (each 0.07 s), `slide-up` for fans.
- Counters roll with `out-expo` over 1-1.6 s. Pip hops 2× on every reveal.
- Transition `zoom-out` 0.5 s (the old scene shrinks back, the new one lands).
- Pacing: lively, a new pop every 0.4-0.8 s.

## Signature moves (use 3+ per reel)
1. Eyebrow + two-tone headline (black + coral italic tail).
2. Chain: file → glowing core → counter chip ticking up.
3. Fan of thumbnails sliding up behind the chain.
4. Stat card rolling to a big number with an italic unit ("437,857 *views*").
5. Pip hopping on the payoff, a row of Pips on the CTA.

## Captions
3-word chunks, `pop`, black Inter 800 56 px, no box; **emphasis words** (`*word*` in script.txt) get the coral box.

## Sound
- Voice: upbeat, curious, friendly (x1.05-1.12). Music: `playful` at -20 dB.
- Sound: `pop` (cards), `bubble` (chips), `tick` (counter steps), `coin` (milestones), `jump` (Pip hops, quiet).

## Adapting it to any topic
Turn the claim into **a chain of objects + numbers that roll**.
- *SaaS dashboard:* file `.csv` → core (chart icon) → chip `insights: 24`; fan = dashboard screenshots; stat "38% *faster*".
- *Fitness app:* file `.plan` → core (dumbbell) → chip `days: 30`; stat "12 *kg lost*"; Pip does the workout hops.
- *Study tips:* file `.notes` → core (brain) → chip `flashcards: 120`; stat "A+ *grade*".


### Visual vocabulary (any topic)
| beat | show it as |
|---|---|
| the hook, a big claim | `eyebrow` + `hl` headline |
| a key number | `stat(unit)` counting up |
| a comparison (A vs B) | two `chip(key, value)` rows |
| steps, a list, a process | `fan(s, items)` of `file`s |
| proof, an example, a quote | `core(icon)` with `link()`s to what it connects |
| the call to action | `pip` hopping onto the last `chip` |
For India: write in the reel's language (Hindi, Hinglish, Tamil ...), use ₹ with lakh / crore, Indian names, places and everyday situations,
and research real numbers first (`blizmatt/guides/topic-to-visuals.md`).

## Scene recipes
```js
import { scene, ui } from '/blz/engine/index.js';
import * as pf from '/blz/styles/peach-float/kit.js';
scene('hook', { from: 'w:0' }, s => {
  s.add(pf.eyebrow('Did you know'), { x: 540, y: 300 }).in('w:0', 'fade');
  s.add(ui.title('one app can plan|*a month of meals?*', { size: 'm', align: 'center', w: 1000 }), { x: 540, y: 470 }).words('rise', 'w:0');
  s.add(pf.file('.plan'), { x: 240, y: 940 }).in('w:6', 'pop'); s.add(pf.core('coffee'), { x: 600, y: 940 }).in('w:7', 'pop');
  const c = pf.chip('meals:', '0'); s.add(c, { x: 870, y: 820 }).in('w:8', 'pop'); s.node(c.querySelector('b')).count('w:8', 30);
  pf.pip(s, { x: 600, y: 846, px: 12 }).in('w:7', 'pop').hop('w:9', 2);
});
scene('proof', { from: 'w:12' }, s => { const v = pf.stat('views'); s.add(v, { x: 540, y: 420 }).in('w:12', 'pop'); s.node(v.num).count('w:12', 437857); });
```

## Kit API (`/blz/styles/peach-float/kit.js`)
`eyebrow(t)` · `hl(t)` · `chip(key, value)` · `file(ext)` · `core(icon)` · `link()` · `sound(name)` ·
`stat(unit)` → `{el, num}` · `fan(s, items, {x, y, w, spread})` → nodes · `pip(s, {x, y, px, color})` → `{hop, walk, in}`

## Do / Don't
- Do keep cards cream and shadows warm; one coral highlight per scene.
- Do make numbers huge and let them roll.
- Don't use dark backgrounds or neon; don't let Pip steal the focus (small, on corners).

---

