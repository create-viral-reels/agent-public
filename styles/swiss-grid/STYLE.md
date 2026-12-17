# /swiss-grid · Swiss Grid (style 12)

> International Typographic Style in motion: a visible 12-column grid, huge numerals, ONE red square, flush-left
> ragged type, black rules, and movement that snaps along the grid. Intellectual, precise, timeless.

**Best for:** rules and principles, frameworks, design/business lessons, numbered lists, manifestos, "the 3 laws of".
**Avoid for:** cosy stories, products that need photos, playful kids content.
**Look at first:** `reference/sheet.jpg`, `reference/preview.mp4`.

## Look
- **Ground:** paper `#F4F3EF`, a faint 12-column / 24-row grid (`sg.grid(s, {at: 0})` in a `layer: 'under'` scene).
  Place everything on the grid with `sg.X(col)` / `sg.Y(row)` (90 px columns, 80 px rows), anchor `tl`.
- **Type:** *Inter* 800, very tight (-0.055em), flush left, ragged right, black `#111`; emphasis = red `#E30613`
  (`*word*` turns red, never italic). Mono uppercase notes for the "grid annotations" (`sg.note('12 col | 24 base')`).
- **Shapes:** giant numerals (`sg.num(1)`, 520 px), a red square (`sg.red(270)`), thick black rules (`sg.rule(w)`),
  a black circle (`sg.circle`), the giant "Aa" (`sg.aa()`). Nothing has shadows, gradients or radius.

## Motion
- Reveals are cuts along the grid: `mask-up` for numerals and titles (`.words('mask')`), `wipe-right/down` for
  squares and items, `grow-x` for rules. Durations 0.4-0.7 s, `snap` ease.
- Transition: `stripes` 0.6 s (horizontal bands sweep in) or `wipe-up`. No camera moves.
- Pacing: precise rhythm, an element every 0.3-0.5 s, then hold.

## Signature moves (use 3+ per reel)
1. Grid lines drawing in at the start.
2. Giant numeral rising out of a mask, red square wiping down beside it.
3. Black rule growing under a one-word title ("rules").
4. Big/small contrast ("Aa", huge numeral vs tiny mono note).
5. Numbered list items wiping in with rules under each.

## Captions
3-word chunks, no animation, left-aligned at column 1, Inter 700 50 px, current word red.

## Sound
Voice: precise, calm, authoritative. Music: `tension` -21 dB. Sound: `tick` (squares), `swipe` (items), `click`.

## Adapting it to any topic
Number everything. *SaaS dashboard:* "01 Metrics", "02 Alerts", "03 Reports" with a red square as the brand dot.
*Cooking:* "3 rules of rice": 01 Rinse, 02 Ratio, 03 Rest. *Fitness:* "5 laws of strength". Use the user's brand colour
instead of red if they ask, but only ONE accent.


### Visual vocabulary (any topic)
| beat | show it as |
|---|---|
| the hook, a big claim | a giant `num` and a `rule` |
| a key number | `num(n)` on a `red` block |
| a comparison (A vs B) | `aa(A, a)` big vs small |
| steps, a list, a process | `item(n, text)` on the grid |
| proof, an example, a quote | `note(text)` |
| the call to action | a `red` block with the line |
For India: write in the reel's language (Hindi, Hinglish, Tamil ...), use ₹ with lakh / crore, Indian names, places and everyday situations,
and research real numbers first (`blizmatt/guides/topic-to-visuals.md`).

## Scene recipes
```js
import { scene, ui } from '/blz/engine/index.js';
import * as sg from '/blz/styles/swiss-grid/kit.js'; const { X, Y } = sg;
export const grid = scene('grid', { layer: 'under' }, s => sg.grid(s, { at: 0 }));
export const one = scene('one', { from: 'w:0' }, s => {
  s.add(sg.num(1), { x: X(1) - 20, y: Y(4), anchor: 'tl' }).in('w:0', 'mask-up');
  s.add(sg.red(270), { x: X(9), y: Y(4), anchor: 'tl' }).in('w:1', 'wipe-down', { sfx: 'tick' });
  s.add(sg.rule(X(10)), { x: X(1), y: Y(11), anchor: 'tl' }).in('w:2', 'grow-x');
  s.add(ui.title('Rinse', { size: 'xl' }), { x: X(1), y: Y(12), anchor: 'tl' }).words('mask', 'w:3');
});
```

## Kit API (`/blz/styles/swiss-grid/kit.js`)
`X(col)` · `Y(row)` · `grid(s, {at})` · `num(n, {size, color})` · `red(w, h)` · `rule(w)` · `note(text)` · `aa(A, a)` ·
`circle(d)` · `item(n, text)`

## Do / Don't
- Do align every element to the grid (X/Y), flush left; let one red element carry the emphasis.
- Don't centre text, add shadows, rounded corners, icons or more colours; don't use bouncy springs.

---

