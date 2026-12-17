# /utsav-glow · Utsav Glow (style 47)

> Every Indian festival in one glowing style. A gold mandala draws itself and turns slowly, a marigold toran with mango
> leaves swings down from the top, a row of diyas lights up one by one, rangoli fills in dot by dot on the floor,
> fireworks burst, Holi gulal explodes in soft clouds, petals fall, and the greeting shines in gold, in Hindi or any language.

**Best for:** festival wishes and greetings (Diwali, Dhanteras, Holi, Navratri, Durga Puja, Dussehra, Eid, Christmas,
Pongal, Onam, Raksha Bandhan, Ganesh Chaturthi, Lohri, Makar Sankranti, New Year), festive sales and offers, wedding
season, brand greetings, "why we celebrate" explainers, gift guides, rangoli and puja ideas.
**Avoid for:** everyday tips with no occasion, tech tutorials, sad or serious topics.
**Look at first:** `reference/sheet.jpg`, `reference/preview.mp4`.

## Look
- **Backgrounds (`ug.bg(kind)`):** `diwali` (plum to maroon with a warm glow), `night` (fireworks sky), `holi` (white, for
  colour), `saffron`, `emerald` (Eid), `rose` (Raksha Bandhan, weddings), `cream`.
- **Ornaments:** `ug.mandala(s, {x, y, r, at, dur, petals, color})` (gold line art that draws itself and spins slowly) ·
  `ug.toran(s, {at})` (marigold garland across the top) · `ug.diyas(s, {y, n, at, stagger})` (clay lamps lighting one by
  one) · `ug.rangoli(s, {x, y, r, at, dur, petals, colors})` (powder dots filling in, on the floor) · `ug.fireworks(s, {at,
  count, every, area})` · `ug.gulal(s, {bursts: [{at, x, y, color}]})` (Holi colours) · `ug.petals(s, {from})` ·
  `ug.sparkles(s)` · `ug.moon(s, {x, y, r, at})` (crescent and star for Eid).
- **Text:** `ug.title(text)` (gold, glowing; Hindi and every Indian script get a bold face automatically) · `ug.sub(md)`
  · `ug.kicker(md)` (spaced gold caps) · `ug.card(md)` (a warm glass card for a message) · `ug.seal(big, small)` (an offer
  medallion: "40%", "off").

## Motion
Text arrives out of a glow (`'glow-in'`, with a sparkle). Ornaments build themselves (draw, light, fill) while the voice
speaks; nothing snaps. Scenes `fade`. Slow and warm: 0.9 beats a second, one new element per line.

## Signature moves (use 3+ per reel)
1. The mandala drawing itself behind the greeting.
2. Diyas lighting one by one on the beat (a soft chime each).
3. The toran swinging down to open the reel.
4. Rangoli filling in from the centre while the blessing is spoken.
5. Fireworks (Diwali, New Year) or gulal bursts (Holi) on the big line.

## Visual vocabulary: festival recipes (research the date, the meaning and the right wishes first)
| festival | background · ornaments · colours | greeting |
|---|---|---|
| Diwali / Dhanteras | `diwali` · toran, diyas, mandala, rangoli, fireworks | शुभ दीपावली · Happy Diwali |
| Holi | `holi` · gulal bursts in magenta, yellow, green, blue · petals | होली की हार्दिक शुभकामनाएँ (`title(..., {dark: true})`) |
| Navratri / Durga Puja / Dussehra | `rose` or `saffron` · mandala (red and gold), diyas, toran | शुभ नवरात्रि |
| Eid | `emerald` · moon, sparkles, gold mandala | Eid Mubarak · ईद मुबारक |
| Raksha Bandhan | `rose` · mandala, petals, a card with the message | रक्षाबंधन की शुभकामनाएँ |
| Ganesh Chaturthi | `saffron` · toran, diyas, modak-coloured mandala | गणपति बप्पा मोरया |
| Christmas / New Year | `night` · sparkles, fireworks | Merry Christmas · Happy New Year |
| Pongal / Onam / Sankranti | `cream` · rangoli (kolam), toran, petals | regional greeting in that language |
| A festive sale | any of the above + `seal('40%', 'off')` + `kicker('Festive sale')` + dates in `sub` |
Use the festival's real date and real customs; write the greeting in the audience's language (Hindi, Tamil, Bengali ...).

## Captions
Chunked captions at y 1420 in a soft plum glass pill with a gold edge (text stays between y 210 and 1540; diyas and rangoli below that are decoration). Keep them off while the greeting itself is on screen.

## Sound
Voice: warm, joyful, heartfelt (x1.0). Music: `warm-pulse` at -18 dB. Sounds: `ghanti` (temple bell) to open, `chime`
(automatic per diya), `sparkle` (automatic on glow-in), `firework` (automatic per rocket), `crackle`, `whoosh` (automatic per gulal burst).

## Scene recipe
```js
import { scene } from '/blz/engine/index.js';
import * as ug from '/blz/styles/utsav-glow/kit.js';
export default [scene('wish', { from: 'w:0' }, s => {
  s.add(ug.bg('diwali'), { x: 0, y: 0, anchor: 'tl' }); ug.sparkles(s);
  ug.mandala(s, { y: 820, r: 400, at: 'w:0' }); ug.toran(s, { at: 'w:0' });
  s.add(ug.title('शुभ दीपावली'), { x: 540, y: 820, z: 5 }).in('"दीपावली"', 'glow-in');
  ug.diyas(s, { y: 1590, n: 5, at: '"रोशनी"', stagger: 0.3 });
  s.sfx('w:0', 'ghanti', { gain: 0.5 });
})];
```

## Kit API (`/blz/styles/utsav-glow/kit.js`)
`bg(kind)` · `title(text, {dark, size})` · `sub(md, {dark})` · `kicker(md)` · `card(md)` · `seal(big, small)` ·
`mandala(s, {x, y, r, at, dur, petals, color, spin})` · `rangoli(s, {x, y, r, at, dur, petals, colors, tilt, seed})` · `diyas(s, {y, n, at, stagger, x0, x1, size, sizes})` ·
`toran(s, {y, at, flowers, sag})` · `fireworks(s, {at, count, every, colors, area, seed, sound})` · `gulal(s, {bursts, spread})` · `petals(s, {from, count, colors, size})` ·
`sparkles(s, o)` · `moon(s, {x, y, r, at})` · colours `COL` · IN preset `'glow-in'`.

## Do / Don't
- Do one festival per reel, its own colours and greeting; keep the greeting big and short.
- Do respect religious symbols (no feet near them, no jokes on deities); check spellings of greetings.
- Don't mix Diwali fireworks with Holi gulal unless the topic is "festivals of India".

---

