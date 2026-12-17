# /paper-steps · Paper Steps (style 06)

> Warm cream paper, a quiet "STEP 2 / 5" header, a heavy black headline with ONE terracotta word, and a dark app
> window in the middle telling tiny UI stories (download, progress, installed). The clearest tutorial look there is.

**Best for:** tutorials, setup guides, "how to do X in N steps", tool walkthroughs, course snippets, onboarding.
**Avoid for:** emotional stories, luxury, entertainment hooks that need spectacle.
**Look at first:** `reference/sheet.jpg`, `reference/preview.mp4`.

## Look
- **Ground:** cream `#EAE0D0` with a soft central light, paper fibre texture (.35), light grain and a warm vignette.
  A faint line-art skyline (`ps.skyline()`) and a tiny mono brand line sit at the bottom in a **layer scene** so they
  never move while steps change.
- **Header:** `ps.step(n, total)` (terracotta mono, wide tracking) at y≈190; headline at y≈300 in *Inter* 800, tight
  (-0.045em), black `#161412`, one key word in terracotta `#D8573C` (`*word*` or `{word}`).
- **Centre stage:** a dark window `#1F1E1D` (traffic lights + dim title) with a mini story inside: app card with a
  terracotta Download button and progress bar (`ps.appCard`), file rows (`ps.rows`), terminal lines with green checks,
  chips (`ui.chip`), prompt bubble, checklist. Green `#3CC47C` = success, always outlined pills (`.ps-ok`).
- **Captions:** a white rounded box (pill) with black text, current word terracotta.
- **"Good to know":** two white cards, "It can ✓" / "It can't ✗" (`ps.canCant`).

## Motion
- Header/headline: `rise` per word (each 0.06 s). Window: `rise` 120 px. Items inside: `fade`/`pop`, one per beat.
- Cursor glides to the button (`node.to` x/y 0.4 s), button presses (`.on(at, 'press')`), progress fills over ~1 s,
  "Installed" pops with `success`.
- Typing: `node.type(at, text, {cps: 30})` in terminals and prompts, then output lines fade in 0.25 s apart.
- Transitions: `dip` 0.4 s between steps (the frame layer stays). No camera moves; maybe a 1.03 push on the last step.
- Pacing: steady and clear, one UI change per 0.6-1 s; each step 3-6 s.

## Signature moves (use 3+ per reel)
1. "STEP n / N" header + headline swap with the frame standing still.
2. Click > progress > Installed pill in a dark window.
3. A command types in a terminal and green checks roll out.
4. Chips pop under the window (free / open source / no code).
5. "Good to know" can / can't cards at the end.

## Captions
Chunks of up to 3 words, `pop` entrance, at y 1420, in this style's caption look (`--cap-font`, `--cap-ink`, current word `--cap-now` in style.css).
Hide them while a title shows the same words (`s.captions(false, from, to)`); music-only reels: `"captions": {"mode": "off"}`.

## Sound
- Voice: a friendly teacher, clear and mid-pace (x1.0-1.08). Plain global English (no idioms); spell out commands.
- Music: `lofi` at -20 dB. Sound: `click` (button), `type` (optional, per burst of typing), `success` (installed),
  `pop` (chips), `tick` (checks). Keep it subtle.

## Adapting it to any topic
Every topic becomes **N concrete steps with something to click, type or tick** in the window.
- *SaaS dashboard:* 1 Sign up (app card), 2 Connect data (terminal or rows), 3 Read the report (checklist + chips).
- *Recipe:* 1 Prep (checklist of ingredients), 2 Cook (timer progress bar), 3 Plate (can / can't tips).
- *Freelance invoice:* 1 Template (rows), 2 Fill (prompt types), 3 Send (button + "Sent" pill).


### Visual vocabulary (any topic)
| beat | show it as |
|---|---|
| the hook, a big claim | `brand` over the `skyline` |
| a key number | `step(n, total)` or an `appCard` sub-line with the figure |
| a comparison (A vs B) | `canCant(can, cant)` |
| steps, a list, a process | `step(n, total)` + `rows(items)` |
| proof, an example, a quote | an `appCard(name, sub, {done: true})` |
| the call to action | an `appCard` with its button pressed |
For India: write in the reel's language (Hindi, Hinglish, Tamil ...), use ₹ with lakh / crore, Indian names, places and everyday situations,
and research real numbers first (`blizmatt/guides/topic-to-visuals.md`).

## Scene recipes
```js
import { scene, ui } from '/blz/engine/index.js';
import * as ps from '/blz/styles/paper-steps/kit.js';
export const frame = scene('frame', { layer: 'under' }, s => { s.add(ps.skyline(), { x: 540, y: 1920, anchor: 'bc' }); s.add(ps.brand('@yourbrand'), { x: 540, y: 1840 }); });
const head = (s, n, N, title, at) => { s.add(ps.step(n, N), { x: 540, y: 232 }).in(at, 'fade'); s.add(ui.title(title, { size: 'm', align: 'center', w: 1000 }), { x: 540, y: 320 }).words('rise', at); };
export const install = scene('install', { from: 'w:6' }, s => {
  head(s, 1, 3, 'Install the *app*', 'w:6');
  const w = s.add(ui.window({ tone: 'dark', title: 'Setup', w: 900, pad: 40 }), { x: 540, y: 860 }).in('w:7', 'rise');
  const a = ps.appCard('FlowBot', 'desktop app', { icon: 'bolt' }); w.add(a);
  s.node(a.btn).on('w:9', 'press'); s.node(a.bar).hide().set('w:9', { opacity: 1 }).fromTo('w:9', { '--p': 0 }, { '--p': 100 }, { dur: 1 });
  s.node(a.ok).hide().in('w:12', 'pop', { sfx: 'success' });
});
```

## Kit API (`/blz/styles/paper-steps/kit.js`)
`step(n, total)` · `brand(text)` · `skyline({seed, h})` · `rows(items)` · `appCard(name, sub, {icon, done})` → `{el, btn, bar, ok}` ·
`canCant(can[], cant[], {yes, no})`

## Do / Don't
- Do keep exactly one coloured word per headline and one window per step.
- Do put the frame (skyline, brand) in a `layer: 'under'` scene.
- Don't use more than terracotta + green as colours; don't animate the frame; don't crowd the window.

---

