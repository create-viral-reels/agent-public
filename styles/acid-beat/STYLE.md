# /acid-beat · Acid Beat (style 39)

> Everything cuts to the beat. Acid lime, hot pink and black; glass dashboards whose numbers rush up; a spinning vinyl
> record ringed by ticks that pulse; huge condensed "TURN IT UP" lettering that slams in; a live waveform; bouncing
> black blocks; and RGB glitch cuts between ideas.

**Best for:** music, events and launches, product drops, hype and promo reels, editing and sound-design showcases,
creator promos, gym and energy content, sales with a countdown, anything that should feel loud and fast.
**Avoid for:** calm, emotional or serious topics (grief, health, devotion), long explanations.
**Look at first:** `reference/sheet.jpg`, `reference/preview.mp4`.

## Look
- **Backgrounds (`ab.bg`):** `black`, `lime` (#D4FF3A), `pink` (#FF2E88), `pastel` (lime-lilac-peach haze for UI).
  Switch the background ON the beat; a lime/black split screen is the signature finish.
- **Type:** `ab.shout` = Anton, all caps, 150-230 px, white / lime / black / outline; `ab.say` = Inter 800 statements
  with one *word* stressed; `ab.pill` = black text on a white pill (short captions); `ab.tag(1, 'Music video')` chip.
- **Objects:** `ab.glass` (glass dashboard: big number, bars with one lime bar, stat row), `ab.vinyl` (lime or black
  record with a label; `ab.spin`), `ab.ticks` (ring that pulses on beats), `ab.wave` (live waveform), `ab.blocks`
  (bouncing rounded squares), `ab.flash` (white / pink flash on a hit).

## Motion
- The music bed is `upbeat` at 120 bpm: a beat every 0.5 s from 0. `ab.beats(at, n)` returns beat times; put entrances,
  background switches and flashes ON them. Text `slam-in` (from big and blurred, lands hard + `impact`).
- Transition: `glitch` 0.35 s (RGB split + jitter) between ideas. Pacing: 2 beats/s, hard cuts, never floaty.

## Signature moves (use 3+ per reel)
1. A glass dashboard whose number rushes up while the lime bar pops.
2. "TURN IT UP" slams in on black; on the next beat the screen flips to pink and "LOUDER!" crashes in.
3. The vinyl rises from the bottom, spinning, inside a ring of pulsing ticks.
4. The lime/black split: bouncing blocks + a statement on top, a waveform + the answer below.
5. Glitch cuts between every idea.

## Visual vocabulary: making any topic loud
| idea in the script | show it as |
|---|---|
| a number, result, sales, views | `ab.glass` count-up (₹ or the right currency, lakh grouping automatic) |
| a launch / drop / date | `ab.shout` date or name + `ab.flash` on the beat |
| music, audio, voice, a podcast | `ab.vinyl` + `ab.ticks` + `ab.wave` |
| a contrast (before/after, half/half) | the lime/black split with one line in each half |
| energy, hype, urgency | background switches every beat; `slam-in` one word at a time |
| a CTA | `ab.tag` / `ab.pill` "Comment SOUND" on the last beat |
Keep each line to 3-6 words; split long ideas across beats. Research the topic for one concrete number or name to slam.

## Captions
Chunk, 3 words, Inter 800 black on a white rounded pill, current word pink, y 1420. Turn them off over split screens if
the lines are already on screen (`s.captions(false, from, to)`).

## Sound
Voice: confident, punchy, on the beat (x1.08-1.12). Music: `upbeat` at -15 dB (louder than other styles). Sounds:
`impact` on slams, `glitch` on cuts, `riser` before a drop, `swipe` for UI, `whoosh` for big moves.

## Scene recipes
```js
import { scene } from '/blz/engine/index.js';
import * as ab from '/blz/styles/acid-beat/kit.js';
const hit = scene('hit', { from: 'w:0', to: '"louder"' }, s => {
  s.add(ab.bg('black'), { x: 0, y: 0, anchor: 'tl' });
  const V = s.add(ab.vinyl({ tone: 'lime', label: 'DROP' }), { x: 540, y: 1640 }); V.in('s', 'rise', { dist: 400 }); ab.spin(s, V, 's');
  s.add(ab.shout('Turn it up'), { x: 540, y: 520 }).in('"turn"', 'slam-in');
});
const drop = scene('drop', { from: '"louder"', tr: 'glitch' }, s => {
  s.add(ab.bg('pink'), { x: 0, y: 0, anchor: 'tl' }); ab.flash(s, 's', ab.WHITE);
  s.add(ab.shout('Louder!', { color: 'lime', size: 230 }), { x: 540, y: 800 }).in('s+0.05', 'slam-in');
});
export default [hit, drop];
```

## Kit API (`/blz/styles/acid-beat/kit.js`)
`bg('black'|'lime'|'pink'|'pastel')` · `shout(md, {color: 'lime'|'black'|'pink'|'out', size})` · `say(md, {color: 'white'|'lime', size, align})` ·
`tag(num, text)` · `pill(md)` · `glass(s, {x, y, at, value, prefix, label, bars, hi, row, format, dur})` → node · `vinyl({size, tone, label, labelTone})` ·
`spin(s, node, at, {turns, dur})` · `ticks(s, {x, y, r, n, color, at, count, bpm, len})` → node · `wave(s, {x, y, w, n, color, at, h})` → node ·
`blocks(s, {x, y, n, size, gap, color, at, height, bpm})` → node · `beats(at, n, bpm)` · `flash(s, at, color, {peak, dur})` ·
IN preset `'slam-in'` · transition `'glitch'` · colours `LIME PINK BLACK WHITE`.

## Do / Don't
- Do cut on the beat and switch backgrounds on hits; keep one loud thing per beat.
- Don't use it for slow or sensitive stories; don't put long sentences in `shout`.
- Don't copy real record labels, album art or artist names.

---

