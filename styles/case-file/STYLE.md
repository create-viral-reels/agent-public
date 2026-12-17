# /case-file · Case File (style 19)

> A detective's dossier on a lamp-lit walnut desk: a manila folder with a halftone portrait, typed fields, redaction
> bars that slam across secrets, clipped notes, red rubber stamps, and pinned evidence linked with red string.

**Best for:** case studies, "why X failed / worked", investigations, myths busted, true stories, competitor
breakdowns, audits. **Avoid for:** cheerful product launches, kids, wellness.
**Look at first:** `reference/sheet.jpg`, `reference/preview.mp4`. Typewriter font: `blz fonts install` (Special Elite).

## Look
- **Desk:** dark walnut grain with a warm lamp pool at the top; heavy vignette, grain .08.
- **Folder (`cf.folder({title, num, rows, portrait, tag})`):** manila with a tab, Anton title + big red file number,
  typed rows (label / value) with dashed rules; a halftone portrait (`cf.halftone(src)`: any photo or screenshot
  becomes dots; `'silhouette'` if none). Use `[secret]` in a value for a redaction bar.
- **Paper bits:** clipped note (`cf.note('Hook comes|*after* 4 seconds')`), polaroids with tape (`cf.polaroid(caption,
  src)`), red pins (`cf.pin()`), red string (`cf.string(s, points, at)`), red stamps (`ui.stamp('Classified')`,
  `'Solved'`, `'Confirmed'`).
- **Type:** headlines *Anton* caps (cream, red for the twist); body *Special Elite* typewriter (IBM Plex Mono fallback).

## Motion
- Folder slides up onto the desk (`slide-up`, `pageflip` sound); papers `drop` in with a slight rotation.
- Redactions slam across (`cf.redact(s, folderNode, at)`); stamps `stamp` + `stamp` sound; photos land with `shutter`.
- Red string draws between pins (0.8-1 s). Transition: `slide-up` 0.55 s (next sheet slides over).
- Pacing: measured, one reveal per sentence; let the stamp breathe.

## Signature moves (use 3+ per reel)
1. The folder landing with the halftone portrait.
2. Redaction bars hiding the answer → later reveal it.
3. A clipped note with the key clue.
4. Evidence board: polaroids + pins + red string.
5. The verdict stamp ("SOLVED").

## Captions
Chunks of up to 3 words, no entrance animation (they cut in), at y 1420, in this style's caption look (`--cap-font`, `--cap-ink`, current word `--cap-now` in style.css).
Hide them while a title shows the same words (`s.captions(false, from, to)`); music-only reels: `"captions": {"mode": "off"}`.

## Sound
Voice: noir narrator, low and measured (x0.95). Music: `tension` -18 dB. Sound: `pageflip`, `stamp`, `type`, `thump`
(redactions), `shutter` (photos).

## Adapting it to any topic
Treat the topic as a **case**: subject, evidence, cause, verdict. *SaaS churn:* subject = "Churned users", evidence =
dashboards (halftone screenshots), verdict = "Onboarding". *Diet myth:* evidence = studies, stamp "BUSTED".
*Competitor teardown:* subject = their landing page screenshot. Use real images only if the user owns them.


### Visual vocabulary (any topic)
| beat | show it as |
|---|---|
| the hook, a big claim | `folder({title, num})` |
| a key number | a pinned `note` with the figure |
| a comparison (A vs B) | two `polaroid`s joined by `string` |
| steps, a list, a process | `string(s, points)` connecting the clues |
| proof, an example, a quote | a `halftone` photo and a `redact` |
| the call to action | `note('Comment CASE')` |
For India: write in the reel's language (Hindi, Hinglish, Tamil ...), use ₹ with lakh / crore, Indian names, places and everyday situations,
and research real numbers first (`blizmatt/guides/topic-to-visuals.md`).

## Scene recipes
```js
import { scene, ui } from '/blz/engine/index.js';
import * as cf from '/blz/styles/case-file/kit.js';
scene('file', { from: 'w:0' }, s => {
  const F = cf.folder({ title: 'Case file', num: '12', rows: [['Subject', 'Churned users'], ['Cause', '[onboarding]']], portrait: 'assets/dashboard.png' });
  const f = s.add(F, { x: 540, y: 980, rotate: -2 }).in('w:0', 'slide-up', { sfx: 'pageflip' });
  cf.redact(s, f, 'w:4');
  s.add(ui.stamp('Classified'), { x: 640, y: 760 }).in('w:8', 'stamp', { sfx: 'stamp' });
});
```

## Kit API (`/blz/styles/case-file/kit.js`)
`folder({title, num, rows, portrait, tag})` → `{el, slot, rows}` · `halftone(src, {w, h, cell, ink, paper})` · `note(text)` ·
`polaroid(caption, src)` · `pin()` · `redact(s, node, at)` · `string(s, points, at, {dur, width})`

## Do / Don't
- Do keep it tactile and warm (paper, tape, lamp); red only for stamps, numbers and string.
- Don't use real people's faces without permission; don't add glossy UI cards or neon.

---

