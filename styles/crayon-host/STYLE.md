# /crayon-host · Crayon Host (style 38)

> A warm cream page and an original hand-drawn host with a crayon texture who stands at the bottom and reacts to every
> line: waves, points up, thinks, shrugs, cheers. Above the host, clean white app cards, stats, steps and grids pop in.
> Black headlines with one red-orange italic serif word.

**Best for:** faceless creator explainers, AI tools and "how I did it" reels, step-by-step tutorials, growth stories with
numbers, product and course walkthroughs, "comment X and I'll DM you the link" reels, any topic told by a friendly guide.
**Avoid for:** luxury, cinematic drama, news, very data-heavy charts (use data-story).
**Look at first:** `reference/sheet.jpg`, `reference/preview.mp4`.

## Look
- **Page:** cream `#F1ECE4`, a soft warm glow, light paper grain. Ink `#1E1A16`, accent red-orange `#EE4B2B`,
  host sweater teal `#2F8F83`, success green `#1F9D57`.
- **Host (`cr.host(s, {...})`):** the shared original narrator drawn with a crayon filter (wobbly edges, paper showing
  through) and a knitted hatch on the sweater, big at the bottom (feet below the frame, head at y ≈ 1250). Recolour it
  to match the creator: `skin`, `hair`, `hairStyle` (side, crop, curly, long, bun, bob, scarf, beanie), `top`, `glasses`, `beard`.
- **Headline (`cr.head`):** Inter 800 at y ≈ 300, one *word* in red-orange Instrument Serif italic. It carries the key
  words of each line, so captions are off by default (turn them on in reel.json if the user wants them).
- **Cards above the host (y 240-1100):** `cr.app` (window with a red dot, a file chip, an input that types, a Generate
  button), `cr.stat` (big red number), `cr.thumbs` (grid of videos / posts / scenes), `cr.scores` (labelled bars),
  `cr.comment` + `cr.dm` (comment-for-link), `cr.pill`, `cr.file`, `cr.dots` (step progress at the top).

## Motion
- The host changes pose on almost every line (`H.pose(at, 'point-up')`): wave hello, point-up at the reveal, think at
  the problem, present at the explanation, celebrate at the payoff. Keep the host in a `layer: 'over'` scene.
- Cards `drop-in` (fall a little with a soft bounce + `pop`); headlines rise word by word; numbers count up; inputs type;
  buttons press (`cr.press`); crayon underlines and circles draw on (`cr.marks(s)`).
- Transition `fade` 0.3 s. Pacing ~1.3 beats/s: chatty and quick.

## Signature moves (use 3+ per reel)
1. A big stat card counting up under "over *300K* subscribers".
2. An app window: the idea types into the input, the Generate button presses.
3. A grid of results popping in one by one, then a green "Ready to post" pill.
4. The host's pose change on the key word (point up, then celebrate).
5. A crayon underline or circle drawn under the headline's key word.

## Visual vocabulary: showing any topic with the host
| idea in the script | show it as |
|---|---|
| a result / number / growth | `cr.stat` + a white pill with the context ("with just 34 posts") |
| "here's how" / a tool / an app | `cr.app` with the steps: file chip → typing → button press |
| a list, several outputs, options | `cr.thumbs` (labels per tile) or 3 pills stacked |
| comparing or rating things | `cr.scores` with labelled bars filling |
| a problem / confusion | host `think` or `shrug` + a short headline, card empty or greyed |
| the payoff | host `celebrate` + green pill + crayon underline |
| call to action | `cr.comment` typing the keyword → `cr.dm` card |
Before writing, understand the topic and pick concrete numbers, tools and steps; the cards must show real content
(the actual words, the actual steps), never lorem-ipsum lines.

## Captions
Off by default (the headline shows the key words). If turned on: chunk, 3 words, Inter 800 ink, red current word, y 1420
(over the host's chest; keep it short).

## Sound
Voice: friendly, upbeat creator talking to a friend, quick (x1.05-1.1). Music: `playful` at -24 dB. Sounds: `pop` for
cards, `type` for typing, `click` for buttons, `success` for the payoff, `swoosh` between ideas.

## Scene recipes
```js
import { scene } from '/blz/engine/index.js';
import * as cr from '/blz/styles/crayon-host/kit.js';
const host = scene('host', { layer: 'over' }, s => { const H = cr.host(s, { top: '#2F8F83' }); H.in(0.05, 'rise'); H.pose('"crazy"', 'point-up'); H.pose('"ready"', 'celebrate'); });
const idea = scene('idea', { from: 'w:0', to: '"ready"' }, s => {
  s.add(cr.head('type your video *idea*'), { x: 540, y: 300 }).words('rise', 'w:0');
  const A = cr.app({ title: 'Claude', file: 'skill file', input: 'Type your idea…', button: 'Generate' });
  s.add(A.el, { x: 540, y: 690 }).in('s+0.2', 'drop-in');
  cr.typeIn(s, A, '"idea"', 'A video about the Mona Lisa'); cr.press(s, A.btn, '"generate"');
});
export default [idea, host];
```

## Kit API (`/blz/styles/crayon-host/kit.js`)
`host(s, narratorOptions)` → narrator `{pose, in, out, node}` · `head(md, {size, w})` · `pill(md, {tone: 'green'|'white', icon})` ·
`file(name, {ok})` · `app({title, lines, input, button, file, w})` → `{el, input, btn, body}` · `typeIn(s, app, at, text, {cps})` ·
`press(s, el, at)` · `stat(s, value, {x, y, at, label, prefix, suffix, format, dur})` → node · `thumbs({cols, w, items:[{label, color}]})` → `{el, items}` ·
`scores([{label, value}])` + `fillScores(s, S, at)` · `dots(n, i)` · `comment(text)` → `{el, txt}` · `dm(rows)` · `marks(s, {color, width})` →
sketch pad (underline(x, y, w), circle, arrow …) · IN preset `'drop-in'` · colours `RED INK TEAL CREAM GREEN`.

## Do / Don't
- Do change the host's pose on the key word of each line; keep one card group on screen at a time.
- Do keep cards above y 1100 so the host's head stays clear.
- Don't copy another creator's mascot (beanie + sweater lookalikes); recolour and restyle the host for each brand.

---

