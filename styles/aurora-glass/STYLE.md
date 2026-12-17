# /aurora-glass · Aurora Glass (style 33)

> Calm and premium. Slow aurora light (teal, violet, sky and rose) drifts behind frosted-glass cards. White type with
> a soft italic serif line, numbers that glide up, iOS-style switches flipping on one by one, a gradient ring that
> fills to the goal and a glass notification to finish. Nothing shakes, nothing flashes.

**Best for:** fintech and banking, savings and budgeting, wellness, sleep and meditation, health apps, AI assistants,
premium subscriptions, smart home. **Avoid for:** loud promos, comedy, gaming, retro looks.
**Look at first:** `reference/sheet.jpg`, `reference/preview.mp4`.

## Look
- **Sky (`ag.aurora(s, {palette})` in a `layer: 'under'` scene):** soft colour fields and a slow ribbon band on deep
  night blue `#0B1026`, drawn at low resolution so it is naturally smooth. Palettes: `aurora` (default), `sunset`,
  `ocean`, `forest`, or your own list of 5 colours. Grain .035.
- **Glass (`ag.glass({w})`):** 48 px corners, white-to-clear gradient, 1.5 px light border, a highlight on the top edge,
  strong backdrop blur so the aurora glows through.
- **Type:** Inter 700 white headlines; `*words*` in Instrument Serif italic. Labels Inter 600 at 70% white.
- **Pieces:** `ag.big('€12,480')` gliding numbers, `ag.delta('+ €84 this week')`, `ag.switches([...])`,
  `ag.ring(0.72)` gradient ring, `ag.note(title, body)` glass notification.
- Palette: night `#0B1026`, teal `#2DE2C6`, violet `#8B5CF6`, sky `#5AB8FF`, rose `#FF7AB6`, white.

## Motion
- Everything enters with `blur` (soft focus to sharp) on the `silk` ease; numbers count with `silk` over 1.6-1.8 s.
- Switches flip on 0.4 s apart with a soft `click`; the ring fills over 1.6 s with a `whoosh-soft`.
- Transition: `blur` 0.6 s. Pacing: slow, 0.9 beats/s. No shakes, flashes or hard cuts (style rule).

## Signature moves (use 3+ per reel)
1. The aurora drifting behind everything.
2. A frosted card with a big number gliding to its value.
3. Switches turning on one by one as they are named.
4. The gradient ring filling to a goal.
5. A glass notification as the payoff.

## Captions
Chunk captions, 3 words, Inter 700 white with teal for the current word, `blur` animation, at y 1420.

## Sound
Voice: calm, warm and reassuring, unhurried (x0.95-1.0). Music: `ambient` at -21 dB. Sound: `click` for switches,
`whoosh-soft` for rings and cards, `chime` for notifications. Money: format with the viewer's locale and currency
(`count(..., {prefix: '€', locale: 'de-DE'})` → €12.480).

## Adapting it to any topic
*Sleep app:* big number = hours slept, switches = wind-down routine, ring = sleep goal. *AI assistant:* switches =
tasks it handles, note = "Done. Inbox cleared." *Fitness:* ring = weekly goal, palette `forest`. *Bank:* card =
balance, note = "Salary arrived". Use the `dawn` variant idea for light brands: `aurora(s, {base: '#EEF0FA'})` with dark text.


### Visual vocabulary (any topic)
| beat | show it as |
|---|---|
| the hook, a big claim | `glass` + `label` |
| a key number | `big(value, unit)` + `delta` |
| a comparison (A vs B) | two `ring`s filling (`fillRing`) |
| steps, a list, a process | `switches` turning on |
| proof, an example, a quote | a `note(title, body)` notification |
| the call to action | `label('Start free')` |
For India: write in the reel's language (Hindi, Hinglish, Tamil ...), use ₹ with lakh / crore, Indian names, places and everyday situations,
and research real numbers first (`blizmatt/guides/topic-to-visuals.md`).

## Scene recipes
```js
import { scene, ui } from '/blz/engine/index.js';
import * as ag from '/blz/styles/aurora-glass/kit.js';
const sky = scene('sky', { layer: 'under' }, s => ag.aurora(s, { palette: 'ocean' }));
const sleep = scene('sleep', { from: 'w:0' }, s => {
  s.add(ui.title('Sleep better,|*starting tonight.*', { size: 'l', align: 'center', w: 980 }), { x: 540, y: 440 }).words('blur', 'w:0');
  const G = ag.glass(); const B = ag.big('0', 'h'); const SW = ag.switches([['moon', 'Wind-down'], ['bell', 'Quiet alarm']]);
  G.slot.append(ag.label('Last night'), B.el, SW.el); s.add(G, { x: 540, y: 1100 }).in('"tonight"', 'blur');
  s.node(B.num).count('"slept"', 7.8, { from: 5.2, dur: 1.6, format: v => v.toFixed(1) });
  SW.rows.forEach((r, i) => s.node(r).on(`"wind"+${i * 0.4}`, 'on'));
});
export default [sky, sleep];
```

## Kit API (`/blz/styles/aurora-glass/kit.js`)
`aurora(s, {palette, speed, base})` · `glass({w})` → `{el, slot}` · `label(md)` · `big(value, unit)` → `{el, num}` ·
`delta(text, icon)` · `switches([[icon, label]])` → `{el, rows}` · `ring(p, {size, width, content})` →
`{el, ring, inner}` · `fillRing(s, R, at, {dur})` · `note(title, body, {icon, time})`.

## Do / Don't
- Do keep one glass card per scene and plenty of aurora around it.
- Do let numbers glide; never jump-cut a number.
- Don't add hard shadows, outlines or saturated flat fills; don't use more than 2 accent colours in the UI.

---

