#!/bin/bash
# The setup.sh of the bundle of test_real.py. The connection, the agent and the Claude check are the REAL code (setup-real.sh and
# reelcreator/). The large downloads are the small stand-ins of stub-setup.sh, and Claude is reelcreator/test/fixtures/fake-claude.mjs.
# It works only in a test home, with its own key files (no Keychain) and no LaunchAgent.
set -euo pipefail
case "$HOME" in */cvr-apptest-*) ;; *) echo "real-setup: HOME is not a test home" >&2; exit 97 ;; esac
HERE="$(cd "$(dirname "$0")" && pwd)"; ROOT="$HOME/Library/Application Support/CreateViralReels"
export CVR_REELCREATOR_LABEL=com.createviralreels.apptest CVR_SERVE_LABEL=com.createviralreels.apptest.render
ok() { printf '  \033[32m✓\033[0m %s\n' "$*"; }
case "${1:-}" in
  connect)      # the Node of the test is "on this Mac already": no download
    mkdir -p "$ROOT/runtime"; [ -e "$ROOT/runtime/node" ] || ln -s "$(cat "$HOME/test-node")" "$ROOT/runtime/node"
    old="$(cat "$HOME/fake-agent.pid" 2>/dev/null || true)"; rc=0
    printf '%s%s\n' "$*" "${CVR_LINK_CODE:+ link=yes}" >> "$HOME/real-connect.log"
    /bin/bash "$HERE/setup-real.sh" "$@" || rc=$?
    # the stand-in for the LaunchAgent: the agent that ran starts again with the new pairing
    if [ -n "$old" ]; then
      kill "$old" 2>/dev/null || true; while kill -0 "$old" 2>/dev/null; do sleep 0.2; done
      nohup "$ROOT/bin/reelcreator" run >> "$HOME/agent.log" 2>&1 & echo $! > "$HOME/fake-agent.pid"; disown || true
    fi
    exit "$rc" ;;
  claude-ready) exec /bin/bash "$HERE/setup-real.sh" "$@" ;;
  install)
    /bin/bash "$HERE/stub-setup.sh" "$@"
    mkdir -p "$ROOT/bin" "$HOME/fake-claude"
    printf '#!/bin/bash\n# passes BROWSER through, as the wrapper of setup.sh\n[ "${1:-}" != "--here" ] || shift\nexport FAKE_DIR="%s"\nexec "%s" "%s" "$@"\n' "$HOME/fake-claude" "$ROOT/runtime/node/bin/node" "$HERE/fake-claude.mjs" > "$ROOT/bin/cvr-claude"
    chmod 755 "$ROOT/bin/cvr-claude" ;;
  reelcreator-install)
    ok "already paired"
    mkdir -p "$HOME/Library/LaunchAgents"; : > "$HOME/Library/LaunchAgents/com.createviralreels.reelcreator.plist"
    nohup "$ROOT/bin/reelcreator" run >> "$HOME/agent.log" 2>&1 & echo $! > "$HOME/fake-agent.pid"; disown || true
    echo running > "$HOME/fake-launchd-state"
    ok "LaunchAgent com.createviralreels.reelcreator running (starts at login, restarts after a crash)" ;;
  *) exec /bin/bash "$HERE/stub-setup.sh" "$@" ;;
esac
