// Alles, was auf dem Mac und unter Windows verschieden ist, steht hier.
import { execFile, spawn as start } from 'node:child_process';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';

export const MAC = process.platform === 'darwin', WIN = process.platform === 'win32';
export const RECHNER = MAC ? 'Mac' : 'PC';
const HOME = os.homedir();
export const APP_SUPPORT = WIN ? path.join(process.env.APPDATA ?? path.join(HOME, 'AppData', 'Roaming'), 'Content Factory Lite') : path.join(HOME, 'Library', 'Application Support', 'Content Factory Lite');
export const FILME = path.join(HOME, WIN ? 'Videos' : 'Movies');

// windowsHide: sonst blitzt unter Windows bei jedem Hilfsprogramm ein schwarzes Fenster auf
const exec = promisify(execFile);
const NEED = 'Diese Funktion braucht das ganze FFmpeg. In der Eingabeaufforderung: winget install ffmpeg. Danach die App neu starten.';
export const run = (cmd, args, opt) => exec(cmd, args, { windowsHide: true, ...opt }).catch((e) => {
  if (WIN && cmd === 'ffmpeg' && LACKS.test(e.stderr)) e.stderr = NEED;
  throw e;
});
export const spawn = (cmd, args, opt) => start(cmd, args, { windowsHide: true, ...opt });
// Das FFmpeg von Remotion kennt nicht jeden Filter. Auf dem Mac sagt das server/ersatz/ffmpeg.
const LACKS = /No such filter|No option name near|Error parsing filterchain|Unknown (encoder|decoder)|Filter not found|Requested output format .* is not/i;
export const ffmpegError = (text) => (WIN && LACKS.test(text) ? NEED : text);

export const H264 = MAC ? ['-c:v', 'h264_videotoolbox', '-allow_sw', '1'] : ['-c:v', 'libx264', '-preset', 'veryfast'];
export const HWACCEL = MAC ? ['-hwaccel', 'videotoolbox'] : [];

// Die Fenster-App stellt „shell“ von Electron bereit (electron/main.cjs)
const shell = () => { if (!globalThis.__cfShell) throw new Error('Das geht nur in der App.'); return globalThis.__cfShell; };
export async function reveal(file) { if (WIN) shell().showItemInFolder(file); else await run('open', ['-R', file]); }
export async function openPath(file) {
  if (!WIN) return void await run('open', [file]);
  const problem = await shell().openPath(file);
  if (problem) throw new Error(problem);
}
// In den Papierkorb statt endgültig löschen (macOS 15+, Windows), damit nichts unwiderruflich verloren geht.
export async function trash(paths) {
  const list = paths.filter((p) => fs.existsSync(p));
  if (!list.length) return;
  if (WIN && globalThis.__cfShell) for (const p of list) await globalThis.__cfShell.trashItem(p);
  else if (fs.existsSync('/usr/bin/trash')) await run('/usr/bin/trash', list);
  else for (const p of list) await fsp.rm(p, { recursive: true, force: true });
}

// Browser können HEIC nicht anzeigen, also mit macOS-Bordmitteln umwandeln. format: jpeg oder png
export async function heic(src, out, format, max) {
  if (!MAC) throw new Error('HEIC-Fotos gehen unter Windows nicht. Wandle das Foto vorher in JPG um. Am iPhone: Einstellungen, Kamera, Formate, „Maximale Kompatibilität“.');
  await run('sips', ['-s', 'format', format, ...(max ? ['-Z', String(max)] : []), src, '--out', out]);
}

// ZIP: Windows bringt tar.exe mit, das auch ZIP kann. Voller Pfad, weil Git ein anderes tar mitbringt.
const TAR = path.join(process.env.SystemRoot ?? 'C:\\Windows', 'System32', 'tar.exe');
const PACKED = '.mp4:.mov:.m4v:.webm:.jpg:.jpeg:.png:.webp:.heic:.gif:.mp3:.m4a:.gz:.woff2'; // schon komprimiert, nochmal packen bringt nichts
export const zip = (dir, name, what) => (WIN
  ? run(TAR, ['--format=zip', '--options=zip:compression=store,zip:hdrcharset=UTF-8', '-cf', name, what], { cwd: dir, maxBuffer: 1 << 26 })
  : run('zip', ['-r', '-q', '-X', '-n', PACKED, name, what], { cwd: dir, maxBuffer: 1 << 26 }));
export const unzip = (file, dir) => (MAC ? run('ditto', ['-x', '-k', file, dir]) : WIN ? run(TAR, ['-xf', file, '-C', dir]) : run('unzip', ['-q', file, '-d', dir]));

// Liegt der Ordner in einem Abgleich mit dem Internet? Mac: dieselbe Auskunft wie im Finder (NSURLIsUbiquitousItemKey).
export const within = (p, dir) => p === dir || p.startsWith(dir + path.sep);
export const CLOUD = WIN ? 'OneDrive' : 'iCloud';
export async function inCloud(dir) {
  if (WIN) return [process.env.OneDrive, process.env.OneDriveConsumer, process.env.OneDriveCommercial].some((d) => d && within(dir, d));
  const script = 'function run(a){ObjC.import("Foundation");const v=Ref();'
    + 'return $.NSURL.fileURLWithPath(a[0]).getResourceValueForKeyError(v,$.NSURLIsUbiquitousItemKey,null)&&ObjC.unwrap(v[0])===true?"1":"0"}';
  try { return (await run('osascript', ['-l', 'JavaScript', '-e', script, dir], { timeout: 10000 })).stdout.trim() === '1'; }
  catch { return within(dir, path.join(HOME, 'Library', 'Mobile Documents')); }
}
