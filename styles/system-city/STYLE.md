# /system-city · System City (style 51)

> How real Indian systems work, shown in a living 3D city at dusk. A toll plaza with 8 lanes, booths and boom barriers,
> cars that flow and queue, a glass bank tower and a lit skyline, all rendered in the reel with three.js. On top: bold
> white captions with one yellow, green or red word, black pills pinned to 3D objects, white entry tickets, dark list
> boards, a phone SMS, and an "Ise kehte hain" reveal for every concept. A series tag ("SYSTEM DESIGN · 001") sits at
> the top of every frame.

**Best for:** system design explainers (FASTag, UPI, IRCTC Tatkal, food delivery, OTP, ATMs), engineering concepts made
visual (async, idempotency, denylist, cache, queues, rate limits, retries), backend interview topics in Hinglish.
**Avoid for:** emotional stories, people on camera, data-heavy charts.
**Look at first:** `reference/sheet.jpg`; the first episode is `videos/fastag-toll/scenes/index.js` (copy its structure).

## How a reel is built
1. **One world, under everything.** A `layer: 'under'` scene builds the city once (`sc.city(s)`) with the sky, the
   bottom shade and all camera shots. Beat scenes on top only add 2D things (captions, pills, cards).
2. **Camera cuts on the words.** `C.shot('w:N', { pos, look, to: { pos }, fov })`: one shot per beat, hard cut at its
   word, a slow push with `to`. `follow: car` rides with a car; `orbit: 0.03` slowly circles (aerials).
3. **Scripted cars** carry the story: `C.car({ lane, kind, color, keys: [[cue, z, ease], ...], gate: [[cue, 1|0]] })`.
   z is the distance along the road: the barrier line is z 0, a car waiting at the barrier is z 3.6, the bank is z -80,
   the city z -450. Cars drive toward -z. `[cue, null]` hides the car. `gate` opens/closes that lane's barrier.
   kinds: `sedan suv hatch van`.
4. **Traffic** fills every other lane: `C.traffic({ jam: [['w:a', 'w:b']] })`. In a jam window every lane queues back
   from the barriers (the "line waits" shot). A lane with a visible scripted car stays clear of traffic.
5. **Pins**: `C.pin(s, sc.pill('BALANCE *₹0*', { tone: 'r' }), (t) => car.pos(t, 0.9), {anchor, offset})` keeps a
   label above a moving 3D thing. `C.BANK` is the bank's front, `C.laneX(i)`, `C.islandX(i)` give lane positions.

## Shot vocabulary (from the first episode)
| beat | shot |
|---|---|
| hook | low behind the hero car at the barrier; the barrier lifts on the number word |
| "it costs later" | `follow` the hero car down the highway; a pill above it |
| scale ("roz 1 crore") | high aerial of the whole plaza, slow orbit, a counter bottom-left |
| the bad design | high shot behind the queue: `traffic({ jam })` |
| the server / bank side | the bank forecourt from the road, low, slow push; tickets fly in |
| the rule (list, cache) | from above the hero lane: both lanes and the booth, the list board in the top half |
| concept reveal | any calm shot + `sc.kick('IDEMPOTENCY', ...)` bottom-left (kicker in mono yellow) |
| payoff | the hero drives off through an open barrier into the city |

## 2D kit
`sc.tag(series, right)` · `sc.cap('NOT *PAID* YET', { color: 'red'|'green'|'yellow'|'all-green', sub })` ·
`sc.kick(term, { kicker })` · `sc.pill(md, { tone: 'y'|'g'|'r', cls: 'sc-big'|'sc-sm' })` · `sc.ticket({ tag, plaza,
time, id, stamp })` (states `hit` = ID highlighted, `stamp` = red stamp) · `sc.board(title, rows, { sub, foot })` (row
states `hit` red, `dim`, `new`, `ghost`) · `sc.phone({ amt, msg })` · `sc.count(text, sub)` · `sc.end({ kicker, title, sub })`.

## Rules
- Captions sit bottom-left at y 1520 (anchor `bl`), 1-3 words, at most one coloured word. Kickers use the same spot.
- The series tag sits at y 240 (below the app header). The shade (`sc-shade`) goes in the world scene, under captions.
- Keep cameras out of the canopy (y 6.8-7.6 between z -6.5 and 6.5) and away from the booths; check stills.
- Bank shots: from the road side (x 44-58, z -10 to -20), looking at the bank at about y 9.
- Never invent numbers. Illustrative values (₹95, tag numbers, times) are examples, not claims.

## Sound
Music `tension` at -22 dB. `impact` on every kicker, `pop` on pills and cards, `ding` on money and counters, `click`
on barriers, `whoosh` when a card flies or the shot changes place.

---

