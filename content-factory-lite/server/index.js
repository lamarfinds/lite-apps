// Lokales Backend: Medien-Import, Bibliothek, Soundboard-Konfiguration, Export.
// Läuft auf localhost, nichts verlässt den Rechner. Auf Wunsch zusätzlich fürs gekoppelte Handy im WLAN, siehe handy.js.
import { isDeepStrictEqual } from 'node:util';
import { withoutFile } from './fileRefs.js';
import { projectDuration } from '../src/remotion/meta.js';
import express from 'express';
import cors from 'cors';
import multer from 'multer';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import { execFile, spawn } from 'node:child_process';
import { promisify } from 'node:util';
import { randomUUID } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { setupHandy } from './handy.js';
import { setupLibrary } from './sammlung.js';
import { freeFile, setupTools } from './werkzeuge.js';
import { setupData } from './daten.js';
import { setupBackup } from './sicherung.js';
import { setupConnect } from './anbindung.js';
import { setupPacking } from './packen.js';
import { ensureBrowser, makeCancelSignal, renderMedia, renderStill, selectComposition } from '@remotion/renderer';

const run = promisify(execFile);
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'); // Programmcode
const PORT = Number(process.env.CF_PORT) || 3001;
// Programm-Interna (Einstellungen, Render-Browser, Spracherkennung): nie auf dem Schreibtisch, nie in iCloud.
const APP_SUPPORT = path.join(os.homedir(), 'Library', 'Application Support', 'Content Factory Lite');
const CONFIG_FILE = process.env.CF_CONFIG || path.join(APP_SUPPORT, 'config.json');
const DEFAULT_DATA = path.join(os.homedir(), 'Movies', 'Content Factory Lite');

const readJson = (file, fallback) => {
  try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch { return fallback; }
};
// Erst in eine Zwischendatei, dann umbenennen: ein Absturz mitten im Schreiben zerstört nie die alte Datei.
const writeJson = async (file, data) => {
  const tmp = `${file}.${randomUUID().slice(0, 6)}.tmp`;
  await fsp.writeFile(tmp, JSON.stringify(data, null, 2));
  await fsp.rename(tmp, file);
};

// Arbeitsordner (media/, library/, exports/, projects/): gespeicherte Wahl, sonst eine bestehende Installation
// weiterverwenden (alter Ordner neben dem Code), sonst „Filme/Content Factory Lite“.
function initialDataDir() {
  if (process.env.CF_DATA_DIR) return process.env.CF_DATA_DIR;
  const saved = readJson(CONFIG_FILE, {}).dataDir;
  if (saved) return saved;
  // EPERM zählt als „hier liegen Dateien“: verweigert macOS den Schreibtisch, meldet die App das, statt leer zu starten
  const hasData = (d) => { try { fs.accessSync(path.join(d, 'media', 'index.json')); return true; } catch (e) { return e.code === 'EPERM'; } };
  return [ROOT].find((d) => d && hasData(d)) ?? DEFAULT_DATA;
}
let DATA;
const DIRS = {};
// Beim Umzug wird live umgeschaltet: alle Pfade hängen an DIRS und werden erst beim Zugriff gelesen.
function useDataDir(dir) {
  DATA = dir;
  Object.assign(DIRS, {
    media: path.join(dir, 'media'),
    thumbs: path.join(dir, 'media', 'thumbs'),
    library: path.join(dir, 'library'),
    exports: path.join(dir, 'exports'),
    projects: path.join(dir, 'projects'),
  });
  for (const d of Object.values(DIRS)) fs.mkdirSync(d, { recursive: true });
  for (const d of ['sounds', 'memes', 'stickers', 'music', 'fonts', 'presets'])
    fs.mkdirSync(path.join(DIRS.library, d), { recursive: true });
}
useDataDir(initialDataDir());
const mediaIndex = () => path.join(DIRS.media, 'index.json');
const boardFile = () => path.join(DIRS.library, 'soundboard.json');
// Mediathek-Index ändern, ohne dass ein paralleler Import oder eine Vorschau-Kopie Einträge überschreibt:
// Lesen, Ändern und Schreiben laufen ohne Unterbrechung durch anderen Code.
function updateIndex(fn) {
  const index = readJson(mediaIndex(), []);
  const result = fn(index);
  const tmp = mediaIndex() + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(index, null, 2));
  fs.renameSync(tmp, mediaIndex());
  return result;
}

// In den Papierkorb statt endgültig löschen (macOS 15+), damit nichts unwiderruflich verloren geht.
async function trash(paths) {
  const list = paths.filter((p) => fs.existsSync(p));
  if (!list.length) return;
  if (fs.existsSync('/usr/bin/trash')) await run('/usr/bin/trash', list);
  else for (const p of list) await fsp.rm(p, { recursive: true, force: true });
}

const AUDIO = /\.(mp3|wav|m4a|aac|ogg|flac)$/i;
const VIDEO = /\.(mp4|mov|m4v|webm)$/i;
const IMAGE = /\.(jpe?g|png|gif|webp|heic|heif)$/i;
const FONT = /\.(ttf|otf|woff2?)$/i;

const urlFor = (abs) => '/' + path.relative(DATA, abs).split(path.sep).map(encodeURIComponent).join('/');

async function probe(file) {
  // Fotos tragen ihre Drehung (Handy hochkant) am Bild selbst, Videos an der Spur
  const photo = /\.jpe?g$/i.test(file) ? ['-show_frames'] : [];
  const { stdout } = await run('ffprobe', ['-v', 'error', '-print_format', 'json', '-show_format', '-show_streams', ...photo, file]);
  const info = JSON.parse(stdout);
  const v = info.streams.find((s) => s.codec_type === 'video');
  const rotated = v && [90, 270, -90].includes(Math.abs(Number([...(v.side_data_list ?? []), ...(info.frames?.[0]?.side_data_list ?? [])].find((d) => d.rotation != null)?.rotation ?? v.tags?.rotate ?? 0)));
  return {
    duration: Number(info.format.duration) || null,
    width: v ? (rotated ? v.height : v.width) : null,
    height: v ? (rotated ? v.width : v.height) : null,
    hasAudio: info.streams.some((s) => s.codec_type === 'audio'),
  };
}

const app = express();
// Nur die eigene Oberfläche darf zugreifen: keine fremde Website (Origin) und kein DNS-Rebinding (Host).
// Sonst könnte jede Seite, die du im Browser öffnest, deine Videos über localhost auslesen.
const LOCAL_HOST = /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/;
const localOrigin = (o) => { try { return LOCAL_HOST.test(new URL(o).host); } catch { return false; } };
const config = () => readJson(CONFIG_FILE, {});
let configChain = Promise.resolve(); // nacheinander, damit zwei Änderungen sich nicht gegenseitig überschreiben
const saveConfig = (patch) => (configChain = configChain.catch(() => {}).then(async () => { await fsp.mkdir(path.dirname(CONFIG_FILE), { recursive: true }); await writeJson(CONFIG_FILE, { ...config(), ...patch }); }));
const handy = setupHandy({ app, config, saveConfig, notify: (...a) => notify(...a), localGuard: (req, res, next) => {
  if (!LOCAL_HOST.test(req.headers.host ?? '') || (req.headers.origin && !localOrigin(req.headers.origin))) return res.status(403).end();
  next();
} });
app.use(cors({ origin: (o, cb) => cb(null, !o || localOrigin(o)) }));
app.use(express.json({ limit: '20mb' }));
setupConnect({ app, port: PORT, config, saveConfig, notify: (...a) => notify(...a) });
setupPacking({ app, dist: path.join(ROOT, 'dist') });
// Während des Umzugs nichts verändern lassen, sonst landen neue Dateien im alten Ordner.
app.use('/api', (req, res, next) => (moveJob?.status === 'copying' && req.method !== 'GET' && !req.path.startsWith('/storage')
  ? res.status(503).json({ error: 'Deine Dateien werden gerade umgezogen. Bitte einen Moment warten.' })
  : next()));
const statics = new Map();
const serveData = (key) => (req, res, next) => {
  const dir = DIRS[key];
  // Hochgeladene Seiten oder Zeichnungen dürfen nie als Teil der App laufen
  if (!statics.has(dir)) statics.set(dir, express.static(dir, { setHeaders: (r, file) => { r.setHeader('X-Content-Type-Options', 'nosniff'); if (![AUDIO, VIDEO, IMAGE, FONT, /\.json$/i].some((x) => x.test(file))) r.setHeader('Content-Security-Policy', "default-src 'none'; style-src 'unsafe-inline'; sandbox"); } }));
  statics.get(dir)(req, res, next);
};
app.use('/media', serveData('media'));
app.use('/library', serveData('library'));
app.use('/exports', serveData('exports'));

// ---------- Medien ----------
const upload = multer({
  storage: multer.diskStorage({
    destination: (_req, _file, cb) => {
      const dir = path.join(DIRS.media, 'incoming');
      fs.mkdir(dir, { recursive: true }, (e) => cb(e, dir));
    },
  }),
});

app.get('/api/media', (_req, res) => res.json(readJson(mediaIndex(), [])));

// Durchsichtiges Bild auf neutrales Grau, sonst wird der Hintergrund im Vorschaubild schwarz
const ON_GREY = `format=rgba,geq=${['r', 'g', 'b'].map((c) => `${c}='(${c}(X,Y)*alpha(X,Y)+58*(255-alpha(X,Y)))/255'`).join(':')}:a=255`;
// Datei in die Mediathek nehmen (wird dorthin verschoben), mit Vorschaubild und Eintrag im Verzeichnis
async function addMedia(from, name, more) {
  const ext = path.extname(name).toLowerCase();
  if (!VIDEO.test(ext) && !IMAGE.test(ext)) throw new Error(`Format ${ext} wird nicht unterstützt`);
  const id = randomUUID().slice(0, 8);
  let file = path.join(DIRS.media, id + ext);
  await fsp.rename(from, file);
  const thumb = path.join(DIRS.thumbs, id + '.jpg');
  try {
    if (/\.(heic|heif)$/.test(ext)) {
      // Browser können HEIC nicht anzeigen, also mit macOS-Bordmitteln in JPG umwandeln.
      const jpg = path.join(DIRS.media, id + '.jpg');
      await run('sips', ['-s', 'format', 'jpeg', file, '--out', jpg]);
      await fsp.unlink(file);
      file = jpg;
    }
    const type = VIDEO.test(ext) ? 'video' : 'image';
    const meta = await probe(file);
    // -ss nur bei Videos: bei Fotos liefert ffmpeg damit ein leeres Ergebnis.
    const seek = type === 'video' ? ['-ss', String(Math.min(0.5, (meta.duration ?? 1) / 2))] : [];
    await run('ffmpeg', ['-y', '-v', 'error', ...seek, '-i', file, '-frames:v', '1', '-vf', `scale=320:-2${/\.(png|webp)$/.test(ext) ? `,${ON_GREY}` : ''}`, thumb]);
    if (!fs.existsSync(thumb)) throw new Error('Vorschaubild konnte nicht erstellt werden');
    const item = {
      id, name, type, url: urlFor(file), thumb: urlFor(thumb),
      duration: type === 'video' ? meta.duration : null,
      width: meta.width, height: meta.height, hasAudio: meta.hasAudio,
      addedAt: new Date().toISOString(), ...more,
    };
    updateIndex((index) => { index.push(item); });
    if (type === 'video') queueProxy(id);
    return item;
  } catch (e) { await Promise.all([file, thumb].map((f) => fsp.rm(f, { force: true }))); throw e; } // nichts Halbes liegen lassen
}

app.post('/api/media', upload.array('files'), async (req, res) => {
  const added = [];
  for (const f of req.files ?? []) {
    const name = Buffer.from(f.originalname, 'latin1').toString('utf8');
    try { added.push(await addMedia(f.path, name)); }
    catch (e) { await fsp.rm(f.path, { force: true }); added.push({ error: `${name}: ${e.message}` }); }
  }
  library.forget('medien');
  res.json(added);
});

// Wo wird ein Medium benutzt? Durchsucht alle gespeicherten Projekte nach seiner Adresse.
// ref: '/media/<id>' oder die Adresse einer Bibliotheksdatei
function projectsUsing(ref) {
  return fs.readdirSync(DIRS.projects).filter((f) => f.endsWith('.json'))
    .map((f) => fs.readFileSync(path.join(DIRS.projects, f), 'utf8'))
    .filter((text) => text.includes(ref))
    .map((text) => JSON.parse(text).title || 'Ohne Titel');
}
// Clips mit einer gelöschten Datei aus gespeicherten Projekten entfernen, sonst zeigen sie ins Leere
async function stripFromProjects(ref) {
  for (const f of fs.readdirSync(DIRS.projects).filter((n) => n.endsWith('.json'))) {
    const file = path.join(DIRS.projects, f);
    const p = readJson(file, null);
    const next = withoutFile(p, ref);
    if (next !== p) await writeJson(file, next);
  }
}
app.get('/api/media/:id/usage', (req, res) => res.json({ projects: projectsUsing(`/media/${req.params.id}`) }));

// Aus der Mediathek löschen: Original und alles daraus Erzeugte (Vorschau-Kopie, Freistellung, Wortzeiten)
// kommt in den Papierkorb.
app.delete('/api/media/:id', async (req, res) => {
  const item = readJson(mediaIndex(), []).find((m) => m.id === req.params.id);
  if (!item) return res.status(404).json({ error: 'Nicht in der Mediathek' });
  const original = path.basename(decodeURIComponent(item.url).split('?')[0]);
  const files = fs.readdirSync(DIRS.media).filter((f) => f === original || f.startsWith(`${item.id}_`)).map((f) => path.join(DIRS.media, f));
  try {
    await trash([...files, path.join(DIRS.thumbs, `${item.id}.jpg`)]);
    updateIndex((index) => { const i = index.findIndex((m) => m.id === item.id); if (i >= 0) index.splice(i, 1); });
    await stripFromProjects(`/media/${item.id}`);
    res.json({ ok: true });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

// ---------- Projekte ----------
// Jedes Projekt ist eine Datei in projects/ und zieht mit dem Arbeitsordner um.
const projectFile = (id) => path.join(DIRS.projects, `${String(id).replace(/[^a-z0-9-]/gi, '')}.json`);
// Sticker haben kein eigenes Vorschaubild, ein GIF kann mehrere MB haben: klein aus der Library nehmen
const smallThumb = (url) => { const m = /^\/library\/(stickers|memes)\/(.+)$/.exec(url ?? ''); return m ? `/api/sammlung/klein?id=${encodeURIComponent(`${m[1] === 'memes' ? 'memes' : 'sticker'}/${decodeURIComponent(m[2])}`)}` : url; };
app.get('/api/projects', (_req, res) => {
  const list = fs.readdirSync(DIRS.projects).filter((f) => f.endsWith('.json'))
    .map((f) => readJson(path.join(DIRS.projects, f), null)).filter((p) => p?.id)
    .map((p) => ({ id: p.id, title: p.title, format: p.format, updatedAt: p.updatedAt, profil: p.profil, clips: p.clips?.length ?? 0, duration: p.clips?.length ? projectDuration(p) : 0,
      thumb: smallThumb(p.clips?.find((c) => c.track === 'video' && c.thumb)?.thumb ?? p.clips?.find((c) => c.thumb)?.thumb ?? null) }));
  res.json(list.sort((a, b) => (b.updatedAt ?? '').localeCompare(a.updatedAt ?? '')));
});
app.get('/api/projects/:id', (req, res) => {
  const p = readJson(projectFile(req.params.id), null);
  p ? res.json(p) : res.status(404).json({ error: 'Projekt nicht gefunden' });
});
app.put('/api/projects/:id', async (req, res) => {
  const p = req.body;
  if (!p || !Array.isArray(p.clips)) return res.status(400).json({ error: 'Ungültiges Projekt' });
  // Nur geöffnet, nichts geändert: Datum lassen, sonst rutscht das Projekt in der Liste nach oben
  const old = readJson(projectFile(req.params.id), null);
  if (old && isDeepStrictEqual({ ...old, updatedAt: 0 }, { ...p, id: req.params.id, updatedAt: 0 })) return res.json({ ok: true, updatedAt: old.updatedAt });
  // Mac und Handy am selben Projekt: wer einen alten Stand hat (basis), überschreibt den neueren nicht
  if (old && req.query.basis && req.query.basis !== old.updatedAt) return res.status(409).json({ error: 'Das Projekt wurde inzwischen auf einem anderen Gerät geändert.' });
  const updatedAt = new Date().toISOString();
  await writeJson(projectFile(req.params.id), { ...p, id: req.params.id, updatedAt });
  notify('projects'); // andere offene Fenster und das Handy ziehen nach
  res.json({ ok: true, updatedAt });
});
app.delete('/api/projects/:id', async (req, res) => {
  try { await trash([projectFile(req.params.id)]); notify('projects'); res.json({ ok: true }); } catch (e) { res.status(500).json({ error: e.message }); }
});

// ---------- Freistellen (Apple Vision, siehe server/vision.swift) ----------
const VISION_SRC = path.join(ROOT, 'server', 'vision.swift');
const VISION_BIN = path.join(APP_SUPPORT, 'bin', 'cf-vision');
const READY = path.join(ROOT, 'server', 'bin'); // von scripts/helfer.sh beim Bau der App erzeugt
let visionReady;
function vision() {
  // Liegt der App bei. Sonst (Entwicklung) einmalig bauen, das braucht die Xcode Command Line Tools.
  visionReady ??= (async () => {
    if (fs.existsSync(path.join(READY, 'cf-vision'))) return path.join(READY, 'cf-vision');
    const stale = !fs.existsSync(VISION_BIN) || fs.statSync(VISION_BIN).mtimeMs < fs.statSync(VISION_SRC).mtimeMs;
    if (stale) {
      await fsp.mkdir(path.dirname(VISION_BIN), { recursive: true });
      await run('swiftc', ['-O', VISION_SRC, '-o', VISION_BIN]).catch((e) => {
        throw new Error('Freistellen braucht die Xcode Command Line Tools (Terminal: xcode-select --install). ' + e.message);
      });
    }
    return VISION_BIN;
  })().catch((e) => { visionReady = undefined; throw e; });
  return visionReady;
}

// Nur Dateien aus media/ und library/ zulassen.
function localFile(url) {
  const abs = path.join(DATA, decodeURIComponent(String(url ?? '').split('?')[0]));
  if (![DIRS.media, DIRS.library].some((d) => abs.startsWith(d + path.sep)) || !fs.existsSync(abs)) throw new Error('Datei nicht gefunden');
  return abs;
}

// Zuschnitt aus der Oberfläche: [x, y, w, h] in Anteilen oder null
function cropOf(c) {
  const v = c && [c.x, c.y, c.w, c.h].map(Number);
  if (!v) return null;
  if (!v.every((n) => n >= 0 && n <= 1) || v[2] < 0.01 || v[3] < 0.01 || v[0] + v[2] > 1.001 || v[1] + v[3] > 1.001) throw new Error('Ungültiger Zuschnitt');
  return v;
}
const cropFile = (src, [x, y, w, h], out) => run('ffmpeg', ['-y', '-v', 'error', '-i', src, '-frames:v', '1', '-vf', `crop=iw*${w}:ih*${h}:iw*${x}:ih*${y}`, out]);

app.post('/api/cutout/photo', async (req, res) => {
  try {
    const src = localFile(req.body?.url), crop = cropOf(req.body?.crop);
    const out = path.join(DIRS.media, `${path.basename(src, path.extname(src))}${crop ? '_' + crop.map((v) => Math.round(v * 1000)).join('-') : ''}_frei.png`);
    if (!fs.existsSync(out)) {
      const part = crop && path.join(os.tmpdir(), `cf-${randomUUID()}.png`);
      try {
        if (part) await cropFile(src, crop, part);
        await run(await vision(), ['photo', part ?? src, out]);
      } finally { if (part) await fsp.rm(part, { force: true }); }
    }
    const meta = await probe(out);
    res.json({ url: urlFor(out), width: meta.width, height: meta.height });
  } catch (e) {
    res.status(400).json({ error: e.stderr?.trim() || e.message });
  }
});

// Tier-Liste: Maske und Körperteile zu einem Foto. Das Foto kommt als Bild im Body und wird danach gelöscht.
app.post('/api/cutout/parts', express.raw({ type: ['image/jpeg', 'image/png'], limit: '40mb' }), async (req, res) => {
  if (!Buffer.isBuffer(req.body) || !req.body.length) return res.status(400).json({ error: 'Kein Foto erhalten' });
  const dir = await fsp.mkdtemp(path.join(os.tmpdir(), 'cf-teile-'));
  try {
    const src = path.join(dir, req.is('image/png') ? 'foto.png' : 'foto.jpg'), mask = path.join(dir, 'maske.png');
    await fsp.writeFile(src, req.body);
    const { stdout } = await run(await vision(), ['teile', src, mask]);
    res.json({ mask: `data:image/png;base64,${await fsp.readFile(mask, 'base64')}`, parts: JSON.parse(stdout) });
  } catch (e) {
    res.status(400).json({ error: e.stderr?.trim().split('\n').pop() || e.message });
  } finally {
    await fsp.rm(dir, { recursive: true, force: true });
  }
});

const cutJobs = new Map();
app.post('/api/cutout/video', async (req, res) => {
  let src;
  try { src = localFile(req.body?.url); } catch (e) { return res.status(400).json({ error: e.message }); }
  const out = path.join(DIRS.media, path.basename(src, path.extname(src)) + '_person.webm');
  const id = randomUUID().slice(0, 8);
  const job = { status: 'running', progress: 0, url: urlFor(out) };
  cutJobs.set(id, job);
  res.json({ id });
  if (fs.existsSync(out)) return Object.assign(job, { status: 'done', progress: 1, url: `${urlFor(out)}?v=${Math.round(fs.statSync(out).mtimeMs)}` });
  try {
    const bin = await vision();
    const meta = await probe(src);
    // Lange Seite höchstens 1920 px, sonst wird 4K unnötig langsam
    const k = Math.min(1, 1920 / Math.max(meta.width, meta.height));
    const W = Math.round((meta.width * k) / 2) * 2, H = Math.round((meta.height * k) / 2) * 2;
    const total = Math.max(1, Math.round((meta.duration ?? 1) * 30));
    const tmp = out + '.part.webm';
    // Die Maske entsteht direkt im 30-fps-Raster des Projekts. Frame n nimmt dasselbe Quellbild, das
    // Remotion beim Abspielen zeigt (letztes Bild mit Zeitstempel <= n/30 + 1 ms). So liegt die Person
    // bei jeder Quell-Bildrate (29,97, 25, 60, variabel) exakt deckungsgleich über dem Original.
    const grid = `setpts=PTS-0.001/TB,fps=30:round=up,scale=${W}:${H}`;
    const dec = spawn('ffmpeg', ['-v', 'error', '-hwaccel', 'videotoolbox', '-i', src, '-vf', grid, '-f', 'rawvideo', '-pix_fmt', 'bgra', '-']);
    const vis = spawn(bin, ['video', String(W), String(H), 'balanced']);
    const enc = spawn('ffmpeg', ['-v', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'gray', '-s', `${W}x${H}`, '-r', '30', '-i', '-', '-i', src,
      // Halbtransparente Ränder leicht straffen: weniger Hintergrund schimmert an Haaren und bewegten Händen durch
      '-filter_complex', `[0:v]lut=c0='clip((val-56)*255/174,0,255)'[m];[1:v]${grid},format=yuva420p[v];[v][m]alphamerge,format=yuva420p`,
      '-an', '-c:v', 'libvpx-vp9', '-deadline', 'realtime', '-cpu-used', '8', '-row-mt', '1', '-b:v', '8M', '-auto-alt-ref', '0', tmp]);
    dec.stdout.pipe(vis.stdin);
    vis.stdout.pipe(enc.stdin);
    let err = '';
    vis.stderr.on('data', (d) => {
      const m = String(d).match(/frame (\d+)/g);
      if (m) job.progress = Math.min(0.99, Number(m.at(-1).slice(6)) / total);
      else err += d;
    });
    enc.stderr.on('data', (d) => { err += d; });
    const code = await new Promise((r) => enc.on('close', r));
    if (code !== 0) throw new Error(err.trim() || 'Freistellen fehlgeschlagen');
    await fsp.rename(tmp, out);
    Object.assign(job, { status: 'done', progress: 1, url: `${urlFor(out)}?v=${Date.now()}` });
  } catch (e) {
    Object.assign(job, { status: 'error', error: e.message });
  }
});
app.get('/api/cutout/:id', (req, res) => {
  const job = cutJobs.get(req.params.id);
  job ? res.json(job) : res.status(404).json({ error: 'Unbekannter Auftrag' });
});

// Bild aus Medien als Sticker in die Bibliothek legen
app.post('/api/library/sticker-from', async (req, res) => {
  try {
    const src = localFile(req.body?.url);
    const dir = path.join(DIRS.library, 'stickers', 'Eigene');
    await fsp.mkdir(dir, { recursive: true });
    const base = String(req.body?.name || path.basename(src, path.extname(src))).replace(/[\/\\:]/g, '-').slice(0, 60);
    const crop = cropOf(req.body?.crop);
    const ext = crop ? '.png' : path.extname(src);
    let dest = path.join(dir, base + ext);
    for (let i = 2; fs.existsSync(dest); i++) dest = path.join(dir, `${base} ${i}${ext}`);
    await (crop ? cropFile(src, crop, dest) : fsp.copyFile(src, dest));
    res.json({ ok: path.basename(dest) });
  } catch (e) { res.status(400).json({ error: e.message }); }
});

// ---------- Untertitel (Spracherkennung) ----------
// Whisper large-v3-turbo über MLX, lokal (einmalig ca. 2,6 GB). Bewusst NICHT im Projektordner:
// der liegt auf dem Schreibtisch, und iCloud würde tausende Dateien hochladen und den Mac ausbremsen.
const WHISPER_HOME = path.join(os.homedir(), 'Library', 'Application Support', 'Content Factory Lite', 'whisper');
const WHISPER_PY = path.join(WHISPER_HOME, 'env', 'bin', 'python');
const TRANSCRIBE_SRC = path.join(ROOT, 'server', 'transcribe.py');
const trJobs = new Map();
app.post('/api/transcribe', async (req, res) => {
  let src;
  try { src = localFile(req.body?.url); } catch (e) { return res.status(400).json({ error: e.message }); }
  const language = /^[a-z]{2}$/.test(req.body?.language ?? '') ? req.body.language : 'auto';
  const out = path.join(DIRS.media, `${path.basename(src, path.extname(src))}_words${language === 'auto' ? '' : '_' + language}.json`);
  const id = randomUUID().slice(0, 8);
  const job = { status: 'running', phase: 'start', progress: 0 };
  trJobs.set(id, job);
  res.json({ id });
  if (fs.existsSync(out)) return Object.assign(job, { status: 'done', progress: 1, ...readJson(out, {}) });
  const tmp = out + '.part', own = path.join(READY, 'cf-sprache');
  if (!fs.existsSync(WHISPER_PY) && !fs.existsSync(own)) {
    return Object.assign(job, { status: 'error', error: 'Automatische Untertitel brauchen macOS 26 oder neuer.' });
  }
  const wav = path.join(os.tmpdir(), `cf-${id}.wav`);
  if (!fs.existsSync(WHISPER_PY)) {
    try { await run('ffmpeg', ['-y', '-v', 'error', '-i', src, '-vn', '-ac', '1', '-ar', '16000', wav]); }
    catch { return Object.assign(job, { status: 'error', error: 'In diesem Video ist kein Ton.' }); }
  }
  // Whisper ist genauer und wird genommen, wenn es installiert ist. Sonst die Spracherkennung von macOS, auch sie rechnet nur auf dem Mac.
  const p = fs.existsSync(WHISPER_PY)
    ? spawn(WHISPER_PY, [TRANSCRIBE_SRC, src, tmp, language], { env: { ...process.env, HF_HOME: path.join(WHISPER_HOME, 'hf'), HF_HUB_DISABLE_TELEMETRY: '1' } })
    : spawn(own, [wav, tmp, language === 'auto' ? 'de' : language]);
  let log = '';
  p.stderr.on('data', (d) => {
    const text = String(d);
    log = (log + text).slice(-4000);
    // tqdm-Balken: beim ersten Mal lädt das Modell (Dateigrößen), danach zählt er Audio-Frames
    if (/frames/.test(text)) job.phase = 'transcribe';
    else if (job.phase === 'start' && /\d+%\|/.test(text)) job.phase = 'download';
    const m = text.match(/(\d+)%\|/g);
    if (m) job.progress = Math.min(0.99, Number(m.at(-1).slice(0, -2)) / 100);
  });
  p.on('close', async (code) => {
    await fsp.rm(wav, { force: true });
    try {
      if (code !== 0) throw new Error(log.match(/FEHLER: (.*)/)?.[1] || log.split('\n').filter((l) => /Error|error/.test(l)).at(-1) || 'Spracherkennung fehlgeschlagen');
      await fsp.rename(tmp, out);
      Object.assign(job, { status: 'done', progress: 1, ...readJson(out, {}) });
    } catch (e) {
      Object.assign(job, { status: 'error', error: e.message });
    }
  });
});
app.get('/api/transcribe/:id', (req, res) => {
  const job = trJobs.get(req.params.id);
  job ? res.json(job) : res.status(404).json({ error: 'Unbekannter Auftrag' });
});

// ---------- Wellenform, Filmstreifen, Rückwärts ----------
// Abgeleitete Dateien liegen als <id>_… neben dem Original und verschwinden mit ihm (siehe Löschen).
const once = new Map(); // gleiche Anfrage nur einmal rechnen
const onceFor = (key, fn) => { if (!once.has(key)) once.set(key, fn().catch((e) => { once.delete(key); throw e; })); return once.get(key); };
const beside = (src, suffix) => (src.startsWith(DIRS.media + path.sep) ? path.join(DIRS.media, path.basename(src, path.extname(src)) + suffix) : null);

// Lautstärke-Verlauf: 50 Werte pro Sekunde, 0–100
app.get('/api/peaks', async (req, res) => {
  try {
    const src = localFile(req.query.url);
    res.json(await onceFor(`peaks ${src} ${fs.statSync(src).mtimeMs}`, async () => {
      const file = beside(src, '_peaks.json');
      if (file && fs.existsSync(file)) return readJson(file, []);
      const { stdout } = await run('ffmpeg', ['-v', 'error', '-i', src, '-map', '0:a:0?', '-ac', '1', '-ar', '8000', '-f', 's16le', '-'], { encoding: 'buffer', maxBuffer: 1 << 29 }).catch((e) => {
        if (/does not contain any stream/.test(String(e.stderr))) return { stdout: Buffer.alloc(0) }; // Video ohne Ton
        throw e;
      });
      const pcm = new Int16Array(stdout.buffer, stdout.byteOffset, stdout.length >> 1);
      const peaks = Array.from({ length: Math.ceil(pcm.length / 160) }, (_, i) => {
        let max = 0;
        for (let k = i * 160; k < Math.min(pcm.length, (i + 1) * 160); k++) max = Math.max(max, Math.abs(pcm[k]));
        return Math.round(max / 327.68);
      });
      if (file) await writeJson(file, peaks);
      return peaks;
    }));
  } catch (e) { res.status(400).json({ error: e.message }); }
});

// Filmstreifen für die Zeitleiste: count Bilder nebeneinander, gleichmäßig über das ganze Video verteilt
app.get('/api/strip', async (req, res) => {
  try {
    const src = localFile(req.query.url);
    const out = beside(src, '_strip.jpg');
    if (!out) throw new Error('Nur für Videos aus der Mediathek');
    res.json(await onceFor(`strip ${src} ${fs.statSync(src).mtimeMs}`, async () => {
      const meta = await probe(src);
      const count = Math.min(80, Math.max(1, Math.ceil(meta.duration ?? 1)));
      const height = 96, width = Math.round((height * meta.width) / meta.height / 2) * 2;
      if (!fs.existsSync(out)) {
        const light = beside(src, '_proxy.mp4');
        const tmp = out + '.part.jpg';
        await run('ffmpeg', ['-y', '-v', 'error', '-hwaccel', 'videotoolbox', '-i', fs.existsSync(light) ? light : src, '-an',
          '-vf', `fps=${count / meta.duration},scale=${width}:${height},tile=${count}x1`, '-frames:v', '1', '-q:v', '5', tmp]);
        await fsp.rename(tmp, out);
      }
      return { url: urlFor(out), count, width, height, duration: meta.duration };
    }));
  } catch (e) { res.status(400).json({ error: e.stderr?.trim() || e.message }); }
});

// Ausschnitt rückwärts als neues Medium. ffmpeg hält beim Umdrehen alle Bilder im Speicher, deshalb in 2-Sekunden-Stücken.
app.post('/api/reverse', async (req, res) => {
  const id = randomUUID().slice(0, 8);
  const dir = path.join(DIRS.media, `${id}.part`);
  try {
    const src = localFile(req.body?.url);
    const meta = await probe(src);
    const from = Math.max(0, Number(req.body?.from) || 0);
    const len = Math.min(Number(req.body?.duration) || Infinity, meta.duration - from);
    if (!(len > 0.05) || !meta.width) throw new Error('Kein Video zum Umdrehen');
    if (len > 300) throw new Error('Höchstens 5 Minuten am Stück. Teile den Clip vorher.');
    await fsp.mkdir(dir, { recursive: true });
    const k = Math.min(1, 3840 / Math.max(meta.width, meta.height));
    const size = `${Math.round((meta.width * k) / 2) * 2}:${Math.round((meta.height * k) / 2) * 2}`;
    const frames = Math.max(1, Math.round(len * 30));
    const list = [];
    for (let end = frames; end > 0; end -= 60) {
      const start = Math.max(0, end - 60);
      const part = path.join(dir, `${list.length}.mp4`);
      await run('ffmpeg', ['-y', '-v', 'error', '-ss', String(from + start / 30), '-i', src, '-an', '-vf', `fps=30,scale=${size},trim=end_frame=${end - start},setpts=PTS-STARTPTS,reverse`,
        '-c:v', 'h264_videotoolbox', '-b:v', k * Math.max(meta.width, meta.height) > 1920 ? '45M' : '16M', '-pix_fmt', 'yuv420p', part]);
      list.push(`file '${list.length}.mp4'`);
    }
    await fsp.writeFile(path.join(dir, 'list.txt'), list.join('\n'));
    const file = path.join(DIRS.media, `${id}.mp4`);
    const audio = meta.hasAudio ? ['-ss', String(from), '-t', String(len), '-i', src, '-map', '0:v:0', '-map', '1:a:0', '-af', 'areverse', '-c:a', 'aac', '-b:a', '192k'] : [];
    await run('ffmpeg', ['-y', '-v', 'error', '-f', 'concat', '-i', path.join(dir, 'list.txt'), ...audio, '-c:v', 'copy', '-movflags', '+faststart', file]);
    const out = await probe(file);
    const thumb = path.join(DIRS.thumbs, id + '.jpg');
    await run('ffmpeg', ['-y', '-v', 'error', '-i', file, '-frames:v', '1', '-vf', 'scale=320:-2', thumb]);
    const item = { id, name: `${String(req.body?.name || 'Video').slice(0, 80)} (rückwärts)`, type: 'video', url: urlFor(file), thumb: urlFor(thumb),
      duration: out.duration, width: out.width, height: out.height, hasAudio: out.hasAudio, addedAt: new Date().toISOString() };
    updateIndex((index) => index.push(item));
    notify('media');
    res.json(item);
    queueProxy(id);
  } catch (e) { res.status(400).json({ error: e.stderr?.trim() || e.message }); }
  finally { await fsp.rm(dir, { recursive: true, force: true }); }
});

// ---------- Vorschau-Proxys ----------
// Große Videos (4K, HEVC, hohe Bitrate) ruckeln in der Vorschau. Dafür gibt es eine leichte 1080p-Kopie;
// der Export nimmt immer das Original.
const proxyQueue = [];
let proxyBusy = false;
async function needsProxy(item) {
  if (item.type !== 'video' || item.proxy) return false;
  const file = path.join(DATA, decodeURIComponent(item.url));
  const { stdout } = await run('ffprobe', ['-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=codec_name,bit_rate', '-of', 'json', file]);
  const v = JSON.parse(stdout).streams[0] ?? {};
  return Math.max(item.width, item.height) > 1920 || v.codec_name !== 'h264' || Number(v.bit_rate) > 16e6;
}
function queueProxy(id) {
  proxyQueue.push(id);
  if (!proxyBusy) runProxies();
}
async function runProxies() {
  proxyBusy = true;
  while (proxyQueue.length) {
    const id = proxyQueue.shift();
    const item = readJson(mediaIndex(), []).find((m) => m.id === id);
    try {
      if (!item || !(await needsProxy(item))) continue;
      const src = path.join(DATA, decodeURIComponent(item.url));
      const out = path.join(DIRS.media, `${id}_proxy.mp4`);
      const k = Math.min(1, 1920 / Math.max(item.width, item.height));
      const W = Math.round((item.width * k) / 2) * 2, H = Math.round((item.height * k) / 2) * 2;
      await run('ffmpeg', ['-y', '-v', 'error', '-i', src, '-map', '0:v:0', '-map', '0:a:0?', '-vf', `scale=${W}:${H}`,
        '-c:v', 'h264_videotoolbox', '-b:v', '6M', '-g', '15', '-c:a', 'aac', '-b:a', '160k', '-movflags', '+faststart', out + '.part.mp4']);
      await fsp.rename(out + '.part.mp4', out);
      updateIndex((index) => { const it = index.find((m) => m.id === id); if (it) it.proxy = urlFor(out); });
      notify('media');
    } catch (e) { console.error('Proxy fehlgeschlagen', id, e.message); }
  }
  proxyBusy = false;
}
setTimeout(() => readJson(mediaIndex(), []).forEach((m) => m.type === 'video' && !m.proxy && queueProxy(m.id)), 3000);

// ---------- Bibliothek ----------
const durationCache = new Map(); // Pfad+mtime -> Dauer, damit ffprobe nicht bei jedem Aufruf läuft

async function listFiles(dir, pattern) {
  const out = [];
  const walk = async (d) => {
    for (const e of await fsp.readdir(d, { withFileTypes: true }).catch(() => [])) {
      if (e.name.startsWith('.')) continue;
      const abs = path.join(d, e.name);
      if (e.isDirectory()) await walk(abs);
      else if (pattern.test(e.name)) out.push(abs);
    }
  };
  await walk(dir);
  return out;
}

async function audioItems(dir) {
  const files = await listFiles(dir, AUDIO);
  return Promise.all(files.map(async (abs) => {
    const { mtimeMs } = await fsp.stat(abs);
    const key = abs + mtimeMs;
    if (!durationCache.has(key)) durationCache.set(key, (await probe(abs).catch(() => ({}))).duration ?? 1);
    const rel = path.relative(dir, abs);
    return {
      id: path.relative(DIRS.library, abs),
      name: path.basename(abs, path.extname(abs)),
      category: rel.includes(path.sep) ? rel.split(path.sep)[0] : 'Allgemein',
      url: urlFor(abs),
      duration: durationCache.get(key),
    };
  }));
}

// Sticker & Memes: Bilder, GIFs, kurze Clips. Maße werden gebraucht, damit Rahmen in der Vorschau passen.
const VISUAL = /\.(png|jpe?g|gif|webp|svg|mp4|mov|webm)$/i;
const metaCache = new Map();
// SVG: Maße aus der viewBox, damit breite Sticker nicht in ein Quadrat gezwängt werden
async function svgSize(abs) {
  const m = (await fsp.readFile(abs, 'utf8')).slice(0, 2000).match(/viewBox=["']\s*[-\d.]+[\s,]+[-\d.]+[\s,]+([\d.]+)[\s,]+([\d.]+)/);
  return m ? { width: Number(m[1]), height: Number(m[2]) } : {};
}
async function visualItems(dir, rootLabel) {
  const files = await listFiles(dir, VISUAL);
  return Promise.all(files.map(async (abs) => {
    const { mtimeMs } = await fsp.stat(abs);
    const key = abs + mtimeMs;
    if (!metaCache.has(key)) metaCache.set(key, /\.svg$/i.test(abs) ? await svgSize(abs) : await probe(abs).catch(() => ({})));
    const meta = metaCache.get(key);
    const rel = path.relative(dir, abs);
    const type = VIDEO.test(abs) ? 'video' : 'image';
    return {
      id: path.relative(DIRS.library, abs),
      name: path.basename(abs, path.extname(abs)),
      category: rel.includes(path.sep) ? rel.split(path.sep)[0] : rootLabel,
      url: urlFor(abs),
      type,
      width: meta.width ?? null,
      height: meta.height ?? null,
      duration: type === 'video' ? meta.duration : null,
    };
  }));
}

// Mitgelieferte Sticker und Schriften (assets/…) einmal in die Bibliothek kopieren. Was schon geliefert wurde, steht in
// .paket.json: ein gelöschter Sticker kommt dadurch nach dem Neustart nicht wieder, neue im Paket schon.
async function deliver(kind, pattern) {
  const pack = path.join(ROOT, 'assets', kind);
  const dir = path.join(DIRS.library, kind);
  const list = path.join(dir, '.paket.json');
  const had = new Set(readJson(list, []));
  const fresh = (await listFiles(pack, pattern)).map((abs) => path.relative(pack, abs).normalize('NFC')).filter((rel) => !had.has(rel)); // in der fertigen App stehen Umlaute getrennt, siehe scripts/namen.cjs
  if (!fresh.length) return;
  for (const rel of fresh) {
    await fsp.mkdir(path.dirname(path.join(dir, rel)), { recursive: true });
    await fsp.copyFile(path.join(pack, rel), path.join(dir, rel), fs.constants.COPYFILE_EXCL).catch((e) => { if (e.code !== 'EEXIST') throw e; }); // eigene Datei gleichen Namens bleibt
  }
  await writeJson(list, [...had, ...fresh]);
}
deliver('stickers', VISUAL).then(() => library.forget('sticker')).catch((e) => console.error('Sticker-Paket konnte nicht kopiert werden', e.message));
deliver('fonts', /\.(ttf|otf|woff2?|txt)$/i).catch((e) => console.error('Schriften konnten nicht kopiert werden', e.message));

app.get('/api/library', async (_req, res) => {
  const [sounds, music, stickers, memes] = await Promise.all([
    audioItems(path.join(DIRS.library, 'sounds')),
    audioItems(path.join(DIRS.library, 'music')),
    visualItems(path.join(DIRS.library, 'stickers'), 'Sticker'),
    visualItems(path.join(DIRS.library, 'memes'), 'Memes'),
  ]);
  const fonts = (await listFiles(path.join(DIRS.library, 'fonts'), FONT)).map((abs) => ({
    name: path.basename(abs, path.extname(abs)), url: urlFor(abs),
  }));
  res.json({ sounds, music, stickers: [...stickers, ...memes], fonts });
});

// Dateien direkt aus der App in die Bibliothek legen (Sticker, Sounds, Schriften).
// sub = Standard-Kategorie (Unterordner); bei Stickern, Memes und Sounds wählbar.
const UPLOAD_TARGETS = {
  stickers: { root: 'stickers', sub: 'Eigene', pattern: VISUAL },
  memes: { root: 'memes', sub: '', pattern: VISUAL },
  sounds: { root: 'sounds', sub: 'Eigene', pattern: AUDIO },
  music: { root: 'music', pattern: AUDIO },
  fonts: { root: 'fonts', pattern: FONT },
};
// Ordnername ohne Pfadzeichen: niemand soll mit ../ aus der Bibliothek herauskommen
const safeName = (s, fallback) => String(s ?? '').replace(/[/\\:*?"<>|\x00-\x1f]/g, '').replace(/^[.\s]+/, '').trim().slice(0, 40) || fallback;
const RASTER = /\.(jpe?g|png|webp|heic|heif)$/i;
app.post('/api/library/:target', upload.array('files'), async (req, res) => {
  const target = UPLOAD_TARGETS[req.params.target];
  if (!target) return res.status(400).json({ error: 'Unbekanntes Ziel' });
  const visual = target.pattern === VISUAL;
  const dir = path.join(DIRS.library, target.root, target.sub === undefined ? '' : safeName(req.query.category, target.sub));
  const cutout = visual && req.query.cutout === '1'; // Fotos freistellen (Apple Vision), wird ein PNG
  await fsp.mkdir(dir, { recursive: true });
  const result = [];
  for (const f of req.files ?? []) {
    // Nur den reinen Dateinamen übernehmen, damit niemand Pfade wie ../ einschleust.
    const name = path.basename(Buffer.from(f.originalname, 'latin1').toString('utf8'));
    const heic = /\.hei[cf]$/i.test(name);
    if (!target.pattern.test(name) && !(visual && heic)) {
      await fsp.rm(f.path, { force: true });
      result.push({ error: `${name}: Format nicht unterstützt` });
      continue;
    }
    const free = cutout && RASTER.test(name);
    const ext = free || heic ? '.png' : path.extname(name);
    const base = path.basename(name, path.extname(name));
    let dest = path.join(dir, base + ext);
    for (let i = 2; fs.existsSync(dest); i++) dest = path.join(dir, `${base} ${i}${ext}`);
    const tmp = f.path + path.extname(name).toLowerCase(); // Vision und sips erkennen das Format an der Endung
    try {
      await fsp.rename(f.path, tmp);
      if (free) await run(await vision(), ['photo', tmp, dest]);
      else if (heic) await run('sips', ['-s', 'format', 'png', tmp, '--out', dest]);
      else await fsp.rename(tmp, dest);
      result.push({ ok: path.basename(dest) });
    } catch (e) {
      result.push({ error: `${name}: ${e.stderr?.trim() || e.message}` });
    } finally {
      await fsp.rm(tmp, { force: true });
      await fsp.rm(f.path, { force: true });
    }
  }
  res.json(result);
});

// Sticker oder Meme löschen: Datei in den Papierkorb, Clips damit aus allen Projekten, Taste/Favorit weg.
function libraryVisual(id) {
  const abs = path.join(DIRS.library, String(id ?? ''));
  const inside = ['stickers', 'memes'].some((d) => abs.startsWith(path.join(DIRS.library, d) + path.sep));
  if (!inside || !VISUAL.test(abs) || !fs.existsSync(abs)) throw Object.assign(new Error('Datei nicht gefunden'), { status: 404 });
  return abs;
}
app.get('/api/library/usage', (req, res) => {
  try { res.json({ projects: projectsUsing(urlFor(libraryVisual(req.query.id))) }); }
  catch (e) { res.status(e.status ?? 500).json({ error: e.message }); }
});
app.delete('/api/library/item', async (req, res) => {
  try {
    const abs = libraryVisual(req.query.id);
    const id = path.relative(DIRS.library, abs);
    await trash([abs]);
    await stripFromProjects(urlFor(abs));
    const board = readJson(boardFile(), { keys: {}, favorites: [] });
    if (board.keys?.[id] || board.favorites?.includes(id)) {
      delete board.keys[id];
      await writeJson(boardFile(), { keys: board.keys, favorites: board.favorites.filter((f) => f !== id) });
    }
    res.json({ ok: true });
  } catch (e) { res.status(e.status ?? 500).json({ error: e.message }); }
});

// Eigene Untertitel-Stile, für alle Projekte (library/caption-styles.json)
const captionStylesFile = () => path.join(DIRS.library, 'caption-styles.json');
app.get('/api/caption-styles', (_req, res) => res.json(readJson(captionStylesFile(), [])));
app.put('/api/caption-styles', async (req, res) => {
  if (!Array.isArray(req.body)) return res.status(400).json({ error: 'Liste erwartet' });
  // nur einfache Werte übernehmen, damit eine kaputte Anfrage die Datei nicht unbrauchbar macht
  const ok = (k, v) => k.length <= 30 && ['string', 'number', 'boolean'].includes(typeof v) && String(v).length <= 300;
  const list = req.body.slice(0, 100).filter((st) => st && typeof st === 'object' && typeof st.id === 'string')
    .map((st) => Object.fromEntries(Object.entries(st).filter(([k, v]) => ok(k, v))));
  await writeJson(captionStylesFile(), list);
  res.json({ ok: true });
});

// Projekt-Vorlagen: Look eines Videos (Untertitel-Stil, Texte, Effekte, Sticker, Sounds) zum Wiederverwenden
const templatesFile = () => path.join(DIRS.library, 'templates.json');
app.get('/api/templates', (_req, res) => res.json(readJson(templatesFile(), [])));
app.put('/api/templates', async (req, res) => {
  const list = req.body;
  const valid = (t) => t && typeof t === 'object' && typeof t.id === 'string' && typeof t.name === 'string'
    && Array.isArray(t.clips) && t.clips.length <= 500 && t.clips.every((c) => c && typeof c === 'object');
  if (!Array.isArray(list) || list.length > 200 || !list.every(valid)) return res.status(400).json({ error: 'Ungültige Vorlagen' });
  await writeJson(templatesFile(), list);
  res.json({ ok: true });
});

app.get('/api/soundboard', (_req, res) => res.json(readJson(boardFile(), { keys: {}, favorites: [] })));
app.put('/api/soundboard', async (req, res) => {
  const { keys = {}, favorites = [] } = req.body ?? {};
  await writeJson(boardFile(), { keys, favorites });
  res.json({ ok: true });
});

const pick = (fn, ...a) => { if (!globalThis[fn]) throw new Error('Einen Ordner wählen geht nur in der Mac-App.'); return globalThis[fn](...a); };
const library = setupLibrary({ app, dirs: DIRS, upload, vision, mediaIndex, config, saveConfig, readJson, writeJson, notify: (...a) => notify(...a), run, addMedia, freeFile, trash, urlFor,
  cacheDir: path.join(path.dirname(CONFIG_FILE), 'klein'),
  pickFolder: () => pick('__cfPickFolder') });
const tools = setupTools({ app, dirs: DIRS, vision, run, probe, library, freeFile, notify: (...a) => notify(...a), urlFor });
setupData({ app, dirs: DIRS, readJson, writeJson, notify: (...a) => notify(...a) });
const backup = setupBackup({ app, data: () => DATA, config, saveConfig, readJson, writeJson, notify: (...a) => notify(...a), run, busy: () => busyJobs(), forget: () => library.forget(), pickBackup: (open) => pick('__cfPickBackup', open) });

// Neue Dateien in library/ ohne Neustart erkennen: Browser bekommt ein Event und lädt neu.
const sseClients = new Set();
app.get('/api/events', (req, res) => {
  res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache', Connection: 'keep-alive' });
  res.write('retry: 2000\n\n');
  sseClients.add(res);
  req.on('close', () => sseClients.delete(res));
});
const notify = (...events) => sseClients.forEach((c) => events.forEach((ev) => c.write(`data: ${ev}\n\n`)));
let libTimer, libWatcher;
function watchLibrary() {
  libWatcher?.close();
  libWatcher = fs.watch(DIRS.library, { recursive: true }, (_e, file) => {
    if (/(soundboard|caption-styles|templates|favoriten|bereiche|ideen|profile)\.json$|\.tmp$/.test(file ?? '')) return; // eigene Schreibvorgänge
    clearTimeout(libTimer);
    libTimer = setTimeout(() => { library.forget('sticker', 'memes', 'sounds', 'musik', 'dateien'); notify('library'); }, 300);
  });
}
watchLibrary();

// ---------- Export ----------
// Remotion rendert dieselbe Komposition wie die Vorschau, damit Export und Vorschau identisch aussehen.
let bundlePromise;
// Die fertige App bringt das Paket mit (scripts/render-paket.mjs). Nur beim Entwickeln wird es frisch gebaut. Liegt der Code dabei auf
// Schreibtisch/Dokumente, ohne Webpack-Cache: dessen Prüfung öffnet den geschützten Elternordner, und das hängt dort (iCloud/Datenschutz).
const READY_BUNDLE = !fs.existsSync(path.join(ROOT, '.git')) && fs.existsSync(path.join(ROOT, 'dist-render', 'index.html')) && path.join(ROOT, 'dist-render');
const getBundle = () => (bundlePromise ??= (READY_BUNDLE ? Promise.resolve(READY_BUNDLE) : import('@remotion/bundler').then(({ bundle }) => bundle({ entryPoint: path.join(ROOT, 'src/remotion/index.jsx'),
  enableCaching: !PROTECTED.some((d) => within(ROOT, d)) })))
  .catch((e) => { bundlePromise = undefined; throw e; }));
// Ändert sich die Komposition, Bundle verwerfen, damit der Export nie hinter der Vorschau herhinkt.
const remotionSrc = path.join(ROOT, 'src');
if (!READY_BUNDLE && fs.existsSync(remotionSrc)) fs.watch(remotionSrc, { recursive: true }, () => { bundlePromise = undefined; });
const jobs = new Map();

const slug = (s) => (s || 'video').toLowerCase().replace(/[äöüß]/g, (c) => ({ ä: 'ae', ö: 'oe', ü: 'ue', ß: 'ss' })[c])
  .replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'video';

// Lautheit wie auf TikTok/Instagram/YouTube üblich (-14 LUFS, Spitzen max. -1 dBTP), zweistufig gemessen.
// Leise Handy-/DJI-Aufnahmen klingen danach so laut wie andere Reels, das Verhältnis der Spuren bleibt gleich.
async function normalizeLoudness(input, output) {
  const target = 'I=-14:TP=-1:LRA=11';
  const probe = await new Promise((resolve, reject) => {
    const p = spawn('ffmpeg', ['-hide_banner', '-i', input, '-map', '0:a:0?', '-af', `loudnorm=${target}:print_format=json`, '-f', 'null', '-']);
    let err = '';
    p.stderr.on('data', (d) => { err += d; });
    p.on('close', (code) => (code === 0 ? resolve(err) : reject(new Error(err.slice(-400)))));
  });
  const json = probe.slice(probe.lastIndexOf('{'), probe.lastIndexOf('}') + 1);
  const m = json ? JSON.parse(json) : null;
  // Ohne Ton oder nur Stille: nichts anzuheben
  if (!m || !Number.isFinite(Number(m.input_i)) || Number(m.input_i) < -70) return fsp.copyFile(input, output);
  const measured = `measured_I=${m.input_i}:measured_TP=${m.input_tp}:measured_LRA=${m.input_lra}:measured_thresh=${m.input_thresh}:offset=${m.target_offset}`;
  await run('ffmpeg', ['-y', '-v', 'error', '-i', input, '-map', '0:v:0', '-map', '0:a:0', '-c:v', 'copy',
    '-af', `loudnorm=${target}:${measured}:linear=true,aresample=48000`, '-c:a', 'aac', '-b:a', '192k', '-movflags', '+faststart', output]);
}

// Bricht ein Hilfsprogramm mitten in der Arbeit ab, scheitert nur dieser eine Auftrag, nie die ganze App.
process.on('unhandledRejection', (e) => console.error('Unbehandelt:', e));

// Render-Browser aus „Application Support“ starten: Programme, die vom (iCloud-)Schreibtisch laufen, hängen
// beim Start (macOS-Ordnerschutz / iCloud), der Export bliebe ewig bei 0 %.
let browserPromise = null;
function renderBrowser() {
  browserPromise ??= (async () => {
    const dst = path.join(APP_SUPPORT, 'browser');
    const exe = () => {
      const hit = fs.existsSync(dst) && fs.readdirSync(dst, { recursive: true }).find((f) => f.endsWith('/chrome-headless-shell') && !f.includes('Helpers'));
      return hit ? path.join(dst, hit) : null;
    };
    if (!exe()) {
      // Remotion lädt ihn neben die nächste package.json (Entwicklung) oder in den Arbeitsordner der App
      const sources = () => [path.join(ROOT, 'node_modules'), path.join(process.cwd(), 'node_modules'), process.cwd()]
        .map((d) => path.join(d, '.remotion', 'chrome-headless-shell')).find((d) => fs.existsSync(d));
      if (!sources()) await ensureBrowser();
      if (!sources()) throw new Error('Render-Browser konnte nicht geladen werden.');
      await fsp.rm(dst, { recursive: true, force: true });
      await run('ditto', [sources(), dst]);
    }
    if (!exe()) throw new Error('Render-Browser nicht gefunden.');
    return exe();
  })().catch((e) => { browserPromise = null; throw e; });
  return browserPromise;
}

// Freier Dateiname: ein zweiter Export am selben Tag überschreibt nie den ersten.
const reserved = new Set();
function freeExportName(base, ext = 'mp4') {
  let file = path.join(DIRS.exports, `${base}.${ext}`);
  for (let i = 2; fs.existsSync(file) || reserved.has(file); i++) file = path.join(DIRS.exports, `${base}-${i}.${ext}`);
  reserved.add(file);
  return file;
}
const friendlyError = (msg = '') =>
  /delayRender|timeout|Timed out/i.test(msg) ? 'Der Export hat zu lange nicht reagiert. Bitte nochmal versuchen. Hilft das nicht, die App neu starten.'
    : /ENOSPC|no space/i.test(msg) ? 'Nicht genug freier Speicher für den Export.'
      : /404|Not Found|ENOENT/i.test(msg) ? 'Eine Datei aus dem Projekt fehlt (gelöscht oder verschoben?). Entferne den Clip und versuche es nochmal.'
        : 'Export fehlgeschlagen.';

// Export-Qualität: Auflösung (scale der 1080p-Komposition), Bitrate je Format, JPEG-Qualität der gerenderten Einzelbilder.
// Bitraten nach den Empfehlungen von YouTube/Instagram; „max“ rendert 4K (aus 4K-Material wirklich schärfer, dauert ~3×).
const QUALITY = {
  draft: { scale: 2 / 3, bitrate: { '9:16': '5M', '16:9': '4M', '4:5': '4M', '1:1': '3M' }, jpegQuality: 70, suffix: '_720p' },
  standard: { scale: 1, bitrate: { '9:16': '12M', '16:9': '10M', '4:5': '9M', '1:1': '8M' }, jpegQuality: 80, suffix: '' },
  high: { scale: 1, bitrate: { '9:16': '20M', '16:9': '16M', '4:5': '15M', '1:1': '13M' }, jpegQuality: 95, suffix: '_hq' },
  max: { scale: 2, bitrate: { '9:16': '45M', '16:9': '40M', '4:5': '34M', '1:1': '28M' }, jpegQuality: 95, suffix: '_4k' },
};

const FORMAT_NAME = { '16:9': 'youtube', '4:5': 'instagram', '1:1': 'quadrat' }; // sonst shorts

app.post('/api/export', (req, res) => {
  const { project } = req.body ?? {};
  const q = QUALITY[req.body?.quality] ?? QUALITY.standard;
  if (!project?.clips?.length) return res.status(400).json({ error: 'Die Timeline ist leer.' });
  const id = randomUUID().slice(0, 8);
  const date = new Date().toISOString().slice(0, 10);
  const file = freeExportName(`${date}_${slug(project.title)}_${FORMAT_NAME[project.format] ?? 'shorts'}${q.suffix}`);
  const raw = file.replace(/\.mp4$/, '.part.mp4');
  const { cancelSignal, cancel } = makeCancelSignal();
  const job = { status: 'bundling', progress: 0, file: path.basename(file), cancel };
  jobs.set(id, job);
  const stopped = () => { if (job.cancelled) throw new Error('cancelled'); };
  (async () => {
    const serveUrl = await getBundle();
    stopped();
    const inputProps = { project, mediaBase: `http://localhost:${PORT}`, mutedIds: [] };
    const browserExecutable = await renderBrowser();
    const composition = await selectComposition({ serveUrl, id: 'Main', inputProps, browserExecutable });
    stopped();
    job.status = 'rendering';
    await renderMedia({
      composition, serveUrl, inputProps, browserExecutable, codec: 'h264', outputLocation: raw, cancelSignal,
      hardwareAcceleration: process.platform === 'darwin' ? 'if-possible' : 'disable', // VideoToolbox auf dem Mac; anderswo würde Remotion eine Nvidia-Karte voraussetzen
      scale: q.scale, jpegQuality: q.jpegQuality,
      videoBitrate: q.bitrate[project.format] ?? q.bitrate['9:16'],
      onProgress: ({ progress }) => { job.progress = progress * 0.97; },
    });
    stopped();
    if (project.loudness !== false) {
      job.status = 'mastering';
      await normalizeLoudness(raw, file);
      await fsp.unlink(raw);
    } else {
      await fsp.rename(raw, file);
    }
    stopped();
    library.forget('erstellt');
    job.status = 'done';
    job.progress = 1;
  })().catch(async (e) => {
    await fsp.rm(raw, { force: true });
    if (job.cancelled) { await fsp.rm(file, { force: true }); job.status = 'cancelled'; return; }
    Object.assign(job, { status: 'error', error: friendlyError(e.message), detail: e.message });
    console.error(e);
  }).finally(() => reserved.delete(file));
  res.json({ id });
});

// Bewegte Vorlage (Logo, Rabattcode …) als durchsichtiger Clip zu den Stickern: liegt danach in jedem Video per Klick bereit
app.post('/api/vorlage/sticker', async (req, res) => {
  const { clip, name } = req.body ?? {};
  if (clip?.kind !== 'graphic' || !(clip.duration > 0 && clip.duration <= 15)) return res.status(400).json({ error: 'Das geht nur mit bewegten Vorlagen bis 15 Sekunden.' });
  const id = randomUUID().slice(0, 8), job = { status: 'rendering', progress: 0 };
  jobs.set(id, job);
  res.json({ id });
  const dir = path.join(DIRS.library, 'stickers', 'Animationen'), file = freeFile(dir, safeName(name, 'Animation'), '.webm'), tmp = path.join(os.tmpdir(), `cf-${id}.webm`);
  try {
    await fsp.mkdir(dir, { recursive: true });
    const inputProps = { project: { format: '1:1', fps: 30, background: 'transparent', clips: [{ ...clip, start: 0, x: 50, y: 50, id }] }, mediaBase: `http://localhost:${PORT}`, mutedIds: [] };
    const serveUrl = await getBundle(), browserExecutable = await renderBrowser();
    const composition = await selectComposition({ serveUrl, id: 'Main', inputProps, browserExecutable });
    await renderMedia({ composition, serveUrl, inputProps, browserExecutable, codec: 'vp9', imageFormat: 'png', pixelFormat: 'yuva420p', scale: 2 / 3, muted: true, outputLocation: tmp, onProgress: ({ progress }) => { job.progress = progress * 0.98; } });
    await fsp.copyFile(tmp, file);
    library.forget('sticker');
    notify('library');
    Object.assign(job, { status: 'done', progress: 1, file: path.basename(file) });
  } catch (e) { console.error(e); Object.assign(job, { status: 'error', error: friendlyError(e.message).replace('Export', 'Sticker') }); }
  finally { await fsp.rm(tmp, { force: true }); }
});

// Titelbild: ein Bild des Videos in voller Auflösung
app.post('/api/cover', async (req, res) => {
  const { project, frame } = req.body ?? {};
  if (!project?.clips?.length) return res.status(400).json({ error: 'Die Timeline ist leer.' });
  const file = freeExportName(`${new Date().toISOString().slice(0, 10)}_${slug(project.title)}_titelbild`, 'png');
  try {
    const serveUrl = await getBundle();
    const inputProps = { project, mediaBase: `http://localhost:${PORT}`, mutedIds: [] };
    const browserExecutable = await renderBrowser();
    const composition = await selectComposition({ serveUrl, id: 'Main', inputProps, browserExecutable });
    await renderStill({ composition, serveUrl, inputProps, browserExecutable, output: file, imageFormat: 'png',
      frame: Math.min(composition.durationInFrames - 1, Math.max(0, Math.round(Number(frame) || 0))) });
    library.forget('erstellt');
    res.json({ file: path.basename(file) });
  } catch (e) { console.error(e); res.status(500).json({ error: friendlyError(e.message).replace('Export', 'Titelbild') }); }
  finally { reserved.delete(file); }
});

app.post('/api/export/:id/cancel', (req, res) => {
  const job = jobs.get(req.params.id);
  if (!job) return res.status(404).json({ error: 'Unbekannter Export' });
  if (!['done', 'error', 'cancelled'].includes(job.status)) { job.cancelled = true; job.status = 'cancelling'; job.cancel(); }
  res.json({ ok: true });
});

app.get('/api/export/:id', (req, res) => {
  const job = jobs.get(req.params.id);
  if (!job) return res.status(404).json({ error: 'Unbekannter Export (wurde die App neu gestartet?)' });
  const { cancel, ...info } = job;
  res.json(info);
});

app.get('/api/exports', async (_req, res) => {
  const names = (await fsp.readdir(DIRS.exports)).filter((f) => /\.mp4$/i.test(f) && !/\.part\.mp4$/i.test(f) && !f.startsWith('.'));
  const list = await Promise.all(names.map(async (name) => { const { size, mtime } = await fsp.stat(path.join(DIRS.exports, name)); return { name, size, date: mtime.toISOString() }; }));
  res.json(list.sort((a, b) => b.date.localeCompare(a.date)));
});
const exported = (req) => {
  const file = path.join(DIRS.exports, path.basename(String(req.body?.file ?? '')));
  return fs.existsSync(file) ? file : null;
};
// Teilen-Menü von macOS (AirDrop, Nachrichten …), gibt es nur in der Mac-App (electron/main.cjs)
app.post('/api/share', (req, res) => {
  const file = exported(req);
  if (!file) return res.status(404).json({ error: 'Datei nicht gefunden' });
  if (!globalThis.__cfShare) return res.status(501).json({ error: 'Teilen geht nur in der Mac-App.' });
  globalThis.__cfShare(file);
  res.json({ ok: true });
});
app.post('/api/reveal', async (req, res) => {
  const file = exported(req);
  if (!file) return res.status(404).json({ error: 'Datei nicht gefunden' });
  await run('open', ['-R', file]);
  res.json({ ok: true });
});

// ---------- Speicherort ----------
// Schreibtisch, Dokumente und Downloads sind von macOS geschützt und oft mit iCloud synchronisiert. Dort hängen
// Programme beim Zugriff (Datenschutz-Abfrage nach jedem App-Update, iCloud-Abgleich), und jedes Video wird
// hochgeladen. Deshalb gehört der Arbeitsordner nach „Filme“.
const HOME = os.homedir();
const PROTECTED = ['Desktop', 'Documents', 'Downloads'].map((d) => path.join(HOME, d));
const within = (p, dir) => p === dir || p.startsWith(dir + path.sep);
const nearestExisting = (p) => { while (!fs.existsSync(p)) p = path.dirname(p); return p; };
// Dieselbe Auskunft wie im Finder (NSURLIsUbiquitousItemKey): wird der Ordner mit iCloud synchronisiert?
async function inICloud(dir) {
  const script = 'function run(a){ObjC.import("Foundation");const v=Ref();'
    + 'return $.NSURL.fileURLWithPath(a[0]).getResourceValueForKeyError(v,$.NSURLIsUbiquitousItemKey,null)&&ObjC.unwrap(v[0])===true?"1":"0"}';
  try { return (await run('osascript', ['-l', 'JavaScript', '-e', script, dir], { timeout: 10000 })).stdout.trim() === '1'; }
  catch { return within(dir, path.join(HOME, 'Library', 'Mobile Documents')); }
}
const MOVE_PARTS = ['media', 'library', 'exports', 'projects'];
const SKIP = /^\.DS_Store$|\.part(\.|$)|\.tmp$/;
async function dataFiles(root) {
  const out = [];
  const walk = async (d) => {
    for (const e of await fsp.readdir(d, { withFileTypes: true }).catch(() => [])) {
      const abs = path.join(d, e.name);
      if (e.isDirectory()) { if (e.name !== 'incoming') await walk(abs); }
      else if (e.isFile() && !SKIP.test(e.name)) out.push({ abs, size: (await fsp.stat(abs)).size });
    }
  };
  for (const part of MOVE_PARTS) await walk(path.join(root, part));
  return out;
}

let storageInfo = null; // die iCloud-Abfrage dauert etwas, deshalb pro Ordner merken
let moveJob = null;
const VERSION = readJson(path.join(ROOT, 'package.json'), {}).version;
app.get('/api/storage', async (req, res) => {
  if (storageInfo?.dir !== DATA) {
    const dir = DATA;
    const info = { dir, icloud: await inICloud(dir), protected: PROTECTED.some((d) => within(dir, d)) };
    if (info.icloud || info.protected) info.bytes = (await dataFiles(dir)).reduce((s, f) => s + f.size, 0);
    storageInfo = info;
  }
  res.json({ ...storageInfo, version: VERSION, suggested: DEFAULT_DATA, fixed: !!process.env.CF_DATA_DIR || req.fern, move: moveJob, share: !!globalThis.__cfShare && !req.fern, fern: !!req.fern });
});
app.post('/api/storage/reveal', async (_req, res) => { await run('open', [DATA]); res.json({ ok: true }); });

const busyJobs = () => [...jobs.values(), ...cutJobs.values(), ...trJobs.values()]
  .some((j) => !['done', 'error', 'cancelled'].includes(j.status)) || proxyBusy || tools.busy();

async function checkTarget(target) {
  if (!path.isAbsolute(target)) throw new Error('Ungültiger Zielordner.');
  if (within(target, DATA) || within(DATA, target)) throw new Error('Der Zielordner darf nicht im alten Ordner liegen.');
  if (PROTECTED.some((d) => within(target, d))) throw new Error('Bitte keinen Ordner auf dem Schreibtisch, in Dokumente oder Downloads wählen.');
  if (await inICloud(nearestExisting(target))) throw new Error('Der Zielordner wird mit iCloud synchronisiert.');
  if (fs.existsSync(target) && fs.readdirSync(target).some((f) => f !== '.DS_Store')) throw new Error(`Der Zielordner ist nicht leer: ${target}`);
}

// Kopieren (auf derselben Festplatte als APFS-Klon: sofort fertig, kein doppelter Platz), jede Datei prüfen,
// dann umschalten und erst danach die alten Ordner in den Papierkorb legen. Geht etwas schief, bleibt alles beim Alten.
async function moveData(job) {
  const { from, target } = job;
  const created = !fs.existsSync(target);
  try {
    const files = await dataFiles(from);
    const total = files.reduce((s, f) => s + f.size, 0) || 1;
    const free = await fsp.statfs(nearestExisting(target));
    if (free.bavail * free.bsize < total * 1.05) throw new Error('Nicht genug freier Speicher für den Umzug.');
    let done = 0;
    for (const f of files) {
      const dst = path.join(target, path.relative(from, f.abs));
      await fsp.mkdir(path.dirname(dst), { recursive: true });
      await fsp.copyFile(f.abs, dst, fs.constants.COPYFILE_FICLONE);
      if ((await fsp.stat(dst)).size !== f.size) throw new Error(`Kopie unvollständig: ${path.relative(from, f.abs)}`);
      done += f.size;
      job.progress = Math.min(0.99, done / total);
    }
    await saveConfig({ dataDir: target });
    useDataDir(target);
    watchLibrary();
    storageInfo = null;
    notify('media', 'library', 'projects');
    job.status = 'cleanup';
    await trash(MOVE_PARTS.map((p) => path.join(from, p))).catch((e) => {
      job.warning = `Die alten Ordner in ${from} konnten nicht in den Papierkorb (${e.message}). Du kannst sie selbst löschen.`;
    });
    Object.assign(job, { status: 'done', progress: 1 });
  } catch (e) {
    if (created) await fsp.rm(target, { recursive: true, force: true }).catch(() => {});
    else for (const p of MOVE_PARTS) await fsp.rm(path.join(target, p), { recursive: true, force: true }).catch(() => {});
    Object.assign(job, { status: 'error', error: e.message });
  }
}

app.post('/api/storage/move', async (req, res) => {
  if (process.env.CF_DATA_DIR) return res.status(400).json({ error: 'Der Speicherort ist fest eingestellt (CF_DATA_DIR).' });
  if (moveJob?.status === 'copying' || moveJob?.status === 'cleanup') return res.status(409).json({ error: 'Der Umzug läuft schon.' });
  if (busyJobs() || backup.busy()) return res.status(409).json({ error: 'Gerade läuft noch ein Export, eine Freistellung oder Spracherkennung. Bitte warte, bis sie fertig ist.' });
  const target = path.resolve(String(req.body?.target || DEFAULT_DATA));
  try { await checkTarget(target); } catch (e) { return res.status(400).json({ error: e.message }); }
  moveJob = { status: 'copying', progress: 0, from: DATA, target };
  res.json(moveJob);
  moveData(moveJob);
});

// Gebaute Oberfläche ausliefern (Mac-App). Im Entwicklungsmodus macht das Vite.
const dist = path.join(ROOT, 'dist');
if (fs.existsSync(dist)) {
  // Dateien unter assets tragen ihren Fingerabdruck im Namen: einmal laden reicht
  app.use(express.static(dist, { setHeaders: (r, file) => { if (file.startsWith(path.join(dist, 'assets') + path.sep)) r.setHeader('Cache-Control', 'public, max-age=31536000, immutable'); } }));
  app.get('/{*any}', (_req, res) => res.sendFile(path.join(dist, 'index.html')));
}

// Fehler immer als kurzer Text für die Oberfläche, nie als Webseite mit Programmzeilen
app.use((err, _req, res, next) => {
  if (res.headersSent) return next(err);
  console.error(err);
  res.status(err.status ?? 500).json({ error: err.type === 'entity.too.large' ? 'Das ist zu groß.' : err.stderr?.trim().split('\n').pop() || err.message || 'Das hat nicht geklappt.' });
});

app.listen(PORT, '127.0.0.1', () => {
  console.log(`Content Factory Lite Backend läuft auf http://localhost:${PORT}`);
  handy.resume();
  if (!READY_BUNDLE) setTimeout(() => getBundle().catch(() => {}), 1500); // Export-Bundle vorwärmen
});
