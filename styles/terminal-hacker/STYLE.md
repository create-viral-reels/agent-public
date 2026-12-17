# /terminal-hacker · Terminal Hacker (style 35)

> Green phosphor on black. A CRT terminal types commands by itself, prints green checkmarks, fills ASCII progress
> bars, and a hex-code rain falls quietly behind. The payoff number arrives in big pixel type with an RGB-split
> glitch, and a double-bordered banner closes it.

**Best for:** dev tools and coding, automation and scripts, cybersecurity, AI agents, "life hacks" and productivity
tricks, tech tutorials, "I automated X". **Avoid for:** beauty, food, kids, luxury.
**Look at first:** `reference/sheet.jpg`, `reference/preview.mp4`.

## Look
- **Screen:** near-black `#050806` with a faint green centre glow, scanlines .16, heavy vignette .65 and grain .08
  for the CRT feel. `th.rain(s)` in a `layer: 'under'` scene adds a dim hex-code rain.
- **Terminal (`th.term(s, {x, y, title})`):** a dark glass window with a green border and glow; JetBrains Mono 38 px.
  Commands are white after a green `$`, results are green `✓`, notes are dim green, errors are red.
- **Big type (`th.big('42s')`):** VT323 260 px with phosphor glow; `th.banner(title, sub)` has a double border.
  Small labels: `th.tag('// ONE COMMAND')`.
- Palette: black `#050806`, phosphor `#39FF7A`, dim `#1F8A44`, white `#E8FFE9`, red `#FF4D4D`. Amber variant:
  set `--ph: #FFB000` (reel.json `"accent": "#FFB000"` or project.css).

## Motion
- Commands type at 22-26 characters/s with a caret and the `type` sound; outputs appear instantly with a `tick`.
- ASCII bars step from 0 to 100% (`T.prog(at, label, dur)`).
- Payoffs glitch into place (`th.glitch(s, node, at)`: 0.3-0.4 s RGB split + jitter, deterministic).
- Cuts, not fades, between scenes (transition `cut`). Pacing: quick, 1.5 beats/s.

## Signature moves (use 3+ per reel)
1. A command typing itself.
2. Green checkmark lines landing one by one.
3. The ASCII progress bar.
4. The big pixel number glitching in.
5. The double-bordered banner for the result.

## Captions
Chunk captions, 3 words, JetBrains Mono 700 caps, no animation (they just appear, like terminal output), at y 1420.

## Sound
Voice: calm, low and precise (x1.0). Commands stay in English (they are code); explain them in the viewer's
language. Music: `tension` at -22 dB. Sound: `type` while typing, `tick` per line, `glitch`, `success`, `error`.

## Adapting it to any topic
Write the task as a command the viewer could imagine running: `automate invoices --monthly`, `scan wifi --safe`,
`plan week --gym --meals`. Outputs = the results in plain words. For real tools, show the real command (and never a
harmful one). For non-coders, keep it playful: `make coffee --strong` → `✓ ready in 2 min`.


### Visual vocabulary (any topic)
| beat | show it as |
|---|---|
| the hook, a big claim | a `term` `cmd` typing + `banner` |
| a key number | `big(text)` |
| a comparison (A vs B) | `out(..., 'ok')` vs `out(..., 'err')` |
| steps, a list, a process | a `prog` bar per step |
| proof, an example, a quote | `out` log lines |
| the call to action | `tag('follow --now')` |
For India: write in the reel's language (Hindi, Hinglish, Tamil ...), use ₹ with lakh / crore, Indian names, places and everyday situations,
and research real numbers first (`blizmatt/guides/topic-to-visuals.md`).

## Scene recipes
```js
import { scene } from '/blz/engine/index.js';
import * as th from '/blz/styles/terminal-hacker/kit.js';
const bg = scene('rain', { layer: 'under' }, s => th.rain(s, { alpha: 0.2 }));
const run = scene('run', { from: 'w:0', to: '"done"' }, s => {
  const T = th.term(s, { y: 900, title: '~/finance — zsh' }); T.node.in('w:0', 'zoom-up');
  T.cmd('"run"', 'invoices send --all').prog('"sending"', 'sending  ', 1.2).out('"done"-0.3', '✓ 48 invoices sent', 'ok');
});
const done = scene('done', { from: '"done"' }, s => {
  const B = s.add(th.big('48'), { x: 540, y: 760 }); B.in('s', 'fade'); th.glitch(s, B, 's');
  s.add(th.banner('PAID FASTER', 'average 6 days sooner'), { x: 540, y: 1150 }).in('"faster"', 'zoom');
});
export default [bg, run, done];
```

## Kit API (`/blz/styles/terminal-hacker/kit.js`)
`rain(s, {color, alpha, cols, speed, seed})` · `term(s, {x, y, w, title, anchor})` →
`{el, node, cmd(at, text, {cps}), out(at, text, 'ok'|'dim'|'err'), prog(at, label, dur, {width, steps})}` (chainable) ·
`big(text, {size})` · `banner(title, sub)` · `tag(text)` · `glitch(s, node, at, {dur, amp, jitter, seed})`.

## Do / Don't
- Do keep commands short (under 32 characters) so they fit on one line.
- Do keep the rain dim (alpha .2-.35); it is texture, not content.
- Don't show real passwords, keys or private data in the terminal; don't glitch more than twice per scene.

---

