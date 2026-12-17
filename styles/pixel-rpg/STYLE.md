# /pixel-rpg · Pixel RPG (style 15)

> A chunky 8-bit platformer at dusk: an ORIGINAL pixel hero (teal hoodie, orange headphones) runs, jumps and grabs
> coins while the HUD counts days and levels. RPG dialog boxes tell the story. Nostalgic, gamified, fun.

**Best for:** challenges and 30-day series, habit streaks, "level up your X", progress updates, gaming, learning
journeys. **Avoid for:** luxury, serious finance, sad news.
**Look at first:** `reference/sheet.jpg`, `reference/preview.mp4`. Install pixel fonts once: `blz fonts install`.

## Look
- **World (canvas, `px.world(s, {day, level, coins, px: 9})`):** dusk sky bands `#25265E → #7A55B4`, twinkling
  stars, a pixel crescent moon, drifting clouds, stepped green hills (parallax), brick ground with a green edge.
  All drawn on a 9× pixel grid (crisp, no smoothing). Light scanlines .12.
- **HUD (DOM, pixel font):** `DAY 01` big top-left + `LV 29` under it; hearts + `◆ x12` coin counter top-right
  (auto-counts collected coins). Change with `W.setDay(at, n)` / `W.setLevel(at, n)`.
- **Type:** *Press Start 2P* (after `blz fonts install`, otherwise VT323): white with hard dark drop-shadows; gold
  `#FFD447` for emphasis; `px.title('LEVEL|UP!')` gold with red + dark offset shadows.
- **UI:** RPG dialog box (`px.dialog`, dark navy, thick white border), gold tag (`px.tag('30 DAYS = 30 LEVELS')`).

## Motion
- Game logic, not easing: hero `W.hero.run(from, to, speed)` scrolls the world; `W.hero.jump(at)` (arc, `jump`
  sound); `W.coin(at, x, y)` spins, gets collected with "+1" and `coin` sound; `W.levelUp(at)` sparkle ring + banner.
- Text types letter by letter in dialogs (`.words('type', at, {cps: 26})`). Pops use stepped easing.
- Transition: `iris` 0.7 s (classic circle close/open). Pacing: 1.5+ events per second.

## Signature moves (use 3+ per reel)
1. Dialog box typing the rule of the game ("Every post = *new level*").
2. Jump + coin + "+1" + counter tick, in sync with the voice.
3. DAY / LV counters jumping forward between scenes (Day 1 → Day 30).
4. LEVEL UP! banner with a sparkle ring around the hero.
5. Iris-out to the next day.

## Captions
Chunks of up to 3 words, no entrance animation (they cut in), at y 1240, in this style's caption look (`--cap-font`, `--cap-ink`, current word `--cap-now` in style.css).
Hide them while a title shows the same words (`s.captions(false, from, to)`); music-only reels: `"captions": {"mode": "off"}`.

## Sound
Voice: playful, energetic gamer (x1.1). Music: `chip` -19 dB. Sound: `coin`, `jump`, `pop`, `success` (level up),
`error` (a fail moment). Keep 8-bit sounds only.

## Adapting it to any topic
Make the topic a **game**: days = levels, wins = coins, setbacks = lost hearts. *SaaS:* "Every feature shipped = +1
level", coins = new users. *Fitness:* DAY 01 → DAY 30, coins = workouts. *Language learning:* LV = words learned,
dialog = the phrase of the day.


### Visual vocabulary (any topic)
| beat | show it as |
|---|---|
| the hook, a big claim | `title` as the hero runs in |
| a key number | `coin`s collected, `setLevel` |
| a comparison (A vs B) | two `dialog`s (two paths) |
| steps, a list, a process | `levelUp(at, text)` per step |
| proof, an example, a quote | `setDay(at, n)` streak |
| the call to action | `dialog('Comment GG')` |
For India: write in the reel's language (Hindi, Hinglish, Tamil ...), use ₹ with lakh / crore, Indian names, places and everyday situations,
and research real numbers first (`blizmatt/guides/topic-to-visuals.md`).

## Scene recipes
```js
import { scene } from '/blz/engine/index.js';
import * as px from '/blz/styles/pixel-rpg/kit.js';
scene('day1', { from: 'w:0' }, s => {
  const W = px.world(s, { day: 1, level: 1 });
  W.hero.run('w:0', 'e', 40).jump('"post"'); W.coin('"post"+0.25', 400, 1180);
  s.add(px.dialog('Post one reel a day.|Every post = *new level*.'), { x: 540, y: 620 }).in('w:0', 'pop').words('type', 'w:1');
});
scene('day30', { from: 'w:20', tr: 'iris' }, s => { const W = px.world(s, { day: 29, level: 29, coins: 28 }); W.setDay('w:22', 30); W.levelUp('w:22'); });
```

## Kit API (`/blz/styles/pixel-rpg/kit.js`)
`world(s, {day, level, coins, px, groundY, heroX})` → `{hero: {run(from, to, speed), jump(at, dur)}, coin(at, x, y), levelUp(at, text), setDay(at, n), setLevel(at, n)}` ·
`dialog(text)` · `tag(text)` · `title(text)`

## Do / Don't
- Do keep everything on the pixel grid (no smooth scaling, no gradients except the stepped sky).
- Do sync coins and jumps to spoken words.
- Don't use modern UI cards, soft shadows, or copyrighted game characters/sounds; the hero and sounds are original.

---

