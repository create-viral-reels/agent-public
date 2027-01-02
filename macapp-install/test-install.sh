#!/bin/bash
# Create Viral Reels: automatic tests of the one-line app install (install-app.sh + package-app.sh).
#
#   bash test-install.sh                              tests with the stub app (make-stub-app.sh)
#   bash test-install.sh --real "<path>/Create Viral Reels.app"
#                                                     the same, plus an install of a COPY of the real app
#                                                     (the real app is never started: "open" is recorded)
#   … --from "<folder>"                               with --real: also an update from an earlier release. The folder
#                                                     holds its four published files.
#
# Everything runs in one temporary folder with its own HOME, Applications folders and a local web server on
# 127.0.0.1 (a free port of 8771-8779). The real /Applications, ~/Applications and the real Mac agent are
# never written. The script records checksums of the real agent's files before and after, and compares them.
# About one minute. Exit 0 when each test passes.
set -uo pipefail
HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REAL_APP="${CVR_REAL_APP:-}"
FROM=""
while [ $# -gt 0 ]; do
  case "$1" in
    --real) REAL_APP="${2:-}"; shift 2 || shift ;;
    --from) FROM="${2:-}"; shift 2 || shift ;;
    *) echo "test-install: unknown option: $1" >&2; exit 2 ;;
  esac
done
APP_NAME="Create Viral Reels.app"

free_gb="$(df -g "${TMPDIR:-/tmp}" | awk 'NR==2 {print $4}')"
[ "${free_gb:-0}" -ge 2 ] || { echo "test-install: less than 2 GB free disk (${free_gb} GB). Stopped."; exit 2; }

T="$(mktemp -d "${TMPDIR:-/tmp}/cvr-app-test.XXXXXX")"; T="$(cd "$T" && pwd -P)"
WWW="$T/www"; HOME1="$T/home"; OPENLOG="$T/open.log"; STUBLOG="$T/stub.log"
mkdir -p "$WWW/install" "$HOME1" "$T/tmp" "$T/sysapps-ro" "$T/out"
chmod 555 "$T/sysapps-ro"
SRV_PID=""; CUT_PID=""; DMG_MNT=""
RESULTS="$T/results.txt"; : > "$RESULTS"; FAILS=0

pids_under_t() { ps -axww -o pid= -o command= | CVR_P="$T/" awk 'index($0, ENVIRON["CVR_P"]) && $0 !~ /test-install/ { print $1 }'; }
cleanup() {
  [ -n "$SRV_PID" ] && kill "$SRV_PID" 2>/dev/null
  [ -n "$CUT_PID" ] && kill "$CUT_PID" 2>/dev/null
  local p; for p in $(pids_under_t); do kill "$p" 2>/dev/null; done
  [ -n "$DMG_MNT" ] && hdiutil detach "$DMG_MNT" -force >/dev/null 2>&1
  sleep 0.5
  chmod -R u+w "$T" 2>/dev/null
  rm -rf "$T" 2>/dev/null || { sleep 1; rm -rf "$T"; }
}
trap cleanup EXIT

pass() { printf '%s|%s|PASS|%s\n' "$1" "$2" "${3:-}" >> "$RESULTS"; printf '  \033[32mPASS\033[0m %-4s %s %s\n' "$1" "$2" "${3:+($3)}"; }
fail() { printf '%s|%s|FAIL|%s\n' "$1" "$2" "${3:-}" >> "$RESULTS"; printf '  \033[31mFAIL\033[0m %-4s %s %s\n' "$1" "$2" "${3:+($3)}"; FAILS=$((FAILS + 1)); }
skip() { printf '%s|%s|SKIP|%s\n' "$1" "$2" "${3:-}" >> "$RESULTS"; printf '  SKIP %-4s %s %s\n' "$1" "$2" "${3:+($3)}"; }
check() { local rule="$1" name="$2"; shift 2; if "$@"; then pass "$rule" "$name"; else fail "$rule" "$name"; fi; }

tree_hash() {  # one hash for all files (content and names) under a folder; "absent" when it is not there
  [ -e "$1" ] || { echo absent; return; }
  (cd "$1" && find . \( -type f -o -type l \) -print0 | LC_ALL=C sort -z | xargs -0 shasum -a 256 2>/dev/null | shasum -a 256 | cut -d' ' -f1)
}
plist_get() { /usr/bin/plutil -extract "$2" raw -o - "$1" 2>/dev/null || true; }
app_version() { plist_get "$1/Contents/Info.plist" CFBundleShortVersionString; }
has_quarantine() { [ -n "$(xattr -r -p com.apple.quarantine "$1" 2>/dev/null)" ]; }
no_quarantine() { ! has_quarantine "$1"; }
no_leftovers() {  # no staged or old copy in an install folder, nothing left in the temporary folder
  [ -z "$(ls -A "$1" 2>/dev/null | grep '^\.cvr-app-')" ] && [ -z "$(ls -A "$T/tmp" 2>/dev/null)" ]
}
alive() { kill -0 "$1" 2>/dev/null; }
wait_for() { local n=30; while [ "$n" -gt 0 ]; do "$@" && return 0; sleep 0.1; n=$((n - 1)); done; return 1; }

# ---------------------------------------------------------------- the owner's real agent: checksums only, no secret is read
REAL_ROOT="$HOME/Library/Application Support/CreateViralReels"
real_snapshot() {
  local f
  for f in "$HOME/Library/LaunchAgents"/com.createviralreels.*.plist; do
    [ -f "$f" ] && echo "launch agent $(basename "$f"): $(shasum -a 256 "$f" | cut -d' ' -f1)"
  done
  echo "agent bin/: $(tree_hash "$REAL_ROOT/bin")"
  echo "agent reelcreator/ (code): $(tree_hash "$REAL_ROOT/reelcreator")"
  for f in identity-key agent-token; do   # attributes only (no -w): the secret itself is never read or printed
    echo "keychain item $f: $(security find-generic-password -s reelcreator -a "$f" 2>&1 | shasum -a 256 | cut -d' ' -f1)"
  done
  echo "agent process: $(launchctl print "gui/$(id -u)/com.createviralreels.reelcreator" 2>/dev/null | awk '/^[[:space:]]*pid = / {print $3}' | head -1)"
  echo "app in /Applications: $(tree_hash "/Applications/$APP_NAME")"
  echo "app in ~/Applications: $(tree_hash "$HOME/Applications/$APP_NAME")"
}
real_snapshot > "$T/real-before.txt"

# ---------------------------------------------------------------- local server
start_server() {
  local p
  for p in 8771 8772 8773 8774 8775 8776 8777 8778 8779; do
    if ! nc -z 127.0.0.1 "$p" >/dev/null 2>&1; then
      python3 -m http.server "$p" --bind 127.0.0.1 --directory "$WWW" >"$T/out/server.log" 2>&1 &
      SRV_PID=$!; disown "$SRV_PID" 2>/dev/null
      local n=40
      while [ "$n" -gt 0 ] && alive "$SRV_PID" && ! nc -z 127.0.0.1 "$p" >/dev/null 2>&1; do sleep 0.1; n=$((n - 1)); done
      if alive "$SRV_PID" && nc -z 127.0.0.1 "$p" >/dev/null 2>&1; then PORT="$p"; return 0; fi
      kill "$SRV_PID" 2>/dev/null; SRV_PID=""
    fi
  done
  return 1
}
# A server that promises the whole file and closes the connection after half of it.
cat > "$T/cut-server.py" <<'PY'
import os, socket, sys
from http.server import BaseHTTPRequestHandler, HTTPServer
root = sys.argv[1]
class H(BaseHTTPRequestHandler):
    def log_message(self, *a): pass
    def do_GET(self):
        p = os.path.join(root, self.path.lstrip('/'))
        if not os.path.isfile(p):
            self.send_error(404); return
        data = open(p, 'rb').read()
        self.send_response(200)
        self.send_header('Content-Length', str(len(data)))
        self.end_headers()
        self.wfile.write(data[:len(data) // 2]); self.wfile.flush()
        self.connection.shutdown(socket.SHUT_RDWR); self.connection.close()
for port in range(int(sys.argv[2]) + 1, 8780):
    try:
        s = HTTPServer(('127.0.0.1', port), H)
    except OSError:
        continue
    print(port, flush=True); s.serve_forever()
PY

# The stand-in for /usr/bin/open: records the call. A stub app (a script) is also started, so a restart is real.
cat > "$T/open-recorder" <<REC
#!/bin/bash
echo "open \$1" >> "$OPENLOG"
exe="\$1/Contents/MacOS/\$(/usr/bin/plutil -extract CFBundleExecutable raw -o - "\$1/Contents/Info.plist")"
if [ "\$(head -c 2 "\$exe")" = "#!" ]; then CVR_STUB_LOG="$STUBLOG" "\$exe" </dev/null >/dev/null 2>&1 & fi
exit 0
REC
chmod +x "$T/open-recorder"

publish() {  # publish <dist folder>: what the release step uploads
  cp "$1/install-app.sh" "$WWW/install-app.sh"
  cp "$1/cvr-app.zip" "$1/cvr-app.zip.sha256" "$1/cvr-app.json" "$WWW/install/"
}
make_release() {  # make_release <name> <version> <build>
  "$HERE/make-stub-app.sh" "$T/build-$1" "$2" "$3" >/dev/null \
    && CVR_APP_BASE_URL="http://127.0.0.1:$PORT/install" "$HERE/package-app.sh" "$T/build-$1/$APP_NAME" "$T/dist-$1" >/dev/null
}
# run_install <home> [VAR=value …]: THE one command, as a user runs it, in a clean environment. Sets RC, OUT, ERR.
run_install() {
  local home="$1"; shift
  OUT="$T/out/stdout.txt"; ERR="$T/out/stderr.txt"
  env -i HOME="$home" PATH=/usr/bin:/bin:/usr/sbin:/sbin TMPDIR="$T/tmp" \
    CVR_APP_SYSTEM_APPS="$T/sysapps-ro" CVR_APP_OPEN_CMD="$T/open-recorder" "$@" \
    /bin/bash -c "curl -fsSL http://127.0.0.1:$PORT/install-app.sh | bash" </dev/null >"$OUT" 2>"$ERR"
  RC=$?
}
one_clear_message() { [ "$RC" -ne 0 ] && [ "$(grep -c '✗' "$ERR")" = 1 ] && [ "$(wc -l < "$ERR" | tr -d ' ')" = 1 ] && ! grep -q 'Done' "$OUT"; }

echo "test-install: temporary folder $T"
start_server || { echo "test-install: no free port in 8771-8779"; exit 2; }
echo "test-install: local server on 127.0.0.1:$PORT"
make_release v1 0.1.0 1 && make_release v2 0.2.0 2 || { echo "test-install: cannot build the stub releases"; exit 2; }

# A fake agent in the test home: config, token, launch agent. The update must leave each byte as it is.
FA="$HOME1/Library/Application Support/CreateViralReels"
mkdir -p "$FA/reelcreator-state" "$FA/bin" "$FA/state" "$HOME1/Library/LaunchAgents" "$HOME1/Library/Logs/CreateViralReels"
printf 'fake sqlite config: server=https://example.invalid agent=agt_test\n' > "$FA/reelcreator-state/reelcreator.db"
printf 'fake-agent-token-0123456789\n' > "$FA/reelcreator-state/agent-token"; chmod 600 "$FA/reelcreator-state/agent-token"
printf 'fake-render-token\n' > "$FA/state/render-token"
printf '#!/bin/bash\necho reelcreator\n' > "$FA/bin/reelcreator"; chmod 755 "$FA/bin/reelcreator"
printf '<?xml version="1.0"?><plist version="1.0"><dict><key>Label</key><string>com.createviralreels.reelcreator</string></dict></plist>\n' \
  > "$HOME1/Library/LaunchAgents/com.createviralreels.reelcreator.plist"
agent_state() { echo "$(tree_hash "$HOME1/Library") $(cd "$HOME1/Library" && find . -exec stat -f '%N %m %p' {} + | LC_ALL=C sort | shasum -a 256 | cut -d' ' -f1)"; }
AGENT_BEFORE="$(agent_state)"

# ================================================================ R1 install
echo; echo "R1 install (clean home, /Applications not writable -> ~/Applications)"
publish "$T/dist-v1"
run_install "$HOME1"
cp "$OUT" "$T/out/r1-stdout.txt"; cp "$ERR" "$T/out/r1-stderr.txt"
DEST1="$HOME1/Applications/$APP_NAME"
check R1 "the one command exits 0" [ "$RC" -eq 0 ]
check R1 "the app is in the Applications folder of the clean home" [ -d "$DEST1" ]
check R1 "the installed version is 0.1.0" [ "$(app_version "$DEST1")" = "0.1.0" ]
check R1 "the app was opened (recorded)" [ "$(grep -c "^open $DEST1\$" "$OPENLOG" 2>/dev/null)" = 1 ]
check R1 "the opened app runs" wait_for grep -q '^start 0.1.0 ' "$STUBLOG"
check R1 "no staged copy and no temporary file is left" no_leftovers "$HOME1/Applications"
mkdir -p "$T/sysapps" "$T/home-b"
run_install "$T/home-b" CVR_APP_SYSTEM_APPS="$T/sysapps" CVR_APP_NO_OPEN=1
check R1 "a writable /Applications gets the app (and CVR_APP_NO_OPEN does not open it)" \
  [ "$RC" -eq 0 -a -d "$T/sysapps/$APP_NAME" -a ! -e "$T/home-b/Applications" -a "$(grep -c . "$OPENLOG")" = 1 ]

LINK="rc_ml_AbCdEfGhIjKlMnOpQrStUvWxYz012345"; LF="Library/Application Support/CreateViralReelsApp/link-code"
mkdir -p "$T/home-l"
check R1 "without a link there is no code file" [ ! -e "$HOME1/$LF" ]
run_install "$T/home-l" CVR_LINK_CODE="$LINK" CVR_APP_NO_OPEN=1
check R1 "the line of a link leaves its code for the app" [ "$RC" -eq 0 -a "$(cat "$T/home-l/$LF")" = "$LINK" -a "$(stat -f %Lp "$T/home-l/$LF")" = 600 ]
r1_hidden() { ! grep -q 'rc_ml_' "$OUT" "$ERR"; }
check R1 "the code is not in the output" r1_hidden
rm -f "$T/home-l/$LF"; run_install "$T/home-l" CVR_LINK_CODE="$LINK" CVR_APP_NO_OPEN=1
check R1 "the same version is already there: the code comes too" [ "$RC" -eq 0 -a -f "$T/home-l/$LF" ]
rm -f "$T/home-l/$LF"; run_install "$T/home-l" CVR_LINK_CODE='rc_ml_x$(touch x)' CVR_APP_NO_OPEN=1
check R1 "a code of a wrong form is not kept" [ "$RC" -eq 0 -a ! -e "$T/home-l/$LF" ]

# ================================================================ R2 no macOS warning on first open
echo; echo "R2 no macOS warning on first open"
check R2 "the installed app has no com.apple.quarantine attribute" no_quarantine "$DEST1"
check R2 "codesign --verify --deep --strict passes" codesign --verify --deep --strict "$DEST1"
SPCTL="$(spctl --assess --type execute -vv "$DEST1" 2>&1 | tr '\n' ' ')"
echo "  · spctl --assess says: $SPCTL"
echo "$SPCTL" > "$T/out/spctl-stub.txt"
# The opposite case: the same archive WITH the download mark (as a browser adds). The same check must fail.
mkdir -p "$T/q"; cp "$T/dist-v1/cvr-app.zip" "$T/q/cvr-app.zip"
xattr -w com.apple.quarantine "0083;$(printf '%x' "$(date +%s)");Safari;$(uuidgen)" "$T/q/cvr-app.zip"
ditto -x -k "$T/q/cvr-app.zip" "$T/q/unpacked"
if has_quarantine "$T/q/unpacked/$APP_NAME"; then
  pass R2 "opposite case: an archive with the quarantine mark gives an app with the mark (the check can fail)"
else
  echo "  · ditto did not copy the mark from the archive; mark set on the unpacked app directly"
  xattr -w com.apple.quarantine "0083;$(printf '%x' "$(date +%s)");Safari;$(uuidgen)" "$T/q/unpacked/$APP_NAME"
  check R2 "opposite case: an app with the quarantine mark is found by the check" has_quarantine "$T/q/unpacked/$APP_NAME"
fi
echo "  · spctl on the marked copy: $(spctl --assess --type execute -vv "$T/q/unpacked/$APP_NAME" 2>&1 | tr '\n' ' ')"

# ================================================================ R3 no Terminal work after the install
echo; echo "R3 the script asks nothing and ends with the open app"
r3_quiet() { [ ! -s "$T/out/r1-stderr.txt" ] && [ "$(tail -1 "$T/out/r1-stdout.txt")" = "Done. You can close this window." ] \
  && grep -q 'the app is open' "$T/out/r1-stdout.txt"; }
check R3 "with no keyboard (stdin closed) it ends with the open app and 'Done. You can close this window.'" r3_quiet
r3_no_prompt() { ! grep -nE '(^|[^a-z_])(read|sudo|select) ' "$HERE/install-app.sh" | grep -v '^[0-9]*:[[:space:]]*#' | grep -q .; }
check R3 "the installer has no read, select or sudo command" r3_no_prompt
sed 's/^/  | /' "$T/out/r1-stdout.txt"

# ================================================================ R12 update
echo; echo "R12 update over the older version"
PID1="$(awk '/^start 0.1.0 / {print $3}' "$STUBLOG" | tail -1)"
check R12 "before the update: version 0.1.0 runs (pid $PID1)" alive "${PID1:-0}"
publish "$T/dist-v2"
run_install "$HOME1"
cp "$OUT" "$T/out/r12-stdout.txt"
check R12 "the same command exits 0" [ "$RC" -eq 0 ]
check R12 "the app is now version 0.2.0, in the same place" [ "$(app_version "$DEST1")" = "0.2.0" ]
check R12 "the old app was closed with a normal stop (it wrote its quit line)" grep -q "^quit 0.1.0 $PID1\$" "$STUBLOG"
r12_restart() { [ "$(grep -c "^open $DEST1\$" "$OPENLOG")" = 2 ] && wait_for grep -q '^start 0.2.0 ' "$STUBLOG" && ! alive "$PID1" && grep -q 'started again' "$OUT"; }
check R12 "the app started again (old process gone, version 0.2.0 runs)" r12_restart
check R12 "fake agent config, token and launch agent are byte-identical (checksums, dates, modes)" [ "$(agent_state)" = "$AGENT_BEFORE" ]
check R12 "the updated app is valid and has no quarantine mark" eval 'codesign --verify --deep --strict "$DEST1" && no_quarantine "$DEST1"'
check R12 "no staged copy, old copy or temporary file is left" no_leftovers "$HOME1/Applications"
sed 's/^/  | /' "$T/out/r12-stdout.txt"
PID2="$(awk '/^start 0.2.0 / {print $3}' "$STUBLOG" | tail -1)"
run_install "$HOME1"
r12_twice() { [ "$RC" -eq 0 ] && grep -q 'already installed' "$OUT" && alive "${PID2:-0}" && [ "$(app_version "$DEST1")" = "0.2.0" ] && [ "$(agent_state)" = "$AGENT_BEFORE" ]; }
check R12 "run twice: same version stays, the open app is not stopped, exit 0" r12_twice

# ================================================================ failure cases
echo; echo "Failure cases (each: one clear message, exit not 0, no half-installed app)"
make_release v3 0.3.0 3 || fail F0 "build release 0.3.0"
CLEAN_N=0
# fail_case <rule> <name> [VAR=value …]: run the command over the installed 0.2.0 and in a clean home.
fail_case() {
  local rule="$1" name="$2" before msg; shift 2
  before="$(tree_hash "$DEST1")"
  run_install "$HOME1" "$@"
  msg="$(sed -e 's/\x1b\[[0-9;]*m//g' "$ERR" | head -1)"
  f_existing() { one_clear_message && [ "$(tree_hash "$DEST1")" = "$before" ] && [ "$(app_version "$DEST1")" = "0.2.0" ] && no_leftovers "$HOME1/Applications" && alive "${PID2:-0}" && [ "$(agent_state)" = "$AGENT_BEFORE" ]; }
  check "$rule" "$name, over version 0.2.0: old app intact and still open" f_existing
  CLEAN_N=$((CLEAN_N + 1)); local ch="$T/clean-$CLEAN_N"; mkdir -p "$ch"
  run_install "$ch" "$@"
  f_clean() { one_clear_message && [ ! -e "$ch/Applications/$APP_NAME" ] && no_leftovers "$ch/Applications"; }
  check "$rule" "$name, clean home: no app installed" f_clean
  echo "  · message: $msg"
}

# F1 wrong checksum: the server holds a changed archive (the installer knows the checksum of the release).
publish "$T/dist-v3"; printf 'x' >> "$WWW/install/cvr-app.zip"
fail_case F1 "wrong checksum"

# F2 the download stops in the middle.
publish "$T/dist-v3"
python3 "$T/cut-server.py" "$WWW" "$PORT" > "$T/out/cut-port.txt" 2>/dev/null &
CUT_PID=$!; disown "$CUT_PID" 2>/dev/null
wait_for test -s "$T/out/cut-port.txt"; CUT_PORT="$(head -1 "$T/out/cut-port.txt")"
if [ -n "$CUT_PORT" ]; then fail_case F2 "download cut in the middle" CVR_APP_BASE_URL="http://127.0.0.1:$CUT_PORT/install"
else fail F2 "download cut in the middle" "no free port for the second server"; fi
kill "$CUT_PID" 2>/dev/null; CUT_PID=""

# F3 no internet: nothing answers at the download address.
DEAD=""; for p in 8779 8778 8777 8776 8775; do nc -z 127.0.0.1 "$p" >/dev/null 2>&1 || { DEAD="$p"; break; }; done
fail_case F3 "no internet (server down)" CVR_APP_BASE_URL="http://127.0.0.1:${DEAD:-8779}/install"

# F4 permission problem in the install folder.
mkdir -p "$T/ro-root"; chmod 555 "$T/ro-root"
run_install "$T/clean-perm" CVR_APP_INSTALL_DIR="$T/ro-root"
f4a() { one_clear_message && [ -z "$(ls -A "$T/ro-root")" ] && no_leftovers "$T/ro-root"; }
check F4 "install folder not writable: nothing installed" f4a
echo "  · message: $(sed -e 's/\x1b\[[0-9;]*m//g' "$ERR" | head -1)"
before="$(tree_hash "$DEST1")"; chmod 555 "$HOME1/Applications"
run_install "$HOME1"
chmod 755 "$HOME1/Applications"
f4b() { one_clear_message && [ "$(tree_hash "$DEST1")" = "$before" ] && alive "${PID2:-0}" && no_leftovers "$HOME1/Applications"; }
check F4 "Applications folder not writable, over version 0.2.0: old app intact and still open" f4b

# F5 disk full in the install folder: a 4 MB disk image, an app of 6 MB.
mkdir -p "$T/build-big" "$T/mnt"
cp -R "$T/build-v3/$APP_NAME" "$T/build-big/"
head -c 6291456 /dev/urandom > "$T/build-big/$APP_NAME/Contents/Resources/pad.bin"
/usr/bin/plutil -replace CFBundleShortVersionString -string 0.4.0 "$T/build-big/$APP_NAME/Contents/Info.plist"
codesign --force --sign - "$T/build-big/$APP_NAME" >/dev/null 2>&1
if CVR_APP_BASE_URL="http://127.0.0.1:$PORT/install" "$HERE/package-app.sh" "$T/build-big/$APP_NAME" "$T/dist-big" >/dev/null 2>&1 \
   && hdiutil create -size 4m -fs HFS+ -volname cvrtest "$T/small.dmg" >/dev/null 2>&1 \
   && hdiutil attach "$T/small.dmg" -mountpoint "$T/mnt" -nobrowse >/dev/null 2>&1; then
  DMG_MNT="$T/mnt"
  # an older app is on the small disk first
  cp -R "$T/build-v1/$APP_NAME" "$T/mnt/"; before="$(tree_hash "$T/mnt/$APP_NAME")"
  publish "$T/dist-big"
  run_install "$T/clean-disk" CVR_APP_INSTALL_DIR="$T/mnt"
  f5() { one_clear_message && [ "$(tree_hash "$T/mnt/$APP_NAME")" = "$before" ] && [ "$(app_version "$T/mnt/$APP_NAME")" = "0.1.0" ] && no_leftovers "$T/mnt"; }
  check F5 "disk full in the install folder: old app intact, no staged copy" f5
  echo "  · message: $(sed -e 's/\x1b\[[0-9;]*m//g' "$ERR" | head -1)"
  hdiutil detach "$T/mnt" -force >/dev/null 2>&1; DMG_MNT=""
else
  skip F5 "disk full in the install folder" "cannot make the small disk image here"
fi

# F6 package-app.sh refuses a bundle that is not complete.
mkdir -p "$T/broken/$APP_NAME/Contents"
f6() { ! "$HERE/package-app.sh" "$T/broken/$APP_NAME" "$T/dist-broken" >/dev/null 2>&1 && [ ! -e "$T/dist-broken/cvr-app.zip" ]; }
check F6 "package-app.sh refuses a bundle with no Info.plist" f6

# ================================================================ the real app (a copy), when it exists
echo; echo "Real app"
if [ -n "$REAL_APP" ] && [ -d "$REAL_APP" ]; then
  mkdir -p "$T/real" "$T/home-real"
  ditto "$REAL_APP" "$T/real/$APP_NAME"
  if CVR_APP_BASE_URL="http://127.0.0.1:$PORT/install" "$HERE/package-app.sh" "$T/real/$APP_NAME" "$T/dist-real" > "$T/out/real-package.txt" 2>&1; then
    sed 's/^/  | /' "$T/out/real-package.txt"
    publish "$T/dist-real"; : > "$OPENLOG"
    run_install "$T/home-real"
    RD="$T/home-real/Applications/$APP_NAME"
    real_ok() { [ "$RC" -eq 0 ] && [ -d "$RD" ] && [ "$(grep -c "^open $RD\$" "$OPENLOG")" = 1 ] && no_leftovers "$T/home-real/Applications"; }
    check REAL "R1 install of a copy of the real app (open recorded, the app is not started)" real_ok
    check REAL "R2 no quarantine mark, codesign --verify passes" eval 'no_quarantine "$RD" && codesign --verify --deep --strict "$RD"'
    echo "  · spctl --assess says: $(spctl --assess --type execute -vv "$RD" 2>&1 | tr '\n' ' ')"
    echo "  · signature: $(codesign -dv "$RD" 2>&1 | grep -E '^(Signature|Authority|TeamIdentifier)' | tr '\n' ' ')"
    # The builder's headless check: the program in the installed copy starts and reports its version (no window).
    RV="$(env -i HOME="$T/home-real" CVR_APP_HOME="$T/home-real" PATH=/usr/bin:/bin "$RD/Contents/MacOS/$(plist_get "$RD/Contents/Info.plist" CFBundleExecutable)" --version 2>&1 | head -1)"
    check REAL "the installed program runs: --version says '$RV'" eval 'case "$RV" in *"$(app_version "$RD")"*) true ;; *) false ;; esac'
    run_install "$T/home-real"
    check REAL "run twice: already installed, exit 0" eval '[ "$RC" -eq 0 ] && grep -q "already installed" "$OUT"'
    sed 's/^/  | /' "$T/out/stderr.txt"
    if [ -n "$FROM" ]; then   # the update that a user gets: the published files of an earlier release, then this one
      NEW_V="$(app_version "$T/real/$APP_NAME")"
      OLD_V="$(/usr/bin/plutil -extract version raw -o - "$FROM/cvr-app.json")"
      UD="$T/home-update/Applications/$APP_NAME"; mkdir -p "$T/home-update"; : > "$OPENLOG"
      publish "$FROM"; run_install "$T/home-update" CVR_APP_BASE_URL="http://127.0.0.1:$PORT/install"
      check REAL "update: the earlier release $OLD_V installs in a clean home" eval '[ "$RC" -eq 0 ] && [ "$(app_version "$UD")" = "$OLD_V" ] && [ "$OLD_V" != "$NEW_V" ]'
      publish "$T/dist-real"; run_install "$T/home-update"
      sed 's/^/  | /' "$OUT"
      check REAL "update: the same command replaces $OLD_V with $NEW_V and opens the app" eval '[ "$RC" -eq 0 ] && [ "$(app_version "$UD")" = "$NEW_V" ] && [ "$(grep -c "^open $UD\$" "$OPENLOG")" = 2 ]'
      check REAL "update: the files are those of the new release, the signature is valid, nothing stays behind" eval '[ "$(tree_hash "$UD")" = "$(tree_hash "$RD")" ] && no_quarantine "$UD" && codesign --verify --deep --strict "$UD" && no_leftovers "$T/home-update/Applications"'
      run_install "$T/home-update"
      check REAL "update: a second run says that $NEW_V is already installed, in one line, and opens the app" eval '[ "$RC" -eq 0 ] && [ "$(grep -c "version $NEW_V is already installed" "$OUT")" = 1 ] && grep -q "the app is open" "$OUT" && [ "$(wc -l < "$OPENLOG" | tr -d " ")" = 3 ]'
    fi
  else
    sed 's/^/  | /' "$T/out/real-package.txt"; fail REAL "package-app.sh on a copy of the real app"
  fi
else
  skip REAL "real app" "not ready: no path given (--real <path>)"
fi

# ================================================================ the owner's real agent is untouched
echo; echo "The real agent on this Mac"
real_snapshot > "$T/real-after.txt"
if cmp -s "$T/real-before.txt" "$T/real-after.txt"; then pass SAFE "real agent files, launch agent, Keychain items and process: identical before and after"
else fail SAFE "real agent changed during the test"; diff "$T/real-before.txt" "$T/real-after.txt" | sed 's/^/  | /'; fi
sed 's/^/  | /' "$T/real-after.txt"

echo
P="$(grep -c '|PASS|' "$RESULTS")"; S="$(grep -c '|SKIP|' "$RESULTS")"
echo "test-install: $P passed, $FAILS failed, $S skipped"
[ "$FAILS" -eq 0 ]
