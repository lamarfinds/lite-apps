import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const backend = 'http://127.0.0.1:3001';
// FSEvents öffnet beim Start alle Elternordner; auf Schreibtisch/Dokumente (iCloud, geschützt) hängt Vite dort. Dann abfragen.
const here = path.dirname(fileURLToPath(import.meta.url));
const shielded = ['Desktop', 'Documents', 'Downloads'].some((d) => here.startsWith(path.join(os.homedir(), d) + path.sep));

// Die Texte sind für den Mac geschrieben. Für Windows werden hier beim Bauen Tasten und Namen getauscht.
const FUER_WIN = (process.env.CF_FUER ?? process.platform) === 'win32';
if (FUER_WIN) process.env.VITE_WIN = '1';
const WORTE = [['⇧⌘', 'Strg+Umschalt+'], ['⌥⌘', 'Strg+Alt+'], ['⌘ + ', 'Strg + '], ['⌘-', 'Strg-'], ['⌘', 'Strg+'], ['⇧', 'Umschalt+'], ['⌫', 'Entf'], ['Im Finder zeigen', 'Im Explorer zeigen'], ['aus dem Finder', 'aus dem Explorer'],
  ['iCloud Drive', 'OneDrive'], ['iCloud', 'OneDrive'], ['auf demselben Mac', 'auf demselben PC'], ['Nach „Filme“', 'Nach „Videos“'], [/\b(dem|deinem|den|der|vom|zum|am|beim) Mac\b(?!-)/gi, '$1 PC']];
export const fuerWindows = (text) => WORTE.reduce((t, [a, b]) => t.replaceAll(a, b), text);
const windows = {
  name: 'windows-texte', enforce: 'pre',
  transform: (code, id) => (/[\\/]src[\\/].*\.jsx?$/.test(id) ? fuerWindows(code) : null),
  closeBundle() { const f = path.join(here, 'dist', 'slideshow.html'); fs.writeFileSync(f, fuerWindows(fs.readFileSync(f, 'utf8')).replace('<html ', '<html data-win ')); },
};

export default defineConfig({
  plugins: [FUER_WIN && windows, react()],
  // node_modules ist eine Verknüpfung auf node_modules.nosync (iCloud lagert es sonst aus): Pfade beibehalten,
  // sonst erkennt Vite die Pakete nicht als Abhängigkeiten.
  resolve: { preserveSymlinks: true },
  // Nur die App selbst nach Abhängigkeiten durchsuchen, nicht jede HTML-Datei im Ordner (bin/ enthält eine Python-Umgebung).
  optimizeDeps: { entries: ['index.html'] },
  server: {
    port: 5173,
    host: '127.0.0.1',
    proxy: { '/api': backend, '/media': backend, '/library': backend, '/exports': backend },
    watch: { ignored: ['**/media/**', '**/library/**', '**/exports/**', '**/node_modules*/**', '**/bin/**'], usePolling: shielded, interval: 700 },
  },
});
