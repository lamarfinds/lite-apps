#!/bin/sh
# Baut die kleinen Hilfsprogramme für Freistellen und Spracherkennung und legt sie der App bei.
# So braucht der Mac, auf dem die App läuft, keine Entwickler-Werkzeuge.
set -e
cd "$(dirname "$0")/.."
mkdir -p server/bin
swiftc -O -target arm64-apple-macos14.0 server/vision.swift -o server/bin/cf-vision
# Die Spracherkennung gibt es erst im Baukasten von macOS 26. Fehlt sie, läuft die App ohne (dann geht nur Whisper).
swiftc -O -swift-version 5 -target arm64-apple-macos14.0 server/sprache.swift -o server/bin/cf-sprache || { rm -f server/bin/cf-sprache; echo "Ohne eingebaute Spracherkennung (Xcode 26 fehlt)"; }
