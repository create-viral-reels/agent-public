# /lantern-glow · Lantern Glow (style 04)

> Dusk indigo melting into lantern amber. Tactile, cosy objects (paper tags on strings, leather, wooden drawers, a
> honey jar, an open book) under warm light with gold accents and drifting dust. Calm, intimate, premium.

**Best for:** storytelling, faith and heritage, family, food and recipes, cosy brands, gifts and "it's free" offers,
calm explainers, nostalgia. **Avoid for:** fast tech news, hype, finance charts (use /data-story).
**Look at first:** `reference/sheet.jpg`, `reference/preview.mp4`.

## Look
- **Ground:** vertical gradient `#17142A → #241C33 → #3A2731 → #4A3020` with a lantern glow pooled at the bottom
  centre; slow floating dust (`particles.dust`), deep vignette, light grain. Never flat.
- **Type:** *Nunito* 900 (rounded, friendly), cream `#FFF6E6`; gold `#E9B85C` key words with a hand-drawn gold underline
  (`*word*`). Headlines live in the **top 15-20 %** of the frame, centred, 46-82 px, and build up phrase by phrase.
  Big objects words ("Saved.", "FREE") use `lg.label` (chunky gold plate, 150 px).
- **Objects (the soul of the style):** cream paper tags on strings (`lg.tag`), the golden label, open book with
  handwritten lines (`lg.book`), wooden drawers (`lg.drawers`), honey jar that fills (`lg.jar`), muted icon tiles with gold
  line icons (`lg.tile`), plum prompt bar (`ui.prompt({tone:'dark'})`), phones with a bronze bezel.
- **Palette:** dusk `#1B1730`, plum `#3B2A45`, amber `#4A3020`, leather `#6B4630`, gold `#E9B85C`, cream `#F1E6CC`,
  sage `#3D4A3A`. Soft long shadows; inset highlights make things feel physical.

## Motion
- Calm and springy: entrances `zoom-up`, `swing` (tags from their string), `rise`; exits `blur`.
- Text: `.words('blur', at, {each: 0.09})`.
- Magic moments: `lg.magic(s, x, y, at)` = gold sparkle dust rising + `sparkle` sound.
- Old way crossed out: `lg.crossOut(s, x, y, w, h, at)` draws a gold X over it.
- Drawers slide out on their word and back; the jar fills over 1-1.5 s; tags keep swaying (`idle('sway')`).
- Transitions: `blur` 0.5 s (default). Camera: slow push only.
- Pacing: unhurried, a change every 1.0-1.4 s. One focal object at a time, centred.

## Signature moves (use 3+ per reel)
1. Tags drop in on strings and keep swaying (prices, categories, choices).
2. Sparkle dust when something appears from a sentence (prompt -> book/phone).
3. A drawer cabinet that opens one drawer per idea.
4. A jar that fills with gold (taste, love, progress).
5. The golden label slammed in for the payoff ("FREE", "Saved.", "Done.").

## Captions
Chunks up to 5 words at the TOP (y = 330), blur-in, cream Nunito 54 px, gold for emphasis. When a scene title already
shows the line, hide captions for that range (`s.captions(false, from, to)`); the style reads like storybook lines.

## Sound
- Voice: warm, calm storyteller, unhurried (x1.0-1.05). Faith/heritage audiences: a respectful native voice; avoid hype.
- Music: `ambient` (or `luxe`) at -17 dB. Sound: `sparkle` (magic), `chime` (reveal), soft `thump` (label lands),
  `pageflip` (book), `pop` (tags). Gain 0.45: quiet and intimate.

## Adapting it to any topic
Find the **physical, cherished objects** of the topic: what you would keep in a drawer, a jar, a book, a tag.
- *SaaS dashboard:* tags = plans/prices, drawers = Projects/Reports/Team, jar = "Uptime" filling, label "LIVE".
- *Personal finance:* jar = savings filling, tags = expenses swinging away (cross out), label "Debt-free".
- *Faith series:* book = verse/hadith pages, tiles = moon/lantern/arch icons, label "Day 1".


### Visual vocabulary (any topic)
| beat | show it as |
|---|---|
| the hook, a big claim | the `book` opening on the question |
| a key number | a `jar` filling to the value (`--p`) |
| a comparison (A vs B) | the left page vs the right page of the `book` |
| steps, a list, a process | `drawers(labels)` opening one by one |
| proof, an example, a quote | `tile(icon, i)` pieces collected with a `magic` sparkle |
| the call to action | a `tag(..., {string: true})` swinging in |
For India: write in the reel's language (Hindi, Hinglish, Tamil ...), use ₹ with lakh / crore, Indian names, places and everyday situations,
and research real numbers first (`blizmatt/guides/topic-to-visuals.md`).

## Scene recipes
```js
import { scene, ui } from '/blz/engine/index.js';
import * as lg from '/blz/styles/lantern-glow/kit.js';
import { particles } from '/blz/engine/particles.js';
scene('hook', { from: 'w:0' }, s => {
  particles.dust(s);
  s.add(ui.title('Many people *sell* this.', { size: 's', align: 'center', w: 960 }), { x: 540, y: 330 }).words('blur', 'w:0');
  [['$19', 300, 1000], ['$49', 780, 900]].forEach(([p, x, y], i) => s.add(lg.tag(p), { x, y, rotate: i ? 5 : -6 }).in(`w:${2 + i}`, 'swing').idle('sway', { angle: 2.5 }));
});
scene('reveal', { from: 'w:8' }, s => {
  particles.dust(s);
  const p = ui.prompt({ w: 860, tone: 'dark' }); s.add(p, { x: 540, y: 640 }).in('w:8', 'zoom-up'); s.node(p.text).type('w:9', 'Make a reel about my grandmother');
  s.add(lg.book('Story', 'Notes', { leftScript: 'She *always* said...' }), { x: 540, y: 1220 }).in('w:14', 'zoom-up');
  lg.magic(s, 540, 1150, 'w:14');
});
scene('payoff', { from: 'w:20', tr: 'blur' }, s => { s.add(lg.label('FREE'), { x: 540, y: 900 }).in('w:20', 'stamp', { sfx: 'thump' }); lg.magic(s, 540, 900, 'w:20'); });
```

## Kit API (`/blz/styles/lantern-glow/kit.js`)
`tag(text, {small, string})` · `label(text)` · `book(left, right, {leftScript, rightScript})` ·
`drawers(labels, {title})` → `{el, drawers}` · `jar(text)` → `{el, honey}` (animate `--p` 0-100) · `tile(icon, i)` ·
`crossOut(s, x, y, w, h, at)` · `magic(s, x, y, at, {w, h, count})` · `TILE_COLORS`

## Do / Don't
- Do keep everything warm (no pure white, no blue except tiles); use gold sparingly as the accent.
- Do let objects breathe: one hero object, slow sway, soft light.
- Don't use hard cuts, shakes, neon, or sharp corners; don't crowd more than 4 objects on screen.

---

