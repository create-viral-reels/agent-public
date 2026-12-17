# /proof-paper · Proof Paper (style 22)

> Results on graph paper. Big black headlines get marked up live: an orange marker box around the key words, red
> strikes through what you no longer need, a red ring around the number that matters. Taped polaroids, a views chart
> that grows and a rubber stamp make it feel like real evidence on a desk.

**Best for:** case studies, creator results, social proof, before/after, "how I got X views", launches with numbers,
testimonials, "one idea, many outputs". **Avoid for:** luxury, calm wellness, dark tech moods.
**Look at first:** `reference/sheet.jpg`, `reference/preview.mp4`.

## Look
- **Paper:** cream `#F5EFE3` with a faint 54 px graph grid, paper texture .22, light vignette. A mono header line at
  the top (`pr.header('Proof · 30-day test', '@you')`) and marker pens lying at the bottom (`pr.marker(colour)`), both
  in a `layer: 'under'` scene so they stay put between scenes.
- **Headlines (`pr.title(src, {size})`):** Inter 800, tight, black. Proof marks in the markup:
  `[6 REELS]` orange marker box, `{5.7M views}` orange fill with white text, `~editor~` red strike, `_one_` red ring.
  Draw them in reading order with `pr.inkOn(s, node, at, {gap})`.
- **Evidence props:** `pr.fan(s, items)` deals taped polaroids of reel thumbnails (`pr.thumb({hue, title, views})` or
  real screenshots); `pr.chart({...})` + `pr.grow(s, C, at, {count})` for a views chart with a counting total;
  `pr.ring(s, el, at)` circles any number; `pr.cross(s, x, y, w, h, at)` crosses something out; `ui.stamp` for the verdict.
- Palette: paper `#F5EFE3`, ink `#141414`, orange `#FF5A1F`, red `#E0301E`, tape `#F3D48A`, white cards.

## Motion
- Words `rise` in, then the marks draw on 0.3-0.5 s after the word is spoken, one at a time, with a `marker` squeak.
- Props drop in like they were put on the desk (`drop`, stagger 0.09 s, `pageflip` sound); the stamp lands last.
- Chart bars grow from the bottom with a `pop` spring, 0.08 s apart; the total counts up over 1.4 s.
- Transition between sheets: `stack` 0.6 s (the next sheet slides over). Pacing: about 1.4 beats/s.

## Signature moves (use 3+ per reel)
1. The orange marker box drawing around the key phrase.
2. Red strikes through the old way (tools, costs, steps).
3. A hand-drawn red ring around the number that matters.
4. A fan of taped polaroids with view counts.
5. The growing chart with a counting total, then a stamp.

## Captions
Chunk captions, 3 words, Inter 800 black with orange for the current word at y 1420. Turn them off while a headline
already shows the same words.

## Sound
Voice: confident creator, conversational and quick (x1.05-1.1). Say numbers the way your market reads them:
"5.7 million" (en), "57 lakh" (en-IN), "570万" (zh/ja). Use `count(..., {locale})` to match.
Music: `upbeat` at -21 dB. Sound: `marker` on every mark, `pageflip` for props, `riser` under the chart, `stamp`.

## Adapting it to any topic
Anything with a claim and proof. *SaaS:* strike the old tools, box the new one, chart = hours saved per week.
*Fitness:* polaroids = progress photos (with permission), ring the kilos. *Agency:* fan = client results, stamp = "+212%".
*Course:* chart = student results. Always show where the numbers come from (`chart({note})`), and never invent them.


### Visual vocabulary (any topic)
| beat | show it as |
|---|---|
| the hook, a big claim | `title` + `mark` |
| a key number | a `chart` + `grow` |
| a comparison (A vs B) | `chart` bars |
| steps, a list, a process | `fan(items)` of polaroids |
| proof, an example, a quote | a `polaroid` screenshot + `ring` |
| the call to action | `note('...')` |
For India: write in the reel's language (Hindi, Hinglish, Tamil ...), use ₹ with lakh / crore, Indian names, places and everyday situations,
and research real numbers first (`blizmatt/guides/topic-to-visuals.md`).

## Scene recipes
```js
import { scene } from '/blz/engine/index.js';
import * as pr from '/blz/styles/proof-paper/kit.js';
const desk = scene('desk', { layer: 'under' }, s => {
  s.add(pr.header('Case study · Acme', '@you'), { x: 540, y: 245 });
  s.add(pr.marker('#FF5A1F'), { x: 230, y: 1700, rotate: -9 });
});
const claim = scene('claim', { from: 'w:0', to: '"chart"' }, s => {
  const T = s.add(pr.title('We cut ~3 tools~.|Saved [9 hours] a week.', { size: 'l' }), { x: 540, y: 520 }).words('rise', 'w:0');
  pr.inkOn(s, T, '"tools"+0.2', { gap: 0.6 });
});
const chart = scene('chart', { from: '"chart"' }, s => {
  const C = pr.chart({ total: '0', unit: 'hours saved', bars: [['W1', 3, '3h'], ['W2', 6, '6h'], ['W3', 9, '9h']], hi: 2, note: 'Team of 6, March 2026' });
  s.add(C, { x: 540, y: 1000 }).in('s+0.1', 'drop');
  pr.grow(s, C, 's+0.4', { count: 18 });
  pr.ring(s, C.vals[2], '"nine"');
});
export default [desk, claim, chart];
```

## Kit API (`/blz/styles/proof-paper/kit.js`)
`title(md, {size, align, w})` · `mark(el)` · `inkOn(s, node, at, {gap, sfx})` → end time · `ring(s, el, at)` ·
`cross(s, x, y, w, h, at)` · `header(left, right)` · `note(md)` · `thumb({hue, title, views})` ·
`polaroid(content | url, {w, h, caption, tape: 'top'|'corners'|false})` · `fan(s, items, {x, y, spread, deg, at, w})` →
nodes · `chart({total, unit, bars: [[label, value, shown]], hi, w, h, note})` → `{el, total, bars, vals}` ·
`grow(s, C, at, {count, dur, locale})` · `price(was, now)` · `marker(colour, {w})`.

## Do / Don't
- Do mark at most 2-3 things per sheet, and always in the order they are spoken.
- Do use real numbers with a source line; round them the way people say them.
- Don't box and ring the same word; don't use more than one stamp per reel; don't tilt headlines (props only).

---

