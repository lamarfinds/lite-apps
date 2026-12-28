// Packt die Komposition für den Export schon beim Bauen fertig. Die App muss dann beim Start nichts mehr übersetzen
// und schreibt nichts in sich selbst hinein. Sonst passt ihre Unterschrift nicht mehr („beschädigt“, sobald man sie weiterkopiert).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { bundle } from '@remotion/bundler';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const out = await bundle({ entryPoint: path.join(root, 'src/remotion/index.jsx'), outDir: path.join(root, 'dist-render'), enableCaching: false });
// Karten für die Fehlersuche weglassen, das ist die Hälfte der Größe. Nur nach „bundle.js.map“ fragt Remotion, dort genügt eine leere.
for (const f of fs.readdirSync(out)) if (f.endsWith('.map')) fs.rmSync(path.join(out, f));
fs.writeFileSync(path.join(out, 'bundle.js.map'), JSON.stringify({ version: 3, sources: [], names: [], mappings: '' }));
const seite = path.join(out, 'index.html');
fs.writeFileSync(seite, fs.readFileSync(seite, 'utf8').replaceAll(root, '').replaceAll(`"${path.basename(root)}"`, '"content-factory-lite"'));
process.exit(0);
