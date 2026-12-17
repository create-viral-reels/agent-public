# /whiteboard · Whiteboard (style 14)

> A glossy office whiteboard. Dry-erase marker diagrams draw themselves in black, blue, red and green: little stick
> figures, arrows that carry the action, labelled boxes, flowcharts that build step by step. Faint ghosts of old
> erased notes, an aluminium frame and a marker tray make it feel like a real meeting room.

**Best for:** processes and flowcharts, business models, "how it works", teaching and training, strategy, B2B
explainers, onboarding. **Avoid for:** luxury, emotional stories, nightlife.
**Look at first:** `reference/sheet.jpg`, `reference/preview.mp4`.
**Fonts:** best with Permanent Marker + Kalam (`blz fonts install "Permanent Marker" Kalam`); without them Nunito
gets a marker texture and a slight wobble.

## Look
- **Board (`wb.board(s)` in a `layer: 'under'` scene):** glossy white with diagonal reflections, a grey aluminium
  frame, faint erased ghosts (`ghosts: [[text, x, y, size, rot]]`) and a tray with three markers at the bottom.
- **Marker (`wb.marker(s, {color})`):** rough strokes that draw on (all sketchPad shapes: line, arrow, rect, circle,
  ellipse, underline, check, cross, star, wave, bracket, scribble).
- **Pieces:** `wb.title(src)` + `wb.hand(s, node)`, `wb.label(text, colour)`, `wb.box(s, x, y, w, h, text, {color, at})`,
  `wb.stick(s, x, y, {pose: 'stand'|'wave'|'point', color, at})`, `wb.flow(s, steps, {dir: 'down'|'right'})`,
  `wb.sticker(text)` (a yellow sticky label).
- Colours mean things: black = structure, blue = the main path, red = problems/cost, green = results/money.

## Motion
- Every element is drawn in the order it is spoken: figure (head → body → arms → legs, 1 s), then its label pops.
- Arrows draw in 0.35-0.5 s on the verb ("shares", "pays", "returns"). Flowchart steps every 0.8 s.
- Transition: `wipe-right` 0.5 s (like wiping the board). Pacing: 1.1 beats/s.

## Signature moves (use 3+ per reel)
1. Stick figures for the people in the story, labelled.
2. Coloured arrows that carry the action between them.
3. A flowchart that builds box by box.
4. A green result label with a `ding`.
5. A sticky label for the twist ("repeat ↻").

## Captions
Chunk captions, 3 words, Kalam/Nunito 800 black with blue for the current word, at y 1420 (above the tray).

## Sound
Voice: clear, upbeat trainer (x1.0-1.05). Music: `bright-tech` at -23 dB. Sound: `marker` for each drawing, `pop` for
labels, `ding` for results. Labels are short, so they translate easily; keep 1-3 words per box.

## Adapting it to any topic
*SaaS:* user (stick) → app (box) → result (green). *Sales funnel:* `wb.flow(['Visitors', 'Leads', 'Customers'])` with
red labels for drop-off. *HR/onboarding:* day 1 / week 1 / month 1 boxes. *Science:* boxes = stages, arrows = reactions.


### Visual vocabulary (any topic)
| beat | show it as |
|---|---|
| the hook, a big claim | `title` + a `stick` figure |
| a key number | a `box` with the number and a `label` |
| a comparison (A vs B) | two `box`es with arrows |
| steps, a list, a process | `flow(steps)` |
| proof, an example, a quote | a `sticker(md)` |
| the call to action | `sticker('Save this')` |
For India: write in the reel's language (Hindi, Hinglish, Tamil ...), use ₹ with lakh / crore, Indian names, places and everyday situations,
and research real numbers first (`blizmatt/guides/topic-to-visuals.md`).

## Scene recipes
```js
import { scene } from '/blz/engine/index.js';
import * as wb from '/blz/styles/whiteboard/kit.js';
const board = scene('board', { layer: 'under' }, s => wb.board(s));
const how = scene('how', { from: 'w:0' }, s => {
  const T = s.add(wb.title('How *billing* works', { size: 'm' }), { x: 540, y: 300 }).words('pop', 'w:0'); wb.hand(s, T);
  wb.stick(s, 250, 1020, { at: '"customer"', pose: 'wave' }); s.add(wb.label('Customer'), { x: 250, y: 1090 }).in('"customer"+0.8', 'pop');
  wb.box(s, 800, 870, 360, 150, 'Invoice', { color: wb.BLUE, at: '"invoice"' });
  wb.marker(s, { color: wb.GREEN }).arrow(720, 1100, 360, 1100, { curve: -0.25 }).draw('"paid"', { dur: 0.5 });
});
export default [board, how];
```

## Kit API (`/blz/styles/whiteboard/kit.js`)
`board(s, {ghosts, tray})` · `title(md, {size, align, w})` · `hand(s, node)` · `label(md, colour, size)` · `sticker(md)` ·
`marker(s, {color, width, seed})` → sketchPad · `box(s, x, y, w, h, text, {color, textColor, at, dur, pad, size})` →
`{box, label}` · `stick(s, x, y, {color, at, size, pose, pad})` · `flow(s, steps, {x, y, w, h, gap, dir, at, step, colors})` →
`{pad, boxes}` · colours `BLACK BLUE RED GREEN`.

## Do / Don't
- Do keep 1 diagram per board and draw it in speaking order.
- Do use colour with meaning (blue path, red problem, green result).
- Don't write paragraphs on the board; don't draw faces with detail (stick figures stay simple).

---

