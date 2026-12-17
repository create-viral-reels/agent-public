# /rupee-cards · Rupee Cards (style 37)

> Warm peach pages where a money story turns into clean cards: a salary alert, a big orange ₹ amount that counts up
> in lakh style, a gold rupee that flips in, app-vs-app price cards, a calculator and a green "Saved ₹50" pill.
> Two-tone headlines: cocoa words with one orange word.

**Best for:** personal finance and saving money, salary and budgeting stories, price comparisons, "how I spent my first
salary", money tips for students and families, EMI / SIP / UPI / credit-card explainers, offers and discounts, turning
a talking-head money video into motion graphics (`rc.face` keeps the creator in a corner).
**Avoid for:** luxury and glamour (use luxe-noir), action and hype (use acid-beat), stories without numbers.
**Look at first:** `reference/sheet.jpg`, `reference/preview.mp4`.

## Look
- **Page:** peach `#FFF1E6` with a soft white glow in the middle. Lots of air: one idea per screen.
- **Cards:** white, 34 px radius, warm orange shadow. Ink cocoa `#3A1D0E`, accent orange `#F26A1B`, gold `#F5B82E`,
  success green `#15A05A`.
- **Headline (`rc.head`):** Inter 800, centred at y ≈ 430, cocoa with the money word in *orange* (no italics).
- **Amounts (`rc.money`):** huge orange numbers that count up; ₹ and Indian grouping (₹12,34,567) are automatic.
- **Things:** `rc.coin` (gold ₹), `rc.alert` (bank / UPI notification), `rc.app` (made-up app tiles, never real logos),
  `rc.combo` (food / plan cards with a struck old price), `rc.calc` + `rc.pressKeys`, `rc.bar` (budget used),
  `rc.chip` / `rc.saved`, flat food drawings `rc.food('burger'|'fries'|'cola'|'chai'|'pizza'|'thali')`.

## Motion
- Cards and chips enter with `'card-pop'` (soft spring + `pop`); the coin with `'coin-spin'` (flips on its axis, the
  shine sweeps, `coin` sound); headlines rise word by word on the spoken words; amounts count up when said.
- Transition `slide-up` 0.45 s between ideas. Pacing ~1.2 beats/s: calm and clear, like a friend explaining money.

## Signature moves (use 3+ per reel)
1. The amount counts up under a two-tone headline ("When I was earning ₹27,000").
2. A notification card slides in (salary credited, UPI paid, EMI due).
3. The gold rupee flips in, with small chips orbiting it (Rent · Food · Family).
4. Two cards side by side with "vs", the cheaper one in orange, then a green "Saved ₹X" pill.
5. The calculator types the sum, the display lands on the answer.

## Visual vocabulary: showing any money topic
| idea in the script | show it as |
|---|---|
| an income, price, saving, bill | `rc.money` count-up + a one-line label |
| something happened (credited, paid, debited, due) | `rc.alert({title, amount, icon})` |
| choosing between two things (plans, apps, cards, combos) | two `rc.combo` / `rc.app` cards + `rc.vs()` + `rc.saved` |
| "where the money goes" | the coin with 3-4 chips around it; or `rc.bar` per category |
| a calculation (EMI, interest, SIP growth) | `rc.calc` + `rc.pressKeys(..., {result})`, then the big amount |
| a habit or rule ("save 20% first") | headline + `rc.bar({value: 0.2})` + a green chip |
| a warning (hidden fees, late fees) | an alert with `icon: 'alert'`, a red-tinted chip |
| the creator talking | `rc.face(s, 'face', {...})` in the top corner while cards explain |
Research the topic first (real rates, rules and typical prices in India) and say "illustrative" on screen when numbers
are examples. Use made-up brand names (Zaika, Tiffino, PayKart), never real logos.

## Captions
Chunk captions, 4 words, Inter 800 cocoa with the current word in orange, no background, at y 1420. Keep cards and pills above y 1320 while captions show; nothing below y 1540 (the app covers it).

## Sound
Voice: warm, honest storyteller; relatable, not salesy (x1.0-1.05). Music: `lofi` at -22 dB. Sounds: `pop` for cards,
`coin` for the rupee, `tick` for calculator keys, `success` for savings, `swoosh` for transitions.

## Scene recipes
```js
import { scene } from '/blz/engine/index.js';
import * as rc from '/blz/styles/rupee-cards/kit.js';
const salary = scene('salary', { from: 'w:0', to: '"rupee"' }, s => {
  s.add(rc.head('When I was *earning*'), { x: 540, y: 430 }).words('rise', 'w:0');
  rc.money(s, 27000, { x: 540, y: 720, at: '"27,000"', label: 'every month' });
  s.add(rc.alert({ title: 'Salary credited', amount: '₹27,000', time: '9:41' }), { x: 540, y: 1070 }).in('"salary"', 'card-pop');
});
const pick = scene('pick', { from: '"combo"' }, s => {
  s.add(rc.combo({ title: 'Combo 1', price: '₹289', old: '₹329' }), { x: 290, y: 930 }).in('s+0.2', 'card-pop');
  s.add(rc.vs(), { x: 540, y: 930 }).in('s+0.5', 'pop');
  s.add(rc.combo({ title: 'Combo 2', price: '₹239', win: true }), { x: 790, y: 930 }).in('s+0.7', 'card-pop');
  s.add(rc.saved('Saved ₹50'), { x: 540, y: 1250 }).in('"saved"', 'card-pop', { sound: 'success' });
});
export default [salary, pick];
```

## Kit API (`/blz/styles/rupee-cards/kit.js`)
`head(md, {size: 'l'|'m'|'s', w})` · `label(md, {orange})` · `money(s, value, {x, y, at, dur, from, prefix, suffix, label, size})` → node ·
`alert({title, amount, icon, time})` · `chip(md, {tone: 'orange'|'green', icon})` · `saved(text)` · `coin({size, sym})` ·
`ring(size)` · `app({name, price, color, letter, icon})` · `vs(text)` · `food(name, size)` · `combo({title, items, price, old, win})` ·
`calc({value})` → `{el, disp, keys}` · `pressKeys(s, calc, at, keys[], {gap, result})` · `bar(s, {label, right, value, at, x, y})` ·
`face(s, clip, {x, y, w, h, at})` · `brand(text)` · `sparkle(s, x, y, at)` · IN presets `'card-pop'`, `'coin-spin'` ·
colours `ORANGE COCOA GOLD GREEN PEACH`.

## Do / Don't
- Do keep one idea per screen and 2-3 cards maximum.
- Do write amounts the Indian way in the script ("27 hazaar", "2 lakh", "₹1.5 crore").
- Don't use real app or bank logos; don't promise returns; don't fill the page edge to edge.

---

