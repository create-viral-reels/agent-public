# /chalkboard · Chalkboard (style 28)

> A classroom slate in a wooden frame. Dusty chalk lettering and diagrams appear in white, yellow, pink and blue;
> equations build term by term, the answer gets circled, boxes and ticks fill a week, chalk dust drifts in the light
> and an eraser swipe clears the board for the next idea.

**Best for:** maths and money maths, science, study tips, "the formula for…", teaching and tutoring, history,
back-to-basics explainers. **Avoid for:** luxury, product UI demos, nightlife.
**Look at first:** `reference/sheet.jpg`, `reference/preview.mp4`.
**Fonts:** best with Kalam or Patrick Hand (`blz fonts install Kalam "Patrick Hand"`); without them Nunito gets a
dusty chalk texture and a wobble.

## Look
- **Board (`cb.board(s)` in a `layer: 'under'` scene):** green-black slate `#1F2B24` with old eraser smudges, a wooden
  frame, a ledge with chalk sticks and drifting dust. Vignette .45, grain .06.
- **Chalk text:** `cb.title(src)` + `cb.hand(s, node)`, `cb.chalk(text, {color, size})`; the `url(#blz-chalk)` filter
  breaks the letters into dusty grain. `*word*` = yellow, `{word}` = pink.
- **Chalk strokes (`cb.piece(s, {color})`):** underline, circle, ellipse, arrow, rect, check, cross, star, wave, bracket.
- **Equations (`cb.equation(s, [[term, colour], ...], {at, gap, size})`):** terms appear one by one; put long ones on
  two rows (each row its own equation) and circle the answer.
- Chalk colours: white `#F3F1E7`, yellow `#F7E07A`, pink `#F59AB5`, blue `#8FCBF2`, green `#A8E6A1`.

## Motion
- Calm classroom rhythm: 1.0 beats/s, `fade` for text (chalk appears), strokes 0.25-0.5 s.
- The answer is always circled or underlined after it is said (`chalk` scratch sound).
- Transition `erase` (registered by this kit): the old board blurs and wipes away, the new one fades in, 0.7 s.

## Signature moves (use 3+ per reel)
1. A title underlined in yellow chalk.
2. An equation building term by term.
3. The answer circled in pink.
4. Boxes and ticks filling a plan (a week, a checklist).
5. The eraser wipe between ideas.

## Captions
Chunk captions, 3 words, hand font with the chalk texture, white with yellow for the current word, at y 1420.

## Sound
Voice: kind, clear teacher with a smile (x1.0). Music: `lofi` at -22 dB. Sound: `chalk` scratches for strokes and terms,
`tick` for checks, `ding` for the answer, `swoosh` for the eraser. Maths symbols are universal; translate the words.

## Adapting it to any topic
Turn the idea into a formula. *Finance:* "€5 a day × 365 = €1,825". *Fitness:* "3 workouts × 4 weeks = 12 wins".
*Marketing:* "1 idea × 7 formats = 7 posts". *Science:* a labelled diagram with arrows. Use the week grid for any plan.


### Visual vocabulary (any topic)
| beat | show it as |
|---|---|
| the hook, a big claim | `title` in chalk |
| a key number | `equation([[term, colour]])` = the result |
| a comparison (A vs B) | two chalk columns split by a `piece` line |
| steps, a list, a process | numbered `chalk` lines, `erase` between parts |
| proof, an example, a quote | a `chalk` diagram |
| the call to action | `chalk('Homework: comment ...')` |
For India: write in the reel's language (Hindi, Hinglish, Tamil ...), use ₹ with lakh / crore, Indian names, places and everyday situations,
and research real numbers first (`blizmatt/guides/topic-to-visuals.md`).

## Scene recipes
```js
import { scene } from '/blz/engine/index.js';
import * as cb from '/blz/styles/chalkboard/kit.js';
const slate = scene('slate', { layer: 'under' }, s => cb.board(s));
const maths = scene('maths', { from: 'w:0', to: '"plan"' }, s => {
  const T = s.add(cb.title('The *coffee* maths', { size: 'm' }), { x: 540, y: 330 }).words('fade', 'w:0'); cb.hand(s, T);
  s.add(cb.equation(s, [['€5 a day', cb.WHITE], ['×'], ['365', cb.YELLOW]], { at: '"five"' }), { x: 540, y: 700 });
  s.add(cb.equation(s, [['='], ['€1,825', cb.PINK]], { at: '"equals"', size: 110 }), { x: 540, y: 860 });
  cb.piece(s).ellipse(560, 868, 300, 105, { stroke: cb.PINK }).draw('"year"', { dur: 0.5 });
});
const plan = scene('plan', { from: '"plan"', tr: 'erase' }, s => { /* next board */ });
export default [slate, maths, plan];
```

## Kit API (`/blz/styles/chalkboard/kit.js`)
`board(s, {ledge})` · `title(md, {size, align, w})` · `hand(s, node)` · `chalk(md, {color, size, align, w})` ·
`piece(s, {color, width, seed})` → sketchPad · `equation(s, [[term, colour]], {at, gap, size})` → `{el, terms}` ·
transition `'erase'` · colours `WHITE YELLOW PINK BLUE GREEN`.

## Do / Don't
- Do keep one formula or diagram per board; erase between ideas.
- Do circle or underline the answer every time.
- Don't use bright neon colours or glossy UI; don't put more than ~12 words on a board.

---

