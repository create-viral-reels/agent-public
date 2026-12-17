# /myth-buster · Myth Buster (style 52)

> Bust one myth per reel. A near-black page between yellow-and-black caution tape, a red MYTH BUSTER tag top left and
> the channel name top right. The myth arrives on a cream case-file card, gets a red MYTH stamp, and a giant yellow
> "NAHI." answers it. Then one clean neon widget per caption line (red line drawings, stat cards that count, progress
> bars, pills), while captions light up word by word with yellow keyword boxes. Ends on the channel card + Follow.

**Best for:** myth vs fact, sex education and body myths, health myths, money and science myths, "kya ye sach hai?".
**Look at first:** `reference/sheet.jpg`; the first reel is `videos/loose-myth/scenes/index.js` (copy its structure).

## Script
- Line 1 = the myth as a question. Line 2 = `*Nahi.*` (or `*Sach.*` / `*Aadha sach.*`).
- Then 8-12 short lines, one fact each. Mark 1-3 keywords per line with `*asterisks*`: they become yellow caption boxes.
- One honest nuance line ("Haan, do cheezein ... kar sakti hain") makes it trustworthy. Never invent numbers; illustrative
  counters (500+ / 10+) must read as examples.
- Last line: "Follow karo *<channel>*."

## Structure (scenes/index.js)
- `scene('page', { layer: 'under' }, s => mb.page(s))` and `scene('hud', { layer: 'over' }, s => mb.header(s, NAME))`.
- One scene per caption line, `from: 'w:N'` to the next line, hard cuts. Widgets live in the band y 380-1200 centred at
  x 540; captions are the engine's (style.json, y 1360, 8 words max). Never put widget text below y 1250.
- A scene that continues the previous picture re-adds it static (no `.in`) and adds the new part.

## Kit (`/blz/styles/myth-buster/kit.js`)
`caseFile(text, {n})` · `stamp('MYTH')` (preset `stamp`, sfx `stamp`) · `big('NAHI.', {color})` · `label('MUSCLE *+ ELASTIC*')`
· `note(md, {icon: 'ok'|'x', cls: 'y'|'dim'})` · `muscle()` · `band()` (stretch with `.to({sx})`) · `capsule()` (`sx`/`sy`) ·
`ticks()` · `pill(text, 'red'|'green'|'yellow')` · `clock()` (rotate its `i`) · `stat(label, value)` (count its
`.mb-stat-v`) · `meter(label, pct)` · `ask('Permanently loose?')` · `pelvic()` (`.mb-pv-glow` path) · `chip(text)` ·
`box('TIGHT')` · `neq()` · `strike(text)` / `bubble(text)` (draw the red line: its first `i`, `sx` 0→1, then `.on('on')`) ·
`mini(label)` · `science()` · `endCard({name, tagline, button})`.

## Colour meaning
red = the myth, risk or shame · yellow = the key fact · green = normal / safe / 0%.

## Sound
Music `lofi` at -24 dB. `stamp` on stamps, `impact` on NAHI., `pop` on widgets, `tick` on chips, `ding` on the good news.

---

