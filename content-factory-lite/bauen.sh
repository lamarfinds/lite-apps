#!/bin/sh
# Baut „Content Factory Lite.app“ und legt sie in den Ordner release. Braucht Node 22 oder neuer und die Xcode-Werkzeuge (xcode-select --install).
set -e
cd "$(dirname "$0")"
[ -d node_modules ] || npm ci
[ -x server/bin/cf-vision ] || sh scripts/helfer.sh
npx vite build
node scripts/render-paket.mjs
CSC_IDENTITY_AUTO_DISCOVERY=false npx electron-builder --mac dir
app="release/mac-arm64/Content Factory Lite.app"
xattr -cr "$app"
codesign --force --deep -s - "$app"
codesign --verify --deep --strict "$app"
echo "Fertig: $app"
