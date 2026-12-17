# /living-screencast · Living Screencast (style 21)

> A friendly app walkthrough. A clean white app window floats on a lilac canvas, and Blip, a small orange mascot,
> walks across the UI and does the clicking: it watches the prompt being typed, hops on the option you pick, presses
> Generate, and celebrates when the result pops out of the window.

**Best for:** tool and feature walkthroughs, onboarding, SaaS demos, "how to do X in 3 clicks", AI tools,
template and generator products. **Avoid for:** serious news, finance warnings, luxury.
**Look at first:** `reference/sheet.jpg`, `reference/preview.mp4`.

## Look
- **Canvas:** lilac `#E9E6FF` with two soft light pools, grain .02. Title at the top in Inter 800, one violet word.
- **Step pills (`ls.steps([...])`):** a numbered row under the title, in an `over` layer so it never moves. The
  current step turns white with a violet ring; finished steps get a green check. Viewers always know where they are.
- **The app (`ls.app(title, {w, h})`):** 860 px white window, 34 px corners, deep violet shadow, a lilac sidebar and a
  mono title bar. Inside: `ls.heading`, `ls.field` (typing), `ls.options` (cards with coloured icon tiles),
  `ls.row(ls.chip('15 sec'), ls.go('Generate'))`, and `ui.progress` for the render bar.
- **Blip (`ls.guide(s)`):** the mascot is the cursor. It walks between frame points with little hops and leaves a
  violet click ring (`ls.ripple`) wherever it clicks.
- **Payoff (`ls.result({title, dur})`):** a 9:16 thumbnail card with a play button and scrubber pops out of the window,
  plus a `ui.toast('Export ready')`.
- Palette: lilac `#E9E6FF`, window `#FFFFFF`, violet `#6E56F8`, ink `#1E1B33`, mascot `#FF7A45`, success `#22C55E`.

## Motion
- The camera follows the action: `s.camera.focus(at, x, y, 1.1)` onto the field, then the options, then the button,
  and `camera.reset` for the payoff. Keep zoom at 1.08-1.12 so the window never feels cropped.
- The window enters with `zoom-up`; Blip pops in and hops 1 time per 0.42 s of walking.
- Typing at 22-26 characters/s with a caret; selections switch instantly (`on(at, 'on')`); a button press is a
  0.2 s squash (`on(at, 'press')`).
- Pacing: one UI action per beat, about 1.3 beats/s. Hold the finished result for 1.5 s or more.

## Signature moves (use 3+ per reel)
1. Step pills ticking green as the voice moves on.
2. Blip walking to each control and hopping on it, with a click ring.
3. Camera push-ins that follow Blip around the window.
4. The prompt typing itself in.
5. The progress bar filling, then the result card popping out with a success chime.

## Captions
Chunk captions, 3 words, Inter 800 at y 1420 (below the window). Turn them off while the title already shows the
same words (`s.captions(false, from, to)`).

## Sound
Voice: friendly product guide, clear and upbeat (x1.05). Plain verbs that translate well: "type", "pick", "press".
Music: `playful` at -21 dB. Sound: `click` on every click, `type` while typing, `whoosh-soft` for the window,
`success` + `pop` for the result.

## Adapting it to any topic
Rebuild the user's real flow in the window: the field label, the options and the button text are all yours.
*Their screenshots:* put them inside the window with `ui.img(src)` and let Blip click on top of them.
*Design tool:* options = templates. *Finance app:* field = amount, options = accounts, button = "Send".
*Course:* steps = lessons, result card = certificate. Recolour Blip with `guide(s, {color})` to match the brand.


### Visual vocabulary (any topic)
| beat | show it as |
|---|---|
| the hook, a big claim | `app(title)` + `heading` |
| a key number | `result({title, from, via, to})` |
| a comparison (A vs B) | `options` choices |
| steps, a list, a process | `steps(labels)` + the guide's clicks (`ripple`) |
| proof, an example, a quote | a `panel` |
| the call to action | the `go(label, icon)` button pressed |
For India: write in the reel's language (Hindi, Hinglish, Tamil ...), use ₹ with lakh / crore, Indian names, places and everyday situations,
and research real numbers first (`blizmatt/guides/topic-to-visuals.md`).

## Scene recipes
```js
import { scene, ui } from '/blz/engine/index.js';
import * as ls from '/blz/styles/living-screencast/kit.js';
const hud = scene('hud', { layer: 'over' }, s => {
  s.add(ui.title('Invoices in *3 clicks*', { size: 's', align: 'center', w: 980 }), { x: 540, y: 285 }).words('rise', 'w:0');
  const S = ls.steps(['Upload', 'Check', 'Send']); s.add(S, { x: 540, y: 400 }).in('w:1', 'rise');
  s.node(S.items[0]).on('"upload"', 'on').on('"check"', 'done');
});
export default [hud, scene('flow', { from: 'w:0' }, s => {
  const A = s.add(ls.app('Billing · New invoice'), { x: 500, y: 960 }).in('w:0', 'zoom-up');
  const f = ls.field('Client'); A.add(f); s.node(f.text).type('"upload"', 'Northwind Ltd.', { cps: 24, caret: true });
  const go = ls.go('Send invoice', 'send'); A.add(ls.row(ls.chip('$1,240'), go));
  const G = ls.guide(s, { x: 990, y: 1560 });
  G.in('w:1').walkTo('"check"', 855, 1135, 0.7).click('"send"', 700, 1135);
  s.node(go).on('"send"', 'press').on('"send"+0.2', null);
  s.camera.focus('"upload"', 520, 820, 1.1, { dur: 0.9 }).reset('"send"+0.4');
})];
```

## Kit API (`/blz/styles/living-screencast/kit.js`)
`app(title, {w, h})` → `{el, slot}` · `heading(md)` · `field(label)` → `{el, text}` · `options([[icon, label, colour]])` →
`{el, opts}` · `chip(md)` · `go(label, icon)` · `row(...kids)` · `panel(title, [[colour, label]])` ·
`steps(labels)` → `{el, items}` · `result({title, dur, from, via, to})` (animate `--p`) · `ripple(s, x, y, at)` ·
`guide(s, {x, y, size, color})` → `{walkTo(at, x, y, dur), click(at, x, y), wave(at), in(at), node}`.
Engine helpers: `s.camera.focus(at, x, y, zoom, {dur})`, `s.camera.reset(at)`.

## Do / Don't
- Do keep one action per beat and let Blip arrive just before the word that names the action.
- Do keep the window inside x 70-930 so the right-hand app buttons never cover it.
- Don't add a second cursor next to Blip; don't zoom past 1.12; don't fill the window with fake dense UI.

---

