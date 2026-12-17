# /transit-map · Transit Map (style 18)

> Your process as a metro map: bold colour lines that draw themselves, ringed stations with times, interchanges where
> two journeys meet, a legend card, and a little train riding the route. Instantly readable, oddly satisfying.

**Best for:** workflows and routines, roadmaps, customer journeys, career/learning paths, "from zero to X",
timelines with branches. **Avoid for:** single big statements, emotional stories, product beauty shots.
**Look at first:** `reference/sheet.jpg`, `reference/preview.mp4`.

## Look
- **Ground:** paper `#F7F5EF`, light paper fibre. Header roundel + line name (`tm.head('Morning line')`) top-left,
  headline under it (*Inter* 800, one red word).
- **Lines (`M.line(points, color, {at, dur, width})`):** 22-26 px, rounded joins, white casing; use only horizontal,
  vertical and 45° segments. Colours: red `#E2453B`, blue `#2F6BFF`, green `#22A55A`, yellow `#F5B700`, purple `#8E44AD`.
- **Stations (`M.station(x, y, label, {sub, side, interchange, at})`):** white circle with a thick ink ring; interchanges
  are white pills. Labels *Inter* 800 caps with a small grey sub-line (time, number). Sides: r, l, u, d, ur, ul, dr, dl.
- **Legend card (`tm.legend([['red', 'Morning line'], ...])`)** bottom-left; the train (`M.train(line, i0, i1, from, to)`).

## Motion
- Lines draw at a steady pace (1-1.6 s), stations pop exactly as the line reaches them (`tick`, `ding` for
  interchanges), labels rise 0.1 s later.
- The train rides from station to station in sync with the voice and rotates on bends.
- Camera: a settle from 1.1 zoom; for long routes, pan section by section (`camera.to`). Transition: `wipe-left`.

## Signature moves (use 3+ per reel)
1. The main line drawing from the first station.
2. A second line crossing at an interchange ("where learning meets work").
3. Stations popping with times/numbers.
4. The train arriving at the final station on the last word.
5. Legend card as the summary.

## Captions
Chunks of up to 3 words, `pop` entrance, at y 1420, in this style's caption look (`--cap-font`, `--cap-ink`, current word `--cap-now` in style.css).
Hide them while a title shows the same words (`s.captions(false, from, to)`); music-only reels: `"captions": {"mode": "off"}`.

## Sound
Voice: friendly guide, steady rhythm. Music: `upbeat` -21 dB. Sound: `tick` (stations), `ding` (interchange),
`swoosh` (train departs). Avoid real transit chimes/brands.

## Adapting it to any topic
Stations = steps, lines = tracks of work, interchanges = where things connect. *SaaS onboarding:* Sign up → Connect →
First report → Invite team (blue line = support). *Career:* Intern → Junior → Senior → Lead. *Trip itinerary:* real
times at stations. Never copy a real city's map or the London Underground logo.


### Visual vocabulary (any topic)
| beat | show it as |
|---|---|
| the hook, a big claim | `head(title)` |
| a key number | a `station` whose sub-line is the value |
| a comparison (A vs B) | two coloured `line`s |
| steps, a list, a process | `station`s along a `line` with the `train` moving |
| proof, an example, a quote | a `legend` |
| the call to action | the last station: "You are here" |
For India: write in the reel's language (Hindi, Hinglish, Tamil ...), use ₹ with lakh / crore, Indian names, places and everyday situations,
and research real numbers first (`blizmatt/guides/topic-to-visuals.md`).

## Scene recipes
```js
import { scene, ui } from '/blz/engine/index.js';
import * as tm from '/blz/styles/transit-map/kit.js';
export default [scene('map', { from: 'w:0' }, s => {
  s.add(tm.head('Onboarding line'), { x: 90, y: 300, anchor: 'tl' }).in('w:0', 'rise');
  const M = tm.map(s);
  const L = M.line([[180, 640], [180, 900], [420, 1140], [820, 1140]], 'red', { at: 'w:2', dur: 1.6 });
  M.station(180, 640, 'Sign up', { sub: 'day 1', at: '"sign"' }); M.station(820, 1140, 'First report', { side: 'ur', at: '"report"' });
  M.train(L, 0, 3, '"sign"', '"report"');
})];
```

## Kit API (`/blz/styles/transit-map/kit.js`)
`map(s)` → `{line(pts, color, {at, dur, width}) → L, station(x, y, label, {sub, side, interchange, at, sfx}), train(L, i0, i1, from, to, {ease})}` ·
`head(title)` · `legend([[color, text]...])` · `COLORS`

## Do / Don't
- Do keep 45°/90° geometry, 1-3 lines, and let the train finish on the final station.
- Don't use real transit logos or exact real maps; don't curve lines freely; don't overlap labels with lines.

---

