# /breaking-news · Breaking News (style 27)

> Hold the front page. A newspaper spins out of the dark and slams onto the desk: masthead, a red BREAKING tag, a
> huge serif headline with one red italic word, a halftone photo and columns of print. The camera pushes into the
> headline, torn clippings carry the quotes and numbers, a red EXCLUSIVE stamp lands, and a live ticker never stops.

**Best for:** announcements and launches, "big news", trends, records and results, myth-busting, community and local
news, story hooks ("This just happened"). **Avoid for:** real breaking news about real tragedies (never imitate a
real outlet), calm wellness, kids.
**Look at first:** `reference/sheet.jpg`, `reference/preview.mp4`.

## Look
- **Desk:** dark red-black `#1A0F0E` with a soft spotlight, vignette .5, grain .06. Pages are the only bright thing.
- **Front page (`bn.page({...})`):** newsprint `#F1ECE1` with a fine dot texture and a sheen. Masthead in Playfair
  Display 900 (use an invented paper name), date line between rules in IBM Plex Mono, a BREAKING tag (red Anton block
  + black strip), the headline in Playfair 900 with `*one word*` in red italic, an italic deck, a halftone photo
  (`photo: url` or the built-in `'city'`) and grey body columns.
- **Clippings (`bn.clipping(...)`):** torn paper pieces for `bn.quote(text, by)` and `bn.stat('3×', 'more posts')`.
- **Ticker (`bn.ticker(s, items)` in a `layer: 'over'` scene):** a black bar with a red LIVE block, text scrolling
  forever at y 1500. **Stamps:** `ui.stamp('EXCLUSIVE', {tone: 'bad'})`.
- Palette: newsprint `#F1ECE1`, ink `#151412`, red `#D7191C`, desk `#1A0F0E`, grey `#8E877B`.

## Motion
- Pages enter with `spin-in` (registered by this kit): two full turns while growing from 4%, `out-cubic` 1.0 s,
  a `swoosh`, then an `impact` and a small camera kick when it lands. Clippings spin once (`turns: 1`) or `drop`.
- After the landing, push the camera into the headline (`camera.to(at, {zoom: 1.16, y: 150})`) while the voice reads it.
- Transition between stories: `zoom-out` 0.45 s. Pacing: 1.3 beats/s.

## Signature moves (use 3+ per reel)
1. The spinning front page landing with a thud.
2. Camera push into the headline.
3. The BREAKING tag and the red italic word.
4. Torn clippings with a pull quote or a giant red number.
5. The live ticker running under everything; a stamp for the twist.

## Captions
Chunk captions, 3 words, Anton caps white with yellow for the current word, at y 1390 (just above the ticker).

## Sound
Voice: news anchor, confident and crisp, slightly urgent (x1.05). Short sentences. Music: `news` at -20 dB.
Sound: `swoosh` + `impact` on spins, `pageflip` for clippings, `stamp`, a `ding` for "update".
Dates: write them out the way the market reads them (15 November 2026 / November 15, 2026).

## Adapting it to any topic
Turn the message into a headline. *Product launch:* "Acme ships *v2*". *Personal milestone:* "Local baker hits
*10,000 orders*". *Tip:* "Experts say: *stop doing this*". The ticker carries 3-4 extra facts. Use the user's real
photo in `page({photo: url})`. Always use an invented paper name and never copy a real newspaper's masthead.


### Visual vocabulary (any topic)
| beat | show it as |
|---|---|
| the hook, a big claim | `page({head, tag})` spinning in |
| a key number | `stat(num, md)` |
| a comparison (A vs B) | two `clipping`s |
| steps, a list, a process | `columns` + `ticker(items)` |
| proof, an example, a quote | `quote(md, by)` + `photo` |
| the call to action | the `ticker` with "Comment ..." |
For India: write in the reel's language (Hindi, Hinglish, Tamil ...), use ₹ with lakh / crore, Indian names, places and everyday situations,
and research real numbers first (`blizmatt/guides/topic-to-visuals.md`).

## Scene recipes
```js
import { scene } from '/blz/engine/index.js';
import * as bn from '/blz/styles/breaking-news/kit.js';
const tick = scene('ticker', { layer: 'over' }, s => bn.ticker(s, ['Doors open 9 a.m.', '50% off today'], { at: 'w:2' }));
const front = scene('front', { from: 'w:0', to: '"said"' }, s => {
  const P = bn.page({ name: 'The Morning Loaf', head: 'Bakery sells out|*by 10 a.m.*', deck: 'Queue reached the corner.', photo: 'images/queue.jpg', caption: 'Main St, Saturday.' });
  s.add(P, { x: 540, y: 860, rotate: -2 }).in('w:0', 'spin-in');
  s.camera.to('"sells"', { zoom: 1.16, y: 150 }, { dur: 1.4 });
});
const quote = scene('quote', { from: '"said"' }, s => {
  s.add(bn.clipping(...bn.quote('We baked *twice as much*', 'Ana, owner')), { x: 540, y: 700 }).in('s', 'spin-in', { turns: 1, dur: 0.8 });
});
export default [tick, front, quote];
```

## Kit API (`/blz/styles/breaking-news/kit.js`)
`page({name, date, issue, price, tag, tagline, head, deck, photo, photoH, caption, cols, w})` → `{el, head, tag, photo}` ·
`photo(url | 'city', {w, h})` → `{el}` · `columns(n, lines)` · `clipping(...kids)` · `quote(md, by)` → kids ·
`stat(num, md)` · `ticker(s, items, {y, label, speed, at})` · IN preset `'spin-in'` `{turns, from, dur, sfx}`.

## Do / Don't
- Do keep one headline per page, 2 lines maximum, one red italic word.
- Do keep the ticker text short (2-5 words per item).
- Don't fake real outlets, real people's quotes or real disasters; don't spin more than once every 3 seconds.

---

