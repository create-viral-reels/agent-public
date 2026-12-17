# /orange-editorial · Orange Editorial (style 09)

> A saturated orange page, big white serif headlines, crisp product UI and spring cuts. Feels like a premium
> magazine that ships software.

**Best for:** process breakdowns, "how I do X", tool stacks, creator workflows, opinions told with confidence.
**Avoid for:** sad or serious news, luxury (use /luxe-noir), kids.
**Look at first:** `reference/sheet.jpg` and `reference/preview.mp4`.

## Look
- **Ground:** orange `#E8692A`, radial-lit from the top (`#F27B37`), fine film grain, warm vignette.
  Chapter scenes switch to **obsidian** `#0D1117` (`s.backdrop('oe-dark')`). App UI is **cream** `#F6F4F0`.
- **Type:** headlines in *Instrument Serif* (regular, italic for emphasis, white, 96-168 px, tight). Everything inside
  UI in *Inter*. Labels in *JetBrains Mono* caps with .2em tracking inside black pills (`oe.label('02 // Draft')`).
- **Props:** phones with gradient screens and view counts, cream app windows with a serif greeting
  (`oe.app('Good morning')`), prompt bars with a typing cursor, checklists, style-sheet cards (`oe.sheet`),
  orange stamps ("Approved"), the orange core with orbiting dots (`oe.orbit()`, "AI is working").
- **Chapter card:** `oe.chapter(n, total)`: glass card on obsidian, "Step 0n" in glowing italic serif + pager chips.
- Radius 30-44 px, long soft warm shadows. Max 3 colours on screen: orange, obsidian, cream (+ white type).

## Motion
- Entrances: `blur` (0.3-0.55 s, `swift` = cubic-bezier(.22,1,.36,1)) for type and cards; `rise` for big UI;
  `slide-up` for phones; `stamp` + `camera.kick` for verdicts.
- Headlines: `.words('blur', at, {each: 0.08})`, one word every 70-100 ms.
- Transitions: `blur` 0.3 s (default), `push-up` 0.45 s into UI-heavy scenes, cut to obsidian for chapters.
- Idle: phones `float` (amp 8-10), orbit spins, cursor blinks. Camera slow push (`zoom` 1.04 over the scene).
- Pacing: a new element every 0.6-1.0 s; chapters last 1.2-1.8 s.

## Signature moves (use 3+ per reel)
1. Serif headline that blurs in word by word on orange.
2. Obsidian **Step 0n** chapter card between sections.
3. Cream app window: prompt types, then a checklist ticks with soft ticks (`tick` sound per item).
4. A verdict stamp slammed on a card (`stamp` + `camera.kick`).
5. Three phones fanning up from the bottom with view counts.

## Captions
Chunks of 3 words, `blur` entrance, white Inter 56 px with a soft orange shadow, y = 1490. Emphasis words stay white
(the headline carries the colour). Hide captions while a headline says the same words: `s.captions(false, from, to)`.

## Sound
- Voice: confident, warm, mid-pace. Neutral US or UK English works worldwide; for other markets use a native voice.
- Music: `warm-pulse` (98 bpm), -19 dB under the voice. Sound: `tick` (checklist), `whoosh-soft` (chapters),
  `pop` (chips), `stamp` (verdict). Keep sound sparse, 1 cue per 1-2 s.

## Adapting it to any topic
Turn the topic into a **process with named steps**; each step becomes a chapter card, each step's proof becomes UI.
- *SaaS dashboard:* Step 01 Connect, 02 Track, 03 Act; UI = the dashboard in a cream window; stamp "Live".
- *Cooking:* Step 01 Prep, 02 Sear, 03 Rest; UI = a recipe card with a timer; stamp "Perfect".
- *Personal finance:* Step 01 Track, 02 Cut, 03 Invest; UI = a budget checklist; stamp "On track".


### Visual vocabulary (any topic)
| beat | show it as |
|---|---|
| the hook, a big claim | `chapter(n, total, {title})` |
| a key number | a `sheet(title, [[k, v]])` with the figure |
| a comparison (A vs B) | two `sheet`s |
| steps, a list, a process | a `chapter` per step with a `label` |
| proof, an example, a quote | an `app(greeting)` screen |
| the call to action | `label('Follow')` with the `orbit` |
For India: write in the reel's language (Hindi, Hinglish, Tamil ...), use ₹ with lakh / crore, Indian names, places and everyday situations,
and research real numbers first (`blizmatt/guides/topic-to-visuals.md`).

## Scene recipes
```js
import { scene, ui } from '/blz/engine/index.js';
import * as oe from '/blz/styles/orange-editorial/kit.js';
// hook
scene('hook', { from: 'w:0' }, s => {
  s.add(oe.label('The weekly system'), { x: 540, y: 300 }).in('w:0', 'blur');
  s.add(ui.title('Plan a *week*|in *one hour*', { size: 'l', align: 'center', w: 980 }), { x: 540, y: 520 }).words('blur', 'w:1');
});
// chapter
scene('step1', { from: 'w:14', tr: 'blur' }, s => { s.backdrop('oe-dark'); s.add(oe.chapter(1, 3), { x: 540, y: 900 }).in('w:14', 'zoom-up'); });
// app proof
scene('proof', { from: 'w:20', tr: 'push-up' }, s => {
  const w = s.add(oe.app('Good morning', { w: 920 }), { x: 540, y: 880 }).in('w:20', 'rise');
  const p = ui.prompt({ w: 820 }); w.add(p); s.node(p.text).type('w:21', 'Turn my notes into 7 scripts');
  const c = w.add(ui.checklist(['Hooks', 'Scripts', 'Captions'], { w: 760 })); c.findAll('.b-check').forEach((n, i) => n.on(`w:${24 + i}`, 'done'));
});
// verdict
scene('verdict', { from: 'w:30', tr: 'blur' }, s => {
  s.add(oe.sheet('Your style sheet', [['Fonts', 'Instrument Serif · Inter'], ['Motion', 'Spring cuts']]), { x: 540, y: 880 }).in('w:30', 'rise');
  s.add(ui.stamp('Approved', { tone: 'accent' }), { x: 640, y: 1130 }).in('w:33', 'stamp', { sfx: 'stamp' }); s.camera.kick('w:33');
});
```

## Kit API (`/blz/styles/orange-editorial/kit.js`)
`label(text)` · `chapter(n, total, {title})` · `orbit({dots})` · `sheet(title, [[k, v]...], {w})` · `app(greeting, {w, h})`

## Do / Don't
- Do keep one serif headline per scene, set large; let UI carry the detail.
- Do use obsidian only for chapters (contrast reset), cream only for app UI.
- Don't add new accent colours; don't use the serif inside UI; don't shake the camera (kicks only).

---

