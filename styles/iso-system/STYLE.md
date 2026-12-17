# /iso-system · Iso System (style 16)

> The whole system in one frame: a white isometric board where pastel blocks drop into place with mono labels,
> dashed connectors draw themselves, and little data dots flow from step to step. Clear, smart, satisfying.

**Best for:** workflows and systems, funnels, tech stacks, "how my business runs", content pipelines, any 3-6 step
loop. **Avoid for:** emotional stories, single-stat reels, cinematic launches.
**Look at first:** `reference/sheet.jpg`, `reference/preview.mp4`.

## Look
- **Ground:** off-white `#F6F5F1` with a soft white centre. Grain .03.
- **Board (`iso.board(s, {x, y, cells: 6, unit: 128})`):** a white isometric slab with a faint grid, light/dark side
  faces and a soft contact shadow. Real isometric maths (30°), not a skew.
- **Blocks (`B.block(gx, gy, {color, label, h, w, d, at})`):** pastel cubes with three shaded faces, colours mint
  `#7FD8BE`, amber `#F4B860`, lilac `#B9A6F2`, sky `#8EC5F2`, coral `#F28B82`; heights vary (0.6-1.2) to show weight.
  Labels in *JetBrains Mono* caps above each block.
- **Type:** header block `iso.head('The system', 'In one frame')` (*Space Grotesk* caps + mono sub + coral dash),
  one headline with a coral word, legend (`iso.legend([['mint', 'Idea'], ...])`), mono footnote (`iso.note`).

## Motion
- Slab rises in; blocks DROP into their cells with a springy `pop` (one per spoken step, `pop` sound).
- Connectors: `B.link(A, B, {at})` (dashed line along the grid, revealed by a drawing mask).
- Flow: `B.flow(link, from, to, {count, period, color})` loops coral dots along each connector.
- Camera: a gentle settle (`camera.from(at, {zoom: 1.15})`), no cuts inside the system. Transition `zoom-in` 0.5 s.

## Signature moves (use 3+ per reel)
1. Empty board → blocks dropping in on their words.
2. Connectors drawing the loop, then dots flowing forever.
3. The tallest block = the most important step.
4. Legend + "N steps · 1 frame" footnote for the payoff.
5. A second scene that zooms into one block (camera push) to explain it.

## Captions
Chunks of up to 3 words, `rise` entrance, at y 1420, in this style's caption look (`--cap-font`, `--cap-ink`, current word `--cap-now` in style.css).
Hide them while a title shows the same words (`s.captions(false, from, to)`); music-only reels: `"captions": {"mode": "off"}`.

## Sound
Voice: clear, friendly, structured. Music: `bright-tech` -20 dB. Sound: `pop` (blocks), `tick` (links), `bubble`.

## Adapting it to any topic
Each step is a block, each handoff a connector, the thing that moves is the dots. *SaaS dashboard:* Collect →
Store → Analyse → Alert. *Restaurant:* Order → Kitchen → Pass → Table. *Personal finance:* Income → Budget → Save →
Invest (dots = money).


### Visual vocabulary (any topic)
| beat | show it as |
|---|---|
| the hook, a big claim | `head(title, sub)` over the slab |
| a key number | a `block` whose height is the value |
| a comparison (A vs B) | two block towers |
| steps, a list, a process | `link(A, B)` + `flow` between blocks |
| proof, an example, a quote | a `legend` |
| the call to action | `note('...')` |
For India: write in the reel's language (Hindi, Hinglish, Tamil ...), use ₹ with lakh / crore, Indian names, places and everyday situations,
and research real numbers first (`blizmatt/guides/topic-to-visuals.md`).

## Scene recipes
```js
import { scene, ui } from '/blz/engine/index.js';
import * as iso from '/blz/styles/iso-system/kit.js';
export default [scene('system', { from: 'w:0' }, s => {
  s.add(iso.head('My stack', 'In one frame'), { x: 90, y: 320, anchor: 'tl' }).in('w:0', 'rise');
  const B = iso.board(s, { x: 540, y: 1080 }); B.slab.in('w:1', 'rise');
  const a = B.block(1, 1, { color: 'mint', label: 'Collect', at: '"collect"' }), b = B.block(4, 1, { color: 'amber', label: 'Analyse', at: '"analyse"', h: 1.1 });
  const L = B.link(a, b, { at: '"analyse"+0.5' }); B.flow(L, '"analyse"+0.9', 'e');
})];
```

## Kit API (`/blz/styles/iso-system/kit.js`)
`board(s, {x, y, cells, unit, thick, grid})` → `{slab, block(gx, gy, {color, label, h, w, d, at}), link(A, B, {at, dur, color}), flow(L, from, to, {count, period, color}), P(gx, gy, gz)}` ·
`head(title, sub)` · `legend([[color, text]...])` · `note(text)` · `COLORS`

## Do / Don't
- Do keep 3-6 blocks, pastel colours, mono labels, and let the dots flow until the end.
- Don't add photos or shadows on blocks beyond the built-in shading; don't rotate the board.

---

