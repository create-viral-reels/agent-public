#!/bin/bash
# Create Viral Reels: install or update the Mac app.
#
#   curl -fsSL __CVR_SERVER__/install-app.sh | bash
#
# With a link from the phone the line has a one-time code: … | CVR_LINK_CODE=<code> bash. The script leaves the code in the
# folder of the app (link-code, mode 600). The app then connects this Mac with no sign-in, and deletes the file.
#
# The same command installs the app the first time and updates it later. It puts "Create Viral Reels.app" in
# /Applications (or ~/Applications when /Applications is not writable), with no sudo, and opens it.
#
# It touches ONLY the app bundle in the Applications folder, its own temporary folder and that one file. It never reads or
# changes the Mac agent: ~/Library/Application Support/CreateViralReels, ~/Library/LaunchAgents, the Keychain
# and ~/Library/Logs stay as they are, so the connection to the server survives an update.
#
# The release step (package-app.sh) writes the values marked __LIKE_THIS__ into this file: the base URL of the
# download, the archive name, its SHA-256, the version and build, the bundle id, the CPU types and the oldest
# macOS. When this file comes from the panel server, nginx writes the server address into __CVR_SERVER__ (as it
# does for install.sh). A value that nobody filled in is read from <base>/cvr-app.json.
#
# Options (environment variables, mostly for tests):
#   CVR_APP_BASE_URL=<url>      where cvr-app.zip and cvr-app.json are (https, or http on 127.0.0.1/localhost)
#   CVR_APP_INSTALL_DIR=<dir>   the folder that gets the app (must exist and be writable)
#   CVR_APP_NO_OPEN=1           do not open the app at the end
#   CVR_APP_FORCE=1             install again when the same version is already there
#   CVR_APP_SYSTEM_APPS=<dir>   tests only: use this folder in place of /Applications
#   CVR_APP_OPEN_CMD=<program>  tests only: run this in place of /usr/bin/open (it gets the app path)
#
# bash 3.2 compatible. All code is in main(), called on the last line: bash reads the whole script before it
# runs anything, so a cut-off download of this script does nothing.

main() {
  set -euo pipefail
  local app_name="Create Viral Reels.app"
  local base="${CVR_APP_BASE_URL:-__CVR_APP_BASE_URL__}"
  local archive="__APP_ARCHIVE__" sha="__APP_SHA256__" version="__APP_VERSION__" build="__APP_BUILD__"
  local bundle_id="__APP_BUNDLE_ID__" archs="__APP_ARCHS__" min_macos="__APP_MIN_MACOS__"
  local system_apps="${CVR_APP_SYSTEM_APPS:-/Applications}"
  open_cmd="${CVR_APP_OPEN_CMD:-/usr/bin/open}"
  # Not local: cleanup() runs when the script exits, after main() returned.
  tmp=""; stage=""; old=""; root=""; dest=""; was_running=0; swapped=0

  say()  { printf '\033[1m==> %s\033[0m\n' "$*"; }
  ok()   { printf '  \033[32m✓\033[0m %s\n' "$*"; }
  info() { printf '  · %s\n' "$*"; }
  warn() { printf '  \033[33m!\033[0m %s\n' "$*" >&2; }
  die()  { printf '\033[31m✗ %s\033[0m\n' "$*" >&2; exit 1; }

  # Runs on every exit. Removes the temporary folder and the staged copy. If the swap stopped half way,
  # it puts the old app back, so the Applications folder never holds a half-installed app.
  cleanup() {
    if [ -n "$old" ] && [ -e "$old" ]; then
      if [ "$swapped" = 1 ]; then rm -rf "$old"; else rm -rf "$dest"; mv "$old" "$dest" 2>/dev/null || true; fi
    fi
    [ -n "$stage" ] && rm -rf "$stage"
    [ -n "$tmp" ] && rm -rf "$tmp"
    return 0
  }
  trap cleanup EXIT
  trap 'exit 130' INT TERM HUP

  plist_get() { /usr/bin/plutil -extract "$2" raw -o - "$1" 2>/dev/null || true; }
  unfilled() { case "$1" in ""|__*__) return 0 ;; *) return 1 ;; esac; }
  ver_lt() {  # ver_lt A B: true when A < B (numeric fields, missing fields are 0)
    local a="$1" b="$2" x y i
    for i in 1 2 3; do
      x="$(printf '%s' "$a" | cut -d. -f"$i")"; y="$(printf '%s' "$b" | cut -d. -f"$i")"
      x="${x:-0}"; y="${y:-0}"
      case "$x$y" in *[!0-9]*) return 1 ;; esac
      [ "$x" -lt "$y" ] && return 0
      [ "$x" -gt "$y" ] && return 1
    done
    return 1
  }
  # get <url> <file> <what>: download with one clear message on failure
  get() {
    local rc=0 bar="-s"
    [ -t 2 ] && [ "$3" = "the app" ] && bar="--progress-bar"
    curl -fL $bar --retry 2 --connect-timeout 20 --proto '=https,http' -o "$2" "$1" || rc=$?
    case "$rc" in
      0) return 0 ;;
      6|7|28|35) die "cannot reach $base to download $3. Check the internet connection, then run the command again." ;;
      18|56|92) die "the download of $3 stopped before the end. Run the command again." ;;
      22) die "the server has no file $1 (the app is not released there yet)." ;;
      23) die "cannot write the download to the temporary folder (the disk is full?)." ;;
      *) die "the download of $3 failed (curl error $rc). Run the command again." ;;
    esac
  }
  # Processes whose command line holds the path of the installed app's program folder (exact text, no pattern).
  app_pids() {
    ps -axww -o pid= -o command= 2>/dev/null | CVR_P="$dest/Contents/MacOS/" awk 'index($0, ENVIRON["CVR_P"]) { print $1 }' || true
  }
  wait_gone() {  # wait_gone <seconds>: true when no process of the installed app is left
    local n=$(( $1 * 5 ))
    while [ "$n" -gt 0 ]; do [ -z "$(app_pids)" ] && return 0; sleep 0.2; n=$((n - 1)); done
    [ -z "$(app_pids)" ]
  }

  # ---------------------------------------------------------------- checks
  [ "$(uname -s)" = "Darwin" ] || die "this installer is for macOS"
  [ "$(id -u)" -ne 0 ] || die "do not run it with sudo"
  local t
  for t in curl shasum ditto codesign plutil; do
    command -v "$t" >/dev/null 2>&1 || die "missing system tool: $t"
  done
  case "$base" in
    *CVR_SERVER*|*CVR_APP_BASE_URL*|"") die "the download address was not filled in (the release step did not set it). Set CVR_APP_BASE_URL." ;;
    https://?*) ;;
    http://?*)
      # http only for this Mac. The host is compared exactly (localhost or 127.0.0.1, with an optional port).
      local hp="${base#http://}"; hp="${hp%%/*}"
      local hh="${hp%%:*}" pp=""
      [ "$hp" = "$hh" ] || pp="${hp#*:}"
      case "$hh" in localhost|127.0.0.1) ;; *) die "the download address must be https:// (got: $base)" ;; esac
      case "$pp" in *[!0-9]*) die "the download address must be https:// (got: $base)" ;; esac
      [ "$hp" = "$hh" ] || [ -n "$pp" ] || die "the download address must be https:// (got: $base)" ;;
    *) die "the download address must be https:// (got: $base)" ;;
  esac
  while [ "${base%/}" != "$base" ]; do base="${base%/}"; done

  tmp="$(mktemp -d "${TMPDIR:-/tmp}/cvr-app.XXXXXX")" || die "cannot make a temporary folder"

  # Values that the release step did not write come from the manifest next to the archive.
  if unfilled "$sha" || unfilled "$archive" || unfilled "$version"; then
    get "$base/cvr-app.json" "$tmp/cvr-app.json" "the version file"
    archive="$(plist_get "$tmp/cvr-app.json" archive)"; sha="$(plist_get "$tmp/cvr-app.json" sha256)"
    version="$(plist_get "$tmp/cvr-app.json" version)"; build="$(plist_get "$tmp/cvr-app.json" build)"
    bundle_id="$(plist_get "$tmp/cvr-app.json" bundle_id)"; archs="$(plist_get "$tmp/cvr-app.json" archs)"
    min_macos="$(plist_get "$tmp/cvr-app.json" min_macos)"
  fi
  case "$sha" in *[!0-9a-f]*|"") die "the version file on the server is not valid (no SHA-256). Run the command again later." ;; esac
  [ "${#sha}" -eq 64 ] || die "the version file on the server is not valid (bad SHA-256). Run the command again later."
  case "$archive" in */*|""|__*) die "the version file on the server is not valid (archive name). Run the command again later." ;; esac
  unfilled "$build" && build=""; unfilled "$bundle_id" && bundle_id=""
  unfilled "$archs" && archs=""; unfilled "$min_macos" && min_macos=""

  say "Create Viral Reels app ${version:-}"

  local cpu; cpu="$(uname -m)"
  [ "$(sysctl -n sysctl.proc_translated 2>/dev/null || echo 0)" = "1" ] && cpu="arm64"
  if [ "$cpu" = "x86_64" ]; then
    case " $archs " in
      *" x86_64 "*|*" any "*|"  ") ;;
      *) die "this app is for Apple Silicon Macs (M1 or later). It cannot run on this Intel Mac." ;;
    esac
    warn "Intel Mac: the app and the usual reel styles work. The 3D styles do not work on an Intel Mac."
  fi
  if [ -n "$min_macos" ]; then
    local os; os="$(sw_vers -productVersion 2>/dev/null || echo 0)"
    ver_lt "$os" "$min_macos" && die "this app needs macOS $min_macos or later (this Mac has $os)."
  fi

  # ---------------------------------------------------------------- where it goes
  if [ -n "${CVR_APP_INSTALL_DIR:-}" ]; then
    root="$CVR_APP_INSTALL_DIR"
    [ -d "$root" ] || die "the install folder does not exist: $root"
  elif [ -d "$HOME/Applications/$app_name" ] && [ ! -d "$system_apps/$app_name" ]; then
    root="$HOME/Applications"                 # update the copy where it already is
  elif [ -d "$system_apps" ] && [ -w "$system_apps" ] && { [ ! -e "$system_apps/$app_name" ] || [ -w "$system_apps/$app_name" ]; }; then
    root="$system_apps"
  else
    root="$HOME/Applications"
    mkdir -p "$root" 2>/dev/null || die "cannot make the folder $root. Check its permissions, then run the command again."
  fi
  [ -w "$root" ] || die "cannot write to $root. Check its permissions, then run the command again."
  root="$(cd "$root" && pwd -P)"
  dest="$root/$app_name"

  # Same version already there and intact: nothing to download.
  if [ -d "$dest" ] && [ -z "${CVR_APP_FORCE:-}" ] && [ -n "$version" ]; then
    local have_v have_b
    have_v="$(plist_get "$dest/Contents/Info.plist" CFBundleShortVersionString)"
    have_b="$(plist_get "$dest/Contents/Info.plist" CFBundleVersion)"
    if [ "$have_v" = "$version" ] && { [ -z "$build" ] || [ "$have_b" = "$build" ]; } \
       && codesign --verify --deep --strict "$dest" >/dev/null 2>&1; then
      ok "version $version is already installed in $root"
      open_app
      return 0
    fi
  fi

  # ---------------------------------------------------------------- download and check
  info "download $archive"
  get "$base/$archive" "$tmp/$archive" "the app"
  local got; got="$(shasum -a 256 "$tmp/$archive" | cut -d' ' -f1)"
  [ "$got" = "$sha" ] || die "the download does not match its checksum (it is damaged or not the released file). Nothing was installed. Run the command again."
  ok "checksum ok"

  mkdir "$tmp/unpack"
  ditto -x -k "$tmp/$archive" "$tmp/unpack" 2>/dev/null || die "cannot unpack the app (the disk is full?). Nothing was installed."
  local new="$tmp/unpack/$app_name" exe
  [ -f "$new/Contents/Info.plist" ] || die "the archive does not hold \"$app_name\". Nothing was installed."
  exe="$(plist_get "$new/Contents/Info.plist" CFBundleExecutable)"
  [ -n "$exe" ] && [ -x "$new/Contents/MacOS/$exe" ] || die "the app in the archive has no program file. Nothing was installed."
  if [ -n "$bundle_id" ] && [ "$(plist_get "$new/Contents/Info.plist" CFBundleIdentifier)" != "$bundle_id" ]; then
    die "the app in the archive is not Create Viral Reels ($bundle_id). Nothing was installed."
  fi
  codesign --verify --deep --strict "$new" >/dev/null 2>&1 || die "the signature of the app is not valid. Nothing was installed."
  local new_v; new_v="$(plist_get "$new/Contents/Info.plist" CFBundleShortVersionString)"

  # ---------------------------------------------------------------- install
  # Copy to a hidden name in the same folder first, so the last step is only a rename.
  stage="$root/.cvr-app-new.$$"
  rm -rf "$stage"
  ditto "$new" "$stage" 2>/dev/null || die "cannot copy the app to $root (no permission, or the disk is full). Nothing was changed."
  codesign --verify --deep --strict "$stage" >/dev/null 2>&1 || die "cannot copy the whole app to $root (the disk is full?). Nothing was changed."

  if [ -d "$dest" ]; then
    local old_v; old_v="$(plist_get "$dest/Contents/Info.plist" CFBundleShortVersionString)"
    info "replace version ${old_v:-unknown} with ${new_v:-$version}"
    if [ -n "$(app_pids)" ]; then
      was_running=1
      info "close the open app"
      # The app's normal quit is a stop signal (it saves its state). No kill -9: a busy app stays, and we stop.
      kill -TERM $(app_pids) 2>/dev/null || true
      wait_gone 15 || true
      [ -z "$(app_pids)" ] || die "the app is busy and did not close. Close Create Viral Reels, then run the command again. Nothing was changed."
    fi
    old="$root/.cvr-app-old.$$"
    rm -rf "$old"
    mv "$dest" "$old" 2>/dev/null || { old=""; die "cannot replace the app in $root (no permission). Nothing was changed."; }
  fi
  mv "$stage" "$dest" 2>/dev/null || die "cannot put the app in $root. The old version is back in place."
  swapped=1; stage=""
  [ -n "$old" ] && rm -rf "$old"; old=""
  ok "installed version ${new_v:-$version} in $root"

  open_app
}

# save_link: the code of the install line, for the app. Never printed. A code of a wrong form is not kept.
save_link() {
  local code="${CVR_LINK_CODE:-}" dir="$HOME/Library/Application Support/CreateViralReelsApp"
  unset CVR_LINK_CODE
  [ -n "$code" ] || return 0
  case "$code" in rc_ml_*) ;; *) warn "the code in the line is not complete. Copy the line again."; return 0 ;; esac
  case "${code#rc_ml_}" in *[!A-Za-z0-9]*) warn "the code in the line is not complete. Copy the line again."; return 0 ;; esac
  [ "${#code}" -eq 38 ] || { warn "the code in the line is not complete. Copy the line again."; return 0; }
  if ( umask 077; mkdir -p "$dir" && rm -f "$dir/link-code" && printf '%s\n' "$code" > "$dir/link-code" ) 2>/dev/null; then
    ok "the app connects this Mac with your link"
  else
    warn "the link could not be saved for the app. Sign in in the app to connect this Mac."
  fi
}

# Open the app (or start it again after an update). Asks nothing.
open_app() {
  save_link
  if [ -n "${CVR_APP_NO_OPEN:-}" ]; then info "not opened (CVR_APP_NO_OPEN)"; printf '\nDone.\n'; return 0; fi
  if "$open_cmd" "$dest" </dev/null >/dev/null 2>&1; then
    if [ "$was_running" = 1 ]; then ok "the app started again"; else ok "the app is open"; fi
    printf '\nDone. You can close this window.\n'
  else
    warn "the app is installed, but it did not open. Open \"Create Viral Reels\" in $root."
    printf '\nDone.\n'
  fi
}

main "$@"
