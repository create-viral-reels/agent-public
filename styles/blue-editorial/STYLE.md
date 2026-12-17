# /blue-editorial · Blue Editorial (style 23)

> Clean white pages and one confident blue. Bold black headlines with a soft grey italic serif second line, blue check
> rows that tick as they are named, a full blue price card that counts down, a giant DOWNLOAD, and a friendly host
> standing at the bottom centre who waves, points up at the content and gives a thumbs-up.

**Best for:** digital products, lead magnets, courses, guides and templates, "what's inside" reels, offers with a
price, trustworthy B2B and finance. **Avoid for:** edgy humour, nightlife, gaming.
**Look at first:** `reference/sheet.jpg`, `reference/preview.mp4`.

## Look
- **Page:** white with a faint blue glow at the top and bottom, grain .015. Lots of white space.
- **Eyebrow (`be.eyebrow('What's inside')`):** blue mono caps, wide tracking, a thin rule after it, at y 330.
- **Headline (`be.headline('Stop editing.|*Start posting.*')`):** Inter 800 black; `*words*` become the grey italic
  serif (Instrument Serif), `{words}` turn blue. Two lines maximum.
- **Proof pieces:** `be.checks([...])` white rows with blue round checks; `be.phone(be.screen(...))` a light phone with
  a blue header and a ticking list; `be.priceCard({...})` a full-width blue gradient card; `be.download()` giant blue CTA.
- **Host (`be.host(s)`):** the shared original narrator, waist-up at the bottom centre in a blue top. Set its look in
  reel.json `"narrator": {skin, hair, hairStyle, top, glasses, beard}`; it talks on spoken words.
- Palette: white, ink `#0F172A`, blue `#1D4ED8`, sky `#60A5FA`, grey serif `#8A94A6`, mist `#F3F6FC`.

## Motion
- Calm and confident: `swift` ease, words `rise` 0.05 s apart; no shakes or flashes.
- Check rows rise in and tick 0.4 s apart with a soft `tick`; the check pops with a spring.
- The price counts down from the old price to the new one (`count`, 0.9 s, `out-cubic`) with a `coin`.
- The DOWNLOAD arrow bobs (`idle('bob')`). The phone floats gently.
- Host poses change on the beat: `wave` at the hook, `point-up` when the list appears, `thumbs-up` after it,
  `celebrate` on the CTA. Transition between pages: `push-up` 0.5 s. Pacing: 1.2 beats/s.

## Signature moves (use 3+ per reel)
1. Eyebrow + black headline with the grey italic serif second line.
2. Blue check rows ticking one by one while the host points up.
3. The phone with a ticking list.
4. The blue price card counting down to the real price.
5. Giant blue DOWNLOAD (or "GET IT", "JOIN") with a bobbing arrow.

## Captions
Chunk captions, 3 words, Inter 800, at y 1240 above the host. Turn them off while a headline shows the same words.

## Sound
Voice: warm, trustworthy teacher; clear and steady (x1.0-1.05). Prices: say the currency the viewer pays in and
show the same on screen (`prefix: '€'`, `locale: 'de-DE'`). Music: `bright-tech` at -22 dB.
Sound: `tick` per row, `coin` on the price, `whoosh-soft` for cards, `pop` for the CTA.

## Adapting it to any topic
Any "here is what you get" message. *Course:* checks = modules, phone = lesson app. *Agency:* checks = deliverables,
price card = the package. *Newsletter:* phone = the inbox, CTA = "SUBSCRIBE". *App:* phone = the real screenshot
(`P.slot.appendChild(ui.img(src, {w: 360, h: 742}))`). Change the host's top colour to the brand colour.


### Visual vocabulary (any topic)
| beat | show it as |
|---|---|
| the hook, a big claim | `eyebrow` + `headline` |
| a key number | `priceCard({now, was})` |
| a comparison (A vs B) | `checks([text, right])` |
| steps, a list, a process | `checks` ticking with `tick` |
| proof, an example, a quote | `phone(screen(...))` |
| the call to action | `download(text)` while the host points |
For India: write in the reel's language (Hindi, Hinglish, Tamil ...), use ₹ with lakh / crore, Indian names, places and everyday situations,
and research real numbers first (`blizmatt/guides/topic-to-visuals.md`).

## Scene recipes
```js
import { scene } from '/blz/engine/index.js';
import * as be from '/blz/styles/blue-editorial/kit.js';
const host = scene('host', { layer: 'over' }, s => {
  be.host(s).in('w:0', 'rise').pose('w:0', 'wave').pose('"inside"', 'point-up').pose('"today"', 'celebrate');
});
const inside = scene('inside', { from: '"inside"', to: '"price"' }, s => {
  s.add(be.eyebrow("What's inside"), { x: 540, y: 330 });
  s.add(be.headline('Everything you need,|*nothing you don\'t.*', { size: 'm' }), { x: 540, y: 490 }).words('rise', 's');
  const C = be.checks([['12 lessons', '3 h'], ['Templates', 'Notion'], ['Community', 'Discord']]);
  s.add(C, { x: 540, y: 960 }); be.tick(s, C, '"lessons"');
});
const offer = scene('offer', { from: '"price"' }, s => {
  const P = be.priceCard({ now: '€89', was: '€89', note: 'One-time payment', items: ['Lifetime access'] });
  s.add(P, { x: 540, y: 740 }).in('s', 'rise');
  s.node(P.now).count('"only"', 39, { from: 89, prefix: '€', dur: 0.9 });
  s.add(be.download('JOIN TODAY', 'arrow-right'), { x: 540, y: 1175 }).in('"today"', 'pop');
});
export default [host, inside, offer];
```

## Kit API (`/blz/styles/blue-editorial/kit.js`)
`eyebrow(text)` · `headline(md, {size, align, w})` · `checks([text | [text, right]])` → `{el, rows}` ·
`tick(s, C, at, {gap})` → end time · `screen(title, sub, [[day, text]])` → `{el, rows}` · `phone(content, {w})` →
`{el, slot}` · `priceCard({label, badge, now, was, note, items})` → `{el, now}` · `download(text, icon)` ·
`host(s, {pose, x, y, scale, ...look})` → narrator `{pose(at, name), in, out, node}`.

## Do / Don't
- Do keep one idea per page with plenty of white; let the host point at it.
- Do use one blue. Grey italic only for the second, softer half of a headline.
- Don't put text behind the host (keep content above y 1380); don't use more than 4 check rows on one page.

---

