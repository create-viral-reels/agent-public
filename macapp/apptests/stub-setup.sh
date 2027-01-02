#!/bin/bash
# A stand-in for agent/setup.sh, for the tests of the Mac app only. It prints the same lines as the real script and
# makes the same files, but it downloads nothing and touches only "$HOME" (a test home). It never calls launchctl,
# the Keychain or the network.
set -euo pipefail
case "$HOME" in */cvr-apptest-*) ;; *) echo "stub-setup: HOME is not a test home" >&2; exit 97 ;; esac
ROOT="$HOME/Library/Application Support/CreateViralReels"
DB="$ROOT/reelcreator-state/reelcreator.db"
SPEED="${STUB_SPEED:-$(cat "$HOME/stub-speed" 2>/dev/null || echo 1)}"     # seconds for one slow part
ok()   { printf '  \033[32m✓\033[0m %s\n' "$*"; }
info() { printf '  · %s\n' "$*"; }
die()  { printf '  \033[31m✗\033[0m %s\n' "$*" >&2; exit 1; }
step() { printf '\n\033[1m%s\033[0m\n' "$*"; }
printf '%s skipvoice=%s noopen=%s%s\n' "$*" "${CVR_SKIP_VOICEBOX:-}" "${CVR_PAIR_NO_OPEN:-}" "${CVR_LINK_CODE:+ link=yes}" >> "$HOME/stub-setup.log"
mkf() { mkdir -p "$(dirname "$1")"; : > "$1"; }
# grow <file> <bytes>: a download that the app can see (a sparse file: no real disk use)
grow() {
  local f="$1" total="$2" i
  mkdir -p "$(dirname "$f")"
  for i in 1 2 3 4; do
    dd if=/dev/zero of="$f" bs=1 count=0 seek=$((total * i / 4)) 2>/dev/null
    sleep "$SPEED"
  done
  rm -f "$f"
}
once() { if [ -e "$HOME/$1" ]; then rm -f "$HOME/$1"; return 0; fi; return 1; }

cmd="${1:-}"; [ $# -gt 0 ] && shift
case "$cmd" in
  connect)
    [ "${1:-}" = "--server" ] || die "usage: connect --server <url>"
    server="$2"
    step "Connect this Mac -> $ROOT (server $server)"
    ok "folders under $ROOT"
    if [ -e "$ROOT/runtime/node/bin/node" ]; then ok "node v22.24.0 (already installed)"; else
      info "downloading Node v22.24.0 (arm64)"
      grow "$ROOT/tmp/node-v22.24.0-darwin-arm64.tar.gz.part" 50034294
      once stub-fail-connect && die "download failed: https://nodejs.org/dist/v22.24.0/node-v22.24.0-darwin-arm64.tar.gz"
      mkf "$ROOT/runtime/node/bin/node"
      ok "node v22.24.0 (sha256 verified, matches nodejs.org SHASUMS256.txt)"
    fi
    if [ -f "$DB" ] && [ -n "$(sqlite3 "$DB" "SELECT value FROM settings WHERE key='agent_id'")" ]; then ok "already paired with $server (agent 11111111-2222-3333-4444-555555555555)"; exit 0; fi
    mkf "$ROOT/reelcreator/reelcreator.mjs"; mkf "$ROOT/bin/reelcreator"
    ok "reelcreator v0.1.0 copied to $ROOT/reelcreator"
    ok "wrapper $ROOT/bin/reelcreator"
    if [ -n "${CVR_LINK_CODE:-}" ]; then
      step "Connect this Mac with your link"
      if once stub-old-link; then printf '  ✗ The link does not work now. Make a new link on your phone.\n' >&2; die "The link does not work now. Make a new link on your phone."; fi
      : > "$HOME/stub-approved"
    else
    step "Pair this Mac (approve the code in the web app)"
    [ "${CVR_PAIR_NO_OPEN:-}" = "1" ] || die "the app did not ask for a closed browser"
    printf '\n  Pairing code:  WDJB-MJHT\n  Approve it at: %s/#/agents/pair?code=WDJB-MJHT\n  (signed in as an admin; the page opens by itself)\n\n' "$server"
    fi
    i=0; while [ ! -e "$HOME/stub-approved" ]; do sleep 0.3; i=$((i + 1)); [ $i -lt 400 ] || { printf '  ✗ The pairing code expired. Run reelcreator pair again.\n' >&2; die "pairing did not finish"; }; done
    rm -f "$HOME/stub-approved"
    mkdir -p "$(dirname "$DB")"
    sqlite3 "$DB" "CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS jobs (id TEXT PRIMARY KEY, type TEXT, status TEXT, data_json TEXT, attempt INT, lease_until INT, work_dir TEXT, pid INT NULL, stage TEXT, pct INT, error_json TEXT NULL, created_at INT, updated_at INT);
      INSERT OR REPLACE INTO settings VALUES ('agent_id','11111111-2222-3333-4444-555555555555'),('server_url','$server'),('name','Test Mac');"
    printf '  Paired as "Test Mac". Start the agent with: reelcreator run\n'
    ok "paired (agent 11111111-2222-3333-4444-555555555555)"
    ;;
  install)
    step "CreateViralReels isolated environment (arm64) -> $ROOT"
    ok "folders under $ROOT"; ok "node v22.24.0 (already installed)"
    info "downloading ffmpeg 9.1 (arm64)"; grow "$ROOT/tmp/ffmpeg.zip.part" 28623086
    once stub-fail-install && die "download failed: https://ffmpeg.example/ffmpeg.zip"
    info "downloading ffprobe 9.1 (arm64)"; sleep "$SPEED"
    ok "ffmpeg 9.1 + ffprobe (sha256 + Developer ID KU3N25YGLU verified)"
    info "npm install -g --prefix <ROOT>/claude @anthropic-ai/claude-code@2.1.349"; sleep "$SPEED"
    once stub-fail-npm && exit 126          # a network loss in npm: the real installer stops with no text
    ok "claude 2.1.349 in $ROOT/claude"; ok "claude config dir $ROOT/claude-home"
    mkf "$ROOT/bin/cvr-claude"; ok "wrappers $ROOT/bin/{cvr-claude,cvr-reel,cvr-env}"
    step "Reel engine + Claude skill"
    mkf "$ROOT/engine/cli.mjs"; ok "engine v1.0.0 copied from $HOME/Library/Application Support/CreateViralReels-Setup/engine"
    info "npm ci --omit=dev (engine)"; sleep "$SPEED"; ok "engine node_modules installed from package-lock.json"
    info "npm ci --omit=dev --ignore-scripts (studio)"; ok "studio node_modules installed from package-lock.json"
    info "playwright-core install chromium-headless-shell (PLAYWRIGHT_BROWSERS_PATH=<ROOT>/runtime/ms-playwright)"; sleep "$SPEED"
    ok "Chromium headless shell 1243 in $ROOT/runtime/ms-playwright"
    step "Motion (second renderer)"
    info "npm ci --omit=dev --ignore-scripts (motion 0.10.46, lockfile-pinned)"; sleep "$SPEED"; ok "motion installed from package-lock.json"
    info "motion browser ensure (chrome-headless-shell -> <ROOT>/runtime/motion/cache)"; ok "chrome-headless-shell $ROOT/runtime/motion/cache"
    step "whisper-cli (writes down speech on this Mac)"; ok "whisper-cli 1.8.3 (already installed)"
    step "Voicebox (free voice on this Mac)"
    if [ "${CVR_SKIP_VOICEBOX:-0}" = "1" ]; then info "Voicebox skipped (CVR_SKIP_VOICEBOX=1)"; else ok "Voicebox 0.7.3 (already installed)"; fi
    step "Next steps (owner)"
    step "Done. Run the isolated Claude with:  \"$ROOT/bin/cvr-claude\""
    ;;
  reelcreator-install)
    step "reelcreator -> $ROOT (server ${2:-})"
    [ -e "$ROOT/bin/cvr-claude" ] || die "the isolated runtime is not installed; run: $0 install"
    ok "reelcreator v0.1.0 copied to $ROOT/reelcreator"
    step "Motion (second renderer)"; ok "chrome-headless-shell for motion (already installed)"
    step "whisper-cli (writes down speech on this Mac)"; ok "whisper-cli 1.8.3 (already installed)"
    step "Voicebox (free voice on this Mac)"; info "Voicebox skipped (CVR_SKIP_VOICEBOX=1)"
    ok "already paired with ${2:-} (agent 11111111-2222-3333-4444-555555555555)"
    mkf "$HOME/Library/LaunchAgents/com.createviralreels.reelcreator.plist"
    # The stand-in for the LaunchAgent: a process of its own that "polls" each second. It is not a child of the app.
    if [ ! -e "$HOME/fake-agent.pid" ] || ! kill -0 "$(cat "$HOME/fake-agent.pid")" 2>/dev/null; then
      nohup /bin/bash -c "trap 'exit 0' TERM; while [ -d '$HOME' ]; do sqlite3 '$DB' \"INSERT OR REPLACE INTO settings VALUES ('last_poll_at', CAST(strftime('%s','now') AS INT) * 1000)\" 2>/dev/null; sleep 1; done" >/dev/null 2>&1 &
      echo $! > "$HOME/fake-agent.pid"; disown || true
    fi
    echo running > "$HOME/fake-launchd-state"
    ok "LaunchAgent com.createviralreels.reelcreator running (starts at login, restarts after a crash)"
    ;;
  voicebox-install)
    step "Voicebox 0.7.3 -> $ROOT/runtime/voicebox"
    mkdir -p "$ROOT/state"
    part="$ROOT/tmp/voicebox-abcdef012345.tar.gz.part"
    if [ -s "$part" ]; then info "downloading Voicebox 0.7.3 for arm64 (continues at $(( $(stat -f %z "$part") / 1000000 )) MB)"; sleep 2.5
    else info "downloading Voicebox 0.7.3 for arm64 (about 600 MB)"; fi
    if once stub-cut-voice; then         # the real installer keeps the part file of a download that stopped
      mkdir -p "$ROOT/tmp"; dd if=/dev/zero of="$part" bs=1 count=0 seek=252000000 2>/dev/null; sleep "$SPEED"; sleep 1
      printf '{"state":"failed","reason":"the download stopped at 252 MB. The next try continues from there","version":"0.7.3"}\n' > "$ROOT/state/voicebox.json"
      printf '  \033[33m!\033[0m Voicebox: the download stopped at 252 MB. The next try continues from there\n' >&2; exit 0
    fi
    grow "$part" 651408053
    if once stub-fail-voice; then
      printf '{"state":"failed","reason":"the download failed (https://voice.example/app.tar.gz)","version":"0.7.3"}\n' > "$ROOT/state/voicebox.json"
      printf '  \033[33m!\033[0m Voicebox: the download failed (reels still work with the other voices; run install again to retry)\n' >&2; exit 0
    fi
    mkf "$ROOT/runtime/voicebox/Voicebox.app/Contents/MacOS/voicebox-server"
    printf '{"state":"ready","reason":"","version":"0.7.3"}\n' > "$ROOT/state/voicebox.json"
    ok "Voicebox 0.7.3 -> $ROOT/runtime/voicebox (sha256 + Developer ID verified; voice models download on first use)"
    ;;
  claude-ready)
    [ ! -e "$HOME/stub-old-bundle" ] || die "unknown command: claude-ready (install|connect|status)"
    step "Claude on this Mac"
    info "waiting for your Claude sign-in"; sleep "$SPEED"
    once stub-fail-claude && die "Claude did not answer. Check your internet connection, then try again."
    ok "signed in to Claude"; info "asking Claude one time"; ok "Claude answers"
    ;;
  *) die "unknown command: $cmd" ;;
esac
