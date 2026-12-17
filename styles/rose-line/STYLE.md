# /rose-line · Rose Line (style 50)

> A calm night-time class. Thin rose-pink line drawings glow and draw themselves on a deep maroon page (people, a heart,
> the body, a cycle ring, gauges, toggles, checklists), dust motes drift, and one elegant serif line under the drawing
> says the point, its softer half in pink italic. No captions, no flashes: things draw on and fade.

**Best for:** sensitive health and body education, periods and women's health, sex education, relationships and
consent, mental health, myth vs fact, calm "class" series. **Avoid for:** hype, sales countdowns, comedy.
**Look at first:** `reference/sheet.jpg`. Example reel: `videos/period-sex-myths/scenes/index.js`.

## Look
- **Page:** maroon radial glow on near-black, grain .035, vignette, slow pink dust (`rl.page(s, {series})` in a
  `layer: 'under'` scene; `series` = an optional channel or series name at the top, y 250).
- **The line (`rl.line('Main words|*soft pink italic*')`):** Instrument Serif 66 px, centred at **y 1440**. One per
  beat; fade in on the beat, fade out before the next. This replaces captions (style captions are off).
- **Line art:** everything is a glowing stroke that draws on with `rl.draw(s, node, at, {dur})`:
  `rl.icon(name, {size, color, soft})` (any engine icon: heart brain chat shield send check user users alert help ...),
  `rl.person({hair: 'long'|'short', w})`, `rl.uterus({w})`, `rl.drop({w})` (filled blood drop), `rl.germ()`,
  `rl.cramps()`, `rl.sendPath()`, or your own `rl.art(viewBox, '<path .../>', {w})` (strokes stay ≈3 px at any size).
- **Widgets:** `rl.ring(s, {x, y, r, n, on, at, onAt})` cycle ring (period days light up) · `rl.gauge('COMFORT')`
  (animate `'--v'` 0 red → 1 green) · `rl.meter()` (animate `'--fill'`) · `rl.dayBar(days, on, ov)` · `rl.chance()`
  (`'--fill'`) · `rl.toggle({no, yes})` (`.on(at, 'on')` = yes, `.on(at, null)` = no) · `rl.row(text, icon)` +
  `rl.tick(s, row, at)` checklist · `rl.bubble(text)` whispered myths · `rl.myth(word)` blurred words ·
  `rl.label(text)` spaced caps (30 px) · `rl.note('text *pink*')` italic note · `rl.num('01')` over the line (y 1340).
- Palette: page `#140A0E`, rose `#F0647A`, blush `#F2A6AE`, ink `#F6ECE8`, sage `#8FB98A` (only for "yes"/safe).

## Motion
Slow and kind: draw-ons 0.8-1.4 s (`in-out-sine`), fades 0.4-0.6 s, gauges and meters glide 0.9-1.4 s, scenes cross-fade
0.6 s. Idle: `breathe` on a heart or drop, `float` on germs and myth words. Pacing ≈ 0.9 beats a second.

## Signature moves (use 3+ per reel)
1. The cycle ring: grey dots fade round, the period days light up red one by one.
2. Whispered myths as bubbles (`Galat?`, `Ganda?`) that pop in and fade, then a "?" circle draws on.
3. Two people draw on with a heart between them, gauges swing to green.
4. Numbered points `01 · 02 · 03` with a widget each (day bar, germs + shield, toggle).
5. A checklist that ticks; a glowing drop; myth words blurring away; a paper-plane line to "send this".

## Visual vocabulary
| idea | show it as |
|---|---|
| the body, how it works | `uterus`, `icon('brain')` + a dotted line, `meter` |
| two people, a couple, consent | two `person`s + `icon('heart')`, `gauge`, `toggle` |
| a risk, a chance | `chance` bar, `icon('arrow-up')` + label, `germ`s, `icon('shield')` |
| time, a cycle, days | `ring`, `dayBar` |
| myths, shame, silence | `bubble`s, `myth` words that blur |
| what to do | `row` checklist with ticks |
| share / ask | `sendPath` + `icon('send')`, a "?" `bubble` |

## Sound
Voice: calm, kind, unhurried (x1.0). Music: `ambient` at -21 dB. Sounds: `whoosh-soft` on draw-ons (automatic in
`rl.draw`), `tick` for ring dots and checks, `heartbeat` under a heart, `chime` when a gauge turns green, `click` on
bubbles and toggles, `swell` on the final share.

## Content rules
Health topics: research first (official medical sources), say "for some people" where evidence is limited, never
shame, never give personal medical advice; suggest a doctor for pain or worries. Keep it educational, not explicit.

---

