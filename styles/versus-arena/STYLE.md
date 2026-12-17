# /versus-arena · Versus Arena (style 25)

> Fight night for ideas. A dark arena with red and blue spotlights, crowd bokeh and ring ropes. Two fighters slam
> in from their corners, a gold VS lands between them with a flash, a scoreboard keeps count, head-to-head bars fill
> from the centre, and the winner lifts a gold trophy under spinning light rays and confetti.

**Best for:** any "X vs Y": tools, apps, AI models, habits, myth vs fact, old way vs new way, product battles,
debates. **Avoid for:** calm or sensitive topics, luxury, children's content with flashes.
**Look at first:** `reference/sheet.jpg`, `reference/preview.mp4`. For "/versus-arena ChatGPT vs Claude" this is the style.

## Look
- **Arena (`va.arena(s)` in a `layer: 'under'` scene):** near-black `#0B0D14`, a red spotlight from the left corner,
  a blue one from the right, a warm one in the middle, drifting crowd bokeh, three ropes (red, white, blue) with
  corner posts at the bottom. Vignette .45, grain .05.
- **Scoreboard (`va.board({a, b, sa, sb, round})`):** red and blue name plates with gold Anton digits, round label
  under it, at y 300 in a `layer: 'over'` scene so it stays across rounds. `va.score(s, S.b, at, 2)` slams a new score.
- **Fighters (`va.fighter(name, {side, icon | img, sub})`):** glowing round badge (an icon, or the user's logo or
  photo with permission), the name in Anton 124 px with a coloured drop, a condensed sub line.
- **VS (`va.vs()`):** gold medallion with a dark ring. **Round title (`va.roundTitle('ROUND 2', 'CODING')`).**
- **Stats (`va.stat(label, a, b, {win, ta, tb})` + `va.fill`):** bars grow from the centre; the winner's number turns gold.
- **Winner:** `ui.stamp`-style gold "WIN", `va.trophy()` + `va.champion(name)` with `particles.rays` + `particles.confetti`.
- Palette: night `#0B0D14`, red `#FF3D3D`, blue `#2F80FF`, gold `#FFD54A`, white. Type: Anton + Barlow Condensed.

## Motion
- Entrances `slam` (registered by this kit): big and blurred to sharp in 0.26 s, camera shake + `impact` on landing.
- One white flash on the VS (`va.flash`, 0.24 s). Stats fill with a `pop` spring and a `whoosh`.
- Score changes slam the digit (scale 2 to 1). A `ding` starts each round.
- Transition between rounds: `whip-left` 0.4 s. Pacing: fast, 1.6 beats/s, but hold the winner 2 s.

## Signature moves (use 3+ per reel)
1. Fighters slamming in from their corners, then the VS with a flash and burst lines.
2. The persistent scoreboard that slams to the new score after each round.
3. Head-to-head bars filling from the centre, winner number in gold.
4. Round titles with a bell.
5. Trophy + rays + confetti for the champion.

## Captions
Chunk captions, 3 words, Anton caps, white with gold for the current word, at y 1380 (above the ropes).

## Sound
Voice: hype sports commentator, punchy but clear (x1.1). Keep the names short and say them the same way every
time. Music: `tension` at -20 dB, rising into the final round. Sound: `impact` per slam, `whoosh` on bars,
`ding` per round, `stamp` for WIN, `success` for the champion.

## Adapting it to any topic
Two sides with names. *AI models:* rounds = coding, writing, price; show the test you ran in a small note. *Habits:*
"Snooze vs 5 a.m.". *Products:* use real logos only if you are allowed to. *Myth vs fact:* side a = MYTH, side b = FACT.
For a draw, give both the gold drop and skip the trophy. Be fair: only compare things you have actually tested.


### Visual vocabulary (any topic)
| beat | show it as |
|---|---|
| the hook, a big claim | `vs` with two `fighter`s |
| a key number | `score(s, digit, at, value)` |
| a comparison (A vs B) | `stat(label, a, b)` + `fill` |
| steps, a list, a process | `roundTitle` per round |
| proof, an example, a quote | `trophy` |
| the call to action | `champion(name)` |
For India: write in the reel's language (Hindi, Hinglish, Tamil ...), use ₹ with lakh / crore, Indian names, places and everyday situations,
and research real numbers first (`blizmatt/guides/topic-to-visuals.md`).

## Scene recipes
```js
import { scene } from '/blz/engine/index.js';
import * as va from '/blz/styles/versus-arena/kit.js';
const ring = scene('ring', { layer: 'under' }, s => va.arena(s));
const top = scene('top', { layer: 'over' }, s => {
  const S = va.board({ a: 'SNOOZE', b: '5 AM', round: 'ROUND 1' }); s.add(S, { x: 540, y: 300 }).in('w:0', 'drop');
  va.score(s, S.b, '"point"', 1); s.node(S.round).set('"round"#2', { text: 'ROUND 2' });
});
const faceoff = scene('faceoff', { from: 'w:0', to: '"round"' }, s => {
  s.add(va.fighter('SNOOZE', { side: 'a', icon: 'moon', sub: '9 more minutes' }), { x: 285, y: 930 }).in('"snooze"', 'slam');
  s.add(va.fighter('5 AM', { side: 'b', icon: 'sun', sub: 'Early start' }), { x: 795, y: 930 }).in('"five"', 'slam');
  s.add(va.vs(), { x: 540, y: 770 }).in('"versus"', 'slam', { from: 3 }); va.flash(s, '"versus"+0.26');
});
const round1 = scene('round1', { from: '"round"' }, s => {
  s.add(va.roundTitle('ROUND 1', 'ENERGY'), { x: 540, y: 640 }).in('s', 'slam', { from: 1.5 });
  const A = va.stat('Focus hours', 3, 5, { win: 'b' }); s.add(A, { x: 540, y: 930 }); va.fill(s, A, '"focus"');
});
export default [ring, top, faceoff, round1];
```

## Kit API (`/blz/styles/versus-arena/kit.js`)
`arena(s, {ropes, ropeY})` · `board({a, b, sa, sb, round})` → `{el, a, b, round}` · `score(s, digit, at, value)` ·
`fighter(name, {side, icon, img, sub, color})` · `vs(text)` · `roundTitle(small, big)` ·
`stat(label, a, b, {max, win, ta, tb})` → `{el, fa, fb}` · `fill(s, S, at)` · `flash(s, at, {max, dur})` ·
`trophy({size})` · `champion(name, {color, label})` · IN preset `'slam'` `{from, dur, amp, sfx}` · `RED`, `BLUE`, `GOLD`.

## Do / Don't
- Do keep side a on the left in red and side b on the right in blue for the whole reel.
- Do keep flashes to 3 or fewer and never two within 0.5 s (photosensitive viewers).
- Don't mock real people; don't claim a winner you haven't tested; don't use brand logos without permission.

---

