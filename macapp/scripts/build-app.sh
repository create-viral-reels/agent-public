#!/bin/bash
# Build "Create Viral Reels.app" with the Swift command line tools (no Xcode).
#
#   bash macapp/scripts/build-app.sh
#
# Result: macapp/dist/Create Viral Reels.app and the four release files in macapp/dist/release/:
#   cvr-app.zip, cvr-app.zip.sha256, cvr-app.json, install-app.sh   (made by macapp-install/package-app.sh)
#
# Optional environment:
#   CVR_SIGN_IDENTITY   a "Developer ID Application: …" identity. Without it the app gets an ad-hoc signature.
#   CVR_NOTARY_PROFILE  a keychain profile of `xcrun notarytool store-credentials`. With it (and an identity) the
#                       archive goes to the Apple notary service and the ticket is stapled (package-app.sh does it).
#   CVR_MAKE_DMG=1      also make dist/CreateViralReels-<version>.dmg (hdiutil).
#   CVR_UNIVERSAL=0     build only for the CPU of this Mac (default: Apple Silicon and Intel in one file).
set -euo pipefail
HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$HERE"
NAME="Create Viral Reels"
EXE="CreateViralReels"
BUNDLE_ID="com.articleinnovator.createviralreels.mac"
VERSION="$(sed -n 's/^public let appVersion = "\(.*\)"$/\1/p' Sources/CVRCore/Environment.swift)"
[ -n "$VERSION" ] || { echo "build-app: no version in Sources/CVRCore/Environment.swift" >&2; exit 1; }
BUILD="$(git -C "$HERE" rev-parse --short HEAD 2>/dev/null || echo 0)"
DIST="$HERE/dist"
# CVR_APP_VARIANT=test: the app for the automatic tests, in dist/test/. It is a debug build of this Mac's CPU type, and
# only a debug build has the test hooks (a test home, a stub server). It is never packaged and never released.
VARIANT="${CVR_APP_VARIANT:-release}"
# It has its own bundle id: macOS then keeps its settings, web data and permissions apart from the installed app.
case "$VARIANT" in release) ;; test) DIST="$HERE/dist/test"; BUNDLE_ID="$BUNDLE_ID.test" ;; *) echo "build-app: CVR_APP_VARIANT must be release or test" >&2; exit 1 ;; esac
APP="$DIST/$NAME.app"

say() { printf '==> %s\n' "$*"; }

say "swift build ($VARIANT)"
bins=()
if [ "$VARIANT" = test ]; then
  swift build -c debug >/dev/null
  bins+=("$(swift build -c debug --show-bin-path)/$EXE")
elif [ "${CVR_UNIVERSAL:-1}" = "1" ]; then
  for arch in arm64 x86_64; do
    swift build -c release --arch "$arch" >/dev/null
    bins+=("$(swift build -c release --arch "$arch" --show-bin-path)/$EXE")
  done
else
  swift build -c release >/dev/null
  bins+=("$(swift build -c release --show-bin-path)/$EXE")
fi

say "assemble $APP"
rm -rf "$APP"
mkdir -p "$APP/Contents/MacOS" "$APP/Contents/Resources/ui"
if [ "${#bins[@]}" -gt 1 ]; then lipo -create "${bins[@]}" -output "$APP/Contents/MacOS/$EXE"; else cp "${bins[0]}" "$APP/Contents/MacOS/$EXE"; fi
# The symbol table for the debugger holds the paths of the build folder. A release does not need it.
if [ "$VARIANT" = release ]; then strip -S "$APP/Contents/MacOS/$EXE"; fi
chmod 755 "$APP/Contents/MacOS/$EXE"
rsync -a --exclude '.DS_Store' --exclude 'AppIcon.icns' Resources/ "$APP/Contents/Resources/ui/"
cp Resources/AppIcon.icns "$APP/Contents/Resources/AppIcon.icns"
cat > "$APP/Contents/Info.plist" <<PLIST
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>CFBundleName</key><string>$NAME</string>
  <key>CFBundleDisplayName</key><string>$NAME</string>
  <key>CFBundleIdentifier</key><string>$BUNDLE_ID</string>
  <key>CFBundleExecutable</key><string>$EXE</string>
  <key>CFBundleIconFile</key><string>AppIcon</string>
  <key>CFBundlePackageType</key><string>APPL</string>
  <key>CFBundleShortVersionString</key><string>$VERSION</string>
  <key>CFBundleVersion</key><string>$BUILD</string>
  <key>CFBundleInfoDictionaryVersion</key><string>6.0</string>
  <key>LSMinimumSystemVersion</key><string>13.0</string>
  <key>LSApplicationCategoryType</key><string>public.app-category.video</string>
  <key>NSHighResolutionCapable</key><true/>
  <key>NSPrincipalClass</key><string>NSApplication</string>
  <key>NSMicrophoneUsageDescription</key><string>Create Viral Reels records your voice when you ask for a voice recording in the panel.</string>
  <key>NSHumanReadableCopyright</key><string>Create Viral Reels</string>
</dict>
</plist>
PLIST
plutil -lint "$APP/Contents/Info.plist" >/dev/null

IDENTITY="${CVR_SIGN_IDENTITY:--}"
if [ "$IDENTITY" = "-" ]; then
  say "sign (ad-hoc)"
  codesign --force --sign - "$APP"
else
  say "sign ($IDENTITY, hardened runtime)"
  ent="$(mktemp)"; trap 'rm -f "$ent"' EXIT
  cat > "$ent" <<'ENT'
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
  <key>com.apple.security.device.audio-input</key><true/>
</dict></plist>
ENT
  codesign --force --options runtime --timestamp --entitlements "$ent" --sign "$IDENTITY" "$APP"
fi
codesign --verify --strict "$APP"
if [ "$VARIANT" = test ]; then echo "$APP (test build: not for release)"; exit 0; fi

# The four release files (cvr-app.zip, its .sha256, cvr-app.json, install-app.sh) come from the package script of the
# installer. It keeps a valid signature. With CVR_SIGN_IDENTITY it signs its copy again, and with CVR_NOTARY_PROFILE
# it sends the archive to the Apple notary service and staples the ticket.
say "package (macapp-install/package-app.sh)"
REL="$DIST/release"
rm -rf "$REL"
if [ "$IDENTITY" != "-" ]; then export CVR_SIGN_ENTITLEMENTS="$ent"; fi
bash "$HERE/../macapp-install/package-app.sh" "$APP" "$REL"

if [ "${CVR_MAKE_DMG:-0}" = "1" ]; then
  say "disk image"
  DMG="$DIST/$EXE-$VERSION.dmg"; stage="$(mktemp -d)"
  cp -R "$APP" "$stage/"; ln -s /Applications "$stage/Applications"
  rm -f "$DMG"; hdiutil create -quiet -volname "$NAME" -srcfolder "$stage" -ov -format UDZO "$DMG"; rm -rf "$stage"
  [ "$IDENTITY" = "-" ] || codesign --sign "$IDENTITY" --timestamp "$DMG"
  echo "$DMG ($(du -h "$DMG" | cut -f1))"
fi

echo "$APP ($(du -sh "$APP" | cut -f1))"
ls -l "$REL" | awk 'NR>1 {print "  " $9 " (" $5 " bytes)"}'
