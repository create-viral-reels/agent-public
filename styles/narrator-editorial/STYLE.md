# /narrator-editorial · Narrator Editorial (style 08)

> Light paper, a headline in the top-left that turns from ghost grey to ink exactly as you speak, red serif accents,
> and YOUR cartoon narrator at the bottom pointing at the proof. Personal, credible, faceless-friendly.

**Best for:** personal-brand explainers, "how I do X", faceless creator channels, case studies and results told in
first person, coaching. **Avoid for:** abstract brand films, product launches without a "me".
**Look at first:** `reference/sheet.jpg`, `reference/preview.mp4`.

## Look
- **Ground:** paper `#F2F0EC`, paper fibre .25, grain .05. A mono header row (`ne.header('// 01 · the result first',
  'your brand')`) in a `layer: 'under'` scene: section number left, brand right.
- **Headline (the soul):** `ne.headline(s, 'I post *every day*|without burning out.')`: top-left at (64, 230), *Inter*
  600, 62-92 px, words start ghost `#C9C5BE` and turn ink `#151515` on their spoken word; `*emphasis*` in *Instrument
  Serif* italic red `#E23D28`. Captions are OFF: the headline is the caption.
- **Narrator:** `ne.narrator(s)` bottom-right (x 820), an ORIGINAL character the user can restyle in reel.json
  `"narrator": {"hairStyle": "curly", "skin": "#8D5A3B", "glasses": false, "beard": true, "top": "#1F4D3A"}`.
  Hair: crop, side, curly, long, bun, buzz, bob, scarf, beanie. Poses: idle, wave, point-left, point-right,
  point-up, thumbs-up, shrug, think, present, celebrate, hold-phone, surprised, facepalm. Mouth talks on spoken words.
- **Proof props (centre-left, above the narrator's head):** phones, dark app windows, black step badges
  (`ne.badge(1)`), podiums (`ne.podium(5, 3)`), score cards that roll + a red "PASS" stamp (`ne.score`), outlined mono
  tags with a rolling red number (`ne.tag('days in a row', 0)`), follower counters (`ui.profile`).

## Motion
- Props `pop`/`rise`; podium bars `grow-y` in sequence; numbers `count` with `out-expo`; verdicts `stamp` + `kick`.
- Narrator changes pose on the key word of each sentence (`p.pose('w:12', 'point-left')`): point at what appears.
- Transition: `halftone` 0.6 s (dots grow and swallow the old scene) between sections.
- Pacing: one prop change per sentence beat (1-1.5 s), the narrator acts every 1-2 s.

## Signature moves (use 3+ per reel)
1. Karaoke headline (ghost → ink) synced to the voice.
2. Narrator pointing at the prop the moment it appears.
3. Score rolling up + PASS stamp.
4. Podium / step badges for "N steps".
5. Halftone-dot wipe between sections.

## Captions
Off by default: the key words already sit on screen as part of the design. For a voiced reel where most spoken
words are not on screen, turn them on in reel.json: `"captions": {"mode": "chunk", "max": 3}`. They use this style's caption look (`--cap-font`, `--cap-ink`, current word `--cap-now` in style.css)
at y 1420; hide them while a title shows the same words (`s.captions(false, from, to)`).

## Sound
- Voice: personal, confident, conversational first person (the user's own cloned voice is ideal; `--provider file`).
- Music: `warm-pulse` at -21 dB. Sound: `pop` (props), `tick` (counters), `stamp` (PASS), `coin` (milestones).

## Adapting it to any topic
Tell it as **"here's my result → here's exactly how"**: the headline states each claim, props prove it, the narrator
points. *SaaS dashboard:* result = dashboard screenshot in a phone/window with a rolling metric; steps = podium.
*Cooking:* result = the dish photo; steps = badges; verdict = "PASS" taste score. *Finance:* result = net-worth counter.


### Visual vocabulary (any topic)
| beat | show it as |
|---|---|
| the hook, a big claim | the narrator `pose('point-up')` + `headline` |
| a key number | `score(label)` counting |
| a comparison (A vs B) | `podium(n, active)` |
| steps, a list, a process | a `badge(n)` + `headline` per step |
| proof, an example, a quote | `tag(key, value)` facts |
| the call to action | the narrator `wave`s next to the `header` |
For India: write in the reel's language (Hindi, Hinglish, Tamil ...), use ₹ with lakh / crore, Indian names, places and everyday situations,
and research real numbers first (`blizmatt/guides/topic-to-visuals.md`).

## Scene recipes
```js
import { scene, ui } from '/blz/engine/index.js';
import * as ne from '/blz/styles/narrator-editorial/kit.js';
export const frame = scene('frame', { layer: 'under' }, s => s.add(ne.header('// 01 · the result first', '@you'), { x: 0, y: 0, anchor: 'tl' }));
export const result = scene('result', { from: 'w:0' }, s => {
  ne.headline(s, 'I post *every day*|without burning out.');              // ghost words light up as they are spoken
  s.add(ui.phone({ w: 360 }), { x: 400, y: 1050, rotate: -6 }).in('"post"', 'pop');
  const p = ne.narrator(s); p.pose('w:0', 'wave').pose('"day"', 'point-left');
});
export const proof = scene('proof', { from: 'w:20', tr: 'halftone' }, s => {
  ne.headline(s, 'and it *fixes itself.*');
  const sc = ne.score('consistency score'); s.add(sc, { x: 540, y: 820 }).in('w:20', 'rise'); s.node(sc.num).count('w:21', 8.7, { from: 5.1, format: v => v.toFixed(1) });
  s.add(ui.stamp('Pass'), { x: 790, y: 860 }).in('w:24', 'stamp', { sfx: 'stamp' }); ne.narrator(s).pose('w:24', 'thumbs-up');
});
```

## Kit API (`/blz/styles/narrator-editorial/kit.js`)
`header(left, right)` · `headline(s, text, {x, y, w, size, from})` · `narrator(s, {pose, ...look})` → `{pose(at, name), in, out}` ·
`badge(n, {small})` · `podium(n, active)` → `{el, bars}` · `score(label, {max})` → `{el, num}` · `tag(key, value)`

## Do / Don't
- Do keep the headline top-left and the narrator bottom-right; props live in between and never cover the face.
- Do change pose on meaning, not randomly; keep red for emphasis and verdicts only.
- Don't add captions on top of the karaoke headline; don't use photos of real people as the narrator.

---

