# /map-story · Map Story (style 44)

> Geography as a story. A 3D globe turns and dives into India, the border traces itself in saffron, the states fade in
> and fill as a heat map, pins drop on cities with their names, planes fly arcs between places, and clean headline and
> number cards sit on top. One camera goes from space down to a single state in one move.

**Best for:** anything with a "where": state-by-state rankings ("which state has the most ..."), travel and tourism,
elections and results, exports, trade and supply routes, startups and cities, history (empires, freedom struggle,
battles), monsoon, weather and disasters, migration, delivery and logistics networks, business expansion, India vs the
world, "places you must visit", cricket venues.
**Avoid for:** topics with no places in them, personal stories, product UI.
**Look at first:** `reference/sheet.jpg`, `reference/preview.mp4`.

## Map rules (important)
- **India is always drawn with its official boundary** (all of Jammu & Kashmir and Ladakh, including the areas
  administered by Pakistan and China). This is built into the kit; never redraw India from other data.
- Map data: Natural Earth (public domain): 242 countries, the 36 Indian states and UTs, names in 16 languages
  (Hindi, Bengali, Urdu, Chinese, Japanese, Korean, Arabic and more; Marathi uses the Hindi names). Labels follow the
  reel's language automatically; pass your own text for Tamil, Telugu and others.
- Real numbers need a real source (`mp.source('Source: RBI, 2025')`). Example data must say so (`'Example data'`).

## Look
- **The map (`mp.map(s, {view, theme, y})`):** `theme: 'paper'` (light sea, cream land: default) or `'night'` (navy,
  glowing). One orthographic globe: far away it is a planet with an atmosphere, close up a flat map with a grid.
- **Camera:** `M.fly(at, view, {dur, y})` with `view` = `'globe'` · `'india'` · `'south-asia'` · a state (`'Kerala'`,
  `'IN-KL'`) · a country (`'Japan'`, `'JPN'`) · a city (`'Mumbai'`) · `[lon, lat, R]` · `{lon, lat, span}`. Long flights zoom
  out a little in the middle, like a real flight. `y` moves the map centre (leave room for cards).
- **Regions:** `M.highlight(at, ids, {color})`, `M.clear(at, ids)`, `M.dim(at)` (grey out the rest), `M.states(at)` (state
  borders), `M.trace(at, 'india')` (the border draws itself), `M.choropleth(at, {id: value}, {from, to, order})`.
- **Places:** `M.pin(at, 'Pune', {label, icon, color})`, `M.label(at, where, text, {cls: 'big'|'small'|'dark'})`,
  `M.names(at, ids)`, `M.ring(at, where)` (radar pulse), `M.bubble(at, where, {r, label})`,
  `M.route(at, from, to, {dur, icon: 'plane'|'train'|'none', dash, lift})`.
- **Cards:** `mp.head(md, kicker)` (top), `mp.stat(value, label)`, `mp.legend([[color, label]...])`, `mp.scale(lo, hi)`,
  `mp.chip(md)`, `mp.source(text)`. Cards enter with `'map-pop'`.
- **Data helpers:** `mp.PLACES` (110+ Indian and world cities with Hindi names), `mp.STATES`, `mp.region(q)`,
  `mp.place(q)`, `mp.nameOf(q, lang)`.

## Motion
- Open on the globe (0.5-1 s), turn it, dive in (`fly` 1.8-2.4 s), then `trace` + `states` as the voice says the topic.
- Every new fact = one map move (fly, highlight, pin or route) on the spoken word. Keep the camera still while cards
  pop; never fly and pop a card at the same moment.

## Signature moves (use 3+ per reel)
1. Globe → India dive in the first 3 seconds (the hook).
2. India's border tracing itself in saffron, then the states fading in.
3. A heat map filling state by state (west → east, or highest first with `order: 'value'`).
4. Pins dropping on the top 3 with a radar ring on the winner.
5. A plane arc to another city or country (trade, travel, diaspora, exports).

## Visual vocabulary: any topic on a map
| story beat | show it as |
|---|---|
| "in India" / national topic | globe → `fly('india')` → `trace` |
| a ranking of states / cities | `choropleth` + pins on the top 3 + `mp.stat` for #1 |
| one place matters | `fly(state or city)` + `highlight` + `ring` |
| movement (trade, travel, migration, delivery) | `route` arcs (plane / train), several in a stagger |
| comparison (A vs B) | highlight both in two colours + `mp.legend` |
| growth over time | a sequence of `highlight`s (year chips with `mp.chip('2015')`), or bubbles growing |
| history (an empire, a war) | `night` theme, highlight regions in order, routes as campaigns |
| weather (monsoon, heat) | a `choropleth` sweeping south → north (`order: 'value'` with latitude as the value) |
Research first: the real states, real numbers (with a source), real distances and routes. Use the map only for things
that happen in places.

## Captions
Chunked captions at y 1420 in white pills. The head card sits at y 320 (under the app's header) and the map owns the middle: fly to India with `y: 990` so it fits between the head card and the captions. Small cards (stat, legend, scale) go over open sea, or at y 1430-1500 with the captions off for that moment (`s.captions(false, from, to)`); the source line at y 1525. Nothing below y 1540 (the app covers it).

## Sound
Voice: clear, curious explainer (x1.05). Music: `bright-tech` at -21 dB. Sounds: `whoosh` on flights and routes (added
automatically for routes), `pop` on pins (automatic), `ding` on the key number, `swoosh` on cards, `tick` on heat-map fills.

## Scene recipe
```js
import { scene } from '/blz/engine/index.js';
import * as mp from '/blz/styles/map-story/kit.js';
export default [scene('map', { from: 'w:0' }, s => {
  const M = mp.map(s, { view: 'globe', y: 1080 });
  s.add(mp.head('Where India *grows mangoes*', 'Mango map'), { x: 540, y: 320 }).in('w:0', 'map-pop');
  M.fly('"india"', 'india', { y: 990 }).trace('"india"+1.8', 'india').states('"states"');
  M.choropleth('"most"', { 'IN-UP': 23, 'IN-AP': 21, 'IN-KA': 10, 'IN-BR': 8, 'IN-GJ': 6 });
  M.pin('"uttar"', 'Lucknow', { label: 'Uttar Pradesh · *#1*' }).ring('"uttar"', 'Lucknow');
  s.add(mp.source('Source: <the source you used>'), { x: 540, y: 1515 }).in('"most"', 'fade');
})];
```

## Kit API (`/blz/styles/map-story/kit.js`)
`map(s, {view, theme, lang, y, z})` → `M` with `fly(at, view, {dur, ease, y})` · `set(view)` · `highlight(at, ids, {color, dur, alpha, delay})` ·
`clear(at, ids)` · `dim(at, on, {amount})` · `states(at, on)` · `trace(at, id, {dur, color, width})` · `choropleth(at, values, {from, to, stagger, order, min, max})` ·
`ring(at, where, {color, r, n, period, until})` · `bubble(at, where, {r, color, label})` · `route(at, from, to, {dur, color, lift, dash, width, icon, size})` ·
`label(at, where, text, {cls, size, color, until})` · `pin(at, where, {label, color, icon, until})` · `names(at, ids, {stagger})`.
Cards: `head(md, kicker)` · `stat(value, label, {color})` · `legend(items, title)` · `scale(lo, hi, {from, to})` · `chip(md, color)` · `source(text)`.
Data: `PLACES` · `STATES` · `THEMES` · `region(q)` · `place(q)` · `nameOf(q, lang)` · IN preset `'map-pop'`.

## Do / Don't
- Do one map per reel (one scene, or cut away to a card scene and come back); fly, don't cut, between places.
- Do label in the reel's language; check a state's name spelling in Hindi before using it big.
- Don't change India's boundary, don't show maps of other countries' disputed areas as fact, don't invent numbers.

---
*Map data: Natural Earth (public domain), naturalearthdata.com.*

