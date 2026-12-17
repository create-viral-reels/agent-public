# /filmy-poster · Filmy Poster (style 43)

> Every reel becomes a blockbuster poster and trailer. A blazing red-orange sky with god rays, a realistic hero
> silhouette with a rim of light, an anamorphic lens flare, drifting embers, a giant gold title (Hindi or English) that
> slams in on the boom, a filmy tagline, star ratings, festival laurels, a credits block and "IN CINEMAS FRIDAY".

**Best for:** story hooks and dramatic reveals, "the story of ..." biographies (founders, cricketers, freedom fighters,
your own journey), launches told as a movie trailer, entertainment and Bollywood topics, motivation, funny family
dramas ("Mummy vs my credit card"), before/after transformations, brand stories with a hero, coaching results.
**Avoid for:** dense data, step-by-step tutorials with UI, calm or minimal brands.
**Look at first:** `reference/sheet.jpg`, `reference/preview.mp4`.

## Look
- **Sky (`fp.sky(kind)`):** `fire` (red-orange, the classic), `gold` (premium, awards), `night` (blue thriller),
  `rose` (romance), `black` (trailer cards). Add `fp.rays(s)` for god rays behind the hero and `fp.dust(s)` for embers.
- **The hero (`fp.hero(s, {who, x, y, height, rim})`):** realistic CC0 humans rendered in Blender as backlit silhouettes
  (they never show a face, so they stand for anyone: the viewer, the founder, the customer). Figures: `man-stand`
  `man-open` (arms wide) `man-fist` (victory) `man-hips` `man-point` `woman-stand` `woman-open` `woman-hips` `duo` `family`.
  `y` is the feet line (1990-2040 crops the shins like a real poster), `height` is a grown man's height in px (900-1250).
  `rim` tints the light on the edges to match the sky (`fire` `gold` `night` `rose` `white`).
  `H.swap(at, 'man-open')` changes pose with a quick dissolve; `flip: true` mirrors the figure.
- **Title (`fp.title(text, {style, serif, size})`):** Anton in a gold metal gradient (or `style: 'fire' | 'chrome'`,
  `serif: true` for Playfair). Devanagari and every Indian script switch to a bold face automatically. 1-2 words!
- **Poster furniture:** `fp.tag` (spaced tagline above the title), `fp.sub` (spaced subtitle), `fp.card` (trailer card on
  black), `fp.stars(n, label)`, `fp.laurel(text)` (festival laurels), `fp.quote(text, by)`, `fp.billing(lines)` (credits
  block), `fp.release(top, big)` (the "IN CINEMAS / THIS FRIDAY" badge).

## Motion
- The title enters with `'title-slam'` (punches in from big, blurred and bright, with a `boom`) + `fp.flash(s, at)`.
- `fp.flare(s, {at, y})` sweeps a lens flare across the light source; `fp.push(s, from, dur, zoom)` is the slow trailer
  push-in on every scene. The hero `rise`s in slowly (1.2-1.6 s). Scenes cut with `dip` (to black, like a trailer).
- Rhythm: trailer cards on black (0.8-1.2 s each) → the poster reveal on a boom → the reviews → the release badge.

## Signature moves (use 3+ per reel)
1. Two or three trailer cards on black ("EK AADMI." / "EK SAPNA.") before the reveal, with a swell into the cut.
2. The title slam + flash + boom exactly on the topic word.
3. The hero changing pose on the turn of the story (`man-stand` → `man-open` / `man-fist`).
4. Star ratings and laurels from funny or real "critics" (Rated by Mummy · Official selection: 10,000 students).
5. The release badge as the call to action ("LINK IN BIO · NOW SHOWING", "COMMENT 'SAVE' · THIS FRIDAY").

## Visual vocabulary: any topic as a movie
| story beat | show it as |
|---|---|
| the hook / the topic | the title (gold) + a tagline above it; a trailer card before it |
| the person (you, a founder, a customer) | the hero silhouette: `man-*` / `woman-*`, `duo` for couples and co-founders, `family` for household money topics |
| the struggle, the problem, the villain | `night` sky, `man-hips` or `woman-hips`, a dark card ("HAR MAHINE KHARCHA.") |
| the turn, the win, the transformation | `fire` or `gold` sky, the swap to `*-open` or `man-fist`, flash + boom |
| proof, results, numbers | `fp.stars`, `fp.laurel('Official selection | 10,000 students')`, `fp.quote('‘₹5,000 saved every month’', 'Riya, Pune')` |
| list of points / features | one trailer card per point ("CHAPTER 1: BUDGET", "CHAPTER 2: SIP") |
| the brand / team / credits | `fp.billing([...])` with real names and roles |
| the offer, date, call to action | `fp.release('Link in bio', 'Now showing')` |
Research the topic first: real years, real numbers, real names for biographies (and never a real actor's name or a
real film's title or poster). Write the tagline like a film tagline: short, two beats, often Hinglish.

## Captions
Chunked upper-case captions sit at y 1420 over the hero's dark body; poster text (billing, badges) goes above them, and nothing below y 1540 (the app covers it). Turn them off (`s.captions(false, from, to)`) while
the title or a card already shows the same words.

## Sound
Voice: dramatic movie-trailer narrator, deep and slow with pauses (a Hindi "filmy" voice works great; x0.95).
Music: `cinematic` at -18 dB. Sounds: `boom` on the title, `dhol` on poster beats, `swell` into a cut (`end: true`),
`whoosh-soft` under cards, `impact` on flashes, `sparkle` on the stars.

## Scene recipe
```js
import { scene } from '/blz/engine/index.js';
import * as fp from '/blz/styles/filmy-poster/kit.js';
export default [
  scene('cards', { from: 'w:0' }, s => {
    s.add(fp.sky('black'), { x: 0, y: 0, anchor: 'tl' }); fp.flare(s, { at: 's', y: 960 });
    s.add(fp.card('Ek aadmi.'), { x: 540, y: 900 }).in('"aadmi"', 'blur').out('"sapna"-0.3', 'fade');
    s.add(fp.card('Ek *sapna*.'), { x: 540, y: 900 }).in('"sapna"', 'blur');
  }),
  scene('poster', { from: '"bachat"-0.5', tr: 'dip' }, s => {
    s.add(fp.sky('fire'), { x: 0, y: 0, anchor: 'tl' }); fp.rays(s, { y: 1000 }); fp.dust(s);
    const H = fp.hero(s, { who: 'man-stand', y: 2030, height: 1120 }); H.in('s', 'rise', { dur: 1.4 }); H.swap('"jeet"', 'man-open');
    s.add(fp.title('बचत', { size: 330 }), { x: 540, y: 430, z: 5 }).in('"bachat"', 'title-slam'); fp.flash(s, '"bachat"');
    s.add(fp.billing(), { x: 540, y: 1250, z: 5 }).in('"bachat"+1', 'fade'); fp.push(s, 's', 4, 1.05);
  }),
];
```

## Kit API (`/blz/styles/filmy-poster/kit.js`)
`sky(kind)` · `title(md, {style, serif, size})` · `sub(md)` · `card(md)` · `tag(md)` · `billing(lines)` · `release(top, big)` ·
`stars(n, label)` · `quote(md, by)` · `laurel(md)` · `hero(s, {who, x, y, height, rim, flip})` → `{node, el, top, swap, in, out}` ·
`HEROES` (figure names) · `flare(s, {at, y, x, dur, sweep, color})` · `dust(s, o)` · `rays(s, o)` · `push(s, from, dur, zoom)` ·
`flash(s, at, {color, strength, sfx})` · IN preset `'title-slam'` · colours `GOLD FLAME CREAM CRIMSON`.
More figures: add one to `FIGURES` in `blizmatt/blender/silhouettes.py` and run
`node blizmatt/tools/blz.mjs blender silhouettes <name>` (needs the Blender add-on, see `blz blender setup`).

## Do / Don't
- Do keep the title to 1-2 words and the tagline to two short beats; one hero per poster (or `duo` / `family`).
- Do keep text in the top 40% and the billing at the bottom; the hero owns the middle.
- Don't use real actors, real film titles, studio logos or real posters; don't put faces on the silhouettes.

---

