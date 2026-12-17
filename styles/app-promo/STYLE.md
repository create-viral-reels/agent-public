# /app-promo · App Promo (style 11)

> Ice-blue, glassy app UI that feels like an App Store preview: capsules that stretch open, cards that fly in tilted
> in 3D, calendars that fill dot by dot, a big extruded 3D word, design-tool guides with sparkles. Springy and clean.

**Best for:** app and SaaS features, habit / fitness / productivity apps, dashboards, launches, "before → after" UX.
Perfect when the user gives screenshots: put them in tilted cards. **Avoid for:** stories, faith, gritty topics.
**Look at first:** `reference/sheet.jpg`, `reference/preview.mp4`.

## Look
- **Ground:** ice `#E8F1FA` with a sky-blue corner glow and a blush-pink corner glow.
- **Type:** *Inter* 700, navy `#0F1E36`, tight (-0.04em); one blue word `#3B82F6` per line (`*word*`).
- **UI:** white-glass cards (radius 40, layered soft blue shadows, 1 px inner highlight), capsules (`ap.capsule`,
  white or `{blue: true}`), calendars (`ui.calendar` with `marks: {day: 'bad' | 'good' | 'on'}`), log cards with
  round green icons + checks + a striped progress bar (`ap.log`), extruded grey word (`ap.word3d('GYM')`).
- **Endings:** dashed guide lines with ✦ sparkles (`ap.guides`), a capsule CTA, the brand handle with a ringed avatar
  (`ap.handle('@yourapp')`). A full-screen sky-blue flash (`s.backdrop('ap-flash').out(at, 'fade')`) marks the turn.
- Colours: blue for brand, green = done, red = missed. Nothing else.

## Motion
- Spring everything (`pop` ease). Capsules: `.in(at, 'capsule')` (stretch open). Cards: `.in(at, 'card3d')`
  (fly in tilted) and keep a slow tilt drift (`node.persp(1600).to(at, {rx: 8, ry: -10}, {dur: 1.6, ease: 'silk'})`).
- Calendar dots pop in quick sequence (0.03-0.1 s apart); list rows check on their word (`.on(at, 'done')`);
  progress stripes fill over ~1.4 s.
- Transitions: `zoom-in` 0.45 s. Pacing: fast and tidy, 1.5+ micro-interactions per second.

## Signature moves (use 3+ per reel)
1. A capsule question stretching open ("Skipping the gym", "Again?").
2. Calendar of misses (red) → calendar of wins (green, popping).
3. Tilted log card ticking off rows while the striped bar fills.
4. Big extruded 3D word as the subject ("GYM", "BOOK", "TAX").
5. Guides + sparkles + handle end card.

## Captions
Off by default: the key words already sit on screen as part of the design. For a voiced reel where most spoken
words are not on screen, turn them on in reel.json: `"captions": {"mode": "chunk", "max": 3}`. They use this style's caption look (`--cap-font`, `--cap-ink`, current word `--cap-now` in style.css)
at y 1420; hide them while a title shows the same words (`s.captions(false, from, to)`).

## Sound
- Voice: energetic, friendly, launch tone (x1.08-1.15) or no voice + music for pure promos.
- Music: `bright-tech` at -18 dB. Sound: `bubble` (capsules), `pop` (dots), `tick` (checks), `success` (CTA),
  `swipe` (cards).

## Adapting it to any topic
Find the **habit/state change**: missed → done, messy → organised. *SaaS dashboard:* capsule "Still exporting CSVs?",
calendar of manual reports (red) → automated (green), log card = "Today's insights", word3d "DATA". *Language app:*
word3d "HOLA", log = lessons done. *Finance:* word3d "DEBT", calendar = no-spend days.


### Visual vocabulary (any topic)
| beat | show it as |
|---|---|
| the hook, a big claim | `word3d` (extruded) |
| a key number | a `log` progress bar filling |
| a comparison (A vs B) | two `capsule`s |
| steps, a list, a process | `log(title, rows)` filling row by row |
| proof, an example, a quote | a screenshot entering with `'card3d'` |
| the call to action | `capsule('Download', {blue: true})` + `handle` |
For India: write in the reel's language (Hindi, Hinglish, Tamil ...), use ₹ with lakh / crore, Indian names, places and everyday situations,
and research real numbers first (`blizmatt/guides/topic-to-visuals.md`).

## Scene recipes
```js
import { scene, ui } from '/blz/engine/index.js';
import * as ap from '/blz/styles/app-promo/kit.js';
scene('pain', { from: 'w:0' }, s => {
  s.add(ap.capsule('Skipping the gym'), { x: 540, y: 520 }).in('w:0', 'capsule', { sfx: 'bubble' });
  const c = s.add(ui.calendar({ month: 'April 2026', marks: { 2: 'bad', 3: 'bad', 9: 'bad' }, w: 700 }), { x: 540, y: 930 }).in('w:2', 'card3d');
  c.findAll('.is-bad').forEach((n, i) => n.in(s.w(3) + i * 0.1, 'pop'));
  s.add(ap.word3d('GYM'), { x: 540, y: 1480 }).in('w:4', 'drop');
});
scene('win', { from: 'w:8', tr: 'zoom-in' }, s => {
  const L = ap.log('Workout log', [['dumbbell', 'Push day'], ['activity', 'Pull day'], ['heart-pulse', 'Leg day']]);
  s.add(L, { x: 540, y: 640 }).in('w:8', 'card3d'); L.rows.forEach((r, i) => s.node(r).on(`w:${9 + i}`, 'done'));
  s.node(L.bar).fromTo('w:9', { '--p': 0 }, { '--p': 90 }, { dur: 1.4 });
});
```

## Kit API (`/blz/styles/app-promo/kit.js`)
`capsule(text, {blue, icon})` + entrance `'capsule'` · entrance `'card3d'` · `word3d(text, {size})` ·
`log(title, [[icon, label]...], {progress})` → `{el, rows, bar}` · `guides(x1, x2, y1, y2)` · `handle(name, {color})`

## Do / Don't
- Do use real app screenshots in cards when the user has them (`ui.img`), always rounded and tilted slightly.
- Do keep one blue word per line; green/red only for states.
- Don't use dark mode, textures, serif type or hard cuts.

---

