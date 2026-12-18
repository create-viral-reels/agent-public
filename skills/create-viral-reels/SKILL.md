---
name: create-viral-reels
description: Make a finished 1080x1920 vertical reel (Instagram Reels / YouTube Shorts) with the Create Viral Reels engine (`cvr-reel`) - pick a style, write a punchy 20-45 s script in Hinglish, Hindi or English, render the mp4 with captions, music, optional ElevenLabs voice-over, .srt and cover. Use when the user asks to make, render, redo or tweak a reel, short or vertical video, or asks which reel styles exist.
allowed-tools: Bash(cvr-reel:*), Read, Write, Edit
---

# Create Viral Reels

You make reels with our own engine through one command, `cvr-reel` (on PATH inside this environment; full path
`~/Library/Application Support/CreateViralReels/bin/cvr-reel`). Every command prints **JSON lines**. Never install
anything, never download fonts, music, images or browsers: everything the engine needs is already local.

Note: the 52 reel templates in the panel (CVR Studio, `engine/studio`) do not use `cvr-reel make`. The Mac
agent renders them with its own render job. `cvr-reel styles` lists only the styles of our own engine.

Engine docs if you need detail: `~/Library/Application Support/CreateViralReels/engine/` - `README.md`,
`docs/REEL-SPEC.md` (reel.json + script format), `styles/<id>/STYLE.md` (each style's layouts and tips).

## 1. Understand the ask

First run `cvr-reel prefs`. It prints the creator's saved brand (handle, CTA, colours) and their standing
instructions (`rules`). Follow every rule in every reel unless the user asks otherwise for this one reel.
When the user says something meant for every reel ("always…", "from now on…", "never…", "my handle is…"), save it:
`cvr-reel prefs add "<the rule, short, in their words>"`, or a brand field with
`cvr-reel prefs set handle|cta|name|website|bg|ink|accent|accent2 <value>`. Confirm in one line. Never save keys or
passwords there (the engine refuses them anyway). One-off wishes are not saved.

Get (or sensibly assume, then state your assumption): topic, language (`hi` for Hindi/Hinglish, `en` for
English; `cvr-reel langs` lists the others: mr gu bn ta te kn ml pa or), length (default 30 s; keep 20-45 s), tone, and the creator's handle for the CTA if they gave one.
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
Devanagari, plain English, or another Indian language in its own script the way people speak it on reels.
For mr, gu, bn, ta, te, kn, ml, pa and or, tell the user two things: the on-screen labels still wait for a native
speaker's review, and the ElevenLabs voice for that language is not tested yet (listen before posting).

User clips: `cvr-reel footage add videos/<slug> <clip.mp4> --id <id>` (mp4/mov/webm, 60 s and 200 MB max), then
start a beat with `[clip: <id> 2.0-6.5]` (trim optional; add ` audio` to keep the clip's sound). That beat shows
the clip full-bleed with the text on top. Only use clips the user owns or may use.

Rules:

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
  --lang hi --len 30 [--music <mood>] [--voice-id <elevenlabs voice id>] [--name <file-stem>] [--draft] \
  [--brand saved]
```

- `--brand saved` puts the saved handle and CTA on the end card and uses the saved colours (bg, ink and accent
  together) as the palette. Use it whenever `cvr-reel prefs` shows a brand.

- `--lang hi` for Hindi/Hinglish, `en` for English, or a code from `cvr-reel langs`. `--len` = target seconds.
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
- `{"event":"error","ok":false,"error":"..."}` + exit code 1 - see step 6.
- Last line `{"event":"result","ok":true,"video":...,"srt":...,"cover":...,"duration":..,"voice":..,"mood":..}`.

## 5. Look, check, fix

`make` checks the reel at the end. The result line has `check: {ok, score, errors, warns, sheet, report}`:
safe area, text overflow, captions over text, hook readable at 1 s, black or frozen frames, length, speech rate and
loudness. Then:

1. Read `check.sheet` (one still per scene). Look at it like a viewer: is the hook readable, is anything cut off,
   overlapping, too small, too empty or too busy?
2. For a closer look at any moment: `cvr-reel stills videos/<slug> 0.5 3 7.2` (writes `stills/sheet.jpg`).
3. Fix each error (and each warning you agree with) in `videos/<slug>/reel.json`, then run the steps in section 7
   and `cvr-reel check videos/<slug>` again.

Do at most 2 rounds. If a warning is deliberate, say which and why in your report.

## 6. When something fails

Read the `error` text and fix the cause, then re-run once:

- unknown style -> pick an id from `cvr-reel styles`.
- script file not found -> check the path (paths are relative to the current folder).
- ffmpeg / chromium / font problems -> run `cvr-reel doctor`, report the failing `check` lines to the user.
  Do not try to install or repair the runtime yourself.
- A style-specific render error -> try a similar ready style and say you switched.

If it fails twice, stop and report the exact error line.

## 7. Tweaks without re-writing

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

## 8. Report

Give the user, from the result line: the mp4 path, the .srt path, the cover image path, duration, style, voice
(`elevenlabs` / `none`), music mood and the check score. Offer a next step (different style, voice, shorter cut). Also give a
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
