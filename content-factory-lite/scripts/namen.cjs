// Läuft beim Bauen der Mac-App von selbst (electron-builder, „afterPack“), bevor sie unterschrieben wird.
// Der Finder schreibt Umlaute in Dateinamen beim Kopieren getrennt (a + ¨). Stehen sie in der App zusammen (ä), passt die
// Unterschrift nach dem Ziehen in „Programme“ nicht mehr, und macOS meldet: „… ist beschädigt und kann nicht geöffnet werden“.
const fs = require('fs');
const path = require('path');

const trennen = (dir) => {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (e.isDirectory()) trennen(path.join(dir, e.name));
    const neu = e.name.normalize('NFD');
    if (neu === e.name) continue;
    const zwischen = path.join(dir, `.umbenennen-${process.pid}`); // für macOS sind beide Schreibweisen dieselbe Datei, deshalb in zwei Schritten
    fs.renameSync(path.join(dir, e.name), zwischen);
    fs.renameSync(zwischen, path.join(dir, neu));
  }
};

module.exports = async ({ appOutDir, electronPlatformName }) => { if (electronPlatformName === 'darwin') trennen(appOutDir); };
module.exports.trennen = trennen;
