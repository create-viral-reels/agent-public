# /showroom-3d · Showroom 3D (style 05)

> A soft-lit 3D studio: white plinths, acrylic stands with a glowing lime strip, posters that are live and crisp,
> floating tiles, and a camera that dollies from exhibit to exhibit. Like walking through a design museum.

**Best for:** listicles ("7 tools", "10 styles", "5 habits"), collections, product line-ups, portfolios, feature
tours, "name it and get it" reels. **Avoid for:** single-idea emotional stories, data-heavy charts.
**Look at first:** `reference/sheet.jpg`, `reference/preview.mp4`.

## Look
- **Ground:** a seamless studio sweep (`#E8E6E1 → #D5D1CA`) with a soft top light; vignette .3, grain .04.
- **3D (pure CSS, `sr.world(s)`):** plinths with lit faces (top white, front warm grey, sides darker), a dark acrylic
  base with a **glowing lime strip** `#CCF23A`, a poster on each stand (520×680, slight backward lean) holding live
  content, a soft contact shadow on the floor, white + lime tiles floating at different depths.
- **Type:** pill label above (`sr.pill('For tool walkthroughs')`, white with a lime dot); title *Inter* 600 black with
  the key word in *Instrument Serif* italic on a lime highlight (`'Living *Screencast*'`).
- **Posters:** `sr.number(3, 'Style')` (giant numeral + lime bar), `sr.preview(eyebrow, big, {icon, bg, color})`, or any
  ui/kit element (screenshots, phones, mini scenes from other styles). Lime and black posters add rhythm.
- **Captions:** white rounded box, bottom-left aligned (like a museum label).

## Motion
- One continuous scene: build all exhibits, then `W.focus(at, i, {ry: -6})` dollies the camera to exhibit i
  (1.2-1.6 s, `glide`). Open with `W.focus(0, 0, {dur: 0, z: -600}).focus(0.1, 0, {z: 0})` (push in).
- Titles change per exhibit: fade the old (0.2 s) and `rise` the new words. Posters can animate internally (they're
  DOM): counters, typing, drawn lines.
- Tiles float (`idle float`, period 4-7 s). Pacing: 2-3 s per exhibit, one whoosh per move.

## Signature moves (use 3+ per reel)
1. Push-in to the first plinth, then dolly exhibit to exhibit.
2. Pill label + lime-highlighted serif word per exhibit.
3. Numbered posters (01, 02...) alternating white / black / lime.
4. A "reveal" exhibit where the poster animates inside (UI typing, chart filling).
5. Final pull-back over the whole row (`W.focus(at, mid, {z: -1400})`).

## Captions
Chunks of up to 4 words, `rise` entrance, at y 1420, in this style's caption look (`--cap-font`, `--cap-ink`, current word `--cap-now` in style.css).
Hide them while a title shows the same words (`s.captions(false, from, to)`); music-only reels: `"captions": {"mode": "off"}`.

## Sound
- Voice: friendly guide, clear, upbeat (x1.05). Music: `bright-tech` -20 dB. Sound: `whoosh-soft` per dolly,
  `pop` for poster content, `chime` on the final reveal.

## Adapting it to any topic
Every item of a list becomes an exhibit. *SaaS dashboard:* exhibits = Overview, Reports, Alerts, Team (poster =
screenshot `ui.img`). *Recipes:* exhibits = dishes (poster = photo + name). *Course:* exhibits = modules (numbers).


### Visual vocabulary (any topic)
| beat | show it as |
|---|---|
| the hook, a big claim | `preview(eyebrow, big)` on the first exhibit |
| a key number | `number(n, label)` as an exhibit |
| a comparison (A vs B) | two exhibits, `focus` moving between them |
| steps, a list, a process | one exhibit per step, `focus(at, i)` on each |
| proof, an example, a quote | `tiles(list, i)` or a screenshot exhibit |
| the call to action | `pill('Shop now')` |
For India: write in the reel's language (Hindi, Hinglish, Tamil ...), use ₹ with lakh / crore, Indian names, places and everyday situations,
and research real numbers first (`blizmatt/guides/topic-to-visuals.md`).

## Scene recipes
```js
import { scene, ui } from '/blz/engine/index.js';
import * as sr from '/blz/styles/showroom-3d/kit.js';
export default [scene('tour', { from: 'w:0' }, s => {
  const W = sr.world(s);
  const items = [['Overview', 'chart-bar'], ['Reports', 'file-text'], ['Alerts', 'bell']];
  items.forEach(([t, ic], i) => W.exhibit(i, sr.preview('Dashboard', t, { icon: ic, bg: i === 1 ? '#CCF23A' : '#fff' })));
  W.tiles();
  W.focus(0, 0, { dur: 0, z: -600 }).focus('w:0', 0, { z: 0 });
  W.focus('"reports"', 1).focus('"alerts"', 2);
  s.add(ui.title('Your *dashboard*', { size: 'm', align: 'center' }), { x: 540, y: 330 }).words('rise', 'w:0');
})];
```

## Kit API (`/blz/styles/showroom-3d/kit.js`)
`world(s, {spacing, floorY})` → `{exhibit(i, content, {w, h, pw, ph}) → {node, poster, el}, tiles(list, i), focus(at, i, {ry, rx, z, dx, dy, dur}), cam}` ·
`pill(text)` · `number(n, label)` · `preview(eyebrow, big, {icon, bg, color, iconColor, extra})`

## Do / Don't
- Do keep the whole list in ONE scene and move the camera (that is the style).
- Do alternate poster colours (white, black, lime) and keep posters readable (one idea each).
- Don't use hard cuts between exhibits; don't add bright colours besides lime; don't tilt the camera > 10°.

---

