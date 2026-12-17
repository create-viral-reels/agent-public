# /blizmatt-sketch · Blizmatt Sketch (style 1, also /style-1)

> The Blizmatt signature. A dotted sketchbook page fills itself in while you talk: marker lettering with a slight
> wobble, a yellow highlighter swiping behind the key word, pencil doodles that draw themselves, blue arrows, orange
> circles, a hand-drawn comparison table that ticks and crosses itself, and a sticky note with the verdict.

**Best for:** explainers and comparisons ("ChatGPT vs Claude", "rent vs buy"), tips and how-tos, study notes,
frameworks, brainstorms, storytelling; any topic that should feel personal and human. **Avoid for:** luxury, hype
launches with big numbers (use proof-paper or cinematic-3d).
**Look at first:** `reference/sheet.jpg`, `reference/preview.mp4`.
**Fonts:** best with Caveat + Kalam (`node blizmatt/tools/blz.mjs fonts install Caveat Kalam`, a free download from
Google Fonts). Without them, Nunito gets a marker texture and a per-word wobble so it still looks hand-made.

## Look
- **Page:** warm sketchbook paper `#FBF8F1` with a blue-grey dot grid (48 px), paper texture .3, a soft vignette.
- **Lettering (`bs.title(src)` + `bs.hand(s, node)`):** graphite `#2B2B2E` with a marker-ink texture; `{word}` in
  orange `#FF6A1A`; `[word]` gets a yellow highlighter swipe drawn with `bs.swipe(s, node, at)`.
- **Pen (`bs.pen(s)`):** rough pencil/marker strokes that draw on: `arrow`, `circle`, `ellipse`, `underline`, `strike`,
  `check`, `cross`, `star`, `wave`, `bracket`, `scribble`, `rect`. Colours: graphite, orange, blue `#2F5BEA`, red, green.
- **Doodles (`bs.doodle(icon)` + `bs.drawIcon`):** any of the ~110 line icons as a self-drawing pencil sketch.
- **Comparison table (`bs.table(s, {head, rows})`):** grid lines draw on, then each row fills: text, `'yes'` (green
  check), `'no'` (red cross), `'~'` (orange wave). Perfect for "X vs Y".
- **Sticky note (`bs.sticky('Notebook|wins *2–1*')`)** for the verdict; `bs.note(text)` for side remarks.

## Motion
- Things are drawn, not faded: strokes 0.35-0.9 s with `in-out-sine`, one at a time, in reading order.
- Words `pop` in; the highlighter swipes 0.6 s after the word is said. Small `marker` squeaks and `tick`s.
- Transition: `slide-up` 0.55 s (turning to the next page area). Pacing: 1.2 beats/s.

## Signature moves (use 3+ per reel)
1. The yellow highlighter swipe behind the key word.
2. Pencil doodles of the two things being discussed, drawing themselves.
3. Arrows and circles that point at the answer.
4. The hand-drawn comparison table ticking and crossing row by row.
5. The sticky-note verdict.

## Captions
Chunk captions, 3 words, hand font (Kalam / Nunito 800) in graphite with orange for the current word, at y 1420.

## Sound
Voice: friendly, thoughtful teacher, like explaining over a notebook (x1.0-1.05). Music: `lofi` at -21 dB.
Sound: `marker` for swipes and crosses, `tick` for checks, `chalk` (soft scratch) for doodles, `pageflip` between
pages. Hand fonts for other scripts: install Kalam (Devanagari) or use Noto with the marker filter.

## Adapting it to any topic
Two things → doodle both, then the table. *AI tools:* rows = Writing, Coding, Price, Speed; never claim results you
haven't tested and keep it fair ("for my use"). *Habits:* table = before/after. *Study notes:* title + 3 doodles +
arrows forming a flow. *Recipes:* doodle the ingredients, check them off.


### Visual vocabulary (any topic)
| beat | show it as |
|---|---|
| the hook, a big claim | `title` in marker lettering + a highlighter `swipe` on the key word |
| a key number | the number big in `title`, circled with the `pen`, a `note` saying what it means |
| a comparison (A vs B) | `table` with yes / no ticks (SIP vs FD, Android vs iPhone) |
| steps, a list, a process | numbered `sticky` notes joined by arrows drawn with the `pen` |
| proof, an example, a quote | a `note` quote with a `doodle('star')` |
| the call to action | a `sticky('Comment *PLAN*')` with a drawn arrow |
For India: write in the reel's language (Hindi, Hinglish, Tamil ...), use ₹ with lakh / crore, Indian names, places and everyday situations,
and research real numbers first (`blizmatt/guides/topic-to-visuals.md`).

## Scene recipes
```js
import { scene } from '/blz/engine/index.js';
import * as bs from '/blz/styles/blizmatt-sketch/kit.js';
const hook = scene('hook', { from: 'w:0', to: '"tested"' }, s => {
  const T = s.add(bs.title('ChatGPT *vs* [Claude]', { size: 'l' }), { x: 540, y: 470 }).words('pop', 'w:0'); bs.hand(s, T);
  bs.swipe(s, T, '"claude"+0.3');
  bs.drawIcon(s, s.add(bs.doodle('chat', { size: 240 }), { x: 270, y: 900 }).el, '"chatgpt"');
  bs.drawIcon(s, s.add(bs.doodle('brain', { size: 240, color: bs.ORANGE }), { x: 810, y: 900 }).el, '"claude"');
});
const table = scene('table', { from: '"tested"' }, s => {
  s.add(bs.title('What I [found]', { size: 'm' }), { x: 540, y: 380 }).words('pop', 's');
  bs.table(s, { head: ['', 'ChatGPT', 'Claude'], rows: [['Long docs', '~', 'yes'], ['Images', 'yes', 'no'], ['Coding', 'yes', 'yes']], at: '"writing"', gap: 0.9 });
  s.add(bs.sticky('Use|*both*'), { x: 790, y: 1420 }).in('"both"', 'drop');
});
export default [hook, table];
```

## Kit API (`/blz/styles/blizmatt-sketch/kit.js`)
`title(md, {size, align, w})` · `hand(s, node, {tilt, lift, seed, chars})` · `swipe(s, node, at, {dur, gap})` → end time ·
`note(md, {w, align})` · `label(text)` · `doodle(icon, {size, stroke, color})` · `drawIcon(s, el, at, {dur})` ·
`sticky(md, {rotate})` · `pen(s, {color, width, seed})` → sketchPad · `table(s, {x, y, cols, rowH, headH, head, rows, at, gap, yes, no, so})` →
`{pad, cells, end, colX(i), top, height, width}` · colours `GRAPHITE ORANGE BLUE RED GREEN YELLOW`.
Engine: `/blz/engine/sketch.js` (`sketchPad`, `jitter`, `ensureFilters`: `url(#blz-marker|rough|pencil|chalk)`).

## Do / Don't
- Do draw in the order things are said; one new mark per beat.
- Do keep lots of paper visible: 2-4 elements per page.
- Don't use photos or glossy UI here; don't put more than 4 rows in a table.

---

