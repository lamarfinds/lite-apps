# Content Factory Lite

Ein kostenloses Schnittprogramm für Mac und Windows, für TikTok, Reels und Shorts: Untertitel, Sticker, Effekte, Slideshows und Export. Es startet leer, braucht kein Konto und speichert alles auf deinem Rechner.

## Herunterladen

Rechts unter **Releases** die Datei für deinen Rechner laden.

### Mac

Du brauchst einen Mac mit Apple-Chip (M1 oder neuer). Die ZIP-Datei doppelklicken, dann:

1. Die App in den Ordner „Programme“ ziehen und doppelklicken. Der Mac meldet, dass er sie nicht prüfen kann. Sie ist nicht bei Apple angemeldet.
2. Systemeinstellungen öffnen, dann „Datenschutz & Sicherheit“. Ganz unten auf „Dennoch öffnen“ klicken.

In der ZIP-Datei liegt „Zuerst lesen.txt“ mit allem Weiteren.

### Windows

Du brauchst Windows 10 oder 11 (64 Bit).

1. Die Datei mit „Windows.exe“ am Ende doppelklicken. Windows warnt, weil die App nicht angemeldet ist. Auf „Weitere Informationen“ und dann „Trotzdem ausführen“ klicken.
2. Die App installiert sich und liegt danach auf dem Desktop.

Unter Windows fehlen automatische Untertitel, das Entfernen von Hintergründen aus Fotos und Videos und HEIC-Fotos, denn das alles kommt vom Mac. Für GIFs und Rückwärts-Videos braucht die App das ganze FFmpeg. In der Eingabeaufforderung: `winget install ffmpeg`, danach die App neu starten.

Beim ersten Export lädt die App einmal einen Baustein aus dem Internet (etwa 100 MB). Deine Videos liegen unter „Videos“ im Ordner „Content Factory Lite“. Entfernen kannst du die App in den Windows-Einstellungen unter „Apps“.

## Selbst bauen

Der Code liegt im Ordner `content-factory-lite`. Du brauchst Node 22 oder neuer, auf dem Mac dazu die Xcode-Werkzeuge. Unter Windows startest du `bauen-windows.cmd` statt `bauen.sh`.

```sh
cd content-factory-lite
./bauen.sh
```

Die Tests laufen mit `node --test`.

## Lizenzen

Die Content Factory Lite nutzt [Remotion](https://remotion.dev/license). Kostenlos ist das für Privatpersonen und Firmen mit bis zu 3 Leuten, größere Firmen brauchen eine eigene Lizenz. Verkaufen darfst du die App nicht. Alle weiteren Lizenzen stehen in [LIZENZEN.txt](content-factory-lite/LIZENZEN.txt).

Benutzung auf eigene Verantwortung.
