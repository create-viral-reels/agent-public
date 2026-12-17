---
name: create-viral-reels
description: Make a finished 1080x1920 vertical reel (Instagram Reels / YouTube Shorts) with the Create Viral Reels engine (`cvr-reel`) - pick a style, write a punchy 20-45 s script in Hinglish, Hindi or English, render the mp4 with captions, music, optional ElevenLabs voice-over, .srt and cover. Use when the user asks to make, render, redo or tweak a reel, short or vertical video, or asks which reel styles exist.
allowed-tools: Bash(cvr-reel:*), Read, Write, Edit
---

# Create Viral Reels

You make reels with our own engine through one command, `cvr-reel` (on PATH inside this environment; full path
`~/Library/Application Support/CreateViralReels/bin/cvr-reel`). Every command prints **JSON lines**. Never install
anything, never download fonts, music, images or browsers: everything the engine needs is already local.

Engine docs if you need detail: `~/Library/Application Support/CreateViralReels/engine/` - `README.md`,
`docs/REEL-SPEC.md` (reel.json + script format), `styles/<id>/STYLE.md` (each style's layouts and tips).

## 1. Understand the ask

Get (or sensibly assume, then state your assumption): topic, language (`hi` for Hindi/Hinglish, `en` for
English), length (default 30 s; keep 20-45 s), tone, and the creator's handle for the CTA if they gave one.
Ask at most one short question, only if the topic itself is missing.

## 2. Pick a style

```bash
cvr-reel styles            # one {"event":"style","id":...,"name":...,"tag":...,"mood":...} line per READY style
```

Only use ids from this list (other folders under `styles/` may still be under construction). To compare
candidates, read `engine/styles/<id>/style.json` fields `best`, `avoid`, `topics`, `feel`, `india`, or the
style's `STYLE.md`. Match topic and feel; prefer `india: true` styles for Indian audiences when they fit.
Typical picks (check they are in the list):

| content | styles |
|---|---|
| money, SIP, savings, markets | `paisa-ledger`, `headline-slam` |
| hot take, myth-busting, motivation | `headline-slam`, `caption-storm` |
| cricket / sports | `boundary-board`, `matchday-card` |
| explainer, how-to, education | `whiteboard-wala`, `clean-slate` |
| tech, AI | `night-circuit`, `prompt-pane` |
| festival greeting (Diwali etc.) / Holi | `rangoli-burst` / `gulaal-splash` |
| food, recipe | `tadka-cards` |
| news update | `ticker-desk` |
| story, history | `inkwell-edition`, `sepia-archive` |
| calm, wellness, quotes | `aura-drift` |
| kids | `crayon-club` |

If the user names a style, use it. Tell the user which style you picked and why in one line.

## 3. Write the script

Write in the user's language and register: Hinglish in Roman script (default for Indian creators), Hindi in
Devanagari, or plain English. Rules:

- **Line 1 is the hook** - a bold claim, number, question or "stop doing X". It must work with the sound off.
- Then 3-5 **beats**, one idea each, separated by a **blank line** (each beat becomes a scene).
- Short spoken sentences. About 2.3 words per second: 30 s ~ 65-75 words, 45 s ~ 100 words.
- Use concrete numbers (₹, %, lakh, crore, runs, years) - the director turns them into animated stats.
- Mark 1-2 key words per beat with `*asterisks*` (highlighted on screen and in captions).
- Last beat is the **CTA**: save / share / follow (with the handle if known), or comment a keyword.
- Optional markup: `[layout: list]` or `[kind: stat|list|quote|question|cta]` at the start of a beat; a beat
  starting with `>` is a quote; `#` lines are comments.

Example (Hinglish, ~30 s):

```
Sirf *₹5,000* mahina. Aur 20 saal baad aap crorepati ban sakte ho.

Isko kehte hain *compounding*. Paisa paise ko kamata hai, har saal.

12% return pe ₹5,000 ki SIP 20 saal mein lagbhag *₹50 lakh* ban jaati hai.

Teen rules: jaldi shuru karo, kabhi mat roko, har saal badhao.

Save karo aur follow karo aur bhi money tips ke liye.
```

Show the script to the user before rendering only if they asked to review it; otherwise go ahead.

## 4. Render

Work in `videos/<slug>/` (relative to the workspace; `<slug>` = short kebab-case topic). Save the script as
`videos/<slug>/script.txt`, then:

```bash
cvr-reel make --style <id> --script videos/<slug>/script.txt --out videos/<slug> \
  --lang hi --len 30 [--music <mood>] [--voice-id <elevenlabs voice id>] [--name <file-stem>] [--draft]
```

- `--lang hi` for Hindi/Hinglish, `en` for English. `--len` = target seconds.
- `--music`: `calm upbeat epic lofi festive tense corporate hype inspiring playful dramatic` (default: the style's).
- `--draft` = fast 540x960 preview; omit it for the final 1080x1920. A final 30 s reel takes a few minutes.
- Voice: only with `--voice-id` **and** a configured ElevenLabs key (file `state/elevenlabs.key` in the
  CreateViralReels folder, or env `CVR_ELEVENLABS_KEY`). Never ask the user to paste a key into the chat and
  never print, echo or write a key yourself. Without a key the reel renders without voice, with music and
  timed captions; a `{"event":"warn"}` line says so - tell the user.
- Run it in the foreground; it can take several minutes. Don't start two renders at once.

Output, line by line:

- `{"event":"progress","stage":"new|voice|render|mix|export","pct":..}` - just progress.
- `{"event":"warn",...}` - continue, but mention it to the user.
- `{"event":"error","ok":false,"error":"..."}` + exit code 1 - see step 5.
- Last line `{"event":"result","ok":true,"video":...,"srt":...,"cover":...,"duration":..,"voice":..,"mood":..}`.

## 5. When something fails

Read the `error` text and fix the cause, then re-run once:

- unknown style -> pick an id from `cvr-reel styles`.
- script file not found -> check the path (paths are relative to the current folder).
- ffmpeg / chromium / font problems -> run `cvr-reel doctor`, report the failing `check` lines to the user.
  Do not try to install or repair the runtime yourself.
- A style-specific render error -> try a similar ready style and say you switched.

If it fails twice, stop and report the exact error line.

## 6. Tweaks without re-writing

`make` (re)creates `reel.json` from the script. For visual tweaks, edit `videos/<slug>/reel.json` instead
(scene `elements[].text`, `layout`, `tone`, `music.mood`/`volume`, `captions`, `styleOverrides.palette`; see
`docs/REEL-SPEC.md` and the style's `STYLE.md`), then run the steps, not `make`:

```bash
cvr-reel voice  videos/<slug>          # only if script/voice changed
cvr-reel render videos/<slug> --final  # without --final it renders a draft
cvr-reel mix    videos/<slug>
cvr-reel export videos/<slug>
```

If the script itself changes, update `script.txt` and run `make` again.

## 7. Report

Give the user, from the result line: the mp4 path, the .srt path, the cover image path, duration, style, voice
(`elevenlabs` / `none`) and music mood. Offer a next step (different style, voice, shorter cut). Also give a
ready-to-post caption (2-3 lines in the same language) and 5-8 relevant hashtags.

## Content rules

- Original scripts only. Do not copy other creators' scripts or captions word for word.
- Do not impersonate or put words in the mouth of real people (celebrities, politicians, cricketers). Facts
  about public figures are fine; fake quotes and fake endorsements are not.
- No third-party logos, brand marks, copyrighted songs, film dialogues or footage. Music and SFX come from the
  engine only; images only if the user supplies their own (`bg: {"image": ...}` in reel.json).
- Money, health and legal reels: no guaranteed returns or cures; add "not financial advice" / "consult a
  doctor" style wording where it fits. Keep numbers realistic and say they are approximate.
- No hate, harassment, sexual content, or misleading news. Refuse politely and suggest a safe angle.
