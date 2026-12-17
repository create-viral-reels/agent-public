# /paper-popup · Paper Pop-up (style 20)

> A real 3D pop-up book: paper layers fold up from the open pages one after another (sky, city, hills, a house,
> trees, grass), a paper sign pops above the roof, a moon and a cloud drop in on threads. Gentle, magical, warm.

**Best for:** stories and origin stories, small businesses, kids and education, travel, culture and history,
bedtime-style narration, "once upon a time" hooks. **Avoid for:** data, tech tutorials, hard-sell ads.
**Look at first:** `reference/sheet.jpg`, `reference/preview.mp4`. Rounded display font: `blz fonts install` (Fredoka).

## Look
- **Desk:** warm paper `#E9DFD0` with soft light, paper texture .25. Title at the top in rounded 900 (*Fredoka* /
  *Nunito*), dark brown, one red word.
- **The book (`pp.book(s, {y})`):** an open book with a red cover, lying tilted back (58°) in CSS 3D at the bottom of
  the frame. Everything else stands on its pages.
- **Layers (`B.layer(content, {depth, h, at, align})`):** flat paper shapes, back to front by `depth` (0 = back edge,
  360 = front). Built-in shapes: `pp.shapes.sky/city/hills/pines/house/grass(h, {seed, color...})` or any element
  (`pp.sign('BAKERY')`, a photo, a ui card). Each casts a soft paper shadow.
- **Hanging pieces (`B.hang(pp.moon() | pp.cloud(), {x, y, at})`):** drop in on a thread and sway.
- **Banner (`pp.banner('Open since 1998')`):** red ribbon at the bottom for the punchline or CTA.
- Palette: night `#1F2550 → #3A2F6B`, greens `#4C9A6A / #2F7552`, cream paper `#F5EEDF`, roof red `#D9534F`, moon `#FFE8A3`.

## Motion
- Layers fold up from flat with a springy `pop` (0.8-1.1 s), one per beat, back to front; signs use `bouncy`.
- A page-flip sound to open; a soft `pop` per layer; `chime` on the banner. Hangers drop with a bounce, then sway.
- Camera: settle from zoom 1.12 (`camera.from`), slow drift. Transition between books: `flip` 0.8 s.
- Pacing: unhurried, 0.9 beats/s; keep the final scene on screen 2+ s.

## Signature moves (use 3+ per reel)
1. The sky backdrop folding up first.
2. Back-to-front layer pops in rhythm with the narration.
3. The sign/name popping above the building.
4. Moon and cloud dropping on threads.
5. Ribbon banner for the payoff.

## Captions
Chunks of up to 4 words, `pop` entrance, at y 1420, in this style's caption look (`--cap-font`, `--cap-ink`, current word `--cap-now` in style.css).
Hide them while a title shows the same words (`s.captions(false, from, to)`); music-only reels: `"captions": {"mode": "off"}`.

## Sound
Voice: warm storyteller, gentle wonder (x0.95-1.0); great with multilingual voices for children's content.
Music: `playful` -20 dB. Sound: `pageflip`, `pop`, `chime`, `sparkle`.

## Adapting it to any topic
Build the **world of the story** in layers. *SaaS origin story:* city (the market), house = "our first office",
sign = product name. *Travel:* mountains + pines + a tent, sign = destination. *History:* use the city layer with
custom colours, banner = the year. For brands, swap the sign for their logo image (with permission).


### Visual vocabulary (any topic)
| beat | show it as |
|---|---|
| the hook, a big claim | the `book` opening with a `banner(text)` |
| a key number | a `sign(text)` with the value |
| a comparison (A vs B) | two `layer`s (city vs village shapes) |
| steps, a list, a process | a `layer` popping up per step |
| proof, an example, a quote | `hang` items swinging in |
| the call to action | `banner('Follow')` |
For India: write in the reel's language (Hindi, Hinglish, Tamil ...), use ₹ with lakh / crore, Indian names, places and everyday situations,
and research real numbers first (`blizmatt/guides/topic-to-visuals.md`).

## Scene recipes
```js
import { scene, ui } from '/blz/engine/index.js';
import * as pp from '/blz/styles/paper-popup/kit.js';
export default [scene('story', { from: 'w:0' }, s => {
  s.add(ui.title('Where *it* all began', { size: 'm', align: 'center', w: 1000 }), { x: 540, y: 260 }).words('pop', 'w:0');
  const B = pp.book(s);
  B.layer(pp.shapes.sky(820), { depth: 40, h: 820, at: 'w:2' });
  B.layer(pp.shapes.hills(280), { depth: 170, h: 280, at: 'w:5' });
  B.layer(pp.shapes.house(330), { depth: 235, h: 330, at: '"office"' });
  B.layer(pp.sign('ACME'), { depth: 236, h: 560, align: 'top', at: '"acme"', ease: 'bouncy' });
  B.hang(pp.moon(), { x: 800, y: 760, at: 'w:12' });
})];
```

## Kit API (`/blz/styles/paper-popup/kit.js`)
`book(s, {y, z})` → `{layer(content, {depth, h, at, dur, ease, align}), hang(el, {x, y, at, sway, period, phase}), stage, world}` ·
`shapes.sky/city/hills/pines/house/grass` · `sign(text)` · `banner(text)` · `moon()` · `cloud()`

## Do / Don't
- Do pop layers back to front and keep colours flat and papery.
- Don't put text on more than one layer; don't use photos as backgrounds; don't move the book.

---

