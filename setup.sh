#!/bin/bash
# Create Viral Reels: isolated Mac creator-agent environment.
#
# Builds a self-contained toolchain under
#   ~/Library/Application Support/CreateViralReels   (override: CVR_ROOT=/some/dir/CreateViralReels)
# with its own Node, ffmpeg, Claude Code (npm prefix), Claude config dir, Playwright browser cache, the
# Create Viral Reels engine and its Claude skill. The user's own shell, ~/.claude, ~/.local/bin/claude and
# their Claude login are never read or changed.
#
# Usage:
#   setup.sh install [--engine-dir <path> | --engine-url <url> --engine-sha256 <hex>] [--with-3d]
#                                              idempotent; safe to run again. --with-3d (off by default): also the
#                                              engine's Blender HD 3D kit (the latest Blender 5) for 3d-story and
#                                              cvr-film (about 1 GB of free downloads)
#   setup.sh status
#   setup.sh claude <args…>                    run the isolated Claude (same as ROOT/bin/cvr-claude)
#   setup.sh reel <args…>                      run the reel engine CLI (same as ROOT/bin/cvr-reel)
#   setup.sh serve [--port 8790]               run the host render server in the foreground (Ctrl-C stops)
#   setup.sh serve-install                     run it as a per-user LaunchAgent (starts at login, restarts on crash)
#   setup.sh serve-uninstall                   stop and remove the LaunchAgent
#   setup.sh uninstall [--yes]                 delete ROOT only (removes the LaunchAgents first)
#   setup.sh voicebox-install                  Voicebox only (the free voice on this Mac): the pinned app, sha256 checked
#   setup.sh whisper-install                   whisper-cli only (writes down speech on this Mac): pinned, sha256 checked
#   setup.sh hyperframes-install               HyperFrames (second renderer) only: pinned CLI, its Chrome, GSAP and
#                                              fonts under ROOT/runtime/hyperframes, ROOT/bin/cvr-hf; idempotent
#                                              (also run by install and reelcreator-install)
#   setup.sh hf <args…>                        run the isolated HyperFrames CLI (same as ROOT/bin/cvr-hf)
#
# reelcreator (the SaaS Mac agent; needs "install" first):
#   setup.sh reelcreator-install --server <url> [--name "Studio Mac"]
#                                              copy agent/reelcreator into ROOT, write ROOT/bin/reelcreator,
#                                              pair if not paired yet, run it as a LaunchAgent; idempotent
#   setup.sh connect --server <url> [--name N] pair this Mac before the render tools are there (the Mac app does this
#                                              first): Node and the agent code only, then the pairing code. It does
#                                              not start the agent: install and reelcreator-install do the rest
#   setup.sh reelcreator-uninstall             unpair, stop and remove the LaunchAgent and ROOT/reelcreator*
#   setup.sh reelcreator <args…>               run the agent CLI (pair|run|status|doctor|unpair|logs)
#   setup.sh pair [--server <url>] [--name N]  same as: setup.sh reelcreator pair …
#   setup.sh library-dir [<path>|off|default]  where the Mac keeps a copy of each finished reel (default
#                                              ~/Movies/Create Viral Reels/<Project>/<date> <title>.mp4); no argument
#                                              shows it. Same as: setup.sh reelcreator config library-dir …
#
# bash 3.2 compatible. No sudo, no Homebrew. Refuses to run as root.
set -euo pipefail

# ---------------------------------------------------------------- pins
NODE_VERSION="22.24.0"
NODE_SHA256_arm64="3c50870c74752340f1413be9b5005f1b1d71dbbe8e1a890a9425568614a75b5b"
NODE_SHA256_x64="c31d8e8e0312aa534472f9bbc08745cc00df11ec32038a29a52c34a486478741"

# ffmpeg/ffprobe: Martin Riedl's static macOS builds (https://ffmpeg.martin-riedl.de), release 9.1.
# Binaries are Developer ID signed (team KU3N25YGLU) and notarized; SHA-256 published per file.
FFMPEG_VERSION="9.1"
FFMPEG_TEAM_ID="KU3N25YGLU"
FFMPEG_BASE_arm64="https://ffmpeg.martin-riedl.de/download/macos/arm64/1795207104_9.1"
FFMPEG_SHA256_arm64_ffmpeg="1f66e9a690a7f1c9e60b012379f8869c11818d1797f45b21dbb2f2564ba61ae1"
FFMPEG_SHA256_arm64_ffprobe="6ef2df5f575042923a28537ab37adf936f28bf3e7b85de23a1447ed447ec1dbd"
FFMPEG_BASE_x64="https://ffmpeg.martin-riedl.de/download/macos/amd64/1795212433_9.1"
FFMPEG_SHA256_x64_ffmpeg="35b3d82cccc2c1d644d49d15f5e57eb913a08ef68f798042c90eecec62c51f1e"
FFMPEG_SHA256_x64_ffprobe="41ca7b7cba7992e33f1da3f1bf54db8ec103a4d387b1bfac3162062e8b1074ad"

CLAUDE_VERSION="2.1.349"
CLAUDE_PKG="@anthropic-ai/claude-code"

# HyperFrames (second renderer; HeyGen, Apache-2.0): pinned by agent/hyperframes/package-lock.json (npm ci checks
# every tarball's sha512). Needs Node >= 22.19 (ours: NODE_VERSION). Its chrome-headless-shell is the build that
# CLI version pins, downloaded once into ROOT/runtime/hyperframes/cache. Telemetry and update checks are off.
HF_VERSION="0.10.46"
HF_NODE_MIN="22.19.0"
HF_GSAP_VERSION="3.15.0"      # the GSAP build hyperframes $HF_VERSION vendors (dist/vendor/npm/gsap@<v>)

# Voicebox (free open-source voice studio, https://voicebox.sh, github.com/jamiepine/voicebox; MIT source, the app
# bundles GPL-3.0 parts; personal use). The "Voicebox (on your Mac)" voice. Installed with the agent (install), the
# app only: its voice models download inside Voicebox on first use. The agent starts its server for a voice job.
VOICEBOX_VERSION="0.7.3"
VOICEBOX_BASE_URL="https://github.com/jamiepine/voicebox/releases/download/v$VOICEBOX_VERSION"
VOICEBOX_SHA256_arm64="dd8f547f2f14c2459f129a120984fb6ec66cc23f1a04f59049c8a267666c4c17"
VOICEBOX_TEAM_ID="YB4V2VA9YY"  # the Developer ID team that signs Voicebox.app (sh.voicebox.app)
VOICEBOX_SHA256_x64="79404ac78eb2384a94e8f8fe973649ec2d53d9fead8bb0235502ead75ebc2706"
VOICEBOX_MB=2600              # free disk needed: the download, the unpacked app and a first voice model

# whisper-cli (whisper.cpp, MIT): writes down the words of a face video and of a voice recording, offline. The project
# has no Mac program in its releases, so this is the Homebrew build 1.8.3, the last one that holds all its libraries.
# Homebrew itself is not necessary. Each file has its sha256 as its address. The speech model is NOT installed here: the
# engine downloads it (574 MB, sha256 checked) at the first face video without ElevenLabs.
WHISPER_VERSION="1.8.3"
WHISPER_BASE_URL="https://ghcr.io/v2/homebrew/core/whisper-cpp/blobs/sha256:"
WHISPER_SHA256_arm64="f0901568c7babbd3022a043887007400e4b57a22d3a90b9c0824d01fa3a77270"
WHISPER_SHA256_x64="e6c2f78cbc5d6b311dfe24d8c5d4ffc68a634465c5e35ed11746068583d273c4"
WHISPER_MACOS_MIN=14

SKILL_NAME="create-viral-reels"

# ---------------------------------------------------------------- paths
ROOT="${CVR_ROOT:-$HOME/Library/Application Support/CreateViralReels}"
BIN="$ROOT/bin"
RUNTIME="$ROOT/runtime"
NODE_DIR="$RUNTIME/node"
FFMPEG_DIR="$RUNTIME/ffmpeg"
PW_DIR="$RUNTIME/ms-playwright"
CLAUDE_PREFIX="$ROOT/claude"
CLAUDE_HOME="$ROOT/claude-home"
WORKSPACE="$ROOT/workspace"
ENGINE="$ROOT/engine"
STATE="$ROOT/state"
CACHE="$ROOT/cache"
TMP="$ROOT/tmp"
SKILL_DST="$CLAUDE_HOME/skills/$SKILL_NAME"
SERVE_LABEL_DEFAULT="com.createviralreels.render"
SERVE_LABEL="${CVR_SERVE_LABEL:-$SERVE_LABEL_DEFAULT}"
SERVE_PLIST="$HOME/Library/LaunchAgents/$SERVE_LABEL.plist"
SERVE_PORT="${CVR_SERVE_PORT:-8790}"
# reelcreator (contract §1, §9.2). CVR_REELCREATOR_LABEL / CVR_REELCREATOR_SRC exist for tests only.
RC_LABEL_DEFAULT="com.createviralreels.reelcreator"
RC_LABEL="${CVR_REELCREATOR_LABEL:-$RC_LABEL_DEFAULT}"
RC_PLIST="$HOME/Library/LaunchAgents/$RC_LABEL.plist"
RC_DIR="$ROOT/reelcreator"
RC_STATE="$ROOT/reelcreator-state"
RC_DB="$RC_STATE/reelcreator.db"
RC_LOGS="$HOME/Library/Logs/CreateViralReels"
RC_NODE_MIN="22.13.0"
HF_DIR="$RUNTIME/hyperframes"
VOICEBOX_DIR="$RUNTIME/voicebox"
WHISPER_DIR="$RUNTIME/whisper"

# Sources shipped next to this script in the repo (panel/agent/setup.sh -> panel/engine, panel/agent/skills).
# The engine lives in the SaaS repo (create-viral-reels/saas, folder engine/). It is found, in order, at
# CVR_ENGINE_DIR, ../engine (agent/ inside the SaaS checkout) or ../saas/engine (this repo cloned next to the
# saas repo); install --engine-dir <path> overrides all of them.
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
HF_SRC="$SCRIPT_DIR/hyperframes"
REPO_ENGINE="$(cd "$SCRIPT_DIR/.." && pwd)/engine"
if [ -n "${CVR_ENGINE_DIR:-}" ]; then
  REPO_ENGINE="$CVR_ENGINE_DIR"
elif [ ! -f "$REPO_ENGINE/cli.mjs" ] && [ -f "$SCRIPT_DIR/../saas/engine/cli.mjs" ]; then
  REPO_ENGINE="$(cd "$SCRIPT_DIR/../saas/engine" && pwd)"
fi
SKILL_SRC="$SCRIPT_DIR/skills/$SKILL_NAME"
RC_SRC="${CVR_REELCREATOR_SRC:-$SCRIPT_DIR/reelcreator}"

# One user has one launchd domain and one login Keychain. The two labels above and the Keychain service "reelcreator"
# are thus shared by each HOME and each CVR_ROOT of this user. Only the main installation (the home folder of the
# user account and the default ROOT) can use them. A second installation (a test, a different HOME or CVR_ROOT)
# never stops, replaces or removes the LaunchAgents of the main one, and never deletes its Keychain items. To give
# a second installation its own LaunchAgent, set CVR_REELCREATOR_LABEL / CVR_SERVE_LABEL to a different label.
MAIN_HOME="$(/usr/bin/id -P 2>/dev/null | awk -F: '{print $9}' || true)"
[ -n "$MAIN_HOME" ] || MAIN_HOME="$HOME"
is_main_install() {
  [ "${HOME%/}" = "${MAIN_HOME%/}" ] && [ "${ROOT%/}" = "${MAIN_HOME%/}/Library/Application Support/CreateViralReels" ]
}
rc_owns_label()    { is_main_install || [ "$RC_LABEL" != "$RC_LABEL_DEFAULT" ]; }
serve_owns_label() { is_main_install || [ "$SERVE_LABEL" != "$SERVE_LABEL_DEFAULT" ]; }
NOT_MAIN="this is not the main installation ($ROOT)"

ok()   { printf '  \033[32m✓\033[0m %s\n' "$*"; }
info() { printf '  · %s\n' "$*"; }
warn() { printf '  \033[33m!\033[0m %s\n' "$*" >&2; }
die()  { printf '  \033[31m✗\033[0m %s\n' "$*" >&2; exit 1; }
step() { printf '\n\033[1m%s\033[0m\n' "$*"; }

# ---------------------------------------------------------------- helpers
detect_arch() {
  local a; a="$(uname -m)"
  if [ "$(sysctl -n sysctl.proc_translated 2>/dev/null || echo 0)" = "1" ]; then a="arm64"; fi
  case "$a" in
    arm64) echo arm64 ;;
    x86_64) echo x64 ;;
    *) die "unsupported CPU architecture: $a" ;;
  esac
}

preflight() {
  [ "$(uname -s)" = "Darwin" ] || die "macOS only"
  [ "${EUID:-$(id -u)}" -ne 0 ] || die "do not run as root (no sudo needed)"
  local t
  for t in curl shasum tar ditto xattr codesign du rsync; do
    command -v "$t" >/dev/null 2>&1 || die "missing system tool: $t"
  done
  case "$ROOT" in
    */CreateViralReels) ;;
    *) die "ROOT must end in /CreateViralReels (got: $ROOT)" ;;
  esac
}

sha256_of() { shasum -a 256 "$1" | awk '{print $1}'; }

# fetch <url> <dest> <sha256>: download to TMP, verify, then move into place
fetch() {
  local url="$1" dest="$2" want="$3" part
  part="$TMP/$(basename "$dest").part"
  curl -fL --retry 3 --proto '=https' --tlsv1.2 -sS -o "$part" "$url" || die "download failed: $url"
  local got; got="$(sha256_of "$part")"
  if [ "$got" != "$want" ]; then
    rm -f "$part"
    die "checksum mismatch for $url (expected $want, got $got)"
  fi
  mv -f "$part" "$dest"
}

# Run a command with a clean, isolated environment (nothing inherited from the user's shell
# except terminal/locale basics). Everything Node/npm/Claude/Playwright writes goes under ROOT.
iso() {
  env -i \
    HOME="$HOME" USER="${USER:-$(id -un)}" LOGNAME="${LOGNAME:-$(id -un)}" SHELL="/bin/bash" \
    TERM="${TERM:-xterm-256color}" COLORTERM="${COLORTERM:-}" LANG="${LANG:-en_US.UTF-8}" \
    TMPDIR="${TMPDIR:-/tmp}" \
    PATH="$BIN:$NODE_DIR/bin:$FFMPEG_DIR:$CLAUDE_PREFIX/bin:/usr/bin:/bin:/usr/sbin:/sbin" \
    CVR_HOME="$ROOT" \
    CLAUDE_CONFIG_DIR="$CLAUDE_HOME" \
    ANTHROPIC_CONFIG_DIR="$ROOT/anthropic-config" \
    DISABLE_AUTOUPDATER=1 \
    PLAYWRIGHT_BROWSERS_PATH="$PW_DIR" \
    PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD=1 \
    npm_config_cache="$CACHE/npm" \
    npm_config_userconfig="$ROOT/npmrc" \
    npm_config_update_notifier=false \
    npm_config_fund=false \
    npm_config_audit=false \
    "$@"
}

# ---------------------------------------------------------------- install steps
make_dirs() {
  umask 077
  mkdir -p "$BIN" "$RUNTIME" "$CLAUDE_PREFIX" "$CLAUDE_HOME/skills" "$WORKSPACE/videos" "$ENGINE" "$STATE" \
           "$CACHE/npm" "$TMP" "$PW_DIR" "$ROOT/anthropic-config"
  [ -f "$ROOT/npmrc" ] || : > "$ROOT/npmrc"
  ok "folders under $ROOT"
}

# One-time migration: the earlier P0 installer merged a third-party skill zip into workspace/.
# Remove those files (names only; nothing is read) and its wrapper/state. videos/ is kept.
migrate_old_workspace() {
  [ -d "$WORKSPACE/blizmatt" ] || [ -d "$WORKSPACE/.blizmatt" ] || [ -f "$STATE/blizmatt.zip.sha256" ] \
    || [ -e "$BIN/cvr-blz" ] || return 0
  local n
  for n in blizmatt .blizmatt AGENTS.md CLAUDE.md GEMINI.md QWEN.md WARP.md CHANGELOG.md SETUP.md LICENSE.txt \
           "LICENCE HELP.html" "RESELLING WARNING.txt" "START HERE.md" "START HERE - HINDI.md" \
           "STYLE GALLERY.html" "THIRD-PARTY NOTICES.txt" \
           .claude .agent .aiassistant .aider.conf.yml .augment .clinerules .continue .cursor .github \
           .goosehints .junie .kilocode .kiro .roo .trae .windsurf .windsurfrules; do
    if [ -e "$WORKSPACE/$n" ] || [ -L "$WORKSPACE/$n" ]; then
      chmod -R u+w "$WORKSPACE/$n" 2>/dev/null || true
      rm -rf "${WORKSPACE:?}/$n"
    fi
  done
  rm -f "$BIN/cvr-blz" "$STATE/blizmatt.zip.sha256" "$STATE/blizmatt.lock.sha256"
  ok "removed the old third-party skill files from workspace/ and bin/cvr-blz (replaced by our engine)"
}

install_node() {
  local arch="$1" want cur=""
  [ -x "$NODE_DIR/bin/node" ] && cur="$("$NODE_DIR/bin/node" -v 2>/dev/null || true)"
  if [ "$cur" = "v$NODE_VERSION" ]; then ok "node $cur (already installed)"; return; fi
  eval "want=\$NODE_SHA256_$arch"
  local name="node-v$NODE_VERSION-darwin-$arch"
  local tgz="$TMP/$name.tar.gz"
  info "downloading Node v$NODE_VERSION ($arch)"
  fetch "https://nodejs.org/dist/v$NODE_VERSION/$name.tar.gz" "$tgz" "$want"
  # Cross-check the embedded pin against nodejs.org's published SHASUMS256.txt.
  local pub
  pub="$(curl -fsSL --proto '=https' "https://nodejs.org/dist/v$NODE_VERSION/SHASUMS256.txt" | awk -v f="$name.tar.gz" '$2==f{print $1}')"
  [ "$pub" = "$want" ] || die "nodejs.org SHASUMS256.txt does not match the pinned checksum for $name"
  rm -rf "${RUNTIME:?}/$name"
  tar -xzf "$tgz" -C "$RUNTIME"
  rm -f "$tgz"
  xattr -dr com.apple.quarantine "$RUNTIME/$name" 2>/dev/null || true
  ln -sfh "$name" "$NODE_DIR"
  ok "node $("$NODE_DIR/bin/node" -v) (sha256 verified, matches nodejs.org SHASUMS256.txt)"
}

install_ffmpeg() {
  local arch="$1" base tool want cur=""
  [ -x "$FFMPEG_DIR/ffmpeg" ] && cur="$("$FFMPEG_DIR/ffmpeg" -version 2>/dev/null | head -1 | awk '{print $3}' || true)"
  if [ "${cur%%-*}" = "$FFMPEG_VERSION" ] && [ -x "$FFMPEG_DIR/ffprobe" ]; then ok "ffmpeg $cur (already installed)"; return; fi
  eval "base=\$FFMPEG_BASE_$arch"
  local dir="$RUNTIME/ffmpeg-$FFMPEG_VERSION-$arch"
  rm -rf "$dir"; mkdir -p "$dir"
  for tool in ffmpeg ffprobe; do
    eval "want=\$FFMPEG_SHA256_${arch}_$tool"
    info "downloading $tool $FFMPEG_VERSION ($arch)"
    fetch "$base/$tool.zip" "$TMP/$tool.zip" "$want"
    ditto -x -k "$TMP/$tool.zip" "$dir"
    rm -f "$TMP/$tool.zip"
    [ -x "$dir/$tool" ] || die "$tool missing from its zip"
    xattr -dr com.apple.quarantine "$dir/$tool" 2>/dev/null || true
    if codesign -v "$dir/$tool" 2>/dev/null; then
      local team
      team="$(codesign -dv "$dir/$tool" 2>&1 | awk -F= '/^TeamIdentifier=/{print $2}')"
      [ "$team" = "$FFMPEG_TEAM_ID" ] || die "$tool is signed by an unexpected team ($team)"
    else
      warn "$tool signature invalid; ad-hoc signing"
      codesign -s - -f "$dir/$tool"
    fi
  done
  ln -sfh "ffmpeg-$FFMPEG_VERSION-$arch" "$FFMPEG_DIR"
  ok "ffmpeg $("$FFMPEG_DIR/ffmpeg" -version | head -1 | awk '{print $3}') + ffprobe (sha256 + Developer ID $FFMPEG_TEAM_ID verified)"
}

install_claude() {
  local cur=""
  [ -x "$CLAUDE_PREFIX/bin/claude" ] && cur="$(iso "$CLAUDE_PREFIX/bin/claude" --version 2>/dev/null | awk '{print $1}' || true)"
  if [ "$cur" = "$CLAUDE_VERSION" ]; then ok "claude $cur (already installed, npm prefix)"; return; fi
  info "npm install -g --prefix <ROOT>/claude $CLAUDE_PKG@$CLAUDE_VERSION"
  iso "$NODE_DIR/bin/npm" install -g --prefix "$CLAUDE_PREFIX" --no-fund --no-audit "$CLAUDE_PKG@$CLAUDE_VERSION" >/dev/null
  cur="$(iso "$CLAUDE_PREFIX/bin/claude" --version | awk '{print $1}')"
  [ "$cur" = "$CLAUDE_VERSION" ] || die "isolated claude reports $cur, expected $CLAUDE_VERSION"
  ok "claude $cur in $CLAUDE_PREFIX"
}

setup_claude_home() {
  # Isolated CLAUDE_CONFIG_DIR. Only written when absent; the owner may edit it later.
  if [ ! -f "$CLAUDE_HOME/settings.json" ]; then
    printf '{\n  "autoUpdates": false\n}\n' > "$CLAUDE_HOME/settings.json"
  fi
  ok "claude config dir $CLAUDE_HOME"
}

# Engine tarball (release builds): <url> must be https and is checked against <sha256>.
# Expected layout: cli.mjs + package.json at the archive root or inside one top folder.
fetch_engine_tarball() {
  local url="$1" want="$2"
  [ -n "$want" ] || die "--engine-url needs --engine-sha256 <hex>"
  case "$url" in https://*) ;; *) die "--engine-url must be https" ;; esac
  local tgz="$TMP/engine.tar.gz" x="$TMP/engine-extract"
  info "downloading engine tarball" >&2
  fetch "$url" "$tgz" "$want"
  if tar -tzf "$tgz" | grep -Eq '(^/|(^|/)\.\.(/|$))'; then rm -f "$tgz"; die "engine tarball contains unsafe paths"; fi
  if tar -tvzf "$tgz" | cut -c1 | grep -q '[lh]'; then rm -f "$tgz"; die "engine tarball contains links"; fi
  rm -rf "$x"; mkdir -p "$x"
  tar -xzf "$tgz" -C "$x"
  rm -f "$tgz"
  local d="$x"
  if [ ! -f "$d/cli.mjs" ]; then d="$(find "$x" -mindepth 1 -maxdepth 1 -type d | head -1)"; fi
  [ -n "$d" ] && [ -f "$d/cli.mjs" ] && [ -f "$d/package.json" ] || die "engine tarball: cli.mjs/package.json not found"
  printf '%s\n' "$d"
}

install_engine() {
  local dir="$1" url="$2" sum="$3" src="" label=""
  if [ -n "$url" ]; then
    src="$(fetch_engine_tarball "$url" "$sum")"; label="$url (sha256 ${sum:0:12})"
  elif [ -n "$dir" ]; then
    src="$(cd "$dir" 2>/dev/null && pwd)" || die "--engine-dir not found: $dir"; label="$src"
  elif [ -f "$REPO_ENGINE/cli.mjs" ]; then
    src="$REPO_ENGINE"; label="$src"
  fi
  if [ -n "$src" ]; then
    [ -f "$src/cli.mjs" ] && [ -f "$src/package.json" ] && [ -f "$src/package-lock.json" ] \
      || die "engine source must contain cli.mjs, package.json and package-lock.json: $src"
    # Code and assets only: no dependencies, renders, user keys or scratch files. Excluded paths in the
    # destination (its node_modules, .cvr) are left alone by --delete.
    # The CVR Studio engine (engine/studio, the reel templates) comes along: its demos may ship build/words.json.
    rsync -a --delete \
      --exclude '/node_modules/' --exclude '/.cvr/' --exclude '/.git/' --exclude '/scratch-env.sh' \
      --exclude '/studio/node_modules/' --exclude '/.studio/' --exclude '/videos/' --exclude '/.claude/' \
      --exclude '/STYLE GALLERY.html' --include '/studio/styles/*/demo/build/' \
      --exclude 'out/' --exclude 'build/' --exclude '/styles/*/check/' --exclude '.DS_Store' \
      "$src/" "$ENGINE/"
    printf '%s\n' "$label" > "$STATE/engine.source"
    if [ -n "$url" ]; then rm -rf "$TMP/engine-extract"; fi
    ok "engine v$(engine_version) copied from $label"
  elif [ -f "$ENGINE/cli.mjs" ]; then
    ok "engine v$(engine_version) kept (no source given; use --engine-dir or --engine-url to update)"
  else
    die "no engine source: clone create-viral-reels/saas next to this repo (../saas/engine), set CVR_ENGINE_DIR, or pass --engine-dir <path> or --engine-url <url> --engine-sha256 <hex>"
  fi

  # Dependencies from the lockfile, with our Node and an isolated npm cache. Browsers are never downloaded here.
  local lock plock=""
  lock="$(sha256_of "$ENGINE/package-lock.json")-node$NODE_VERSION"
  [ -f "$STATE/engine.lock.sha256" ] && plock="$(cat "$STATE/engine.lock.sha256")"
  if [ "$lock" = "$plock" ] && [ -f "$ENGINE/node_modules/playwright-core/package.json" ]; then
    ok "engine node_modules up to date"
  else
    info "npm ci --omit=dev (engine)"
    (cd "$ENGINE" && iso "$NODE_DIR/bin/npm" ci --omit=dev --no-fund --no-audit >/dev/null)
    printf '%s\n' "$lock" > "$STATE/engine.lock.sha256"
    ok "engine node_modules installed from package-lock.json"
  fi
  # The CVR Studio engine's own dependencies (playwright, three), from its lockfile. It uses the same Chromium below.
  if [ -f "$ENGINE/studio/package-lock.json" ]; then
    local block pblock=""
    block="$(sha256_of "$ENGINE/studio/package-lock.json")-node$NODE_VERSION"
    [ -f "$STATE/studio.deps.sha256" ] && pblock="$(cat "$STATE/studio.deps.sha256")"
    if [ "$block" = "$pblock" ] && [ -f "$ENGINE/studio/node_modules/playwright/package.json" ]; then
      ok "studio node_modules up to date"
    else
      info "npm ci --omit=dev --ignore-scripts (studio)"
      (cd "$ENGINE/studio" && iso "$NODE_DIR/bin/npm" ci --omit=dev --ignore-scripts --no-fund --no-audit >/dev/null)
      printf '%s\n' "$block" > "$STATE/studio.deps.sha256"
      ok "studio node_modules installed from package-lock.json"
    fi
  fi

  # Chromium headless shell at the exact revision playwright-core expects (reused when already present).
  local rev
  rev="$("$NODE_DIR/bin/node" -e 'const b=require(process.argv[1]).browsers.find(x=>x.name==="chromium-headless-shell");console.log(b?b.revision:"")' \
         "$ENGINE/node_modules/playwright-core/browsers.json" 2>/dev/null || true)"
  [ -n "$rev" ] || die "cannot read the Chromium revision from playwright-core/browsers.json"
  if [ -d "$PW_DIR/chromium_headless_shell-$rev" ]; then
    ok "Chromium headless shell $rev (already installed)"
  else
    info "playwright-core install chromium-headless-shell (PLAYWRIGHT_BROWSERS_PATH=<ROOT>/runtime/ms-playwright)"
    (cd "$ENGINE" && iso env -u PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD "$NODE_DIR/bin/node" node_modules/playwright-core/cli.js install chromium-headless-shell >/dev/null)
    [ -d "$PW_DIR/chromium_headless_shell-$rev" ] || die "Chromium headless shell $rev did not install"
    ok "Chromium headless shell $rev in $PW_DIR"
  fi
}

engine_version() {
  "$NODE_DIR/bin/node" -p 'require(process.argv[1]).version' "$ENGINE/package.json" 2>/dev/null || echo "?"
}

install_skill() {
  if [ -f "$SKILL_SRC/SKILL.md" ]; then
    mkdir -p "$SKILL_DST"
    rsync -a --delete --exclude '.DS_Store' "$SKILL_SRC/" "$SKILL_DST/"
    ok "Claude skill $SKILL_NAME -> claude-home/skills/$SKILL_NAME"
  elif [ -f "$SKILL_DST/SKILL.md" ]; then
    ok "Claude skill $SKILL_NAME kept (source not found next to this script)"
  else
    warn "Claude skill source missing ($SKILL_SRC); skill not installed"
  fi
}

# ---------------------------------------------------------------- HyperFrames (second renderer)
# ROOT/runtime/hyperframes/
#   package.json + package-lock.json   copied from agent/hyperframes (npm ci, --ignore-scripts: no install hooks run)
#   node_modules/                      hyperframes CLI $HF_VERSION + the Noto Sans Devanagari woff2 (fontsource)
#   home/ config/ cache/ tmp/          HOME, HYPERFRAMES_CONFIG_DIR, HYPERFRAMES_CACHE_DIR (chrome-headless-shell,
#                                      fonts, history) and TMPDIR of every hyperframes process: nothing lands in
#                                      the user's ~/.hyperframes or ~/.cache
#   assets/gsap.min.js, assets/fonts/  copied into every composition by the agent (no CDN at render time)
#   browser-path                       the chrome-headless-shell `hyperframes browser ensure` installed
# ROOT/bin/cvr-hf [--offline] <args>   the CLI in that environment; --offline runs it under sandbox-exec with all
#                                      outbound network denied except localhost (renders, checks).
HF_SANDBOX='(version 1)(allow default)(deny network-outbound)(allow network-outbound (remote ip "localhost:*"))(allow network-outbound (remote unix-socket))'

write_hf_wrapper() {
  local f="$BIN/cvr-hf"
  cat > "$f.new" <<EOF
#!/bin/bash
# Generated by panel/agent/setup.sh. HyperFrames $HF_VERSION in the isolated CreateViralReels environment.
# Telemetry, update checks and skill installs are off. --offline (first argument): no network except localhost.
set -euo pipefail
ROOT="$ROOT"
HFR="\$ROOT/runtime/hyperframes"
SANDBOX=()
CHROME_SANDBOX=""
# Chrome cannot start its own seatbelt sandbox inside sandbox-exec (SIGTRAP), so --offline turns it off and the
# outer sandbox (no network except localhost) is the boundary; the pages are our own compositions.
if [ "\${1:-}" = "--offline" ]; then shift; SANDBOX=(/usr/bin/sandbox-exec -p '$HF_SANDBOX'); CHROME_SANDBOX=0; fi
BROWSER=""
[ -f "\$HFR/browser-path" ] && BROWSER="\$(cat "\$HFR/browser-path")"
exec \${SANDBOX[@]+"\${SANDBOX[@]}"} env -i \\
  HOME="\$HFR/home" USER="\${USER:-\$(id -un)}" LOGNAME="\${LOGNAME:-\$(id -un)}" SHELL="/bin/bash" \\
  TERM="dumb" LANG="\${LANG:-en_US.UTF-8}" TMPDIR="\$HFR/tmp" \\
  PATH="\$ROOT/runtime/node/bin:\$ROOT/runtime/ffmpeg:/usr/bin:/bin:/usr/sbin:/sbin" \\
  XDG_CONFIG_HOME="\$HFR/home/.config" XDG_CACHE_HOME="\$HFR/home/.cache" XDG_STATE_HOME="\$HFR/home/.local/state" \\
  XDG_DATA_HOME="\$HFR/home/.local/share" \\
  HYPERFRAMES_CONFIG_DIR="\$HFR/config" HYPERFRAMES_CACHE_DIR="\$HFR/cache" \\
  HYPERFRAMES_FONT_CACHE_DIR="\$HFR/cache/fonts" HYPERFRAMES_HISTORY_ROOT="\$HFR/cache/history" \\
  HYPERFRAMES_CHROME_SANDBOX="\$CHROME_SANDBOX" HYPERFRAMES_NO_TELEMETRY=1 DO_NOT_TRACK=1 HYPERFRAMES_NO_UPDATE_CHECK=1 HYPERFRAMES_SKIP_SKILLS=1 \\
  HYPERFRAMES_NO_AUTO_INSTALL=1 HYPERFRAMES_NO_CAPTURE_DOTENV=1 CI=1 NO_COLOR=1 \\
  HYPERFRAMES_FFMPEG_PATH="\$ROOT/runtime/ffmpeg/ffmpeg" HYPERFRAMES_FFPROBE_PATH="\$ROOT/runtime/ffmpeg/ffprobe" \\
  HYPERFRAMES_GSAP_VENDOR_DIR="\$HFR/node_modules/hyperframes/dist/vendor/npm/gsap@$HF_GSAP_VERSION/dist" \\
  HYPERFRAMES_BROWSER_PATH="\$BROWSER" PRODUCER_HEADLESS_SHELL_PATH="\$BROWSER" \\
  npm_config_cache="\$ROOT/cache/npm" npm_config_userconfig="\$ROOT/npmrc" npm_config_update_notifier=false \\
  "\$ROOT/runtime/node/bin/node" "\$HFR/node_modules/hyperframes/bin/hyperframes.mjs" "\$@"
EOF
  chmod 755 "$f.new"
  mv -f "$f.new" "$f"
}

# hf_telemetry_off: config.json telemetryEnabled=false (the env vars already disable it; this keeps it off even
# if a future CLI ignores them).
hf_telemetry_off() {
  "$NODE_DIR/bin/node" -e '
    const fs = require("fs"), f = process.argv[1];
    let c = {}; try { c = JSON.parse(fs.readFileSync(f, "utf8")); } catch {}
    c.telemetryEnabled = false; c.telemetryNoticeShown = true; delete c.anonymousId;
    fs.writeFileSync(f, JSON.stringify(c, null, 2) + "\n", { mode: 0o600 });' "$HF_DIR/config/config.json"
}

install_hyperframes() {
  [ -f "$HF_SRC/package.json" ] && [ -f "$HF_SRC/package-lock.json" ] \
    || die "HyperFrames pins not found next to this script ($HF_SRC/package.json, package-lock.json)"
  local v; v="$("$NODE_DIR/bin/node" -v 2>/dev/null | sed 's/^v//')"
  version_ge "$v" "$HF_NODE_MIN" || die "HyperFrames needs Node >= $HF_NODE_MIN; ROOT has ${v:-none}. Run: $0 install"
  ( umask 077; mkdir -p "$HF_DIR/home" "$HF_DIR/config" "$HF_DIR/cache" "$HF_DIR/tmp" "$HF_DIR/assets/fonts" )
  chmod 700 "$HF_DIR" "$HF_DIR/home" "$HF_DIR/config" "$HF_DIR/cache" "$HF_DIR/tmp"
  hf_telemetry_off
  write_hf_wrapper
  local lock plock=""
  lock="$(cat "$HF_SRC/package.json" "$HF_SRC/package-lock.json" | shasum -a 256 | awk '{print $1}')-node$NODE_VERSION"
  [ -f "$STATE/hyperframes.lock.sha256" ] && plock="$(cat "$STATE/hyperframes.lock.sha256")"
  if [ "$lock" = "$plock" ] && [ -f "$HF_DIR/node_modules/hyperframes/package.json" ]; then
    ok "hyperframes node_modules up to date"
  else
    cp -f "$HF_SRC/package.json" "$HF_SRC/package-lock.json" "$HF_DIR/"
    info "npm ci --omit=dev --ignore-scripts (hyperframes $HF_VERSION, lockfile-pinned)"
    (cd "$HF_DIR" && iso "$NODE_DIR/bin/npm" ci --omit=dev --ignore-scripts --no-fund --no-audit >/dev/null) \
      || die "npm ci for hyperframes failed"
    printf '%s\n' "$lock" > "$STATE/hyperframes.lock.sha256"
    ok "hyperframes installed from package-lock.json"
  fi
  local got; got="$("$BIN/cvr-hf" --version 2>/dev/null | tr -d '[:space:]' | sed 's/^v//' || true)"
  [ "$got" = "$HF_VERSION" ] || die "cvr-hf --version reports '${got:-nothing}', expected $HF_VERSION"
  ok "hyperframes $got (cvr-hf)"

  # GSAP and fonts the compositions use, local (the agent copies them into each project; no CDN at render time)
  local gsap="$HF_DIR/node_modules/hyperframes/dist/vendor/npm/gsap@$HF_GSAP_VERSION/dist/gsap.min.js"
  [ -f "$gsap" ] || die "GSAP $HF_GSAP_VERSION is not vendored by hyperframes $HF_VERSION ($gsap)"
  cp -f "$gsap" "$HF_DIR/assets/gsap.min.js"
  local fs_dir="$HF_DIR/node_modules/@fontsource-variable/noto-sans-devanagari/files" w
  for w in devanagari latin; do
    [ -f "$fs_dir/noto-sans-devanagari-$w-wght-normal.woff2" ] || die "Noto Sans Devanagari woff2 ($w) missing in $fs_dir"
    cp -f "$fs_dir/noto-sans-devanagari-$w-wght-normal.woff2" "$HF_DIR/assets/fonts/noto-sans-devanagari-$w.woff2"
  done
  cp -f "$HF_DIR/node_modules/@fontsource-variable/noto-sans-devanagari/LICENSE" "$HF_DIR/assets/fonts/OFL-noto-sans-devanagari.txt" 2>/dev/null || true
  ok "GSAP $HF_GSAP_VERSION + Noto Sans Devanagari woff2 in $HF_DIR/assets"
  # vendor/: the libraries motion items load by a local path (agent/hyperframes/vendor.json → node_modules file)
  cp -f "$HF_SRC/vendor.json" "$HF_DIR/vendor.json"
  "$NODE_DIR/bin/node" -e '
    const fs = require("fs"), path = require("path");
    const [dir, gsap] = process.argv.slice(1);
    const map = JSON.parse(fs.readFileSync(path.join(dir, "vendor.json"), "utf8")).files;
    fs.rmSync(path.join(dir, "vendor"), { recursive: true, force: true });
    for (const [dst, src0] of Object.entries(map)) {
      const src = path.join(dir, "node_modules", src0.replace("{GSAP}", gsap));
      if (!/^vendor\/[A-Za-z0-9@._\/-]+\.js$/.test(dst) || dst.includes("..")) throw new Error("bad vendor path " + dst);
      if (!fs.existsSync(src)) throw new Error("missing " + src);
      fs.mkdirSync(path.dirname(path.join(dir, dst)), { recursive: true });
      fs.copyFileSync(src, path.join(dir, dst));
    }
    console.log(Object.keys(map).length);' "$HF_DIR" "$HF_GSAP_VERSION" >/dev/null || die "could not copy the vendored libraries (vendor.json)"
  ok "vendor/ libraries for motion items ($(find "$HF_DIR/vendor" -type f | wc -l | tr -d ' ') files: GSAP, d3, lottie, three, topojson)"

  # chrome-headless-shell: the build this CLI pins, into HYPERFRAMES_CACHE_DIR (reused when present)
  local bp=""
  [ -f "$HF_DIR/browser-path" ] && bp="$(cat "$HF_DIR/browser-path")"
  case "$bp" in "$HF_DIR"/*) ;; *) bp="" ;; esac
  if [ -n "$bp" ] && [ -x "$bp" ] && [ "$(cat "$HF_DIR/browser.for" 2>/dev/null)" = "$HF_VERSION" ]; then
    ok "chrome-headless-shell for hyperframes (already installed)"
  else
    rm -f "$HF_DIR/browser-path"
    info "hyperframes browser ensure (chrome-headless-shell -> <ROOT>/runtime/hyperframes/cache)"
    "$BIN/cvr-hf" browser ensure >/dev/null 2>&1 || die "hyperframes browser ensure failed (run: \"$BIN/cvr-hf\" browser ensure)"
    bp="$("$BIN/cvr-hf" browser path 2>/dev/null | tail -1 | tr -d '\r')"
    case "$bp" in "$HF_DIR"/*) ;; *) die "hyperframes put Chrome outside $HF_DIR: $bp" ;; esac
    [ -x "$bp" ] || die "chrome-headless-shell not executable: $bp"
    xattr -dr com.apple.quarantine "$(dirname "$bp")" 2>/dev/null || true
    printf '%s\n' "$bp" > "$HF_DIR/browser-path"
    printf '%s\n' "$HF_VERSION" > "$HF_DIR/browser.for"
    ok "chrome-headless-shell $bp"
  fi
  hf_telemetry_off

  # smoke test once per version: check + a 1-second render of a sample composition, offline
  if [ "$(cat "$STATE/hyperframes.smoke" 2>/dev/null)" = "$HF_VERSION" ] && [ "${CVR_HF_SMOKE:-}" != "1" ]; then
    ok "hyperframes smoke render passed before (CVR_HF_SMOKE=1 to run it again)"
  else
    hf_smoke || die "the hyperframes smoke render failed (see $TMP/hf-smoke.log)"
    printf '%s\n' "$HF_VERSION" > "$STATE/hyperframes.smoke"
  fi
  [ ! -d "$HOME/.hyperframes" ] || info "note: $HOME/.hyperframes exists (not ours: another HyperFrames install); left alone"
}

hf_smoke() {
  local d="$TMP/hf-smoke" log="$TMP/hf-smoke.log" t0 t1
  rm -rf "$d"; mkdir -p "$d/assets/fonts"
  cp -f "$HF_DIR/assets/gsap.min.js" "$d/assets/"
  cp -f "$HF_DIR/assets/fonts/"*.woff2 "$d/assets/fonts/"
  printf '{}\n' > "$d/hyperframes.json"
  cat > "$d/index.html" <<'EOF'
<!doctype html>
<html lang="hi"><head><meta charset="UTF-8"><script src="assets/gsap.min.js"></script>
<style>
@font-face{font-family:"Noto Sans Devanagari";src:url("assets/fonts/noto-sans-devanagari-devanagari.woff2") format("woff2");font-weight:100 900;unicode-range:U+0900-097F,U+1CD0-1CF9,U+200C-200D,U+20A8,U+20B9,U+20F0,U+25CC,U+A830-A839,U+A8E0-A8FF,U+11B00-11B09}
@font-face{font-family:"Noto Sans Devanagari";src:url("assets/fonts/noto-sans-devanagari-latin.woff2") format("woff2");font-weight:100 900;unicode-range:U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+0304,U+0308,U+0329,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD}
html,body{margin:0;width:1080px;height:1920px;overflow:hidden;background:#101820}
#stage{position:absolute;inset:0;background:#101820}
#t{position:absolute;left:120px;top:800px;width:840px;font:800 96px/1.2 "Noto Sans Devanagari";color:#f5f0e6;text-align:center}
</style></head><body>
<div id="root" data-composition-id="main" data-start="0" data-duration="1" data-width="1080" data-height="1920">
  <div id="stage" class="clip" data-start="0" data-duration="1" data-track-index="0"></div>
  <div id="t" class="clip" data-start="0" data-duration="1" data-track-index="1">नमस्ते HyperFrames</div>
</div>
<script>
  const tl = gsap.timeline({ paused: true });
  tl.fromTo("#t", { opacity: 0, y: 40 }, { opacity: 1, y: 0, duration: 0.5, ease: "power3.out" }, 0);
  window.__timelines = window.__timelines || {}; window.__timelines["main"] = tl;
</script></body></html>
EOF
  t0=$(date +%s)
  info "smoke: cvr-hf --offline check + render (1 s, 1080x1920)"
  if ! "$BIN/cvr-hf" --offline check "$d" --json --no-cache > "$log" 2>&1; then
    warn "hyperframes check failed on the sample composition"; return 1
  fi
  if ! "$BIN/cvr-hf" --offline render "$d" -o "$d/out.mp4" --fps 30 --quality draft --workers 1 >> "$log" 2>&1; then
    return 1
  fi
  [ -s "$d/out.mp4" ] || return 1
  t1=$(date +%s)
  ok "smoke render ok ($(du -h "$d/out.mp4" | awk '{print $1}'), $((t1 - t0)) s, offline)"
  rm -rf "$d"
}

cmd_hyperframes_install() {
  preflight
  [ -x "$NODE_DIR/bin/node" ] && [ -x "$FFMPEG_DIR/ffmpeg" ] || die "the isolated runtime is not installed; run: $0 install"
  step "HyperFrames $HF_VERSION -> $HF_DIR"
  install_hyperframes
  info "disk: $(du -sh "$HF_DIR" 2>/dev/null | awk '{print $1}') in $HF_DIR"
}

# write_wrapper <name> <cd|nocd> <CVR_HOME value> <command to exec (already quoted for the wrapper)> [extra env lines]
write_wrapper() {
  local mode="$2" home="$3" target="$4" extra="${5:-}" f="$BIN/$1" cdline
  [ -z "$extra" ] || extra="$extra"$'\n'
  if [ "$mode" = "cd" ]; then
    cdline='if [ "${1:-}" = "--here" ]; then shift; else cd "$ROOT/workspace"; fi'
  else
    cdline='# Runs in the caller'"'"'s current directory (relative paths work).'
  fi
  cat > "$f.new" <<EOF
#!/bin/bash
# Generated by panel/agent/setup.sh. Runs inside the isolated CreateViralReels environment.
set -euo pipefail
ROOT="$ROOT"
$cdline
exec env -i \\
  HOME="\$HOME" USER="\${USER:-\$(id -un)}" LOGNAME="\${LOGNAME:-\$(id -un)}" SHELL="/bin/bash" \\
  TERM="\${TERM:-xterm-256color}" COLORTERM="\${COLORTERM:-}" LANG="\${LANG:-en_US.UTF-8}" \\
  TMPDIR="\${TMPDIR:-/tmp}" \\
  PATH="\$ROOT/bin:\$ROOT/runtime/node/bin:\$ROOT/runtime/ffmpeg:\$ROOT/claude/bin:/usr/bin:/bin:/usr/sbin:/sbin" \\
  CVR_HOME="$home" \\
  CLAUDE_CONFIG_DIR="\$ROOT/claude-home" \\
  ANTHROPIC_CONFIG_DIR="\$ROOT/anthropic-config" \\
  DISABLE_AUTOUPDATER=1 \\
  PLAYWRIGHT_BROWSERS_PATH="\$ROOT/runtime/ms-playwright" \\
  PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD=1 \\
  npm_config_cache="\$ROOT/cache/npm" \\
  npm_config_userconfig="\$ROOT/npmrc" \\
  npm_config_update_notifier=false \\
$extra  $target "\$@"
EOF
  chmod 755 "$f.new"
  mv -f "$f.new" "$f"
}

write_wrappers() {
  # BROWSER passes through (contract §6): reelcreator sets BROWSER=true for "auth login" so the CLI prints the
  # sign-in URL instead of opening this Mac's browser. Unset by the caller -> empty, as before.
  # STUDIO_WORKSPACE passes through too: a CVR Studio reel job (lib/jobs/studio_render.mjs) runs Claude in its own workspace.
  # STUDIO_EXTRA_STYLES too: a custom template (a render of one, or template_create making one) lives outside the engine.
  write_wrapper cvr-claude cd '$ROOT' '"$ROOT/claude/bin/claude"' '  BROWSER="${BROWSER:-}" \
  STUDIO_WORKSPACE="${STUDIO_WORKSPACE:-}" \
  STUDIO_EXTRA_STYLES="${STUDIO_EXTRA_STYLES:-}" \'
  write_wrapper cvr-env cd '$ROOT' ''
  # The engine keeps its config (ElevenLabs key: state/elevenlabs.key) in CVR_HOME=ROOT/state.
  # CVR_ELEVENLABS_KEY is passed through only if the caller set it.
  local reel_env='  CVR_RUNTIME="$ROOT/runtime" \
  CVR_NODE="$ROOT/runtime/node/bin/node" \
  CVR_FFMPEG="$ROOT/runtime/ffmpeg/ffmpeg" \
  CVR_FFPROBE="$ROOT/runtime/ffmpeg/ffprobe" \
  CVR_ELEVENLABS_KEY="${CVR_ELEVENLABS_KEY:-}" \'
  write_wrapper cvr-reel nocd '$ROOT/state' '"$ROOT/runtime/node/bin/node" "$ROOT/engine/cli.mjs"' "$reel_env"
  ok "wrappers $BIN/{cvr-claude,cvr-reel,cvr-env}"
  if [ -f "$RC_DIR/reelcreator.mjs" ]; then write_rc_wrapper; fi
}

# ROOT/bin/reelcreator: the agent CLI with the isolated Node and environment (CLAUDE_CONFIG_DIR=ROOT/claude-home).
write_rc_wrapper() {
  write_wrapper reelcreator nocd '$ROOT' \
    '"$ROOT/runtime/node/bin/node" --disable-warning=ExperimentalWarning "$ROOT/reelcreator/reelcreator.mjs"' \
    '  CVR_ROOT="$ROOT" \'
  ok "wrapper $BIN/reelcreator"
}

print_next_steps() {
  step "Next steps (owner)"
  cat <<EOF
  Check the engine:          "$BIN/cvr-reel" doctor
  ElevenLabs voice (optional): put the key on one line in "$STATE/elevenlabs.key" (chmod 600),
                               then pass --voice-id <id> to make. Without a key reels render without voice.
  Isolated Claude sign-in:   "$BIN/cvr-claude" auth login --claudeai
  Use a claude.ai login only. Its Keychain item is keyed to <ROOT>/claude-home, so it cannot replace
  or sign out the main Claude Code login. Then ask it: "make a 30 second Hinglish reel about SIP".
EOF
}

# ---------------------------------------------------------------- render server (engine `serve`)
serve_loaded() { launchctl print "gui/$(id -u)/$SERVE_LABEL" >/dev/null 2>&1; }

# serve_health: GET /health with the token; prints the JSON, returns non-zero when unreachable.
serve_health() {
  local tok="$STATE/render-token" out
  [ -f "$tok" ] || return 1
  # The token goes to curl on stdin (-H @-), never on the command line.
  out="$(printf 'Authorization: Bearer %s\n' "$(cat "$tok")" | curl -fsS -m 5 -H @- "http://127.0.0.1:$SERVE_PORT/health" 2>/dev/null)" || return 1
  printf '%s\n' "$out"
}

xml_escape() { printf '%s' "$1" | sed -e 's/&/\&amp;/g' -e 's/</\&lt;/g' -e 's/>/\&gt;/g'; }

cmd_serve() {
  [ -x "$BIN/cvr-reel" ] || die "not installed; run: $0 install"
  grep -q "'serve'" "$ENGINE/cli.mjs" 2>/dev/null || die "the installed engine has no serve command; run: $0 install"
  exec "$BIN/cvr-reel" serve --state "$STATE" "$@"
}

cmd_serve_install() {
  preflight
  serve_owns_label || die "$NOT_MAIN: it cannot replace the LaunchAgent $SERVE_LABEL. Set CVR_SERVE_LABEL to a different label"
  [ -x "$BIN/cvr-reel" ] || die "not installed; run: $0 install"
  grep -q "'serve'" "$ENGINE/cli.mjs" 2>/dev/null || die "the installed engine has no serve command; run: $0 install"
  mkdir -p "$HOME/Library/LaunchAgents" "$STATE"
  local wrapper log_out log_err wd
  wrapper="$(xml_escape "$BIN/cvr-reel")"; wd="$(xml_escape "$STATE")"
  log_out="$(xml_escape "$STATE/serve.out.log")"; log_err="$(xml_escape "$STATE/serve.err.log")"
  cat > "$SERVE_PLIST.new" <<EOF
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<!-- Generated by panel/agent/setup.sh serve-install. Remove with: setup.sh serve-uninstall -->
<plist version="1.0">
<dict>
  <key>Label</key><string>$SERVE_LABEL</string>
  <key>ProgramArguments</key>
  <array>
    <string>/bin/bash</string>
    <string>$wrapper</string>
    <string>serve</string>
    <string>--port</string>
    <string>$SERVE_PORT</string>
    <string>--host</string>
    <string>127.0.0.1</string>
    <string>--state</string>
    <string>$wd</string>
  </array>
  <key>WorkingDirectory</key><string>$wd</string>
  <key>RunAtLoad</key><true/>
  <key>KeepAlive</key><true/>
  <key>ThrottleInterval</key><integer>10</integer>
  <key>ExitTimeOut</key><integer>15</integer>
  <key>Umask</key><integer>63</integer>
  <key>StandardOutPath</key><string>$log_out</string>
  <key>StandardErrorPath</key><string>$log_err</string>
</dict>
</plist>
EOF
  # launchd creates missing log files world-readable; create them 0600 first.
  ( umask 077; touch "$STATE/serve.out.log" "$STATE/serve.err.log" ); chmod 600 "$STATE/serve.out.log" "$STATE/serve.err.log"
  plutil -lint "$SERVE_PLIST.new" >/dev/null || { rm -f "$SERVE_PLIST.new"; die "generated plist is invalid"; }
  chmod 644 "$SERVE_PLIST.new"
  mv -f "$SERVE_PLIST.new" "$SERVE_PLIST"
  serve_unload
  launchctl enable "gui/$(id -u)/$SERVE_LABEL" 2>/dev/null || true
  launchctl bootstrap "gui/$(id -u)" "$SERVE_PLIST" 2>/dev/null \
    || { sleep 2; launchctl bootstrap "gui/$(id -u)" "$SERVE_PLIST"; } \
    || die "launchctl bootstrap failed (see $STATE/serve.err.log)"
  local i=0 h=""
  while [ $i -lt 30 ]; do
    if h="$(serve_health)"; then break; fi
    sleep 0.5; i=$((i + 1))
  done
  [ -n "$h" ] || die "render server did not answer on 127.0.0.1:$SERVE_PORT (see $STATE/serve.err.log and $STATE/serve.log)"
  ok "render server LaunchAgent $SERVE_LABEL running: $h"
  info "token: $STATE/render-token (mount it read-only into the bridge at /run/cvr/render-token)"
  info "containers reach it at http://host.docker.internal:$SERVE_PORT"
}

# bootout is asynchronous: wait (up to ~15 s) until the job is gone so a following bootstrap succeeds.
serve_unload() {
  serve_owns_label || return 0
  serve_loaded || return 0
  launchctl bootout "gui/$(id -u)/$SERVE_LABEL" 2>/dev/null || true
  local i=0
  while serve_loaded && [ $i -lt 30 ]; do sleep 0.5; i=$((i + 1)); done
}

cmd_serve_uninstall() {
  serve_owns_label || { info "$NOT_MAIN: the LaunchAgent $SERVE_LABEL stays as it is"; return 0; }
  serve_unload
  if [ -f "$SERVE_PLIST" ]; then rm -f "$SERVE_PLIST"; ok "removed LaunchAgent $SERVE_LABEL"; else info "LaunchAgent $SERVE_LABEL not installed"; fi
}

# After an engine refresh, restart a loaded render server so it runs the new code.
restart_serve_if_loaded() {
  serve_owns_label || return 0
  if [ -f "$SERVE_PLIST" ] && serve_loaded; then
    launchctl kickstart -k "gui/$(id -u)/$SERVE_LABEL" >/dev/null 2>&1 && ok "render server restarted with the new engine" \
      || warn "could not restart the render server; run: $0 serve-install"
  fi
}

# ---------------------------------------------------------------- reelcreator (SaaS Mac agent)
rc_loaded() { launchctl print "gui/$(id -u)/$RC_LABEL" >/dev/null 2>&1; }

# The agent stops leasing at once on SIGTERM and gives a running job up to 20 s (RC_STOP_GRACE_MS) to finish, then
# gives it back to the server (no attempt used). launchd kills it after ExitTimeOut (RC_EXIT_TIMEOUT, 45 s): wait longer.
RC_EXIT_TIMEOUT=45
rc_unload() {
  rc_owns_label || return 0
  rc_loaded || return 0
  launchctl bootout "gui/$(id -u)/$RC_LABEL" 2>/dev/null || true
  local i=0
  while rc_loaded && [ $i -lt $(( (RC_EXIT_TIMEOUT + 10) * 2 )) ]; do sleep 0.5; i=$((i + 1)); done
}

# version_ge <a> <b>: a >= b for x.y.z
version_ge() {
  local a1 a2 a3 b1 b2 b3
  IFS=. read -r a1 a2 a3 <<EOF_V
$1
EOF_V
  IFS=. read -r b1 b2 b3 <<EOF_V
$2
EOF_V
  a1=${a1:-0}; a2=${a2:-0}; a3=${a3:-0}; b1=${b1:-0}; b2=${b2:-0}; b3=${b3:-0}
  [ "$a1" -gt "$b1" ] && return 0; [ "$a1" -lt "$b1" ] && return 1
  [ "$a2" -gt "$b2" ] && return 0; [ "$a2" -lt "$b2" ] && return 1
  [ "$a3" -ge "$b3" ]
}

# rc_paired_info: "<agent_id>\t<server_url>" from the agent's SQLite settings (empty fields when not paired).
# A Mac that the user removed in the web app (the agent wrote revoked_at) is not paired: the id is empty, so
# connect and reelcreator-install pair it again.
rc_paired_info() {
  [ -f "$RC_DB" ] || { printf '\t\n'; return 0; }
  "$NODE_DIR/bin/node" --disable-warning=ExperimentalWarning -e '
    try {
      const { DatabaseSync } = require("node:sqlite");
      const db = new DatabaseSync(process.argv[1], { readOnly: true });
      const r = {};
      for (const x of db.prepare("SELECT key, value FROM settings WHERE key IN (?, ?, ?)").all("agent_id", "server_url", "revoked_at")) r[x.key] = x.value;
      if (r.revoked_at) console.log("\t");
      else console.log((r.agent_id || "") + "\t" + (r.server_url || ""));
    } catch { console.log("\t"); }' "$RC_DB" 2>/dev/null || printf '\t\n'
}

# rc_server_knows: known | unknown | unclear. It asks the server of the pairing with the new agent code and the keys of this
# Mac. Only "unknown" (the server says that it has no Mac with this id) permits a new pairing in place of the old one.
rc_server_knows() {
  local out=""
  out="$(iso env CVR_ROOT="$ROOT" "$NODE_DIR/bin/node" --disable-warning=ExperimentalWarning "$RC_SRC/reelcreator.mjs" known 2>/dev/null)" || out=""
  case "$out" in known|unknown) printf '%s' "$out" ;; *) printf 'unclear' ;; esac
}
# rc_back: the agent ran before a new pairing that did not finish: it runs again with its old pairing.
rc_back() {
  rc_loaded && return 0
  launchctl enable "gui/$(id -u)/$RC_LABEL" 2>/dev/null || true
  launchctl bootstrap "gui/$(id -u)" "$RC_PLIST" 2>/dev/null || true
}

# valid_server <url>: https, or http only for this Mac. The host is compared exactly: localhost or 127.0.0.1, with an
# optional port. "http://localhost.example.com" and "http://localhost@example.com" are refused.
valid_server() {
  case "$1" in https://?*) return 0 ;; http://?*) ;; *) return 1 ;; esac
  local rest="${1#http://}" hostport host port=""
  hostport="${rest%%/*}"; host="${hostport%%:*}"
  [ "$hostport" = "$host" ] || port="${hostport#*:}"
  case "$host" in localhost|127.0.0.1) ;; *) return 1 ;; esac
  case "$port" in *[!0-9]*) return 1 ;; esac
  [ "$hostport" = "$host" ] || [ -n "$port" ]
}

norm_url() { local u="$1"; while [ "${u%/}" != "$u" ]; do u="${u%/}"; done; printf '%s' "$u"; }

rc_require_runtime() {
  [ -x "$NODE_DIR/bin/node" ] && [ -x "$BIN/cvr-claude" ] || die "the isolated runtime is not installed; run: $0 install"
  local v; v="$("$NODE_DIR/bin/node" -v 2>/dev/null | sed 's/^v//')"
  version_ge "$v" "$RC_NODE_MIN" || die "reelcreator needs Node >= $RC_NODE_MIN (node:sqlite); ROOT has $v. Run: $0 install"
}

rc_copy() {
  [ -f "$RC_SRC/reelcreator.mjs" ] && [ -f "$RC_SRC/package.json" ] \
    || die "reelcreator source not found (expected $RC_SRC/reelcreator.mjs and package.json)"
  ( umask 077; mkdir -p "$RC_DIR" "$RC_STATE" "$RC_LOGS" )
  chmod 700 "$RC_STATE"
  # Code only: tests, fixtures and local state never go into ROOT.
  rsync -a --delete --exclude '/test/' --exclude '/node_modules/' --exclude '.DS_Store' --exclude '*.db' \
    --exclude '*.db-*' "$RC_SRC/" "$RC_DIR/"
  local ver
  ver="$("$NODE_DIR/bin/node" -p 'require(process.argv[1]).version || "?"' "$RC_DIR/package.json" 2>/dev/null || echo "?")"
  ok "reelcreator v$ver copied to $RC_DIR"
}

rc_write_plist() {
  rc_owns_label || die "$NOT_MAIN: it cannot replace the LaunchAgent $RC_LABEL"
  mkdir -p "$HOME/Library/LaunchAgents"
  local node mjs root wd lo le path
  node="$(xml_escape "$NODE_DIR/bin/node")"; mjs="$(xml_escape "$RC_DIR/reelcreator.mjs")"
  root="$(xml_escape "$ROOT")"; wd="$(xml_escape "$RC_STATE")"
  lo="$(xml_escape "$RC_LOGS/reelcreator.out.log")"; le="$(xml_escape "$RC_LOGS/reelcreator.err.log")"
  path="$(xml_escape "$BIN:$NODE_DIR/bin:$FFMPEG_DIR:$CLAUDE_PREFIX/bin:/usr/bin:/bin:/usr/sbin:/sbin")"
  # optional: RC_RENDER_WORKERS=N agent/setup.sh reelcreator-install … (e.g. 2 on an 8 GB Mac)
  local workers=""
  case "${RC_RENDER_WORKERS:-}" in
    '') ;;
    [1-8]) workers="    <key>RC_RENDER_WORKERS</key><string>$RC_RENDER_WORKERS</string>" ;;
    *) die "RC_RENDER_WORKERS must be 1-8" ;;
  esac
  cat > "$RC_PLIST.new" <<EOF
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<!-- Generated by panel/agent/setup.sh reelcreator-install. Remove with: setup.sh reelcreator-uninstall -->
<plist version="1.0">
<dict>
  <key>Label</key><string>$RC_LABEL</string>
  <key>ProgramArguments</key>
  <array>
    <string>$node</string>
    <string>--disable-warning=ExperimentalWarning</string>
    <string>$mjs</string>
    <string>run</string>
  </array>
  <key>EnvironmentVariables</key>
  <dict>
    <key>CVR_ROOT</key><string>$root</string>
    <key>CVR_HOME</key><string>$root</string>
    <key>CLAUDE_CONFIG_DIR</key><string>$root/claude-home</string>
    <key>ANTHROPIC_CONFIG_DIR</key><string>$root/anthropic-config</string>
    <key>DISABLE_AUTOUPDATER</key><string>1</string>
    <key>PATH</key><string>$path</string>
    <key>LANG</key><string>en_US.UTF-8</string>
$workers
  </dict>
  <key>WorkingDirectory</key><string>$wd</string>
  <key>RunAtLoad</key><true/>
  <key>KeepAlive</key>
  <dict>
    <key>SuccessfulExit</key><false/>
  </dict>
  <key>LimitLoadToSessionType</key><string>Aqua</string>
  <key>ProcessType</key><string>Standard</string>
  <key>ThrottleInterval</key><integer>10</integer>
  <key>ExitTimeOut</key><integer>$RC_EXIT_TIMEOUT</integer>
  <key>Umask</key><integer>63</integer>
  <key>StandardOutPath</key><string>$lo</string>
  <key>StandardErrorPath</key><string>$le</string>
</dict>
</plist>
EOF
  ( umask 077; touch "$RC_LOGS/reelcreator.out.log" "$RC_LOGS/reelcreator.err.log" )
  chmod 600 "$RC_LOGS/reelcreator.out.log" "$RC_LOGS/reelcreator.err.log"
  plutil -lint "$RC_PLIST.new" >/dev/null || { rm -f "$RC_PLIST.new"; die "generated plist is invalid"; }
  chmod 644 "$RC_PLIST.new"
  mv -f "$RC_PLIST.new" "$RC_PLIST"
}

# rc_pair <server> <name>: show the pairing code and wait for the approval. CVR_PAIR_NO_OPEN=1 (the Mac app sets it)
# leaves the browser closed: the app shows the code and opens the approval page in its own window.
rc_pair() {
  local server="$1" name="$2" pinfo id
  local args=(pair --server "$server")
  [ -z "$name" ] || args+=(--name "$name")
  [ "${CVR_PAIR_NO_OPEN:-0}" != "1" ] || args+=(--no-open)
  if [ -n "${CVR_LINK_CODE:-}" ]; then
    # The install line of a link has a one-time code: no approval is necessary. The code goes on stdin and never to a log.
    local rc=0
    step "Connect this Mac with your link"
    printf '%s' "$CVR_LINK_CODE" | "$BIN/reelcreator" "${args[@]}" --link-stdin || rc=$?
    [ "$rc" != 3 ] || die "The link does not work now. Make a new link on your phone."
    [ "$rc" = 0 ] || die "pairing did not finish"
  else
    step "Pair this Mac (approve the code in the web app)"
    "$BIN/reelcreator" "${args[@]}" || die "pairing did not finish"
  fi
  pinfo="$(rc_paired_info)"; id="${pinfo%%	*}"
  [ -n "$id" ] || die "pairing did not store an agent id in $RC_DB"
  ok "paired (agent $id)"
}

# claude-ready: the last step of the setup in the Mac app. It signs in to Claude in the browser when necessary, then asks
# Claude one time, so that "ready" is true.
cmd_claude_ready() {
  [ -x "$BIN/reelcreator" ] && [ -x "$BIN/cvr-claude" ] || die "the isolated runtime is not installed; run: $0 install"
  step "Claude on this Mac"
  exec "$BIN/reelcreator" claude-ready
}

# connect: pair first, with the smallest download (Node and the agent code). The agent is not started here, because
# the render tools are not there yet. Idempotent: a Mac that is paired with this server stays as it is, unless the server
# says that it does not know this Mac (rc_server_knows).
cmd_connect() {
  local server="" name=""
  while [ $# -gt 0 ]; do
    case "$1" in
      --server) [ $# -ge 2 ] || die "--server needs a URL"; server="$2"; shift 2 ;;
      --name)   [ $# -ge 2 ] || die "--name needs a value"; name="$2"; shift 2 ;;
      *) die "unknown connect option: $1" ;;
    esac
  done
  [ -n "$server" ] || die "usage: $0 connect --server <url> [--name \"Studio Mac\"]"
  valid_server "$server" || die "--server must be https:// (or http://localhost for dev)"
  server="$(norm_url "$server")"
  preflight
  step "Connect this Mac -> $ROOT (server $server)"
  make_dirs
  install_node "$(detect_arch)"
  local pinfo id cur forgot=0
  pinfo="$(rc_paired_info)"; id="${pinfo%%	*}"; cur="$(norm_url "${pinfo#*	}")"
  if [ -n "$id" ] && [ "$cur" = "$server" ]; then
    local know; know="$(rc_server_knows)"
    if [ "$know" != unknown ]; then
      ok "already paired with $server (agent $id)"
      if [ "$know" = unclear ] && [ -n "${CVR_LINK_CODE:-}" ]; then info "the server gave no clear answer about this Mac, so its connection stays"; fi
      return 0
    fi
    forgot=1; info "the server does not know this Mac: it connects again"
  elif [ -n "$id" ]; then
    die "this Mac is paired with $cur, not $server. Run: $0 reelcreator unpair   then run this again"
  fi
  # Not paired, removed in the web app, or not known by the server. A LaunchAgent of an earlier setup is stopped for the pairing (a running
  # agent must not hold the database) and started again after it. A paired Mac never comes here.
  local again=0
  if [ -f "$RC_PLIST" ] && rc_owns_label; then again=1; fi
  if [ "$again$forgot" = 11 ]; then trap rc_back EXIT; fi
  rc_unload
  rc_copy
  write_rc_wrapper
  rc_pair "$server" "$name"
  trap - EXIT
  if [ "$again" = 1 ] && [ -x "$BIN/cvr-claude" ]; then rc_start; fi
}

# rc_start: load the LaunchAgent and wait until the agent runs.
rc_start() {
  launchctl enable "gui/$(id -u)/$RC_LABEL" 2>/dev/null || true
  launchctl bootstrap "gui/$(id -u)" "$RC_PLIST" 2>/dev/null \
    || { sleep 2; launchctl bootstrap "gui/$(id -u)" "$RC_PLIST"; } \
    || die "launchctl bootstrap failed (see $RC_LOGS/reelcreator.err.log)"
  local i=0 st=""
  while [ $i -lt 20 ]; do
    st="$(launchctl print "gui/$(id -u)/$RC_LABEL" 2>/dev/null | awk '/^[[:space:]]*state = /{print $3; exit}')"
    [ "$st" = "running" ] && break
    sleep 0.5; i=$((i + 1))
  done
  [ "$st" = "running" ] || die "reelcreator is not running (state: ${st:-unknown}); see $RC_LOGS/reelcreator.err.log"
  ok "LaunchAgent $RC_LABEL running (starts at login, restarts after a crash)"
}

cmd_reelcreator_install() {
  local server="" name=""
  while [ $# -gt 0 ]; do
    case "$1" in
      --server) [ $# -ge 2 ] || die "--server needs a URL"; server="$2"; shift 2 ;;
      --name)   [ $# -ge 2 ] || die "--name needs a value"; name="$2"; shift 2 ;;
      *) die "unknown reelcreator-install option: $1" ;;
    esac
  done
  [ -n "$server" ] || die "usage: $0 reelcreator-install --server <url> [--name \"Studio Mac\"]"
  valid_server "$server" || die "--server must be https:// (or http://localhost for dev)"
  server="$(norm_url "$server")"
  preflight
  command -v plutil >/dev/null 2>&1 || die "missing system tool: plutil"
  command -v launchctl >/dev/null 2>&1 || die "missing system tool: launchctl"
  rc_owns_label || die "$NOT_MAIN: it cannot stop or replace the LaunchAgent $RC_LABEL. Set CVR_REELCREATOR_LABEL to a different label"
  rc_require_runtime
  step "reelcreator -> $ROOT (server $server)"
  rc_copy
  write_wrappers
  step "HyperFrames (second renderer)"
  install_hyperframes
  step "whisper-cli (writes down speech on this Mac)"
  install_whisper "$(detect_arch)"
  step "Voicebox (free voice on this Mac)"
  install_voicebox "$(detect_arch)"

  local pinfo id cur
  pinfo="$(rc_paired_info)"; id="${pinfo%%	*}"; cur="$(norm_url "${pinfo#*	}")"
  local know=known
  if [ -n "$id" ] && [ "$cur" = "$server" ]; then know="$(rc_server_knows)"; fi
  if [ "$know" = unknown ] && [ -z "${CVR_LINK_CODE:-}" ] && [ "${CVR_PAIR_NO_OPEN:-0}" = 1 ]; then
    # An update in the Mac app: no person waits here for a code. The app has its own button for the connection.
    warn "the server does not know this Mac. Connect it again in the app"
  elif [ "$know" = unknown ]; then
    info "the server does not know this Mac: it connects again"
    trap rc_back EXIT
    rc_unload
    rc_pair "$server" "$name"
    trap - EXIT
  elif [ -n "$id" ] && [ "$cur" = "$server" ]; then
    ok "already paired with $server (agent $id)"
  elif [ -n "$id" ]; then
    die "this Mac is paired with $cur, not $server. Run: $0 reelcreator unpair   then run this again"
  else
    rc_unload   # a running agent must not hold the database while pairing
    rc_pair "$server" "$name"
  fi

  rc_write_plist
  rc_unload
  rc_start
  info "status: \"$BIN/reelcreator\" status    logs: $RC_LOGS/reelcreator.log"
}

cmd_reelcreator_uninstall() {
  local pinfo id
  if [ -x "$BIN/reelcreator" ] && [ -f "$RC_DIR/reelcreator.mjs" ]; then
    pinfo="$(rc_paired_info)"; id="${pinfo%%	*}"
    if [ -n "$id" ]; then
      rc_unload
      if "$BIN/reelcreator" unpair >/dev/null 2>&1; then ok "unpaired (agent $id)"
      else warn "unpair failed (server unreachable?); revoke this Mac in the web app"; fi
    fi
  fi
  rc_unload
  if ! rc_owns_label; then info "$NOT_MAIN: the LaunchAgent $RC_LABEL stays as it is"
  elif [ -f "$RC_PLIST" ]; then rm -f "$RC_PLIST"; ok "removed LaunchAgent $RC_LABEL"; else info "LaunchAgent $RC_LABEL not installed"; fi
  # The agent's Keychain items (identity key, agent token). Missing items are fine. They belong to the main installation.
  if is_main_install; then
    security delete-generic-password -s reelcreator -a identity-key >/dev/null 2>&1 || true
    security delete-generic-password -s reelcreator -a agent-token >/dev/null 2>&1 || true
  else
    info "$NOT_MAIN: the Keychain items of the main agent stay as they are"
  fi
  rm -rf "${RC_DIR:?}" "${RC_STATE:?}" "$BIN/reelcreator"
  ok "removed $RC_DIR, $RC_STATE and $BIN/reelcreator"
}

# The reel library (agent lib/library.mjs, lib/config.mjs libraryDir): the one-line file RC_STATE/library-dir.
# The agent reads it at each job, so a change needs no restart. RC_LIBRARY_DIR in the agent's env would win.
RC_LIBRARY_FILE="$RC_STATE/library-dir"
RC_LIBRARY_DEFAULT="$HOME/Movies/Create Viral Reels"

rc_library_dir() {
  local v=""
  [ -f "$RC_LIBRARY_FILE" ] && v="$(head -1 "$RC_LIBRARY_FILE" | sed -e 's/^[[:space:]]*//' -e 's/[[:space:]]*$//')"
  case "$v" in
    '') printf '%s' "$RC_LIBRARY_DEFAULT" ;;
    [Oo][Ff][Ff]) printf 'off' ;;
    '~') printf '%s' "$HOME" ;;
    '~/'*) printf '%s' "$HOME/${v#\~/}" ;;
    *) printf '%s' "$v" ;;
  esac
}

cmd_library_dir() {
  local v="${1:-}"
  if [ -z "$v" ]; then
    v="$(rc_library_dir)"
    if [ "$v" = off ]; then info "reel library: off (set a folder with: $0 library-dir <path>)"
    else info "reel library: $v"; fi
    return 0
  fi
  [ $# -le 1 ] || die "library-dir takes one argument: <path>|off|default (quote a path with spaces)"
  ( umask 077; mkdir -p "$RC_STATE" )
  case "$v" in
    off|OFF|Off)
      printf 'off\n' > "$RC_LIBRARY_FILE"; ok "reel library off: finished reels stay only in the web app" ;;
    default)
      rm -f "$RC_LIBRARY_FILE"; ok "reel library: $RC_LIBRARY_DEFAULT (default)" ;;
    *)
      case "$v" in '~') v="$HOME" ;; '~/'*) v="$HOME/${v#\~/}" ;; /*) ;; *) v="$PWD/$v" ;; esac
      if [ ! -d "$v" ]; then mkdir -p "$v" && chmod 755 "$v" 2>/dev/null || true; fi
      [ -d "$v" ] && [ -w "$v" ] || die "cannot write to $v (pick a folder you own; macOS asks before an app writes to Desktop, Documents or Downloads)"
      printf '%s\n' "$v" > "$RC_LIBRARY_FILE"; ok "reel library: $v" ;;
  esac
  chmod 600 "$RC_LIBRARY_FILE" 2>/dev/null || true
}

cmd_reelcreator() {
  if [ "${1:-}" = config ] && [ "${2:-}" = library-dir ]; then shift 2; cmd_library_dir "$@"; return; fi
  [ -x "$BIN/reelcreator" ] || die "reelcreator is not installed; run: $0 reelcreator-install --server <url>"
  exec "$BIN/reelcreator" "$@"
}

restart_rc_if_loaded() {
  rc_owns_label || return 0
  if [ -f "$RC_PLIST" ] && rc_loaded; then
    if launchctl kickstart -k "gui/$(id -u)/$RC_LABEL" >/dev/null 2>&1; then ok "reelcreator restarted"
    else warn "could not restart reelcreator; run: $0 reelcreator-install --server <url>"; fi
  fi
}

# Blender HD 3D (optional; the CVR Studio templates 3d-story and cvr-film, lib/jobs/studio_render.mjs). The engine's
# own `studio blender setup --yes` installs the latest Blender 5 (the newest stable 5.x of download.blender.org,
# its .sha256 checked; the same gate as tools/blender.mjs and the agent: Blender 5.0 or newer), the MPFB add-on, the
# MakeHuman CC0 people packs and the Poly Haven CC0 textures (about 1 GB of downloads, 1.3 GB on disk) in its
# per-user folders. This script never downloads Blender itself:
#   ~/Library/Application Support/CVR Studio   (Blender.app, blender-assets; shared with the user's own engine copies)
#   ~/Library/Application Support/Blender/<5.x>  (MPFB and its people packs: where Blender keeps add-ons on macOS)
# A job finds them there (the agent's jobs see the same HOME). Not under ROOT: uninstall leaves them.
# The engine's small settings file (blender.json: GPU, speed) goes to ROOT/state/studio-3d/.studio.
studio_3d() {
  mkdir -p "$STATE/studio-3d"
  iso env STUDIO_WORKSPACE="$STATE/studio-3d" "$NODE_DIR/bin/node" "$ENGINE/studio/tools/studio.mjs" "$@"
}

# No 3D on Intel Macs: Blender 5 has no Intel Mac build. The real CPU counts (a shell under Rosetta on Apple Silicon
# still has hw.optional.arm64 = 1). The agent uses the same test (lib/jobs/studio_render.mjs appleSilicon).
apple_silicon() { [ "$(/usr/sbin/sysctl -n hw.optional.arm64 2>/dev/null || echo 0)" = "1" ]; }
NO_3D_INTEL="3D styles need a Mac with Apple Silicon (M1 or newer). All 2D styles work on this Mac."

install_3d() {
  if ! apple_silicon; then info "Blender HD 3D skipped: $NO_3D_INTEL"; return 0; fi
  [ -f "$ENGINE/studio/tools/blender.mjs" ] || die "the engine has no CVR Studio Blender tools ($ENGINE/studio/tools/blender.mjs)"
  info "studio blender setup --yes (10-40 minutes the first time, mostly download time; run install --with-3d again to continue)"
  studio_3d blender setup --yes || die "the Blender HD 3D setup failed; run: $0 install --with-3d"
  local out; out="$(studio_3d blender doctor 2>&1 | head -1 || true)"
  case "$out" in
    *✓*) ok "Blender HD 3D ready: ${out#*✓ }" ;;
    *)   die "Blender HD 3D is not ready: ${out:-no answer}" ;;
  esac
}

# ---------------------------------------------------------------- Voicebox (agent lib/voicebox.mjs reads the state)
# voicebox_state <installing|ready|failed|skipped> [reason]: STATE/voicebox.json, shown in the panel
voicebox_state() {
  local st="$1" why="${2:-}"
  mkdir -p "$STATE"
  why="$(printf '%s' "$why" | tr -d '"\\' | tr '\n\t' '  ' | cut -c1-280)"
  printf '{"state":"%s","reason":"%s","version":"%s","at":"%s"}\n' "$st" "$why" "$VOICEBOX_VERSION" "$(date -u +%Y-%m-%dT%H:%M:%SZ)" > "$STATE/voicebox.json"
}
# voicebox_fail <reason> [keep]: "keep" leaves the part file, so the next try continues the download from it.
voicebox_fail() {
  voicebox_state failed "$1"; warn "Voicebox: $1 (reels still work with ElevenLabs or the system voice; run install again to retry)"
  rm -rf "$VOICEBOX_DIR.new"; [ "${2:-}" = keep ] || rm -f "$TMP"/voicebox*.part
  return 0
}
file_bytes() { stat -f %z "$1" 2>/dev/null || echo 0; }
file_mb() { echo $(( $(file_bytes "$1") / 1000000 )); }

# voicebox_download <url> <part> <label>: continues from the part file (a range request). Three tries: a cut connection
# continues where it stopped. A source that cannot continue: the text says that the download starts again.
# It returns 0 when curl got the whole file. The caller checks the sha256 of the file.
voicebox_download() {
  local url="$1" part="$2" label="$3" try=1 rc code proto='=https'
  case "$url" in http://127.0.0.1:*) proto='=http' ;; esac      # only the test server (CVR_VOICEBOX_TEST_URL)
  if [ -s "$part" ]; then info "downloading $label (continues at $(file_mb "$part") MB)"; else info "downloading $label (about 600 MB)"; fi
  while :; do
    rc=0
    code="$(curl -fL -C - --proto "$proto" --tlsv1.2 -sS --connect-timeout 30 --speed-limit 1024 --speed-time 60 \
      -w '%{http_code}' -o "$part" "$url")" || rc=$?
    [ "$rc" -ne 0 ] || return 0
    if [ -s "$part" ] && { [ "$rc" -eq 33 ] || [ "$rc" -eq 36 ] || [ "$code" = 416 ]; }; then
      rm -f "$part"; info "downloading $label again from the start (the source cannot continue the download)"
    fi
    [ "$try" -lt 3 ] || return 1
    sleep "$try"; try=$((try + 1))
  done
}
voicebox_app_version() { /usr/bin/plutil -extract CFBundleShortVersionString raw "$1/Contents/Info.plist" 2>/dev/null || true; }

voicebox_stopped() {
  if [ -s "$1" ]; then voicebox_fail "the download stopped at $(file_mb "$1") MB. The next try continues from there" keep
  else voicebox_fail "the download failed ($2)"; fi
}

# install_voicebox <arch>: the pinned Voicebox.app into RUNTIME/voicebox (sha256 checked). Never stops the install:
# a failure is written to STATE/voicebox.json with its reason. CVR_SKIP_VOICEBOX=1 skips it.
# CVR_VOICEBOX_TARBALL / CVR_VOICEBOX_SHA256 (a local file and its sha256) exist for tests, and CVR_VOICEBOX_TEST_URL
# (a server on this Mac, http://127.0.0.1:<port>/…). A download that stopped keeps its part file for the next try.
install_voicebox() {
  local arch="$1" want url app="$VOICEBOX_DIR/Voicebox.app" cur free part f
  if [ "${CVR_SKIP_VOICEBOX:-0}" = "1" ]; then voicebox_state skipped "turned off (CVR_SKIP_VOICEBOX=1)"; info "Voicebox skipped (CVR_SKIP_VOICEBOX=1)"; return 0; fi
  cur="$(voicebox_app_version "$app")"
  if [ -x "$app/Contents/MacOS/voicebox-server" ] && [ "$cur" = "$VOICEBOX_VERSION" ]; then
    voicebox_state ready; ok "Voicebox $cur (already installed)"; return 0
  fi
  eval "want=\${CVR_VOICEBOX_SHA256:-\$VOICEBOX_SHA256_$arch}"
  case "$want" in [0-9a-f][0-9a-f][0-9a-f][0-9a-f]*) ;; *) voicebox_fail "no pinned checksum for this Mac ($arch)"; return 0 ;; esac
  mkdir -p "$TMP" "$RUNTIME"
  part="$TMP/voicebox-$(printf '%s' "$want" | cut -c1-12).tar.gz.part"          # the checksum in the name: never the part of another version
  for f in "$TMP"/voicebox*.part; do [ "$f" = "$part" ] || rm -f "$f"; done
  free="$(df -m "$ROOT" 2>/dev/null | awk 'NR==2{print $4}')"
  if [ -n "$free" ] && [ $((free + $(file_mb "$part"))) -lt "$VOICEBOX_MB" ]; then voicebox_fail "not enough free disk (${free} MB free, about $VOICEBOX_MB MB needed)"; return 0; fi
  voicebox_state installing
  if [ -n "${CVR_VOICEBOX_TARBALL:-}" ]; then
    cp -f "$CVR_VOICEBOX_TARBALL" "$part" || { voicebox_fail "test tarball missing"; return 0; }
  else
    if [ "$arch" = arm64 ]; then url="$VOICEBOX_BASE_URL/Voicebox_aarch64.app.tar.gz"; else url="$VOICEBOX_BASE_URL/Voicebox_x64.app.tar.gz"; fi
    case "${CVR_VOICEBOX_TEST_URL:-}" in http://127.0.0.1:*) url="$CVR_VOICEBOX_TEST_URL" ;; esac
    local label="Voicebox $VOICEBOX_VERSION for $arch" kept
    kept="$(file_bytes "$part")"
    # A part file that is already the whole file needs no download.
    if [ "$kept" -eq 0 ] || [ "$(sha256_of "$part")" != "$want" ]; then
      voicebox_download "$url" "$part" "$label" || { voicebox_stopped "$part" "$url"; return 0; }
      # A part file that was damaged gives a wrong checksum: one more time, from the start.
      if [ "$kept" -gt 0 ] && [ "$(sha256_of "$part")" != "$want" ]; then
        rm -f "$part"; info "downloading $label again from the start (the part on this Mac was damaged)"
        voicebox_download "$url" "$part" "$label" || { voicebox_stopped "$part" "$url"; return 0; }
      fi
    fi
  fi
  local got; got="$(sha256_of "$part")"
  [ "$got" = "$want" ] || { voicebox_fail "checksum mismatch (expected $want, got $got)"; return 0; }
  rm -rf "$VOICEBOX_DIR.new"; mkdir -p "$VOICEBOX_DIR.new"
  tar -xzf "$part" -C "$VOICEBOX_DIR.new" || { voicebox_fail "the download does not unpack"; return 0; }
  rm -f "$part"
  [ -x "$VOICEBOX_DIR.new/Voicebox.app/Contents/MacOS/voicebox-server" ] || { voicebox_fail "voicebox-server is missing from the app"; return 0; }
  if [ -z "${CVR_VOICEBOX_SHA256:-}" ]; then   # the real app (not a test fake): its Developer ID signature
    local team
    codesign -v "$VOICEBOX_DIR.new/Voicebox.app" 2>/dev/null || { voicebox_fail "the app signature is not valid"; return 0; }
    team="$(codesign -dv "$VOICEBOX_DIR.new/Voicebox.app" 2>&1 | awk -F= '/^TeamIdentifier=/{print $2}')"
    [ "$team" = "$VOICEBOX_TEAM_ID" ] || { voicebox_fail "the app is signed by an unexpected team ($team)"; return 0; }
  fi
  xattr -dr com.apple.quarantine "$VOICEBOX_DIR.new/Voicebox.app" 2>/dev/null || true
  rm -rf "$VOICEBOX_DIR"; mv "$VOICEBOX_DIR.new" "$VOICEBOX_DIR"
  voicebox_state ready
  ok "Voicebox $(voicebox_app_version "$app") -> $VOICEBOX_DIR (sha256 + Developer ID $VOICEBOX_TEAM_ID verified; voice models download on first use)"
}

cmd_voicebox_install() {
  preflight
  mkdir -p "$STATE" "$TMP" "$RUNTIME"
  step "Voicebox $VOICEBOX_VERSION -> $VOICEBOX_DIR"
  install_voicebox "$(detect_arch)"
}

# ---------------------------------------------------------------- whisper-cli (agent lib/jobs/face_prepare.mjs)
whisper_fail() { warn "whisper-cli: $1 (face videos then need an ElevenLabs key; run install again to retry)"; rm -rf "$RUNTIME/whisper.new" "$TMP/whisper.tar.gz.part"; return 0; }

# install_whisper <arch>: the pinned whisper-cli and its libraries into RUNTIME/whisper-<version>-<arch> (sha256 checked).
# Never stops the install. CVR_SKIP_WHISPER=1 skips it. CVR_WHISPER_TARBALL / CVR_WHISPER_SHA256 exist for tests.
install_whisper() {
  local arch="$1" want got os name="whisper-$WHISPER_VERSION-$1" part="$TMP/whisper.tar.gz.part" new="$RUNTIME/whisper.new" src f
  if [ "${CVR_SKIP_WHISPER:-0}" = "1" ]; then info "whisper-cli skipped (CVR_SKIP_WHISPER=1)"; return 0; fi
  if [ -x "$RUNTIME/$name/bin/whisper-cli" ] && [ "$(readlink "$WHISPER_DIR" 2>/dev/null || true)" = "$name" ]; then
    ok "whisper-cli $WHISPER_VERSION (already installed)"; return 0
  fi
  os="$(sw_vers -productVersion 2>/dev/null | cut -d. -f1 || true)"
  if [ -n "$os" ] && [ "$os" -lt "$WHISPER_MACOS_MIN" ]; then whisper_fail "it needs macOS $WHISPER_MACOS_MIN or newer (this is $os)"; return 0; fi
  eval "want=\${CVR_WHISPER_SHA256:-\$WHISPER_SHA256_$arch}"
  if [ -n "${CVR_WHISPER_TARBALL:-}" ]; then
    cp -f "$CVR_WHISPER_TARBALL" "$part" || { whisper_fail "test tarball missing"; return 0; }
  else
    info "downloading whisper-cli $WHISPER_VERSION ($arch, about 4 MB)"
    # "QQ==" is the public guest token of this file store, not a secret
    curl -fL --retry 3 --proto '=https' --tlsv1.2 -sS -H 'Authorization: Bearer QQ==' -o "$part" "$WHISPER_BASE_URL$want" \
      || { whisper_fail "the download failed"; return 0; }
  fi
  got="$(sha256_of "$part")"
  [ "$got" = "$want" ] || { whisper_fail "checksum mismatch (expected $want, got $got)"; return 0; }
  rm -rf "$new"; mkdir -p "$new/x" "$new/bin" "$new/lib"
  tar -xzf "$part" -C "$new/x" || { whisper_fail "the download does not unpack"; return 0; }
  rm -f "$part"
  src="$new/x/whisper-cpp/$WHISPER_VERSION"
  [ -f "$src/libexec/bin/whisper-cli" ] || { whisper_fail "whisper-cli is missing from the download"; return 0; }
  # only the program, its libraries (it finds them at ../lib) and its license
  cp "$src/libexec/bin/whisper-cli" "$new/bin/" || { whisper_fail "the program could not be copied"; return 0; }
  for f in "$src"/libexec/lib/*.dylib; do
    if [ -e "$f" ]; then cp -P "$f" "$new/lib/" || { whisper_fail "a library could not be copied"; return 0; }; fi
  done
  if [ -f "$src/LICENSE" ]; then cp "$src/LICENSE" "$new/" || true; fi
  rm -rf "$new/x"
  chmod -R u+w "$new"; chmod 755 "$new/bin/whisper-cli"
  xattr -dr com.apple.quarantine "$new" 2>/dev/null || true
  for f in "$new"/lib/*.dylib "$new/bin/whisper-cli"; do
    if [ -f "$f" ] && [ ! -L "$f" ] && ! codesign -v "$f" 2>/dev/null; then codesign -s - -f "$f" 2>/dev/null || true; fi
  done
  "$new/bin/whisper-cli" --help >/dev/null 2>&1 || { whisper_fail "the program does not start on this Mac"; return 0; }
  rm -rf "${RUNTIME:?}/$name"; mv "$new" "$RUNTIME/$name"
  ln -sfh "$name" "$WHISPER_DIR"
  ok "whisper-cli $WHISPER_VERSION -> $WHISPER_DIR (sha256 verified; the speech model downloads at its first use)"
}

cmd_whisper_install() {
  preflight
  mkdir -p "$STATE" "$TMP" "$RUNTIME"
  step "whisper-cli $WHISPER_VERSION -> $WHISPER_DIR"
  install_whisper "$(detect_arch)"
}

cmd_install() {
  local edir="" eurl="" esum="" with3d=0
  while [ $# -gt 0 ]; do
    case "$1" in
      --with-3d)       with3d=1; shift ;;
      --engine-dir)    [ $# -ge 2 ] || die "--engine-dir needs a path"; edir="$2"; shift 2 ;;
      --engine-url)    [ $# -ge 2 ] || die "--engine-url needs a URL"; eurl="$2"; shift 2 ;;
      --engine-sha256) [ $# -ge 2 ] || die "--engine-sha256 needs a hex digest"; esum="$2"; shift 2 ;;
      *) die "unknown install option: $1" ;;
    esac
  done
  [ -z "$edir" ] || [ -z "$eurl" ] || die "use either --engine-dir or --engine-url, not both"
  preflight
  local arch; arch="$(detect_arch)"
  step "CreateViralReels isolated environment ($arch) -> $ROOT"
  make_dirs
  migrate_old_workspace
  install_node "$arch"
  install_ffmpeg "$arch"
  install_claude
  setup_claude_home
  write_wrappers
  step "Reel engine + Claude skill"
  install_engine "$edir" "$eurl" "$esum"
  install_skill
  step "HyperFrames (second renderer)"
  install_hyperframes
  step "whisper-cli (writes down speech on this Mac)"
  install_whisper "$(detect_arch)"
  step "Voicebox (free voice on this Mac)"
  install_voicebox "$(detect_arch)"
  if [ "$with3d" -eq 1 ]; then
    step "Blender HD 3D (3d-story)"
    install_3d
  fi
  restart_serve_if_loaded
  restart_rc_if_loaded
  find "$TMP" -maxdepth 1 -name '*.part' ! -name 'voicebox-*.part' -exec rm -rf {} + 2>/dev/null || true   # the free voice continues from its part file
  print_next_steps
  step "Done. Run the isolated Claude with:  \"$BIN/cvr-claude\""
}

cmd_status() {
  preflight
  step "CreateViralReels: $ROOT"
  [ -d "$ROOT" ] || { info "not installed"; return 0; }
  local v
  v="$("$NODE_DIR/bin/node" -v 2>/dev/null || echo missing)";                         info "node:    $v"
  v="$("$FFMPEG_DIR/ffmpeg" -version 2>/dev/null | head -1 | awk '{print $3}' || true)";  info "ffmpeg:  ${v:-missing}"
  v="$("$FFMPEG_DIR/ffprobe" -version 2>/dev/null | head -1 | awk '{print $3}' || true)"; info "ffprobe: ${v:-missing}"
  v="$("$BIN/cvr-claude" --version 2>/dev/null || echo missing)";                      info "claude:  $v"
  # "auth status" exits non-zero when signed out, so take its JSON first and print only the boolean.
  local js; js="$("$BIN/cvr-claude" auth status --json 2>/dev/null || true)"
  v="$(printf '%s' "$js" | "$NODE_DIR/bin/node" -e \
        'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>{try{console.log(JSON.parse(s).loggedIn===true)}catch{console.log("unknown")}})' 2>/dev/null || echo unknown)"
  info "claude logged in (isolated): $v"
  if [ -f "$ENGINE/cli.mjs" ] && [ -x "$BIN/cvr-reel" ]; then
    local n src=""
    n="$("$BIN/cvr-reel" styles 2>/dev/null | grep -c '"event":"style"' || true)"
    [ -f "$STATE/engine.source" ] && src="$(cat "$STATE/engine.source")"
    info "engine:  v$(engine_version), ${n:-0} styles ready  (from ${src:-unknown})"
  else
    info "engine:  not installed"
  fi
  if [ -f "$SKILL_DST/SKILL.md" ]; then info "skill:   $SKILL_NAME installed (claude-home/skills)"; else info "skill:   missing"; fi
  if [ -f "$STATE/elevenlabs.key" ]; then info "ElevenLabs key: set (state/elevenlabs.key)"; else info "ElevenLabs key: not set (reels render without voice)"; fi
  if [ -x "$WHISPER_DIR/bin/whisper-cli" ]; then info "whisper-cli: $WHISPER_VERSION ($WHISPER_DIR)"; else info "whisper-cli: not installed (face videos need an ElevenLabs key)"; fi
  v="$(voicebox_app_version "$VOICEBOX_DIR/Voicebox.app")"
  if [ -n "$v" ]; then info "Voicebox: $v ($VOICEBOX_DIR)"
  else info "Voicebox: $(sed -n 's/.*"state":"\([a-z]*\)".*"reason":"\([^"]*\)".*/\1 \2/p' "$STATE/voicebox.json" 2>/dev/null || echo 'not installed')"; fi
  v=""
  local d
  for d in "$PW_DIR"/chromium*; do [ -d "$d" ] && v="$v${d##*/} "; done
  info "Playwright browsers: ${v:-none}"
  if [ -x "$BIN/cvr-hf" ] && [ -f "$HF_DIR/node_modules/hyperframes/package.json" ]; then
    v="$("$BIN/cvr-hf" --version 2>/dev/null | tr -d '[:space:]' || true)"
    info "hyperframes: ${v:-broken} (telemetry off), chrome: $([ -x "$(cat "$HF_DIR/browser-path" 2>/dev/null)" ] && echo ok || echo missing), $(du -sh "$HF_DIR" 2>/dev/null | awk '{print $1}')"
  else
    info "hyperframes: not installed (run: $0 hyperframes-install)"
  fi
  if ! apple_silicon; then
    info "3D (Blender): $NO_3D_INTEL"
  elif [ -f "$ENGINE/studio/tools/blender.mjs" ] && [ -x "$NODE_DIR/bin/node" ]; then
    v="$(studio_3d blender doctor 2>/dev/null | head -1 || true)"
    case "$v" in
      *✓*) info "3D (Blender, 3d-story): ${v#*✓ }" ;;
      *)   info "3D (Blender, 3d-story): not ready (optional; run: $0 install --with-3d)" ;;
    esac
  fi
  if [ -f "$ENGINE/cli.mjs" ] && [ -x "$BIN/cvr-reel" ]; then
    # doctor prints JSON lines; show failed checks and the summary only.
    local out
    out="$("$BIN/cvr-reel" doctor 2>&1 || true)"
    printf '%s\n' "$out" | "$NODE_DIR/bin/node" -e '
      let s="";process.stdin.on("data",d=>s+=d).on("end",()=>{
        let res=null;const bad=[];
        for(const l of s.split("\n")){try{const j=JSON.parse(l);if(j.event==="check"&&!j.ok)bad.push(j.name+": "+String(j.detail||"").slice(0,90));if(j.event==="result")res=j}catch{}}
        console.log("  · doctor: "+(res?res.passed+"/"+res.total+" checks passed":"no result"));
        for(const b of bad)console.log("      ✗ "+b);
      })' || info "doctor: could not run"
  fi
  local h=""
  if [ -f "$SERVE_PLIST" ]; then
    if serve_loaded; then v="LaunchAgent loaded"; else v="LaunchAgent installed but not loaded"; fi
  else
    v="LaunchAgent not installed"
  fi
  if h="$(serve_health)"; then info "render server: up on 127.0.0.1:$SERVE_PORT $h ($v)"
  else info "render server: not answering on 127.0.0.1:$SERVE_PORT ($v)"; fi
  if [ -f "$RC_DIR/reelcreator.mjs" ]; then
    local rinfo rid rsrv
    rinfo="$(rc_paired_info)"; rid="${rinfo%%	*}"; rsrv="${rinfo#*	}"
    if [ -f "$RC_PLIST" ]; then
      if rc_loaded; then v="LaunchAgent loaded"; else v="LaunchAgent installed but not loaded"; fi
    else
      v="LaunchAgent not installed"
    fi
    if [ -n "$rid" ]; then info "reelcreator: paired with $rsrv (agent $rid), $v"
    else info "reelcreator: installed, not paired, $v"; fi
    v="$(rc_library_dir)"
    if [ "$v" = off ]; then info "reel library: off (turn on: $0 library-dir default)"
    else info "reel library: $v (change: $0 library-dir <path>|off)"; fi
  else
    info "reelcreator: not installed"
  fi
  info "disk: $(du -sh "$ROOT" 2>/dev/null | awk '{print $1}')"
}

cmd_uninstall() {
  preflight
  local yes=0
  [ "${1:-}" = "--yes" ] && yes=1
  [ -d "$ROOT" ] || { info "nothing to remove ($ROOT does not exist)"; return 0; }
  if [ "$yes" -ne 1 ]; then
    printf 'Delete %s (isolated Node, ffmpeg, Claude, its login config, engine, workspace and videos)? [y/N] ' "$ROOT" > /dev/tty
    local a=""; read -r a < /dev/tty || true
    case "$a" in y|Y|yes) ;; *) info "cancelled"; return 0 ;; esac
  fi
  # Only ROOT is deleted. ~/.claude, ~/.claude.json, ~/.local/bin/claude and the main Claude login are never touched.
  # The isolated Claude's own Keychain item (a config-dir-specific service name) is left in place; remove it with
  # "cvr-claude auth logout" BEFORE uninstalling if the isolated instance was signed in.
  cmd_serve_uninstall
  if [ -f "$RC_PLIST" ] || [ -d "$RC_DIR" ]; then cmd_reelcreator_uninstall; fi
  chmod -R u+w "$ROOT" 2>/dev/null || true
  rm -rf "$ROOT"
  ok "removed $ROOT"
}

main() {
  local cmd="${1:-}"; [ $# -gt 0 ] && shift
  case "$cmd" in
    install)   cmd_install "$@" ;;
    status)    cmd_status ;;
    claude)    [ -x "$BIN/cvr-claude" ] || die "not installed; run: $0 install"; exec "$BIN/cvr-claude" "$@" ;;
    reel)      [ -x "$BIN/cvr-reel" ] || die "not installed; run: $0 install"; exec "$BIN/cvr-reel" "$@" ;;
    serve)     cmd_serve "$@" ;;
    serve-install)   cmd_serve_install ;;
    serve-uninstall) cmd_serve_uninstall ;;
    uninstall) cmd_uninstall "$@" ;;
    connect)   cmd_connect "$@" ;;
    claude-ready) cmd_claude_ready ;;
    reelcreator-install)   cmd_reelcreator_install "$@" ;;
    reelcreator-uninstall) preflight; cmd_reelcreator_uninstall ;;
    reelcreator) cmd_reelcreator "$@" ;;
    hyperframes-install) cmd_hyperframes_install ;;
    voicebox-install)    cmd_voicebox_install ;;
    whisper-install)     cmd_whisper_install ;;
    hf)        [ -x "$BIN/cvr-hf" ] || die "HyperFrames is not installed; run: $0 hyperframes-install"; exec "$BIN/cvr-hf" "$@" ;;
    pair)        cmd_reelcreator pair "$@" ;;
    library-dir) cmd_library_dir "$@" ;;
    ""|-h|--help|help) sed -n '2,42p' "$0" | sed 's/^# \{0,1\}//' ;;
    *) die "unknown command: $cmd (install|connect|status|claude|claude-ready|reel|serve|serve-install|serve-uninstall|uninstall|reelcreator-install|reelcreator-uninstall|reelcreator|pair|library-dir|hyperframes-install|voicebox-install|whisper-install|hf)" ;;
  esac
}

main "$@"
