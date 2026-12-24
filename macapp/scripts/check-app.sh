#!/bin/bash
# Checks of the built bundle: its files, its signature, and that it starts without a window (--version, --self-check).
#
#   bash macapp/scripts/check-app.sh ["/path/to/Create Viral Reels.app"]
set -uo pipefail
HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
APP="${1:-$HERE/dist/Create Viral Reels.app}"
EXE="$APP/Contents/MacOS/CreateViralReels"
bad=0
ck() { local name="$1"; shift; if "$@" >/dev/null 2>&1; then echo "  ok   [bundle] $name"; r=true; else echo "  FAIL [bundle] $name"; bad=1; r=false; fi
       [ -z "${CVR_TEST_RESULTS:-}" ] || printf '{"rule":"bundle","test":"check-app.sh: %s","ok":%s}\n' "$name" "$r" >> "$CVR_TEST_RESULTS"; }
pl() { /usr/bin/plutil -extract "$1" raw "$APP/Contents/Info.plist"; }
ck "the executable is there" test -x "$EXE"
ck "the pages, the fonts and the icon are in the bundle" bash -c "for f in ui/setup.html ui/setup.js ui/error.html ui/error.js ui/ui.css ui/capture.js ui/fonts/lato-latin-400.woff2 ui/fonts/lato-latin-700.woff2 ui/fonts/lato-latin-900.woff2 ui/fonts/OFL.txt AppIcon.icns; do test -s \"$APP/Contents/Resources/\$f\" || exit 1; done"
ck "Info.plist: name, bundle id, version, minimum macOS" bash -c "[ \"\$(/usr/bin/plutil -extract CFBundleIdentifier raw '$APP/Contents/Info.plist')\" = com.articleinnovator.createviralreels.mac ] && [ \"\$(/usr/bin/plutil -extract CFBundleName raw '$APP/Contents/Info.plist')\" = 'Create Viral Reels' ] && [ \"\$(/usr/bin/plutil -extract LSMinimumSystemVersion raw '$APP/Contents/Info.plist')\" = 13.0 ] && /usr/bin/plutil -lint '$APP/Contents/Info.plist'"
ck "the signature is valid (ad-hoc or Developer ID)" /usr/bin/codesign --verify --strict "$APP"
ck "Apple Silicon and Intel in one file" bash -c "/usr/bin/lipo -archs '$EXE' | grep -q arm64 && /usr/bin/lipo -archs '$EXE' | grep -q x86_64"
ck "--version answers without a window" bash -c "[ \"\$('$EXE' --version)\" = \"Create Viral Reels \$(/usr/bin/plutil -extract CFBundleShortVersionString raw '$APP/Contents/Info.plist')\" ]"
tmp="$(mktemp -d)/cvr-apptest-check"; mkdir -p "$tmp"
ck "--self-check answers without a window and finds its pages" bash -c "'$EXE' --self-check --no-server | /usr/bin/python3 -c 'import json,sys; d=json.load(sys.stdin); sys.exit(0 if d[\"resources\"] and d[\"version\"] else 1)'"
ck "--self-check writes nothing" bash -c "[ -z \"\$(ls -A '$tmp')\" ]"
# A release build has no test home and no other server: the variables of the tests do nothing.
ck "a release build ignores CVR_APP_HOME, CVR_APP_SERVER and CVR_APP_RESOURCES" bash -c "CVR_APP_HOME='$tmp' CVR_APP_SERVER=http://127.0.0.1:9 CVR_APP_RESOURCES='$tmp' '$EXE' --self-check --no-server | /usr/bin/python3 -c 'import json,sys; d=json.load(sys.stdin); sys.exit(0 if d[\"testHome\"] is False and d[\"liveHook\"] is False and d[\"server\"]==\"https://createviralreels.articleinnovator.com\" and d[\"resources\"] else 1)' && [ -z \"\$(ls -A '$tmp')\" ]"
ck "the live hook is the one test switch of a release build (CVR_APP_LIVE_TEST=1: the real home, the default server)" bash -c "CVR_APP_LIVE_TEST=1 CVR_APP_SERVER=http://127.0.0.1:9 '$EXE' --self-check --no-server | /usr/bin/python3 -c 'import json,sys; d=json.load(sys.stdin); sys.exit(0 if d[\"testHome\"] and d[\"liveHook\"] and d[\"server\"]==\"https://createviralreels.articleinnovator.com\" else 1)'"
ck "no token and no private key in the bundle" bash -c "! grep -rIlE 'rc_at_[A-Za-z0-9_-]{20,}|BEGIN [A-Z ]*PRIVATE KEY' '$APP'"
ck "no path of the build folder in the executable" bash -c "! grep -aqE '/[.]build/|/Users/|/private/tmp/' '$EXE'"
rm -rf "$(dirname "$tmp")"
exit $bad
