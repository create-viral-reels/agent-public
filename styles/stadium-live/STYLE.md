# /stadium-live · Stadium Live (style 46)

> An original live-cricket broadcast package. A night stadium under floodlights, a slanted scorebug with a blinking
> LIVE, player stat cards that skew in, SIX! / WICKET! / OUT! stingers that slam across a team-coloured band with a crowd
> roar, a ball tracker down the pitch with a HITTING / MISSING verdict, wagon wheels, Manhattan and worm charts, a win
> predictor that swings, and a ticker. Any topic can be told as a live match.

**Best for:** cricket and all sports (previews, reviews, records, player stats, fantasy tips), and any contest:
brand vs brand, SIP vs FD, savings vs inflation, exam prep as an innings ("80 runs needed off 30 days"), business
results as a scorecard, elections and counting day, "who wins" comparisons, startup battles.
**Avoid for:** calm, emotional or luxury topics; long tutorials.
**Look at first:** `reference/sheet.jpg`, `reference/preview.mp4`.

## Look
- **Backgrounds:** `sl.bg('stadium')` (night sky, floodlights, the field at the bottom) + `sl.lights(s)` (floodlight glints,
  crowd bokeh) · `sl.bg('field')` (grass, for the tracker and wagon wheel) · `sl.bg('studio')` (blue grid, for stats).
- **Scorebug:** `const bug = sl.scorebug(s, {team, score, overs, info})` at the top; `bug.set(at, {score, overs, info})`
  updates with a flip. For non-cricket topics use your own codes: `{team: 'SIP', color: '#1E5BFF', score: '12.4%', overs: '5 yrs'}`.
- **Cards:** `sl.player({name, role, no, color, stats: [[value, label]...]})` (lower third), `sl.stat(value, label)`,
  `sl.head(md)`, `sl.tag(md, {color, ink})`, `sl.panel(title, ...children)`.
- **Big moments:** `sl.sting(s, at, 'SIX!', {color, color2, sound, crowd})` with speed lines, flash, shake and crowd roar.
- **Analysis:** `sl.tracker(s, {at, length, line, hit, verdict})` (ball tracking), `sl.wagon(s, shots, {at})` (wagon
  wheel), `sl.manhattan(s, overs, {at, highlight})`, `sl.worm(s, [teamA, teamB], {at})`, `sl.predictor(s, {a, b}).set(at, pct)`.
- **Other:** `sl.versus(s, at, 'IND', 'AUS')` (two halves slam in), `sl.ticker(s, md, {at})` (scrolling bottom line).
- Team colours: `sl.TEAMS` (national colours by code), or pass `color`. Never use real league or broadcaster logos.

## Motion
Panels enter with `'skew-in'` (slide from the left, leaning). Scenes cut with the `'stinger'` slanted wipe. Big moments
get a stinger; numbers update with a flip; charts build bar by bar. Fast, punchy, on the beat (1.4 beats a second).

## Signature moves (use 3+ per reel)
1. The scorebug updating on the spoken number (with the info line: "NEED 6 OFF 5").
2. A stinger on the turning point (SIX!, OUT!, or your own word: "PROFIT!", "SELECTED!").
3. The ball tracker or the wagon wheel as the "replay / analysis" beat.
4. The win predictor swinging after the twist.
5. A ticker with the call to action ("Comment your prediction").

## Visual vocabulary: any topic as a match
| idea | show it as |
|---|---|
| two options compared | `versus` intro + `predictor` (A% vs B%) + a `stat` for the winner |
| progress toward a goal | scorebug: score = progress, info = "NEED 20K OFF 3 MONTHS" |
| a big win / milestone / fail | `sting('SIX!')` / `sting('OUT!')` with your own word |
| a person's record | `player` card with 3 stats |
| growth over time | `worm` (cumulative) or `manhattan` (per period) |
| where things go (spending, shots, sales) | `wagon` wheel with labelled directions |
| a decision under review | `tracker` + verdict ("HITTING" = it works, "MISSING" = it doesn't) |
For real matches and players, research the real scores and stats (and say the match); never invent results for real
people. For metaphors, make the numbers true to the topic (real interest rates, real deadlines).

## Captions
Upper-case, italic condensed chunks at y 1420, leaning like the panels. Turn them off during stingers and while the player card or the ticker is on screen (`s.captions(false, from, to)`): they share that band. The scorebug sits at y 290 and the ticker at y 1490 by default, inside the app's safe area.

## Sound
Voice: energetic live commentator, fast on the big moments (Hindi commentary works great). Music: `news` at -19 dB.
Sounds: `bat` before a six, `crowd` (automatic on stingers), `stumps` (automatic when the tracker is hitting), `impact`,
`swoosh` (automatic on skew-in), `whoosh`.

## Scene recipe
```js
import { scene } from '/blz/engine/index.js';
import * as sl from '/blz/styles/stadium-live/kit.js';
export default [scene('match', { from: 'w:0' }, s => {
  s.add(sl.bg('stadium'), { x: 0, y: 0, anchor: 'tl' }); sl.lights(s);
  const bug = sl.scorebug(s, { team: 'SIP', color: '#1E5BFF', score: '₹1.2L', overs: 'Year 3', info: 'Goal ₹5L' }).in('w:0');
  bug.set('"five"', { score: '₹5.1L', overs: 'Year 7', info: 'Goal reached' });
  sl.sting(s, '"five"+0.2', 'GOAL!', { color: '#1E5BFF', color2: '#C6FF3D' });
})];
```

## Kit API (`/blz/styles/stadium-live/kit.js`)
`bg(kind)` · `lights(s, {count})` · `scorebug(s, {team, color, score, overs, info, y, live, liveText})` → `{node, set, in, out}` ·
`player({name, role, no, color, stats})` · `stat(value, label, {color})` · `tag(md, {color, ink})` · `head(md)` · `panel(title, ...kids)` ·
`sting(s, at, text, {color, color2, dur, sound, crowd, flash, y})` · `tracker(s, {at, dur, length, line, hit, release, verdict, color})` ·
`wagon(s, shots, {at, x, y, r, stagger})` · `manhattan(s, overs, {at, x, y, w, h, max, highlight, color})` · `worm(s, series, {at, dur, colors})` ·
`predictor(s, {a: {team, color, pct}, b, title, w, y})` → `{set(at, pct, {from, dur}), in}` · `versus(s, at, a, b, {colorA, colorB, nameA, nameB})` ·
`ticker(s, md, {at, y, label, speed})` · `COL`, `TEAMS` · IN preset `'skew-in'` · transition `'stinger'`.

## Do / Don't
- Do keep the scorebug on screen for the whole match scene; update it instead of adding new boxes.
- Do use real data for real matches (with the match name), and team codes of 2-4 letters.
- Don't copy a real broadcaster's or league's graphics, logos, trophy or colours as a set.

---

