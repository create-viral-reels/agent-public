# /kinetic-minimal · Kinetic Minimal (style 10)

> Pure white, thin black type, ONE electric accent (green by default), and big fast camera moves with real motion
> blur. Minimal visuals, maximum impact: the agency / brand-statement look.

**Best for:** brand and agency statements, B2B insights, positioning, motivational lines, "why X matters".
**Avoid for:** tutorials with UI detail, playful or cosy topics, anything needing many colours.
**Look at first:** `reference/sheet.jpg`, `reference/preview.mp4` (renders with motion blur ×3 on `--final`).

## Look
- **Ground:** `#FFFFFF`. Soft blurred accent arcs in two corners (`km.arcs(s)`) that slowly rotate.
- **Type:** *Figtree* 400-600, black `#0A0A0A`, tight; one *Instrument Serif* italic phrase per scene for the "turn"
  ("aren't louder."). Small grey body lines (30 px) under big words.
- **Accent (one only):** green `#22C722` (or `"accent": "blue" | "red" | "orange"` or any hex in reel.json).
  It fills hexagons, pills, the dial arc and the glow ring. Everything else is black on white.
- **Props:** giant stopwatch dial seen in extreme close-up (`km.dial()`, rotate `d.needle`), people icon groups
  (`km.people(5)`), accent hexagons with a drawn callout line + label (`km.hex(icon, 'Losing *trust*')`),
  outlined/filled pills (`km.pill(text, on)`), countdown ring (`km.ring(4)`), glow ellipse (`km.glow(w, h)`), logo end
  card (`km.logo(name)`), viewfinder brackets via `sketch`/CSS if needed.

## Motion
- Fast and decisive: `whip-left/right/up` entrances (0.4 s, `snap`), transitions `whip-left` 0.45 s or `zoom-in`.
- Camera does the storytelling: push-ins (`camera.to(at, {zoom: 1.12, rotate: -2})`), reveal from a zoom
  (`camera.from(at, {zoom: 1.4}, {ease: 'out-expo'})`).
- Lines that are too long to fit scroll horizontally across the frame (`node.to(at, {x: -1330}, {dur: 1.6})`) and end
  with the accent glow ring around the key phrase.
- Render the final with motion blur: `blz render <p> --final` uses `"render": {"blur": 3}` from style.json.
- Pacing: 1.5-2 beats/s; every word change moves something.

## Signature moves (use 3+ per reel)
1. One word whips in on a white page, then the camera dives into a giant dial.
2. Accent hexagons pop with callout lines drawing to their labels.
3. Pills fill accent-green one by one (the "list" of qualities).
4. The long horizontal sentence that scrolls and lands in a glowing ring.
5. Clean logo end card.

## Captions
Off by default (the words ARE the visuals). If needed: 2-word chunks, Figtree 500, black, no box, y = 1500.

## Sound
- Voice: calm authority, crisp, leave pauses (x0.98-1.05). Neutral English; works dubbed in any language.
- Music: `tension` (ticking hats + drone) at -18 dB. Sound: `whoosh` on whips, `swoosh` on the glow, `tick`/`click` on
  pills and hexes, `impact` once for the thesis line.

## Adapting it to any topic
Reduce the topic to **one thesis sentence + 3 consequences + 4 qualities**. *SaaS:* "Dashboards aren't the product.
Decisions are." hexes = Losing time / focus / revenue; pills = Clear, Fast, Shared, Actionable. *Fitness:* "Motivation
fades. *Systems* don't." *Finance:* "Saving isn't a number. It's a *habit*."


### Visual vocabulary (any topic)
| beat | show it as |
|---|---|
| the hook, a big claim | one bold word with a `glow` |
| a key number | the `dial` needle to the value, or `ring(n)` |
| a comparison (A vs B) | two `pill`s, one on and one off |
| steps, a list, a process | a `hex(icon, label)` per step |
| proof, an example, a quote | `people(n)` |
| the call to action | `logo(name)` + a `pill` |
For India: write in the reel's language (Hindi, Hinglish, Tamil ...), use ₹ with lakh / crore, Indian names, places and everyday situations,
and research real numbers first (`blizmatt/guides/topic-to-visuals.md`).

## Scene recipes
```js
import { scene, ui } from '/blz/engine/index.js';
import * as km from '/blz/styles/kinetic-minimal/kit.js';
scene('word', { from: 'w:0' }, s => {
  km.arcs(s); s.add(ui.title('Attention', { size: 'l' }), { x: 540, y: 800 }).in('w:0', 'whip-left', { sfx: 'whoosh' });
  const d = km.dial(); s.add(d, { x: 140, y: 1780 }).in('w:1', 'zoom'); s.node(d.needle).fromTo('w:1', { rotate: 8 }, { rotate: 62 }, { dur: 1.7 });
  s.camera.to('w:1', { zoom: 1.12, rotate: -2 }, { dur: 1.8 });
});
scene('losing', { from: 'w:9', tr: 'whip-left' }, s => {
  [['users', 'Losing *trust*', 330, 900], ['rocket', 'Losing *momentum*', 750, 900]].forEach(([ic, l, x, y], i) => {
    const hx = s.add(km.hex(ic, l), { x, y }).in(`w:${10 + i * 2}`, 'pop'); hx.findAll('.b-draw').forEach(n => n.draw(`w:${10 + i * 2}`));
  });
});
```

## Kit API (`/blz/styles/kinetic-minimal/kit.js`)
`dial({r})` → `{el, needle}` · `hex(icon, label, {size})` · `pill(text, on)` · `arcs(s)` · `ring(n)` · `people(n)` ·
`glow(w, h)` · `logo(name)` · reel.json `"accent"` switches the accent colour.

## Do / Don't
- Do keep it white + black + ONE accent; use space generously; let the camera move, not the props.
- Do render the final with motion blur.
- Don't add gradients, shadows, textures, emojis or a second accent colour.

---

