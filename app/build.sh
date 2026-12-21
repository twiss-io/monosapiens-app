#!/bin/bash
# Build "Monosapiens Setup.app" into dist/. Needs only the Xcode command-line tools.
#   app/build.sh
# The app carries a clean copy of install/, server/ and profile/ (no venv, keys or certs).
set -euo pipefail
cd "$(dirname "$0")/.."
REPO="$PWD"
OUT="$REPO/dist/Monosapiens Setup.app"
C="$OUT/Contents"
rm -rf "$OUT"
mkdir -p "$C/MacOS" "$C/Resources/payload"
cp "ui/monosapien/cockpit/public/figure/F-home.png" "$C/Resources/F-home.png"

echo "Compiling…"
swiftc -O -parse-as-library -target "$(uname -m)-apple-macos14.0" \
  -o "$C/MacOS/MonosapiensSetup" app/MonosapiensSetup.swift

echo "Packing Monosapiens files…"
rsync -a \
  --exclude ".venv" --exclude ".env" --exclude "config/server.yaml" --exclude "certs" \
  --exclude "logs" --exclude "hud/jarvis.cer" --exclude "__pycache__" --exclude ".DS_Store" \
  install server profile "$C/Resources/payload/"
chmod +x "$C/Resources/payload/install/install.sh"

echo "Icon…"
ICON_TMP="$(mktemp -d)"
mkdir "$ICON_TMP/AppIcon.iconset"
for s in 16 32 128 256 512; do
  sips -s format png -z $s $s server/hud/assets/avatar.jpg --out "$ICON_TMP/AppIcon.iconset/icon_${s}x${s}.png" >/dev/null
  sips -s format png -z $((s*2)) $((s*2)) server/hud/assets/avatar.jpg --out "$ICON_TMP/AppIcon.iconset/icon_${s}x${s}@2x.png" >/dev/null
done
iconutil -c icns "$ICON_TMP/AppIcon.iconset" -o "$C/Resources/AppIcon.icns"
rm -rf "$ICON_TMP"

cat > "$C/Info.plist" <<EOF
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
  <key>CFBundleName</key><string>Monosapiens Setup</string>
  <key>CFBundleDisplayName</key><string>Monosapiens Setup</string>
  <key>CFBundleIdentifier</key><string>io.twiss.monosapiens.setup</string>
  <key>CFBundleExecutable</key><string>MonosapiensSetup</string>
  <key>CFBundleIconFile</key><string>AppIcon</string>
  <key>CFBundlePackageType</key><string>APPL</string>
  <key>CFBundleShortVersionString</key><string>0.1.0</string>
  <key>CFBundleVersion</key><string>1</string>
  <key>LSMinimumSystemVersion</key><string>14.0</string>
  <key>NSHighResolutionCapable</key><true/>
</dict></plist>
EOF

echo "Signing (ad hoc, for this Mac)…"
codesign --force --deep -s - "$OUT" >/dev/null
echo "Built: $OUT ($(du -sh "$OUT" | cut -f1))"
