# /blueprint · Blueprint (style 13)

> A technical drawing on blueprint blue: fine + major grid, white lines that draw themselves like a pen plotter,
> dimension lines, callouts with leaders, a sheet border and a title block. Smart, precise, "here's how it's built".

**Best for:** product breakdowns, anatomy of anything (a page, a business, a recipe, a habit), engineering and
architecture, plans and strategies, "how it works". **Avoid for:** emotional stories, fashion, food photography.
**Look at first:** `reference/sheet.jpg`, `reference/preview.mp4`.

## Look
- **Ground:** blueprint blue `#0D3B8C` (lighter centre `#1450B0`, darker edges), 24 px minor + 120 px major grid,
  grain .05. `bp.sheet(s, {fig, sheet, by, scale})` in a `layer: 'under'` scene adds the double border + title block.
- **Lines:** white, 3-4 px, almost straight (`bp.pen(s)`, roughness .18). Ready drawings: `bp.draw.phone/bulb/cup/box`;
  anything else: compose `P.rect / P.circle / P.line / P.path / P.arrow`.
- **Type:** headline *Space Grotesk* 700 UPPERCASE white, key word yellow `#FFD23F`; labels *JetBrains Mono* caps with
  wide tracking (`bp.label('Hero')`); dimension text small and pale.
- **Annotations:** `bp.callout(s, P, x, y, labelX, labelY, 'Price', at)` (dot + leader + label),
  `bp.dim(s, P, x1, y1, x2, y2, '390 px', at)` (measure line with end ticks), `bp.tag('Approved for build')` (yellow box).

## Motion
- Everything is DRAWN: `bp.ink(s, strokes, at, {dur, gap})` draws strokes in order (pen-plotter feel, `marker` sound).
- Labels `fade` or type in after their leader; headline words `fade` (each 0.08 s). Yellow tag `stamp`s once.
- Transitions: `wipe-right` 0.6 s (a new sheet slides over). Camera: optional slow push into a detail.
- Pacing: deliberate; a stroke group every 0.3-0.6 s, callouts 0.3 s apart.

## Signature moves (use 3+ per reel)
1. The object outline drawing itself, then its inner parts.
2. Callouts with leaders popping one by one ("Hero", "Proof", "Price").
3. Dimension lines measuring the thing.
4. Exploded view: parts slide apart along one axis with dashed guide lines.
5. A yellow "Approved" tag on the final sheet.

## Captions
Chunks of up to 3 words, no entrance animation (they cut in), at y 1420, in this style's caption look (`--cap-font`, `--cap-ink`, current word `--cap-now` in style.css).
Hide them while a title shows the same words (`s.captions(false, from, to)`); music-only reels: `"captions": {"mode": "off"}`.

## Sound
Voice: engineer-calm, precise, curious. Music: `tension` -21 dB. Sound: `marker` (drawing), `tick` (callouts), `click`.

## Adapting it to any topic
Draw the **thing** and annotate its parts. *SaaS dashboard:* draw the dashboard (rects), callouts = Revenue, Users,
Alerts, dims = "load < 1 s". *Coffee:* `bp.draw.cup` with callouts Crema / Espresso / Milk, dims = "60 ml".
*Business:* a box diagram (Product → Funnel → Revenue) with callouts and arrows.


### Visual vocabulary (any topic)
| beat | show it as |
|---|---|
| the hook, a big claim | the `sheet` title block |
| a key number | a `dim(...)` dimension line with the value |
| a comparison (A vs B) | two `draw.*` objects with `callout`s |
| steps, a list, a process | `ink` strokes building the drawing, a `callout` per part |
| proof, an example, a quote | `label` + `tag` specs |
| the call to action | `tag('Build yours')` |
For India: write in the reel's language (Hindi, Hinglish, Tamil ...), use ₹ with lakh / crore, Indian names, places and everyday situations,
and research real numbers first (`blizmatt/guides/topic-to-visuals.md`).

## Scene recipes
```js
import { scene, ui } from '/blz/engine/index.js';
import * as bp from '/blz/styles/blueprint/kit.js';
export const sheet = scene('sheet', { layer: 'under' }, s => bp.sheet(s, { fig: '1', sheet: '01 / 03' }));
export const anatomy = scene('anatomy', { from: 'w:0' }, s => {
  s.add(ui.title('Anatomy of a|*great* espresso', { size: 's' }), { x: 110, y: 290, anchor: 'tl' }).words('fade', 'w:0');
  const P = bp.pen(s); bp.ink(s, bp.draw.cup(P, 540, 1000), 'w:3');
  bp.callout(s, P, 540, 760, 760, 640, 'Crema', 'w:8'); bp.dim(s, P, 360, 1300, 720, 1300, '60 ml', 'w:11');
});
```

## Kit API (`/blz/styles/blueprint/kit.js`)
`sheet(s, {fig, sheet, by, scale})` · `pen(s, {color, width, rough, seed})` (a sketchPad) · `ink(s, strokes, at, {dur, gap, sfx})` ·
`draw.phone/bulb/cup/box(P, x, y, ...)` · `callout(s, P, x, y, lx, ly, text, at)` · `dim(s, P, x1, y1, x2, y2, text, at)` ·
`label(text, {small})` · `tag(text)`

## Do / Don't
- Do keep lines white and thin, labels in mono caps, one yellow accent.
- Do draw (never pop) the drawing itself; let annotations arrive after the strokes.
- Don't fill shapes with colour, use photos, shadows or rounded UI cards.

---

