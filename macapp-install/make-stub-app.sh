#!/bin/bash
# Create Viral Reels: make a tiny STUB "Create Viral Reels.app" for the install tests (test-install.sh).
#
#   make-stub-app.sh <output folder> [<version> [<build>]]
#
# The stub is a shell script and an Info.plist with an ad-hoc signature (`codesign -s -`). When it runs it
# writes "start <version> <pid>" to the file named by CVR_STUB_LOG, waits, and writes "quit …" when it gets
# a stop signal. It is not the real app and is never released.
set -euo pipefail
OUT="${1:?usage: make-stub-app.sh <output folder> [<version> [<build>]]}"
VERSION="${2:-0.0.1}"
BUILD="${3:-1}"
BUNDLE_ID="${CVR_STUB_BUNDLE_ID:-com.articleinnovator.createviralreels.mac}"
APP="$OUT/Create Viral Reels.app"

rm -rf "$APP"
mkdir -p "$APP/Contents/MacOS" "$APP/Contents/Resources"
cat > "$APP/Contents/Info.plist" <<PLIST
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>CFBundleName</key><string>Create Viral Reels</string>
  <key>CFBundleDisplayName</key><string>Create Viral Reels</string>
  <key>CFBundleIdentifier</key><string>$BUNDLE_ID</string>
  <key>CFBundleExecutable</key><string>CreateViralReels</string>
  <key>CFBundlePackageType</key><string>APPL</string>
  <key>CFBundleShortVersionString</key><string>$VERSION</string>
  <key>CFBundleVersion</key><string>$BUILD</string>
  <key>LSMinimumSystemVersion</key><string>13.0</string>
</dict>
</plist>
PLIST
cat > "$APP/Contents/MacOS/CreateViralReels" <<SCRIPT
#!/bin/bash
# Stub of Create Viral Reels $VERSION ($BUILD), for the install tests only.
log="\${CVR_STUB_LOG:-/dev/null}"
echo "start $VERSION \$\$" >> "\$log"
trap 'echo "quit $VERSION \$\$" >> "\$log"; exit 0' TERM INT HUP
n=0
while [ "\$n" -lt 600 ]; do sleep 0.2; n=\$((n + 1)); done
SCRIPT
chmod 755 "$APP/Contents/MacOS/CreateViralReels"
printf 'stub %s\n' "$VERSION" > "$APP/Contents/Resources/stub.txt"
codesign --force --sign - "$APP" >/dev/null 2>&1
codesign --verify --deep --strict "$APP"
echo "make-stub-app: $APP ($VERSION, build $BUILD)"
