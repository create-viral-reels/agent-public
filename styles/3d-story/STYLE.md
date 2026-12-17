# /3d-story · 3D Story (style 49)

> Short HD 3D-animated stories with realistic people, made on your own computer in Blender: the hard-sun, saturated look of
> the 3D story shorts that explain "why ...?" and "what happens if ...?" (bright rooms and a cyan sky, glossy detail, close
> lenses, depth of field). Blender renders each shot at native 1080x1920; the reel puts the shots full screen and adds the
> story layer: punchy captions, labels pinned to things, rings, arrows, counters.

**Needs:** Blender 4.5 LTS with HD people, CC0 textures and a sky. Setup installs everything in one go (below).
**Best for:** "why does ...?" and "what happens if ...?" stories, how things work, body and health facts (checked), history
moments, science, money and life scenarios, safety tips, psychology and habits, mini dramas, myths vs facts, relatable
situations: anything that is better SHOWN with people and objects than told.
**Avoid for:** quick news, data-heavy topics, screenshots, anything that must be ready in minutes (3D renders take time),
crowds (keep it to 1-3 people per shot), running, dancing, sitting down or lying down (the rig does standing poses).
**Look at first:** `reference/sheet.jpg`, `reference/preview.mp4`, the shot scripts in `demo/shots/`.

## 0 · The tools (automatic, once)
1. `node blizmatt/tools/blz.mjs blender doctor`. "ready": go to step 1.
2. Not ready: ask ONE question with the size the doctor printed, e.g. "3D Story needs free 3D tools (Blender 4.5, realistic
   people, textures; about 1 GB, once). Install them now?" Yes: `node blizmatt/tools/blz.mjs blender setup --yes` in the
   background (10-40 minutes, mostly download time; tell the user and keep working). It installs Blender 4.5 LTS in its
   own folder, the MPFB add-on, the MakeHuman CC0 people packs incl. facial expressions, Poly Haven CC0 textures and sky,
   and checks the GPU. An existing Blender is never touched. Interrupted? Run the same command again: it continues.
   No: suggest `filmy-poster`, `chat-story` or `narrator-editorial`. Low on space on C:? Set `BLIZMATT_DATA=D:\Blizmatt`
   (any folder) before the setup.
3. First time on this computer: `node blizmatt/tools/blz.mjs blender bench` (1-3 min) measures seconds per HD frame.
   Before a long render, tell the user the estimate in one line ("the 3D shots take about 25 minutes on this computer").
   No GPU (Intel/AMD integrated graphics): HD falls back to EEVEE (clean but softer light) and is still fine for reels.

## 1 · Plan the story in shots
Research the topic first (`guides/topic-to-visuals.md`), write the script (`guides/scripting.md`), record the voice
(`blz voice`): the word timings decide the cuts. Then one **shot per line**, 2-3.5 s each, cut on the word:

| beat | shot (3D story-short grammar) |
|---|---|
| hook: the strange fact / the question | a medium shot of the person it happens to, slow push-in, the key object in hand or in view |
| the setup: where and who | a wide shot of the room or place (establishing), 1-2 people placed by the rule of thirds |
| the detail that matters | a close-up or macro insert of the object (a cup, a phone, a dot on a shirt), shallow depth of field |
| a conversation, advice, a choice | over-the-shoulder (the near person ~0.9 m from the camera, offset sideways) or two people turned 30-40° to each other |
| "here is why" / how it works | the studio sweep: the object or a body part big in the middle, an x-ray or a glow on the part that matters |
| the reaction / the turn | a close-up of the face: surprised, worried, happy; a hard cut |
| the payoff | low camera (hero angle), cheer / open / proud, a slow orbit; then the CTA |

Keep the same people looking the same in every shot: same name, gender, age, skin, hair, outfit and colours. Indian
names, faces, rooms and props by default (school uniforms, kurta colours, chai, steel tumblers); match the reel's market.

## 2 · Write one shot script per shot (`<project>/shots/<name>.py`)
```python
import sys, os; sys.dont_write_bytecode = True; sys.path.insert(0, os.environ['BLZ3D']); import blz3d as B
B.start(seconds=3)                                     # quality, size and fps come from `blz blender render`
sp = B.room('classroom')                               # home classroom office bedroom kitchen hospital old shop · or B.studio('cyan')
t = B.human('meera', gender='female', age=34, skin='brown', hair='long01', outfit='smart', top='#E8E4DC', bottom='#2E3A55',
            glasses=True, expression='smile', at=(0.3, 1.2, 0), turn=-12)
B.pose(t, 'explain', 1); B.pose(t, 'present', B.sec(1.4))   # poses blend between keys; B.sec(seconds) -> frame
B.face(t, 'surprised', B.sec(2.0))                     # facial expression, keyed
B.talk(t); B.alive(t)                                  # lip sync on the voice + blinks, breathing, head drift (ALWAYS call alive)
cam = B.shot_camera(t, 'medium', side=0.3)            # close medium cowboy full wide · side = metres right/left · low=True hero
B.push(cam, to=0.4)                                    # slow push-in (or B.orbit(cam, 10), or B.move keys)
B.anchor('meera', t, bone='head')                     # where her face is in the reel, frame by frame -> footage/<shot>/anchors.json
B.render()
```
Preview, look, fix, then render (from the workspace):
```bash
node blizmatt/tools/blz.mjs blender render <project> <project>/shots/<name>.py --still 1.5          # one HD frame (20-60 s): LOOK at it
node blizmatt/tools/blz.mjs blender render <project> <project>/shots/<name>.py --seconds 3 --at 4.2 # the shot (background); --at = its start in the reel (lip sync)
node blizmatt/tools/blz.mjs blender check <project>                                              # missing/dark/flickering frames + stills/3d-<shot>.jpg: LOOK
```
`--quality draft` renders a fast low-res EEVEE version to check motion; `--quality ultra` for a hero close-up; `--resume`
continues an interrupted render. Render the shots in the background one after another (not in parallel: one GPU).

## 3 · Polish until it is right (the checklist: look at every still and every `stills/3d-*.jpg`)
- **Hands:** wrists straight (the hand continues the forearm), pointing with a real index finger and a soft elbow, hanging
  hands palm-to-thigh. A hand inside the body or a bent-back wrist: change the pose or `extra={'upperarm01.R': (x, y, z)}`;
  a hand that must touch something (a table, a shoulder, a cheek): `B.reach(t, 'R', point, frame)`.
- **Facing:** a person points or talks toward what they look at: `B.turn(t, degrees, frame)`. A body facing the camera with
  the arm pointing backward looks broken; turn the body or move the target into view.
- **Eyes:** looking down = tilt the head (`B.look(t, pitch=15)`; the lids follow). Never eyes rolled down alone (white above the iris).
- **Life:** every person gets `B.alive(t)`; every speaking person gets `B.talk(t, start, end)` for their lines. A frozen person reads as a mannequin.
- **Light:** nothing clipped (white tops are capped automatically; keep any white object at about #D8D8D8), faces lit (turn the
  person toward the window or the key light), black details stay black (`B.ink()` material). Too dark: `B.start(exposure=-0.6)`.
- **Framing:** heads in the upper 60% of the frame (captions sit at y about 1230-1350 of 1920: keep faces off that band);
  nothing important within 70 px of the left/right edges; 1-3 people; one focal point per shot.
- **Depth:** `dof=` on the camera (shot_camera does it): the subject sharp, the background soft. Close lenses (35-55 mm).
- **Explain inside the 3D:** glows live in the object's own material (`B.glow(obj, '#7CFF6B', keys=[(1, 0), (B.sec(1), 1)])`),
  x-ray shells for hidden parts (`B.xray(obj)`), marks on clothes as decals (`B.decal(outfit, (x, y, z), radius=0.02)`).
  Never a flat transparent sheet over things (it renders grey).
- **Glass and water:** build glasses, bottles and jars with `B.lathe` (rims stay crisp) and `B.glass()`, water as a slightly
  smaller closed `B.lathe` inside; put something bright behind glass (a window, a light wall) so it reads as clear.
- **Consistency:** the same person keeps the same build, clothes and colours in every shot; props stay where they were.
- `blz blender check` shows no ✗ (missing, dark or flickering frames); read its notes on bright areas.

## 4 · Compose the reel (the story layer)
```js
import { scene } from '/blz/engine/index.js';
import * as ds from '/blz/styles/3d-story/kit.js';
export default [
  scene('hook', { from: 'w:0', to: '"why"' }, s => {
    ds.shot(s, 'hook');                                                     // the rendered footage, full screen, slow push
    s.add(ds.pill('THE DOT', { dot: 'red' }), { x: 640, y: 760, z: 9 }).in('w:2', 'pop');   // a label beside the subject (x, y from anchors.json)
  }),
  scene('why', { from: '"why"' }, s => {
    ds.shot(s, 'studio'); ds.ring(s, '"brain"', 540, 900, { size: 260 }); ds.punch(s, 's');
  }),
];
```
- Captions: the reel's word-timed captions in the story-short look (big white words, the key word on a lime box). Mark key
  words in script.txt with `*asterisks*`. Keep `ds.say` titles and captions from showing at the same moment.
- Labels and rings sit beside what they name: read `footage/<shot>/anchors.json` (x, y per frame in reel pixels) or the
  positions printed by the render, and place `ds.pill` / `ds.ring` / `ds.arrow` 60-120 px from that point, never on a face.
- Hard cuts between shots (`cut`), one marker per shot landing on its word, a `ds.punch` on the turn of the story.

## Signature moves (use 3+ per reel)
1. A slow push-in on a person while the hook question is spoken.
2. A macro insert of the key object with shallow depth of field.
3. The studio sweep "lesson" shot: the object big, an x-ray or glow on the part that matters, a pill label beside it.
4. A close-up reaction (surprised / worried / happy) on a hard cut with `ds.punch`.
5. The payoff from a low camera with a slow orbit, and a counter racing to the number.

## People (`B.human`)
`gender` male | female · `age` 8-85 · `skin` light | medium | brown | dark | deep (Indian looks: brown, medium) · `hair`
men short02 short01 short04, women long01 ponytail01 braid01, afro01 (bob01, bob02 and short03 hang over one eye; None = bald)
· `hair_color` black dark brown auburn blonde grey white or '#hex' · `outfit` casual tee kid school smart office sport work
uniform (smart/office = a suit with formal shoes; the women's sport outfit is a crop top with leggings: use casual for a
covered look) · `shoes` 'boots', 'formal' or a MakeHuman name (the outfit picks good ones) · `top` / `bottom` '#hex' recolours
the upper / lower garment (a suit keeps jacket, shirt and tie apart) ·
`glasses` True · `expression` neutral smile happy focused thinking worried sad surprised shocked angry disgust proud ·
`face` [('chin-prominent-incr', 0.3), ...] MakeHuman face shapes for a distinct face · `height` `weight` `muscle` 0-1 · `at` `turn`.
**Poses:** idle stand wave point shrug explain think cheer hips open fist phone cup facepalm present stop arms_crossed
(`B.pose(t, name, frame, extra)`; `cup` = a cup, glass or chai tumbler held at the chest: build the object with its origin at
mid-height, then `B.hold(t, obj, 'R', offset=<its radius>)`), `B.point_at(t, (x, y, z), frame)`, `B.turn(t, deg, frame)`, `B.look(t, yaw, pitch, frame)`,
`B.gaze(t, target)`, `B.lean(t, deg, frame)`, `B.face(t, expr, frame)`, `B.talk(t, start, end)`, `B.alive(t)`, `B.hold(t, obj, 'R')`,
`B.fingers(t, 'R', 'point'|'fist'|'open'|'grip'|'pen'|'relax', frame)`, `B.walk_to(t, at, f0, f1)` (a short slide; hide the feet),
`B.reach(t, 'R', at, frame, shape='open')` puts a hand exactly on a spot (a table top, a friend's shoulder; `B.body(t)` gives
`chin`, `chest`, `head` and the axes `lft`, `fwd`, `up`, e.g. `B.reach(t, 'L', B.body(t)['chest'] + B.body(t)['fwd'] * 0.1, 1)`).
People face the camera (-Y); +X is the frame's right; they stand on z 0; eye level is about z 1.5 (adults).

## Places and props
`B.studio(color)` cyan blue teal warm yellow white pink dark or '#hex' · `B.room(kind, wall, floor, window, furnish, sun, shafts)`
returns spots (`back_y`, `left_x`, `right_x`, `window`) · props (at = floor point, turn in degrees): `sofa table desk chair
shelf board(text=...) bed counter plant lamp picture laptop phone cup book crate`, kitchen `stove cooker cabinets` (the
kitchen room already has a gas stove with a pressure cooker, wall cabinets and a counter under the window). Anything else: build it from `B.box B.cyl
B.sphere B.lathe B.torus B.text3d` with `B.mat`, `B.pbr('wood_table_worn' | 'worn_planks' | 'blue_plaster_weathered' |
'fabric_pattern_07' | 'brown_leather' | 'dry_ground_01' | 'distressed_painted_planks' | 'blue_metal_plate')`, `B.glass`,
`B.glossy` (shiny painted objects), `B.metal_paint`, `B.emit`, `B.ink`. Real sizes in metres (a cup is 0.09 tall). Group the
parts of a thing under `B.empty(name)` (`part.parent = group`) to move, hold or scale it as one. Animate anything with
`B.key(obj, 'location' | 'scale' | 'rotation_euler', frame, value)` (two keys = a smooth change) and `B.show_between(obj, f0, f1)`.
Lights beyond the built-ins: `B.light_area(name, at, aim, watts, size)`, `B.light_sun(...)`.

## Camera
`B.shot_camera(t, 'close'|'medium'|'cowboy'|'full'|'wide', side, height, lens, dof, low)` · `B.camera(at, look_at, lens, dof)`
· `B.move(cam, frame, at, look_at)` (two keys = a move) · `B.push(cam, to)` · `B.orbit(cam, degrees)`. Over-the-shoulder: the
near person 0.9 m in front of the camera and 0.3-0.4 m to the side, the far person in focus.

## Render quality and time
| quality | what | typical time per frame |
|---|---|---|
| `draft` | EEVEE, 540x960: check motion | 1-2 s |
| `hd` (default) | Cycles on the GPU, native 1080x1920, denoised: the reel | 8-30 s (GPU) |
| `ultra` | more samples, 4K textures: hero close-ups | 2x hd |
Shots render at 24 fps (cinematic; the reel plays them in time). A 30 s reel of 3D shots is about 720 frames: on a typical
gaming laptop GPU 1.5-4 hours, run in the background while you build the reel's 2D layer. Tell the user the estimate first.

## Sound
Voice: a calm, curious storyteller with short sentences, slightly fast (x1.1-1.2). Music: `tension` at -21 dB. Sounds: `whoosh`
on cuts, `impact` with `ds.punch`, `riser` into the payoff (`end: true`), `heartbeat` for suspense, `ding` on the number, `pop` on rings.

## Kit API (`/blz/styles/3d-story/kit.js`)
`shot(s, name, {at, start, rate, push, from, dur, dim})` · `say(md, {size, look: 'box'|'outline'})` · `pill(md, {dot})` ·
`label(md, {color})` · `chip(md)` · `count(text)` · `ring(s, at, x, y, {size, until})` · `arrow(s, at, x0, y0, x1, y1, {bend, color, dur, until})`
· `punch(s, at, {flash, zoom, sound})` · `confetti(s, at, o)` · IN preset `'punch'`. Blender side: `blizmatt/blender/blz3d.py`
(the API above; the library is in `blizmatt/blender/hd/`) and `node blizmatt/tools/blz.mjs blender doctor | setup | bench | render | check`.

## Troubleshooting
| symptom | fix |
|---|---|
| "MPFB add-on is not installed" | `blz blender setup --yes` |
| a person is missing an expression | the faceunits01 pack is missing: `blz blender setup --yes` |
| plain grey walls / no wood grain | the CC0 textures are missing: `blz blender setup --yes` |
| very slow renders | `blz blender doctor` shows the GPU; close other apps; draft for checks, hd only for the final |
| "Blender rendered no frames" + a Python error | the shot script has a bug: the message names the line |
| out of GPU memory | fewer people and props per shot, `--quality hd` (not ultra), close other GPU apps |
| a render stopped half way | the same command with `--resume` |

## Do / Don't
- Do preview one HD still of every shot before rendering it; fix framing, hands and light first: it saves an hour.
- Do keep shots short (2-3.5 s) and reuse a shot with `ds.shot(s, name, {start, rate})` (slow motion) instead of rendering more.
- Don't copy a real channel's characters, intro, mascot or exact scenes; make your own people, places and stories.
- Don't show real brand logos or real people's faces; no gore (keep accidents and blasts off screen).

---
*Human models: MakeHuman / MPFB asset packs (CC0). Textures and sky: Poly Haven (CC0). Blender is free software (GPL), installed by the user.*

