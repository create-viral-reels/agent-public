# Create Viral Reels: Mac agent

The Mac agent for [Create Viral Reels](https://github.com/create-viral-reels/saas). It runs on the creator's
Mac, pairs with a Create Viral Reels server and does the work that needs the creator's own machine and Claude
login: rendering reels (CVR Studio templates) and carousels with our engine, HyperFrames renders, Claude jobs (research, inspiration,
scripts) and uploads back to the server.

| Path | What it is |
|---|---|
| `setup.sh` | Installer and manager for the isolated environment (install, status, uninstall, pairing, LaunchAgents) |
| `reelcreator/` | The agent itself (`reelcreator.mjs` + `lib/`), Node 22 standard library only, plus its tests |
| `hyperframes/` | Pinned HyperFrames CLI and the libraries motion items load (`package-lock.json`, `vendor.json`) |
| `skills/create-viral-reels/` | The Claude skill installed into the agent's own Claude config |

## Requirements

- macOS (Apple silicon or Intel), bash 3.2 (the system one). No sudo, no Homebrew; refuses to run as root.
- Network access to download the pinned runtime the first time.
- The Create Viral Reels engine, which lives in the SaaS repo (`engine/`). This repo does not carry a copy.

## The isolated runtime

Everything goes under `~/Library/Application Support/CreateViralReels` (override with `CVR_ROOT=…/CreateViralReels`):
its own Node 22, static ffmpeg/ffprobe, Claude Code (own npm prefix and `CLAUDE_CONFIG_DIR`), Playwright browser
cache, the engine, HyperFrames and the skill. All downloads are pinned and checked against SHA-256 (npm installs
use the lockfiles). Every process starts from a clean environment, so the user's shell profile, `~/.claude`,
their own Claude login and `ANTHROPIC_*` variables are never read or changed. `setup.sh uninstall` deletes only
that folder (and the LaunchAgents it created).

## Install

```bash
# 1. Get the engine: clone the SaaS repo next to this one
git clone https://github.com/create-viral-reels/saas.git
git clone https://github.com/create-viral-reels/agent.git

# 2. Build the isolated environment (finds ../saas/engine automatically)
bash agent/setup.sh install
#    or point at the engine explicitly:
bash agent/setup.sh install --engine-dir /path/to/saas/engine
#    (CVR_ENGINE_DIR=/path/to/saas/engine works too)

# 3. Pair with your server and run the agent as a LaunchAgent
bash agent/setup.sh reelcreator-install --server https://your-server.example
```

The engine is looked up in this order: `--engine-dir`, `CVR_ENGINE_DIR`, `../engine` (this folder inside a
SaaS checkout), `../saas/engine` (this repo cloned next to the SaaS repo). `--engine-url <https-url>
--engine-sha256 <hex>` installs it from a tarball instead. After the first install, running `install` again
without a source keeps the installed engine.

`reelcreator-install` copies `reelcreator/` into the runtime, prints a pairing code and opens the server's
approval page; once approved the agent runs at login and restarts if it crashes. Other commands:

```bash
bash setup.sh status                  # what is installed, versions, pairing, LaunchAgents
bash setup.sh reelcreator status      # agent CLI: pair | run | status | doctor | unpair | logs
bash setup.sh hyperframes-install     # HyperFrames only (also part of install)
bash setup.sh whisper-install         # the free speech-to-text program only (also part of install)
bash setup.sh reelcreator-uninstall   # unpair and remove the agent
bash setup.sh uninstall               # remove the whole runtime folder
```

One user has one login Keychain and one launchd domain, so the Keychain service `reelcreator` and the LaunchAgent
labels belong to the main installation (the home folder of the account and the default runtime folder). A second
installation (a test, a different `HOME` or `CVR_ROOT`) cannot read, replace or delete those keys, and cannot stop,
replace or remove those LaunchAgents. It names its own: `RC_KEYSTORE_DIR=<folder>` (keys in files) or
`RC_KEYCHAIN_SERVICE=<name>` for the agent, and `CVR_REELCREATOR_LABEL` / `CVR_SERVE_LABEL` for `setup.sh`.

## HyperFrames

[HyperFrames](https://github.com/heygen-com/hyperframes) (HeyGen, Apache-2.0) is the second renderer. It is
installed with `npm ci` from `hyperframes/package-lock.json`, pinned to one version, with its own Chrome build
under the runtime folder. Its telemetry, update checks, automatic installs and skill installs are switched off in
the wrapper `setup.sh` writes (`HYPERFRAMES_NO_TELEMETRY=1`, `DO_NOT_TRACK=1`, …).

## CVR Studio reel templates

The 52 reel templates come from the CVR Studio engine in the SaaS repo (`engine/studio`).
`install` copies it with the engine and runs `npm ci --ignore-scripts` in it.

- **Detection**: a render job whose style has `<ROOT>/engine/studio/styles/<id>/style.json` goes to
  `reelcreator/lib/jobs/studio_render.mjs`. Other styles use our engine (`cvr-reel`).
- **Workspace**: each job gets `<job>/ws` (`STUDIO_WORKSPACE`), with a link `studio -> <ROOT>/engine/studio`.
- **Steps**: `studio new`, the script, the voice (only with a voice and an ElevenLabs key), Claude writes
  `scenes/index.js` from the template demo, then `studio render --final`, `studio export` and the upload
  (`video.mp4`, `cover.jpg`, `captions.srt`).
- **Claude preset `studio`**: Claude runs in the job workspace. It can write only in `videos/`. It can run only
  `studio stills`, `studio check`, `studio styles` and the read-only icon search `studio icons`. It has no web access. Render, mix and export stay with the agent.
  The ElevenLabs key goes only to the voice step, never to Claude.
- **Limits**: themes, overrides and the logo mark do not apply to templates.
- **3D**: `3d-story` needs Blender. The agent reports it in its styles only when Blender is installed.

## Face videos and the quality check

- **`face_prepare`** (`lib/jobs/face_prepare.mjs`): gets the clip of the user, then runs `studio face prepare` one step
  at a time. The steps are normalize, sound, words, face and cuts. The words come from ElevenLabs when there is a key,
  or from `whisper-cli` on this Mac. The first offline use downloads the speech model
  (574 MB). The first English clip also downloads the small model (488 MB), which finds missed words. A download that
  stops continues at the next try (`lib/jobs/speech_models.mjs`).
- **A face reel** (`lib/jobs/face_render.mjs`): the voice stays in the clip, so there is no speech request. Claude writes
  only `scenes/`, `post.json` and `project.css`. The agent puts back each guarded file that Claude changes.
- **The quality check** (`lib/jobs/quality.mjs`) runs on each Studio reel that is not a draft: a check, the automatic
  repairs, then 2 Claude rounds at most. The gate `enforce` sends only a preview of a reel that did not pass. A check
  that did not run is not a pass.
- **"Change style" and "Correct it"** (`lib/jobs/restyle.mjs`): the sha256 of the voice file must stay the same, or the job fails.
- **Private files**: the job folder goes away after success, failure and cancel. `state/face-cache/` keeps a clip for
  24 hours. A cancel deletes it immediately.

`whisper-cli` is version 1.8.3 with a fixed sha256, in `runtime/whisper`. It needs macOS 14. Without it, a face video needs an ElevenLabs key.

## Tests

```bash
cd reelcreator && npm test     # Node >= 22.13; uses fake server, fake claude and fake ffmpeg
```
