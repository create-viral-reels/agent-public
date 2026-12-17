# /data-story · Data Story (style 34)

> Data journalism for short video. Warm white pages, a coral accent, charts that draw themselves while a dot and a
> live value ride the end of the line, unit-dot charts that light up one by one, giant numbers, tidy annotations
> and an honest source line on every chart.

**Best for:** statistics and research, trends, market and finance data, "did you know" facts, reports, surveys,
science and economics explainers. **Avoid for:** pure emotion or hype with no numbers.
**Look at first:** `reference/sheet.jpg`, `reference/preview.mp4`.

## Look
- **Page:** warm white `#FAF8F4`, near-black ink, grain .02. One accent per chart (coral by default).
- **Heading (`ds.heading(kicker, title, sub)`):** coral mono kicker, Inter 800 title (920 px wide), grey subtitle with
  the unit and the population ("Average adult, all platforms").
- **Line chart (`ds.line(s, {...})`):** light grid, mono tick labels, a 9 px coral line with a soft area under it,
  a white dot riding the end and a black value tag counting as it goes.
- **Unit chart (`ds.units(100)` + `ds.light(s, U, 70, at)`):** 10 × 10 dots that light up in order.
- **Also:** `ds.big('7', '...', {unit: 'in 10'})`, `ds.hbars([...])` + `ds.grow`, `ds.note('+367%', '...')`,
  `ds.legend([...])`, `ds.source('...')` in small mono under every chart.
- Palette: paper `#FAF8F4`, ink `#1B1B1F`, coral `#FF6B4A`, teal `#1FA49B`, blue `#3B6FE0`, mustard `#F2B33D`, grey `#B9B4AA`.

## Motion
- Calm and readable: `glide` ease, 1.0 beats/s. One chart per scene.
- Lines draw over 2-2.5 s while the voice says the trend; the value tag counts in step.
- Units light up 0.02 s apart with a `tick` and end on a `ding`. Bars grow 0.15 s apart.
- Transition: `slide-up` 0.5 s (next page).

## Signature moves (use 3+ per reel)
1. The self-drawing line with the live value riding its end.
2. An annotation with a big coloured figure ("+367%").
3. The unit chart lighting up ("7 in 10").
4. A giant number counting up.
5. A source line on every chart.

## Captions
Chunk captions, 3 words, Inter 800 ink with coral for the current word, at y 1420.

## Sound
Voice: curious, clear explainer; say numbers slowly and round them ("about seven in ten"). Music: `lofi` at -22 dB.
Sound: `whoosh-soft` under the line, `tick` + `ding` for units, `pop` for notes. Number formats follow the market:
`format: v => v.toLocaleString('de-DE')`, decimal commas, local units (km vs miles).

## Adapting it to any topic
Find the one number that surprises. *Business:* line = revenue by month, note = "+48% QoQ". *Health:* units =
"1 in 4 adults". *Climate:* line = temperature anomaly in teal. *Personal:* hbars = "hours a week" per activity.
Never invent data: if the user has none, say so in the source line ("Illustrative") or ask for it.


### Visual vocabulary (any topic)
| beat | show it as |
|---|---|
| the hook, a big claim | `heading(kicker, title)` |
| a key number | `big(value)`, or `units(100)` + `light` |
| a comparison (A vs B) | `hbars` + `grow` |
| steps, a list, a process | a `line` with a `note` per point |
| proof, an example, a quote | `source(text)` (always) |
| the call to action | a `note` + `legend` |
For India: write in the reel's language (Hindi, Hinglish, Tamil ...), use ₹ with lakh / crore, Indian names, places and everyday situations,
and research real numbers first (`blizmatt/guides/topic-to-visuals.md`).

## Scene recipes
```js
import { scene } from '/blz/engine/index.js';
import * as ds from '/blz/styles/data-story/kit.js';
const trend = scene('trend', { from: 'w:0', to: '"one"' }, s => {
  s.add(ds.heading('Housing · 2015–2025', 'Rent rose *twice as fast* as pay', 'Index, 2015 = 100'), { x: 540, y: 400 });
  ds.line(s, { data: [100, 104, 109, 115, 121, 130, 138, 147, 156, 166, 175], labels: ['15', '', '', '', '', '20', '', '', '', '', '25'], min: 90, max: 180, yTicks: [100, 140, 180], at: '"rose"', dur: 2.4 });
  s.add(ds.source('National statistics office, 2025'), { x: 540, y: 1400 });
});
const one = scene('one', { from: '"one"' }, s => {
  const U = ds.units(100, { color: ds.TEAL }); s.add(U, { x: 540, y: 1060 });
  ds.light(s, U, 25, '"quarter"');
});
export default [trend, one];
```

## Kit API (`/blz/styles/data-story/kit.js`)
`heading(kicker, title, sub)` · `source(text)` · `legend([[colour, label]])` ·
`line(s, {x, y, w, h, data, labels, min, max, yTicks, tick, color, at, dur, ease, format, area})` →
`{chart, dot, val, point(i)}` · `note(figure, md, colour)` · `units(n, {cols, color})` → `{el, dots}` ·
`light(s, U, k, at, {gap})` · `big(value, md, {unit, color})` → `{el, num}` ·
`hbars([[label, value, shown, colour]], {max, w, span})` → `{el, bars, rows}` · `grow(s, B, at, {gap})` ·
colours `CORAL TEAL BLUE MUSTARD GREY`.

## Do / Don't
- Do label units and periods on every chart, and always show the source.
- Do start y-axes at zero for bars; say it when a line chart doesn't.
- Don't show more than one chart at a time; don't use 3D charts or pie charts with more than 3 slices.

---

