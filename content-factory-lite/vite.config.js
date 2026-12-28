import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const backend = 'http://127.0.0.1:3001';
// FSEvents öffnet beim Start alle Elternordner; auf Schreibtisch/Dokumente (iCloud, geschützt) hängt Vite dort. Dann abfragen.
const here = path.dirname(fileURLToPath(import.meta.url));
const shielded = ['Desktop', 'Documents', 'Downloads'].some((d) => here.startsWith(path.join(os.homedir(), d) + path.sep));

export default defineConfig({
  plugins: [react()],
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
