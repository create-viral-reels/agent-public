# /tech-grid · Tech Grid (style 26)

> Deep-blue cyberspace. A neon grid floor scrolls toward you under a glowing horizon and a field of stars. Glassy neon
> cards list the old way, red CANCELLED stamps slam onto them, and then everything plugs into one glowing core:
> an orbit diagram with light beams and data packets flowing in.

**Best for:** SaaS and AI tools, automation, "replace your stack", integrations, dev tools, system and architecture
explainers, cybersecurity. **Avoid for:** food, kids, warm human stories.
**Look at first:** `reference/sheet.jpg`, `reference/preview.mp4`.

## Look
- **World (`tg.floor(s)` in a `layer: 'under'` scene):** a deep blue gradient sky with stars, a cyan glow on the
  horizon at y 1010, and a CSS 3D grid floor that keeps scrolling toward the viewer. Vignette .35, grain .04.
- **Type:** Inter 800 white headlines; `*words*` turn into Space Grotesk cyan with a glow. Labels in JetBrains Mono
  inside brackets: `tg.label('Stack audit · 2026')` → `[ STACK AUDIT · 2026 ]`.
- **Cards (`tg.card(icon, title, value)`):** dark glass with a cyan neon border and glow; `tg.cancel(s, card, at)` slams a
  neon-red CANCELLED stamp on it, turns the border red and strikes the price.
- **Orbit (`tg.orbit(s, {core, nodes})`):** a glowing core; satellites pop in around it and circle slowly; beams draw
  from the core to each one and packets of light flow inward. `tg.pill('6 services connected')` with a live green dot.
- Palette: deep `#030722`, blue `#0B2A8A`, cyan `#5CE1FF`, electric `#1E6BFF`, red `#FF3D6E`, green `#3DF5A7`.

## Motion
- Headlines enter with `blur` (out of focus to sharp). Cards `slide-left` in, 0.14 s apart.
- Stamps land 0.3 s apart with a `stamp` + short `glitch`. The orbit builds in under a second; the ring keeps turning.
- Camera: settle from zoom 1.08 on a new scene (`camera.from`). Transition: `zoom-in` 0.5 s. Pacing: 1.4 beats/s.

## Signature moves (use 3+ per reel)
1. The endless scrolling neon floor.
2. A column of neon cards for "the old way".
3. CANCELLED stamps slamming onto them one by one.
4. The orbit diagram with beams and flowing packets.
5. A live status pill as the payoff.

## Captions
Chunk captions, 3 words, Inter 800, white with cyan for the current word, at y 1420 over the floor.

## Sound
Voice: calm, precise tech explainer (x1.05). Keep product names unchanged in every language. Music: `synthwave` at
-21 dB. Sound: `stamp` + `glitch` on cancels, `click` per satellite, `whoosh` on cards, `success` on the payoff.

## Adapting it to any topic
Old way → new system. *Security:* cards = risks, stamps = "BLOCKED", core = the shield (`['shield', 'SAFE']`).
*Data:* core = database, satellites = sources. *Team:* core = the person, satellites = the tools they run.
*Personal finance:* cards = subscriptions with prices, stamps = CANCELLED, pill = "$214 saved a month".


### Visual vocabulary (any topic)
| beat | show it as |
|---|---|
| the hook, a big claim | an `orbit` with a core |
| a key number | `card(icon, title, value)` |
| a comparison (A vs B) | `cancel(s, card)` the old way, then the new card |
| steps, a list, a process | the orbit's `nodes` lighting up |
| proof, an example, a quote | `pill`s |
| the call to action | `pill('Try it')` |
For India: write in the reel's language (Hindi, Hinglish, Tamil ...), use ₹ with lakh / crore, Indian names, places and everyday situations,
and research real numbers first (`blizmatt/guides/topic-to-visuals.md`).

## Scene recipes
```js
import { scene, ui } from '/blz/engine/index.js';
import * as tg from '/blz/styles/tech-grid/kit.js';
const world = scene('world', { layer: 'under' }, s => tg.floor(s));
const old = scene('old', { from: 'w:0', to: '"one"' }, s => {
  s.add(ui.title('Your stack is *costing you.*', { size: 'l', align: 'center', w: 980 }), { x: 540, y: 480 }).words('blur', 'w:0');
  const cards = [['mail', 'Email tool', '$39'], ['database', 'CRM', '$99']].map(([i, t, v], k) => { const el = tg.card(i, t, v); s.add(el, { x: 540, y: 800 + k * 150 }).in(`w:${3 + k}`, 'slide-left'); return el; });
  cards.forEach((el, k) => tg.cancel(s, el, `"cancel"+${k * 0.3}`));
});
const one = scene('one', { from: '"one"' }, s => {
  tg.orbit(s, { core: ['cpu', 'HUB'], nodes: [['mail', 'Email'], ['database', 'CRM'], ['calendar', 'Booking']], at: 's+0.3' });
  s.add(tg.pill('3 tools → 1 hub'), { x: 540, y: 1480 }).in('"saved"', 'rise');
});
export default [world, old, one];
```

## Kit API (`/blz/styles/tech-grid/kit.js`)
`floor(s, {speed, stars})` · `label(text)` · `card(icon, title, value)` · `cancel(s, card, at, text)` ·
`pill(md)` · `orbit(s, {x, y, r, core: [icon, label], nodes: [[icon, label]], at, speed, stagger})` → `{core, nodes}`.

## Do / Don't
- Do keep 3-6 satellites; label them with one short word each.
- Do keep cards to 4 per screen and the price on the right.
- Don't stack glows on everything (only titles' accents, cards, core); don't put text on the floor below y 1600.

---

