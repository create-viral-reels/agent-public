# /collage-zine · Collage Zine (style 48)

> A scrapbook that builds itself. Ransom-note headlines cut letter by letter from different papers, torn strips,
> masking tape, halftone photo cut-outs and polaroids, stickers, rubber stamps, sticky notes and marker doodles that draw
> themselves, slapped down on kraft, notebook or newsprint paper, all jittering on 8 fps like real stop-motion.

**Best for:** personal stories and opinions, "things I learned", lifestyle, fashion and beauty, music and pop culture,
book and movie reviews, travel diaries, student life, creator tips, mood boards, hot takes, Gen Z humour, lists,
rants with receipts, brand stories with personality.
**Avoid for:** corporate or premium luxury, hard data dashboards, serious news.
**Look at first:** `reference/sheet.jpg`, `reference/preview.mp4`.

## Look
- **Paper (`cz.bg(kind)`):** `kraft` (brown, default) · `notebook` (ruled, red margin) · `newsprint` · `grid` · `cork` · `black`.
- **Headlines:** `cz.ransom(text, {size, seed})` (each letter cut from a different paper and font; `|` breaks the line;
  Hindi and every script work, letter by letter) · `cz.scrap(md, {color, ink, size})` (a torn strip).
- **Pieces:** `cz.type(md)` (typed line, *emphasis* is highlighted) · `cz.note(md)` (sticky note) · `cz.photo({src | icon,
  color, caption, w, h})` (polaroid: your photo printed as halftone, or an emoji on a halftone colour) · `cz.sticker(md,
  {shape: 'round'|'star', color, ink})` · `cz.stamp(md, {color})` (rubber stamp with uneven ink) · `cz.tape({w})`.
- **Doodles (`cz.draw(s, kind, at, {x, y, w, rot, color})`):** `circle arrow underline star heart squiggle sparkle crown x
  check`, drawn on with a marker sound.
- Place everything with `cz.put(s, piece, {x, y, rot, at, enter, z})`: it slaps the piece down (`'slap'`, paper sound) and
  makes it boil (stop-motion jitter). Stamps use `enter: 'stamp-in'` (pressed down with a thud).

## Motion
Pieces slap down one per beat, slightly tilted, with a paper sound; doodles draw on the spoken word; scenes change with
the `tear` transition (the next page appears behind a torn edge). Everything keeps a tiny stop-motion boil.

## Signature moves (use 3+ per reel)
1. The ransom-note headline as the hook.
2. A polaroid slapped down and taped (`photo` + `tape`).
3. A marker circle or underline drawn on the key word.
4. A rubber stamp ("APPROVED", "FAKE", "MUST TRY") pressed on the verdict.
5. A sticker as the call to action ("follow for #2").

## Visual vocabulary: any topic as a collage
| idea | piece |
|---|---|
| the hook, a big claim | `ransom` headline |
| a list item / step | `scrap('#1')` + `type(...)` |
| a quote, a tip, a reminder | `note(...)` |
| a person, a place, a product | `photo({src})` with the user's photo, or `photo({icon})` |
| a verdict, a rating | `stamp('Must try')`, `stamp('Overrated', {color: '#3D7BFF'})` |
| emphasis | `draw('circle' | 'underline' | 'arrow')` on the word or picture |
| the call to action | `sticker('follow | for #2', {shape: 'star'})` |
Research the topic, then choose real details (names, places, prices, dates): collages feel personal when specific.

## Captions
Upper-case chunks on yellow tape-like bars at y 1420, slightly tilted (stickers and stamps go above them; nothing below y 1540). Off while a ransom headline says the same words.

## Sound
Voice: casual, personal, a bit cheeky (x1.05). Music: `lofi` at -20 dB. Sounds: `pageflip` (automatic on slap), `swipe`
(tape), `marker` (automatic on doodles), `stamp` (automatic on stamp-in), `click`, `pop`.

## Scene recipe
```js
import { scene } from '/blz/engine/index.js';
import * as cz from '/blz/styles/collage-zine/kit.js';
export default [scene('hook', { from: 'w:0' }, s => {
  s.add(cz.bg('kraft'), { x: 0, y: 0, anchor: 'tl' });
  cz.put(s, cz.ransom('Goa on | ₹10,000?'), { x: 540, y: 470, at: 'w:0' });
  cz.put(s, cz.photo({ icon: '🏖️', color: cz.COL.blue, caption: 'Day 1' }), { x: 640, y: 1150, rot: 5, at: '"beach"' });
  cz.put(s, cz.tape(), { x: 650, y: 860, rot: -8, at: '"beach"+0.15', sound: 'swipe', z: 4 });
  cz.draw(s, 'circle', '"10,000"', { x: 540, y: 560, w: 420 });
  cz.put(s, cz.stamp('Done'), { x: 760, y: 1250, rot: -12, at: '"done"', enter: 'stamp-in' });
})];
```

## Kit API (`/blz/styles/collage-zine/kit.js`)
`bg(kind)` · `ransom(text, {size, seed, papers, upper})` · `scrap(md, {color, ink, size, edges, jag})` · `type(md)` · `note(md)` · `photo({src, icon, color, caption, w, h})` ·
`sticker(md, {shape, color, ink})` · `stamp(md, {color})` · `tape({w, color})` · `doodle(kind, {w, color, stroke})` · `torn(edges, jag, seed)` ·
`put(s, el, {x, y, rot, at, enter, z, anchor, boil, sound})` · `draw(s, kind, at, {x, y, w, rot, color, dur})` · colours `COL` ·
IN presets `'slap'` `'stamp-in'` · idle `'boil'` · transition `'tear'`.

## Do / Don't
- Do 4-7 pieces per scene, overlapping a little, tilted between -8 and 8 degrees; leave some paper showing.
- Do use the user's own photos when they have them (`photo({src})`); emoji placeholders otherwise.
- Don't straighten everything; don't use real magazine logos or other people's photos.

---

