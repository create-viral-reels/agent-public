#!/bin/bash
# Create Viral Reels: make the files that the one-line app install needs, from a built .app.
#
#   package-app.sh <path-to/Create Viral Reels.app> [<output folder>]     (default output: ./dist next to this script)
#
# Output (upload all four; see README.md):
#   cvr-app.zip          the app, made with `ditto -c -k --keepParent` (keeps the signature, the attributes and
#                        the links inside the bundle; a .dmg gives nothing more to an install by script)
#   cvr-app.zip.sha256   the SHA-256 line for `shasum -a 256 -c`
#   cvr-app.json         the version file of the archive: the installer reads it when its own values are not filled in.
#                        (The app itself reads only /install/manifest.json, which the panel build makes.)
#   install-app.sh       the installer with the SHA-256, version, bundle id and download address written in
#
# The .app you give is never changed: the work is done on a copy.
#
# Environment variables (all optional):
#   CVR_APP_BASE_URL=<url>       the folder URL that will serve cvr-app.zip and cvr-app.json. Default:
#                                __CVR_SERVER__/install, which nginx on the panel server fills in.
#   CVR_SIGN_IDENTITY=<name>     sign the copy with this Developer ID ("Developer ID Application: … (TEAMID)"),
#                                with the hardened runtime and a timestamp. Without it, a valid signature of the
#                                .app is kept, and an unsigned .app gets an ad-hoc signature (`codesign -s -`).
#   CVR_SIGN_ENTITLEMENTS=<file> entitlements for that signature
#   CVR_NOTARY_PROFILE=<name>    notarize with `xcrun notarytool` (a keychain profile made with
#                                `xcrun notarytool store-credentials`), then staple the ticket. Needs CVR_SIGN_IDENTITY.
#
# bash 3.2 compatible.
set -euo pipefail
HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
APP_NAME="Create Viral Reels.app"
ARCHIVE="cvr-app.zip"

ok()   { printf '  \033[32m✓\033[0m %s\n' "$*"; }
info() { printf '  · %s\n' "$*"; }
die()  { printf '  \033[31m✗\033[0m package-app: %s\n' "$*" >&2; exit 1; }
plist_get() { /usr/bin/plutil -extract "$2" raw -o - "$1" 2>/dev/null || true; }
json_str() { printf '%s' "$1" | sed -e 's/\\/\\\\/g' -e 's/"/\\"/g'; }

SRC="${1:-}"
[ -n "$SRC" ] || die "usage: package-app.sh <path-to/$APP_NAME> [<output folder>]"
[ -d "$SRC" ] || die "not found: $SRC"
SRC="$(cd "$SRC" && pwd)"
OUT="${2:-$HERE/dist}"
BASE_URL="${CVR_APP_BASE_URL:-__CVR_SERVER__/install}"
[ "$(uname -s)" = "Darwin" ] || die "macOS only"
[ "$(basename "$SRC")" = "$APP_NAME" ] || die "the bundle must be named \"$APP_NAME\" (got: $(basename "$SRC"))"

stage="$(mktemp -d)"
trap 'rm -rf "$stage"' EXIT
ditto "$SRC" "$stage/$APP_NAME"
APP="$stage/$APP_NAME"
# Never ship a download mark or Finder data inside the bundle.
xattr -cr "$APP" 2>/dev/null || true
find "$APP" -name .DS_Store -delete

# ---------------------------------------------------------------- the bundle
PL="$APP/Contents/Info.plist"
[ -f "$PL" ] || die "no Contents/Info.plist in the bundle"
plutil -lint "$PL" >/dev/null || die "Info.plist is not valid"
exe="$(plist_get "$PL" CFBundleExecutable)"
bundle_id="$(plist_get "$PL" CFBundleIdentifier)"
version="$(plist_get "$PL" CFBundleShortVersionString)"
build="$(plist_get "$PL" CFBundleVersion)"
min_macos="$(plist_get "$PL" LSMinimumSystemVersion)"
[ -n "$exe" ] || die "Info.plist has no CFBundleExecutable"
[ -x "$APP/Contents/MacOS/$exe" ] || die "the program file Contents/MacOS/$exe is missing or not executable"
[ -n "$bundle_id" ] || die "Info.plist has no CFBundleIdentifier"
case "$version" in ""|*[!0-9.]*) die "CFBundleShortVersionString must be numbers and dots (got: '${version}')" ;; esac
[ -n "$build" ] || die "Info.plist has no CFBundleVersion"

what="$(file -b "$APP/Contents/MacOS/$exe")"
archs=""
case "$what" in *arm64*) archs="arm64" ;; esac
case "$what" in *x86_64*) archs="${archs:+$archs }x86_64" ;; esac
[ -n "$archs" ] || archs="any"           # a script, not a compiled program
ok "bundle: $bundle_id $version ($build), CPU: $archs${min_macos:+, macOS $min_macos or later}"

# ---------------------------------------------------------------- the signature
signature="adhoc"; notarized=false
if [ -n "${CVR_SIGN_IDENTITY:-}" ]; then
  args=(--force --deep --options runtime --timestamp --sign "$CVR_SIGN_IDENTITY")
  [ -n "${CVR_SIGN_ENTITLEMENTS:-}" ] && args+=(--entitlements "$CVR_SIGN_ENTITLEMENTS")
  codesign "${args[@]}" "$APP" || die "codesign with \"$CVR_SIGN_IDENTITY\" failed"
  signature="developer-id"
elif ! codesign --verify --deep --strict "$APP" >/dev/null 2>&1; then
  info "the bundle has no valid signature: ad-hoc signature added to the copy"
  codesign --force --deep --sign - "$APP" >/dev/null 2>&1 || die "the ad-hoc signature failed"
elif codesign -dv "$APP" 2>&1 | grep -q '^Authority=Developer ID Application'; then
  signature="developer-id"
fi
codesign --verify --deep --strict "$APP" || die "codesign --verify failed for the bundle"
ok "signature: $signature (codesign --verify passes)"

mkdir -p "$OUT"
rm -f "$OUT/$ARCHIVE"
ditto -c -k --keepParent "$APP" "$OUT/$ARCHIVE"

if [ -n "${CVR_NOTARY_PROFILE:-}" ]; then
  [ "$signature" = "developer-id" ] || die "CVR_NOTARY_PROFILE needs a Developer ID signature (set CVR_SIGN_IDENTITY)"
  xcrun notarytool submit "$OUT/$ARCHIVE" --keychain-profile "$CVR_NOTARY_PROFILE" --wait || die "notarization failed"
  xcrun stapler staple "$APP" || die "stapler failed"
  rm -f "$OUT/$ARCHIVE"
  ditto -c -k --keepParent "$APP" "$OUT/$ARCHIVE"      # the archive must hold the stapled bundle
  notarized=true
  ok "notarized and stapled"
fi

# ---------------------------------------------------------------- checksum, version file, installer
sha="$(shasum -a 256 "$OUT/$ARCHIVE" | cut -d' ' -f1)"
size="$(stat -f %z "$OUT/$ARCHIVE")"
printf '%s  %s\n' "$sha" "$ARCHIVE" > "$OUT/$ARCHIVE.sha256"
cat > "$OUT/cvr-app.json" <<JSON
{
  "name": "Create Viral Reels",
  "bundle_id": "$(json_str "$bundle_id")",
  "version": "$(json_str "$version")",
  "build": "$(json_str "$build")",
  "archive": "$ARCHIVE",
  "sha256": "$sha",
  "size": $size,
  "min_macos": "$(json_str "$min_macos")",
  "archs": "$archs",
  "signature": "$signature",
  "notarized": $notarized,
  "built_at": "$(date -u +%Y-%m-%dT%H:%M:%SZ)"
}
JSON
plutil -lint "$OUT/cvr-app.json" >/dev/null 2>&1 || python3 -c 'import json,sys; json.load(open(sys.argv[1]))' "$OUT/cvr-app.json" \
  || die "the version file is not valid JSON"

esc() { printf '%s' "$1" | sed -e 's/[\\&|]/\\&/g'; }
sed -e "s|__CVR_APP_BASE_URL__|$(esc "$BASE_URL")|g" \
    -e "s|__APP_ARCHIVE__|$ARCHIVE|g" -e "s|__APP_SHA256__|$sha|g" \
    -e "s|__APP_VERSION__|$(esc "$version")|g" -e "s|__APP_BUILD__|$(esc "$build")|g" \
    -e "s|__APP_BUNDLE_ID__|$(esc "$bundle_id")|g" -e "s|__APP_ARCHS__|$archs|g" \
    -e "s|__APP_MIN_MACOS__|$(esc "$min_macos")|g" \
    "$HERE/install-app.sh" > "$OUT/install-app.sh"
bash -n "$OUT/install-app.sh" || die "the generated installer has a syntax error"

echo "package-app: $(du -h "$OUT/$ARCHIVE" | cut -f1 | tr -d ' ') $ARCHIVE, version $version ($build), sha256 ${sha:0:12}, in $OUT"
