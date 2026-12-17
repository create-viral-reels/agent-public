# /blizmatt-glass · Blizmatt Glass (style 03, the house style)

> Warm black, one orange glow, dark frosted glass that really blurs the light behind it, Inter with *Instrument
> Serif italic on the words that sell*. Premium, calm, persuasive. No shake, no flashes, no confetti.

**Best for:** product ads, offers and launches, SaaS and AI tools, digital products, "how it works" in 3 layers,
price reveals. **Avoid for:** playful kids content, hand-made crafts (use /blizmatt-sketch), news.
**Look at first:** `reference/sheet.jpg`, `reference/preview.mp4`.

## Look
- **Ground:** `#0E0B09` with an orange light pool at the bottom, slow rotating light rays and soft blurred orange/amber
  orbs (`bg.glow(s)`): this is what the glass blurs, so call it in every scene.
- **Type:** *Inter* 800 cream `#FFF4EC`, tight; the selling word in *Instrument Serif* italic orange `#FF8A4C`
  (`*Five*`). Mono caps label `bg.mono('Blizmatt · studio')`.
- **Glass:** `bg.glass({title})`: brown-black translucent gradient, 34 px backdrop blur, 1.5 px warm hairline,
  radius 36, deep shadow. Pills/chips are glass too. Buttons: orange gradient with an orange bloom shadow.
- **Signature props:** isometric exploded layer stack (`bg.stack(['Script','Voice','Motion','Music'])`, top layer glows
  orange), status tags with a green dot (`bg.tag('voice recorded')`), cream receipt with a "Cancelled" stamp
  (`bg.receipt`), struck old price + big new price (`ui.price`), Download/Get button with a hand cursor click.
- **One accent only:** orange. Green dots only for "done" status.

## Motion
- Gentle springs: `rise` (60-120 px) and `fade`; layers explode upward in z (`node.to(at, {z: i*120})`).
- Transitions: `blur` 0.45 s. Camera: none or a slow 1.03 push. **Never** shake, flash or burst (brand rule).
- Pacing: confident, a reveal every 0.8-1.2 s; price and CTA get 1.5 s each.

## Signature moves (use 3+ per reel)
1. Exploded isometric stack of what the product does, with status tags popping around it.
2. The old way's receipt sliding up and getting "Cancelled".
3. Glass card checklist ticking in orange.
4. Struck price → new price with a warm glow.
5. Hand cursor pressing the orange CTA.

## Captions
3-word chunks, `rise`, cream Inter 800 56 px, current word orange, y = 1520.

## Sound
- Voice: confident, warm, persuasive (x1.05). Music: `warm-pulse` -19 dB. Sound: `whoosh-soft` (stack), `tick`
  (checks), `stamp` (cancelled), `chime` (price), `click` (CTA). No impacts.

## Adapting it to any topic
Show **what the product replaces → what it is (layers) → what it costs → the action**. *SaaS dashboard:* stack =
Data / Insights / Alerts / Reports; receipt = the analyst hours it saves. *Course:* stack = Lessons / Templates /
Community / Support. *Coaching:* stack = Plan / Calls / Tracking / Results.


### Visual vocabulary (any topic)
| beat | show it as |
|---|---|
| the hook, a big claim | a `glass` card with the claim over the `glow` |
| a key number | a `receipt` with the total, or a `mono` figure in glass |
| a comparison (A vs B) | two `glass` cards side by side, a `tag` on the winner |
| steps, a list, a process | `stack(labels)` building layer by layer |
| proof, an example, a quote | a `receipt` of what you get, or a screenshot inside `glass` |
| the call to action | `tag('Link in bio')` |
For India: write in the reel's language (Hindi, Hinglish, Tamil ...), use ₹ with lakh / crore, Indian names, places and everyday situations,
and research real numbers first (`blizmatt/guides/topic-to-visuals.md`).

## Scene recipes
```js
import { scene, ui } from '/blz/engine/index.js';
import * as bg from '/blz/styles/blizmatt-glass/kit.js';
scene('what', { from: 'w:0' }, s => {
  bg.glow(s);
  s.add(ui.title('One studio.|*Five* subscriptions gone.', { size: 'm', align: 'center', w: 1000 }), { x: 540, y: 520 }).words('rise', 'w:0');
  const st = bg.stack(['Script', 'Voice', 'Motion', 'Music']); s.add(st, { x: 540, y: 1260 }).in('w:4', 'fade');
  st.layers.forEach((l, i) => s.node(l).from(s.w(4) + i * 0.12, { z: -300, opacity: 0 }, { dur: 0.7 }).to(s.w(7), { z: i * 120 }, { dur: 0.8 }));
});
scene('price', { from: 'w:20', tr: 'blur' }, s => {
  bg.glow(s);
  s.add(ui.price({ was: '$49/mo', now: '$29', note: 'one time' }), { x: 540, y: 1000 }).in('w:20', 'pop', { sfx: 'chime' });
  const b = s.add(ui.button('Get it now', { iconRight: 'arrow-right' }), { x: 540, y: 1300 }).in('w:22', 'rise'); b.on('w:24', 'press');
});
```

## Kit API (`/blz/styles/blizmatt-glass/kit.js`)
`glow(s, {rays, orbs, orbAlpha, y})` · `glass({w, title, pad})` · `stack(labels, {icons})` → `{el, layers}` ·
`receipt(title, [[label, value]...], total)` · `tag(text)` · `mono(text)`

## Do / Don't
- Do call `bg.glow(s)` in every scene so the glass has light to blur.
- Do put the serif italic only on the word that sells; keep everything else Inter.
- Don't shake, flash, burst or use confetti; don't add a second accent colour.

---

