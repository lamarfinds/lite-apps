# Content Factory Lite

Ein kostenloses Schnittprogramm für den Mac, für TikTok, Reels und Shorts: Untertitel, Sticker, Effekte, Slideshows und Export. Es startet leer, braucht kein Konto und speichert alles auf deinem Mac.

## Herunterladen

Rechts unter **Releases** die ZIP-Datei laden und doppelklicken. Du brauchst einen Mac mit Apple-Chip (M1 oder neuer).

1. Die App in den Ordner „Programme“ ziehen und doppelklicken. Der Mac meldet, dass er sie nicht prüfen kann. Sie ist nicht bei Apple angemeldet.
2. Systemeinstellungen öffnen, dann „Datenschutz & Sicherheit“. Ganz unten auf „Dennoch öffnen“ klicken.

In der ZIP-Datei liegt „Zuerst lesen.txt“ mit allem Weiteren.

## Selbst bauen

Der Code liegt im Ordner `content-factory-lite`. Du brauchst Node 22 oder neuer und die Xcode-Werkzeuge.

```sh
cd content-factory-lite
./bauen.sh
```

Die Tests laufen mit `node --test`.

## Lizenzen

Die Content Factory Lite nutzt [Remotion](https://remotion.dev/license). Kostenlos ist das für Privatpersonen und Firmen mit bis zu 3 Leuten, größere Firmen brauchen eine eigene Lizenz. Verkaufen darfst du die App nicht. Alle weiteren Lizenzen stehen in [LIZENZEN.txt](content-factory-lite/LIZENZEN.txt).

Benutzung auf eigene Verantwortung.
