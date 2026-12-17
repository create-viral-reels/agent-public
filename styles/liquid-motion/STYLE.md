# /liquid-motion · Liquid Motion (style 02)

> A 60 fps motion-design showreel made entirely in code. Every beat switches technique: a point of light, a light
> streak, a heavy wordmark whose weight ripples, a 3D simulation, slammed kinetic type, live data, a particle field
> that becomes rings, product UI that runs, liquid metaballs, and a clean end card. All of it lives inside one
> viewfinder HUD, in navy, signal orange and electric blue.

**Best for:** AI and tech showcases, "made with code" reels, product and SaaS launches, agency and creator showreels,
feature sizzles, event openers, brand identity reveals, "look what this tool can do" demos.
**Avoid for:** slow storytelling, emotional or sensitive topics, long explanations (one idea per beat, no paragraphs).
**Look at first:** `reference/sheet.jpg`, `reference/preview.mp4`.

## The structure (this is what "liquid motion" means)
A reel is **8-10 short chapters, one technique each**, cut hard on the beat, numbered in the HUD
("SC 03 / 10", "02 / SIMULATION"). Typical 13 s layout (scale it to the length you need):

| t (s) | chapter | ground | technique (kit call) |
|---|---|---|---|
| 0 - 1.6 | 01 / INTRO | navy | `lq.spark` + tiny mono caption, then `lq.streak` (its riser lands on the cut) |
| 1.6 - 3.0 | IDENTITY / TYPE | orange | `lq.word('NAME.')` lands (`punch`) on a big `lq.hit`, `lq.wave` ripples its weight, `lq.serif` line under it |
| 3.0 - 4.4 | 02 / SIMULATION | 3D | `await lq.sim(s)`: glossy sphere bouncing on cubes that rise under it |
| 4.4 - 5.7 | 03 / TYPE | paper, dark, blue | three words, one per 0.4 s: `smear` on paper; orange on dark over `lq.rows`; white + `lq.viewfinder` + `lq.rgb` on blue |
| 5.7 - 6.3 | 04 / HANDWRITING | orange | `lq.serif('just code.')` + `lq.underline` |
| 6.3 - 8.0 | 05 / DATA | paper | `lq.stat` + `lq.roll` (blurred count), `lq.gauge`, `lq.legend`, `lq.chart` + `lq.growChart`, `lq.pill` |
| 8.0 - 8.8 | 06 / PARTICLES | dark | `lq.flow({ringsAt})`: a flow field of light streaks that gathers into dotted rings |
| 8.8 - 10.2 | 07 / PRODUCT | blue | `lq.card` + `lq.run` (toggle, press, progress, done) + `lq.cursor`, then `lq.collapse` into the glowing square |
| 10.2 - 11.4 | 08 / FLUID | orange | `lq.fluid`: the square melts into metaballs in a wobbling outline, then they merge into one drop |
| 11.4 - end | END | navy | `lq.endcard({name, line, tag})` + `lq.foot`, landing on `lq.swell` + a big `lq.hit`; hold 1.4 s+ |

10 s reel: drop HANDWRITING and PARTICLES, or merge DATA and PRODUCT. 16 s+: give the 3D and data chapters 2 s each.
Never put two chapters with the same ground back to back (except the three kinetic-type cuts, which alternate).

## Look
- **Grounds** (`lq.ground(s, name)`): `navy` (radial #1E2646 → #0F1426), `orange` (#FF7A45 → #FF5B1F → #EF4D13),
  `blue` (#4060FF → #2E4BFF), `paper` (#F3F4F7 → #E7E9EE), `dark` (#161B2E → #07090F), `black`. Grain 0.035.
- **HUD** (`lq.hud`, in a `layer: 'over'` scene for the whole reel): thin corner brackets, top-left label, "SC 0N / 10"
  top-right, chapter label bottom-left, live timecode `00:00:SS:FF` bottom-right, JetBrains Mono 21 px, ink adapts to
  the ground. Entries with the same chapter label count as one chapter.
- **Type:** wordmarks in a heavy wide grotesk (`lq.word`: Archivo Expanded 900 if installed, otherwise Figtree 900
  widened). Italic serif lines in Instrument Serif (`lq.serif`, cream on dark/orange). Numbers in Inter 800
  (`lq.stat`). Mono caps labels (`lq.mono`). Outlined repeating rows behind kinetic words (`lq.rows`).
- **Colour rules:** orange = the brand accent and the "done" state; electric blue = UI and lines; black ink on paper and
  orange; one orange element per data screen (the last bar, the gauge, the sub line).
- **Wordmark font:** Archivo (wide axis, OFL) ships in `blizmatt/fonts/extra/`. If it is missing, the kit widens
  Figtree 900 instead; `node blizmatt/tools/blz.mjs fonts install Archivo` restores it (ask the user first).
- **Fit:** `lq.word(text, {size, fit})` never runs wider than `fit` (default 800 px, which keeps a centred word clear of
  the right-hand buttons even during a camera kick). Give a big `size` and let `fit` set the width.

## Motion
- 60 fps (`reel.json` `"fps": 60`, set by `blz new`; motion blur 2 on `--final`). Hard cuts, no transitions between
  chapters; a camera kick on every hit (`lq.hit`).
- Entrances: `punch` (lands from 128 % with blur), `smear` (fast slide with a motion trail; `dir: -1` slides right),
  `blur`, `pop`. Counters roll with blur (`lq.roll`). Weight ripple across letters (`lq.wave`).
- Each chapter does one thing. Hold a finished state 0.2-0.4 s before the cut. A white `lq.flash` at most every 2 s.

## Signature moves (use 5+ per reel)
1. A point of light that blooms, then a light streak whose riser lands exactly on the first cut.
2. The wordmark landing on the drop with a weight ripple (heavy → light → heavy), answered by an italic serif line.
3. Three slammed words, one per beat, on three grounds: paper (motion trail), dark with outlined rows, blue with the
   viewfinder and an RGB split.
4. A glossy sphere bouncing on a pedestal of cubes that rise under it (3D).
5. The hero number rolling up with motion blur and slowing ticks, with a gauge, a legend, bars and a line.
6. A flow field of light that gathers into dotted rings.
7. Product UI that runs itself (toggle, press, progress, done) and condenses into a glowing square.
8. Metaballs in a wobbling outline that merge into one drop.

## Captions
Off for music-only showreels: the words are the visuals. With a voiceover, reel.json `"captions": {"mode": "chunk"}`
gives 3-word chunks, `pop`, Inter 800 white with the current word in orange, at y 1420. Hide them during the wordmark
and kinetic-type chapters (`s.captions(false, from, to)`) so the same words never show twice.

## Sound (CC0 library from Openverse)
No voice by default: the reel runs on music and hits. Music `bright-tech` at 120 bpm leads the mix (0 dB with no voice,
-16 dB and ducked under a voice; or the user's track). Put the first cut on the beat grid and set reel.json
`"music": {"intro": <first cut, e.g. 1.5>}` so the drums drop on the first big hit; cut every chapter on a 0.5 s step.
The kit already places these CC0 sounds (public domain, free for commercial use, credits kept in
`blizmatt/audio/sfx/cc0/credits.json`):

| sound | used by | when |
|---|---|---|
| `cc0/hit` (punchy bass hit) | `lq.hit` | every chapter change |
| `cc0/sub` (sub drop) | `lq.hit(.., {big: true})` | the first hit and the end card |
| `cc0/riser` | `lq.streak` | ends exactly on the cut after the streak |
| `cc0/swell` (reverse crash) | `lq.swell(s, at)` | ends exactly on the end card |
| `cc0/whoosh` | `smear` entrance | kinetic words |
| `cc0/glitch` | `lq.rgb` | RGB split |
| `cc0/tick` | `lq.roll` | ticks that slow down as the number settles |
| `cc0/click`, `cc0/success` | `lq.run` | toggle, press, done |
| `cc0/swipe` | `lq.collapse`, rings | quick transitions |
| `cc0/blob` | `lq.fluid` | metaballs appear, merge |
| `cc0/impact`, `cc0/boom`, `cc0/kick` | your choice | bigger or extra accents |

More sounds: `node blizmatt/tools/blz.mjs sounds search "laser"` then `sounds add <id> --name laser` (CC0 only; it is
trimmed, normalised and credited automatically). Use it in a scene: `s.sfx(at, 'cc0/laser')`. A cue with
`{end: true}` ends at `at` (for risers and swells). If a CC0 file is missing the mix falls back to a built-in sound.

Optional voiceover: a confident, crisp narrator; then cue chapters to words and turn captions on (`chunk`, y 1420).

## Adapting it to any topic
Map the topic onto the chapters: the **name** is the wordmark; a **3D metaphor** for the simulation (energy, growth,
balance); a **3-word slogan** for the kinetic type ("NO / AFTER / EFFECTS.", "ZERO / GUESS / WORK."); the
**one-line promise** in serif; the **hero number** in data; **chaos → order** in particles; the **product doing its job**
in the card; **many → one** in the metaballs; **name + line + tag** on the end card.
- *AI tool:* "CLAUDE." / "made this reel" · "NO / AFTER / EFFECTS." · 960 frames rendered · render card → Done ✓.
- *SaaS launch:* "PULSE." / "feel every beat" · 1.2M beats synced · "Start a session" card → Live ✓.
- *Agency showreel:* studio name · "IDEA / CRAFT / IMPACT." · 48 launches shipped · project card → Published ✓.
- *Event opener:* event name · "LEARN / BUILD / SHIP." · 3,000 attendees · ticket card → You're in ✓.


### Visual vocabulary (any topic)
| beat | show it as |
|---|---|
| the hook, a big claim | one `word` with a `wave` and a `hit` |
| a key number | the figure as a `word`, an `rgb` split and a `flash` |
| a comparison (A vs B) | two `word`s cut apart by a `streak` |
| steps, a list, a process | `hud` chapters (01 / 02 / 03), a new `ground` per step |
| proof, an example, a quote | a `serif` quote with an `underline` |
| the call to action | a `mono` line with a `spark` |
For India: write in the reel's language (Hindi, Hinglish, Tamil ...), use ₹ with lakh / crore, Indian names, places and everyday situations,
and research real numbers first (`blizmatt/guides/topic-to-visuals.md`).

## Scene recipes
```js
import { scene } from '/blz/engine/index.js';
import * as lq from '/blz/styles/liquid-motion/kit.js';

const hud = scene('hud', { from: 0, to: 13, layer: 'over' }, (s) => lq.hud(s, [
  [0, 'navy', 'PULSE / LAUNCH 01', '01 / INTRO'], [1.6, 'orange', 'LAUNCH — 2026', 'IDENTITY / TYPE'], /* ... */ ]));

const intro = scene('intro', { from: 0, to: 1.6 }, (s) => {
  lq.ground(s, 'navy'); lq.spark(s, 540, 930, 0.1);
  s.add(lq.mono('PULSE // LAUNCH FILM', { color: 'rgba(255,233,220,.6)', size: 20 }), { x: 540, y: 1000 }).in(0.35, 'blur');
  lq.streak(s, 1.15);                       // riser ends with the streak, right on the cut
});
const type = scene('type', { from: 1.6, to: 3.0 }, (s) => {
  lq.ground(s, 'orange'); lq.hit(s, 1.6, { big: true, zoom: 1.04 });
  const w = s.add(lq.word('PULSE.', { size: 230 }), { x: 540, y: 930 }).in(1.6, 'punch');
  lq.wave(s, w, 1.85, { dur: 1.1 });
  s.add(lq.serif('feel every beat', { size: 100 }), { x: 540, y: 1085 }).in(1.9, 'blur');
});
const sim = scene('sim', { from: 3.0, to: 4.4 }, async (s) => { await lq.sim(s, { at: 3.0 }); lq.hit(s, 3.0); });  // async!
const data = scene('data', { from: 6.3, to: 8.0 }, (s) => {
  lq.ground(s, 'paper'); lq.hit(s, 6.3, { gain: 0.6 });
  const st = lq.stat('FRAMES RENDERED', '0', 'frames, all code'); s.add(st.el, { x: 150, y: 520, anchor: 'cl' }).in(6.3, 'blur');
  lq.roll(s, st.num, 6.4, 960, { dur: 1.2 });
  const G = lq.gauge('fps'); s.add(G.el, { x: 290, y: 920 }).in(6.6, 'pop'); lq.fillGauge(s, G, 6.65, 60, 60);
  const C = lq.chart([30, 46, 38, 58, 50, 66, 60, 74, 70, 86, 82, 100], { w: 760, h: 380 }); s.add(C.el, { x: 530, y: 1370 }); lq.growChart(s, C, 6.85);
});
const end = scene('end', { from: 11.4, to: 13 }, (s) => {
  lq.ground(s, 'navy'); lq.swell(s, 11.4); lq.hit(s, 11.4, { big: true });
  s.add(lq.endcard({ name: 'Pulse', line: 'feel every *beat*.', tag: 'LAUNCHING · SPRING 2026' }), { x: 540, y: 950 }).in(11.4, 'punch');
});
export default [hud, intro, type, sim, data, end];
```
The full 10-chapter reel is in `demo/scenes/index.js`: copy it and change the words.

## Kit API (`/blz/styles/liquid-motion/kit.js`)
HUD and grounds: `hud(s, [[at, ground, top, chapter], ...], {total})` · `ground(s, name)`.
Light: `spark(s, x, y, at, {scale, sfx})` · `streak(s, at, {y, dur, sfx, gain})` · `flash(s, at)` ·
`hit(s, at, {big, gain, zoom, kick, sound})` · `swell(s, at)`.
Type: `word(text, {size, fit, color, rgb})` · `wave(s, word, at, {dur, min, max})` · `rgb(s, word, at, {dur, amp})` ·
`serif(text, {size, color})` · `mono(text, {color, size})` · `scramble(s, el, at)` · `underline(s, x, y, w, at)` ·
`rows(s, text, {at, color, speed})` · `viewfinder({w, h, rec, spec})` · entrances `punch`, `smear`.
Data: `stat(label, value, sub)` → `{el, num}` · `roll(s, num, at, to, {dur, format, ticks})` · `gauge(unit)` +
`fillGauge(s, G, at, value, max)` · `legend([[colour, text]])` · `chart(values, {w, h})` + `growChart(s, C, at)` ·
`pill(text, {light, dot})`.
Particles: `flow(s, {at, ringsAt, ringDur, count, rings, x, y})`.
Product: `card({file, title, toggle, rows, button, progress, done})` · `run(s, C, {toggle, press, done, frames})` ·
`cursor(s, [[at, x, y, click], ...])` · `square()` · `collapse(s, cardNode, at, {x, y, hide})`.
Fluid and end: `fluid(s, {at, x, y, r, count, mergeAt})` · `endcard({name, line, tag})` · `foot(text)`.
3D: `await sim(s, {at, bg, bloom, cam, target, fov})` (three.js; only in an `async` scene).
Colours: `NAVY, ORANGE, BLUE, PAPER, INK, CREAM`. Transition `slit` exists for a softer cut (pairs with `streak`).

## Do / Don't
- Do keep every chapter to one technique and cut on the beat; a hit on every chapter change.
- Do keep words big and few: 1 word in kinetic type, max 5 words in a serif line, one hero number.
- Do keep content inside the safe area (y 210-1540); the HUD is decoration and may sit in the margins.
- Don't stack two effects (no RGB split on the wordmark, no particles over data). Don't use soft fades between chapters.
- Don't flash more than once every 2 s; keep the strobe-free rule for photosensitive viewers.

---

