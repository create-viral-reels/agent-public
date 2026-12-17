# /footage-pop · Footage Pop (style 24)

> Your real clips, punched up. Full-screen footage (talking head, vlog, screen recording, product shots) under bold
> pill captions where the spoken word lights up yellow, die-cut stickers that pop on, a counter that ticks up, a
> pointing hand that taps, jump-cut zoom punches on the beat and a thin progress bar across the top.

**Best for:** talking-head and creator videos, vlogs, UGC ads, screen recordings and tutorials, podcast clips,
product demos with real footage. **Avoid for:** reels with no footage at all (pick an animated style instead).
**Look at first:** `reference/sheet.jpg`, `reference/preview.mp4` (the demo clip is abstract footage made with ffmpeg).

## Setup: add the clips
```bash
node blizmatt/tools/blz.mjs footage add <project> path/to/clip.mp4 --name talk --audio
```
This turns the clip into numbered frames in `<project>/footage/talk/` (the renderer's browser cannot play MP4, and
frames keep every render identical). `--from 3 --to 18` trims, `--fps 30` matches the reel, `--audio` also saves the
clip's sound so you can use the person's own voice: `blz voice <project> --provider file --audio footage/talk.wav`
(this transcribes it for word-timed captions). `blz footage list <project>` shows what is there.

## Look
- **Footage (`fp.clip(s, 'talk', {at, start, rate})`):** full-bleed, slightly darkened top and bottom for legibility.
  `start` = seconds into the clip, `rate` 0.5 = slow motion; the last frame holds at the end (or `loop: true`).
- **Captions:** Inter 800 white with a dark drop; the current word sits on a yellow pill. With a voice, the real
  captions do this automatically (chunk of 3, y 1180). Without a voice, `fp.say(s, words, at, {gap, max})`.
- **Stickers:** `fp.sticker('POV:', {bg})` (Anton caps on a colour with a thick white die-cut edge),
  `fp.round(icon, {bg})`, `fp.counter('0', 'new followers', {icon})`, `fp.arrow({color})`, `fp.lower(name, handle)`.
- **Hand (`fp.hand(s, x, y, at, {taps})`):** slides in to point at (x, y) and taps with click rings.
- **Progress bar (`fp.progress(s)` in a `layer: 'over'` scene):** yellow, fills over the whole reel.
- Palette: yellow `#FFE14D`, pink `#FF4FA3`, blue `#3D7BFF`, green `#39D98A`, white, ink `#111`.

## Motion
- Hard cuts between shots (transition `cut`); energy comes from zoom punches: `fp.punch(s, at, 1.12)` on a key word,
  `fp.unpunch(s, at)` or another punch on the next beat. Alternate 1.0 / 1.12 every 2-4 s on talking heads.
- Stickers `pop` on with a `pop`; counters count over 1.2 s with a `coin`; the hand taps with `click`s.
- Pacing: fast, 1.6 beats/s; a new visual element every 1-2 seconds keeps retention high.

## Signature moves (use 3+ per reel)
1. Pill captions with the spoken word in yellow.
2. Zoom punches on key words.
3. A die-cut sticker for the hook ("POV:", "Wait…", "Day 30").
4. A counter sticker ticking up, tapped by the hand.
5. The progress bar and a name tag for the speaker.

## Captions
This style is caption-led: keep them on (chunk of 3, y 1180, punctuation stripped). Keep faces clear: move captions
with reel.json `"captions": {"y": 1400}` if the face is low in the frame.

## Sound
Voice: the creator's own recorded voice (best), or an energetic friendly AI voice. Music: `upbeat` at -23 dB under
speech. Sound: `pop` per sticker, `coin` on counters, `click` for taps, `swipe`/`whoosh` for arrows and name tags.
For other languages, use their recording and let the transcription drive the captions in that language.

## Adapting it to any topic
*Talking head:* hook sticker + punches + counter for the result. *Screen recording:* `fp.clip` the recording,
hand taps on the buttons, arrows to the important parts. *Product UGC:* clip of the product, round icon stickers for
benefits, a price sticker. *Podcast:* two clips cut between speakers, lower-third names, captions on.


### Visual vocabulary (any topic)
| beat | show it as |
|---|---|
| the hook, a big claim | the user's `clip` + `punch` zoom + `say` words |
| a key number | `counter(value, label)` |
| a comparison (A vs B) | two clips, or two `sticker`s |
| steps, a list, a process | a `sticker` per step + `progress` |
| proof, an example, a quote | `lower(name, sub)` on the clip |
| the call to action | `hand` taps + `sticker('Follow')` |
For India: write in the reel's language (Hindi, Hinglish, Tamil ...), use ₹ with lakh / crore, Indian names, places and everyday situations,
and research real numbers first (`blizmatt/guides/topic-to-visuals.md`).

## Scene recipes
```js
import { scene } from '/blz/engine/index.js';
import * as fp from '/blz/styles/footage-pop/kit.js';
const top = scene('top', { layer: 'over' }, s => fp.progress(s));
const talk = scene('talk', { from: 'w:0', to: '"demo"' }, s => {
  fp.clip(s, 'talk', { at: 's' });
  s.add(fp.sticker('Wait…', { bg: fp.PINK, color: '#fff' }), { x: 260, y: 430, rotate: -6 }).in('w:0', 'pop');
  fp.punch(s, '"secret"', 1.14); fp.unpunch(s, '"secret"+2');
  const C = fp.counter('0', 'saved per month', { icon: 'dollar', bg: fp.GREEN });
  s.add(C, { x: 640, y: 760 }).in('"saved"', 'pop'); s.node(C.num).count('"saved"', 420, { prefix: '$' });
});
const demo = scene('demo', { from: '"demo"' }, s => {
  fp.clip(s, 'screen', { at: 's', start: 1.5 });
  fp.hand(s, 820, 1310, '"tap"', { taps: 1 });
});
export default [top, talk, demo];
```

## Kit API (`/blz/styles/footage-pop/kit.js`)
`clip(s, name, {at, start, rate, loop, dim, fit, position, x, y, w, h})` · `punch(s, at, zoom, {x, y, sfx})` ·
`unpunch(s, at)` · `sticker(text, {bg, color, icon})` · `round(icon, {bg})` · `counter(value, label, {icon, bg})` →
`{el, num}` · `lower(name, sub)` · `say(s, words, at, {gap, max, x, y, hold})` · `progress(s, {y})` ·
`arrow({color, flip})` · `hand(s, x, y, at, {taps, size, out})` · colours `YELLOW PINK BLUE GREEN`.
Engine: `footage(s, name, {...})` from `/blz/engine/footage.js`; tool: `blz footage add|list`.

## Do / Don't
- Do use the person's own footage and voice with their permission; keep faces uncovered.
- Do keep stickers to 2-3 on screen and in the top half; captions in the lower middle.
- Don't use other people's clips without rights; don't punch-zoom more often than every 1.5 s.

---

