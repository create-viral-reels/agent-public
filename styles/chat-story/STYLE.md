# /chat-story · Chat Story (style 42)

> A story told as a phone chat. Messages pop up one by one, the typing dots bounce, voice notes play, photos arrive,
> ticks turn blue when read, a notification drops in from the top, and the twist lands in the last message.
> An original messenger design (warm doodle wall, orange "me" bubbles, white "them" bubbles).

**Best for:** relatable stories and skits, family and friends moments, customer stories and testimonials, scam warnings
("this message cost him ₹50,000"), dating, roommate and office stories, "my boss texted me", product discovery stories,
short fiction with a twist.
**Avoid for:** data-heavy explainers, luxury, anything that needs big visuals.
**Look at first:** `reference/sheet.jpg`, `reference/preview.mp4`.

## Look
- **The phone (`ch.phone(s, {name, avatar, status})`):** big and centred (860 × 1300, kept inside the app's safe area: y 220-1520), navy header with the contact's
  initials avatar, name and status ("online" / "typing…" / "last seen …"), the chat wall, an input bar.
- **Messages:** `ch.say(s, P, at, text, {from: 'me'|'them', time, read, react})` (them = white left, me = orange right,
  *emphasis* coloured), `ch.typing(s, P, at, dur)`, `ch.voice(s, P, at, {dur})`, `ch.photo(s, P, at, {icon, color,
  caption, src})`, `ch.day(s, P, at, 'Today')`, `ch.status(s, P, at, 'last seen 2 min ago')`.
- **Outside the phone:** `ch.banner(s, at, {title, text, icon})` drops a notification over the top of the frame
  (payment debited, a missed call, a new message from someone else), `ch.title(md)` for a hook card.
- Emoji work (system emoji fonts). Names and messages can be in any language (Hinglish, Hindi, Tamil ...).

## Motion
- New messages `msg-in` (spring up from the bottom); older ones scroll up by themselves. The header switches to
  "typing…" while the dots bounce. Ticks turn blue on `read`. Voice notes fill as they play.
- One scene per chat; cut to a second chat (another contact) with `slide-up`. Pacing: one message per spoken line.

## Signature moves (use 3+ per reel)
1. Typing dots → the reply lands exactly on the spoken line.
2. A voice note playing while the narrator explains what it says.
3. A notification dropping in over the chat (the twist: "₹50,000 debited", "Boss: call me NOW").
4. A photo message as the reveal.
5. The read ticks turning blue on the awkward silence.

## Visual vocabulary: any topic as a chat
| story beat | show it as |
|---|---|
| a question / a problem | the other person asks it, after typing dots |
| advice, a tip, a lesson | a long white message with the key words *emphasised*; the narrator reads it |
| a decision | "me" replies, the ticks turn blue |
| proof / a result | a photo message (or a screenshot via `src`) |
| a twist / warning / payment | `ch.banner` dropping over the chat |
| a second person | a second scene with another `ch.phone` (another name and colour) |
Write the chat the way people really text in the reel's language (Hinglish spelling, short lines, emoji). Keep each
message under ~12 words. Research the topic (real scam patterns, real prices) so the chat feels true.

## Captions
Off: the messages ARE the captions. The narrator voices them (or only narrates around them).

## Sound
Voice: natural storyteller reading the chat, small pauses before replies (x1.0-1.05). Music: `lofi` at -23 dB. Sounds:
`bubble` for incoming, `swipe` for sent, `ding` for notifications, `type` under typing dots, `tick` for read.

## Scene recipe
```js
import { scene } from '/blz/engine/index.js';
import * as ch from '/blz/styles/chat-story/kit.js';
export default [scene('chat', { from: 'w:0' }, s => {
  const P = ch.phone(s, { name: 'Rahul (Office)', avatar: 'R', status: 'online' });
  ch.typing(s, P, 'w:0', 0.8);
  ch.say(s, P, '"bro"', 'Bro, did you get the *bonus* mail?');
  ch.say(s, P, '"no"', 'No?? What mail', { from: 'me', read: '"opened"' });
  ch.banner(s, '"debited"', { title: 'Bank', text: '₹50,000 debited', icon: 'alert' });
})];
```

## Kit API (`/blz/styles/chat-story/kit.js`)
`phone(s, {name, avatar, color, status, x, y, scale, input})` → `{node, list, status, screen}` · `say(s, P, at, md, {from, time, read, react, sfx})` ·
`typing(s, P, at, dur, {status})` · `voice(s, P, at, {from, dur, play, bars})` · `photo(s, P, at, {from, icon, color, color2, caption, src})` ·
`day(s, P, at, text)` · `status(s, P, at, text)` · `banner(s, at, {title, text, time, icon, y, until})` · `title(md)` · IN preset `'msg-in'` ·
colours `ORANGE NAVY BLUE GREEN`.

## Do / Don't
- Do time every message to the line that speaks it; keep 4-8 messages per phone.
- Don't copy a real messenger's logo, colours or exact UI; don't put real people's names or numbers in scam stories.

---

