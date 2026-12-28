// App-Fenster für Mac und Windows: startet das lokale Backend im App-Prozess und zeigt die Oberfläche im eigenen Fenster.
const { app, BrowserWindow, Menu, ShareMenu, dialog, shell } = require('electron');
const path = require('node:path');
const fs = require('node:fs');
const { pathToFileURL } = require('node:url');

const WIN = process.platform === 'win32';
const PORT = 3021; // anderer Port als der Entwicklungsmodus (3001), damit beide gleichzeitig laufen können
const ROOT = path.join(__dirname, '..');
// Deine Dateien liegen im Arbeitsordner (Standard: Filme/Content Factory Lite, umziehbar in der App).
process.env.CF_PORT = String(PORT);
// Aus Finder/Dock gestartet kennt die App nur /usr/bin usw.: ohne Homebrew-Pfad fehlen ffmpeg/ffprobe, und jeder Import scheitert.
// Zuletzt das FFmpeg, das mit Remotion kommt: Es springt ein, wenn kein eigenes da ist.
process.env.PATH = (WIN ? [process.env.PATH, path.join(ROOT, 'node_modules', '@remotion', 'compositor-win32-x64-msvc')]
  : ['/opt/homebrew/bin', '/usr/local/bin', process.env.PATH, path.join(ROOT, 'server', 'ersatz')]).join(path.delimiter);
// Arbeitsverzeichnis in „Application Support“, nie auf dem Schreibtisch: dort hing schon die Frage
// „in welchem Ordner bin ich?“ (macOS-Ordnerschutz/iCloud), und die App startete nie.
fs.mkdirSync(app.getPath('userData'), { recursive: true });
process.chdir(app.getPath('userData'));
app.setName('Content Factory Lite');

// Das übliche Menü ohne „Vergrößern“ und „Verkleinern“: ⌘+ und ⌘− sollen die Oberfläche nicht verändern
Menu.setApplicationMenu(Menu.buildFromTemplate([
  ...(WIN ? [] : [{ role: 'appMenu' }]), { role: 'fileMenu', label: 'Ablage' }, { role: 'editMenu', label: 'Bearbeiten' },
  { label: 'Darstellung', submenu: [{ role: 'reload', label: 'Neu laden' }, { role: 'togglefullscreen', label: 'Vollbild' }] },
  { role: 'windowMenu', label: 'Fenster' },
]));

let win;
globalThis.__cfShell = shell; // Papierkorb, Öffnen und Zeigen unter Windows (server/system.js)
if (!WIN) globalThis.__cfShare = (file) => new ShareMenu({ filePaths: [file] }).popup({ window: win }); // ruft der Server auf (läuft im selben Prozess)
globalThis.__cfPickFolder = async () => { // „Ordner dazunehmen“ in der Library
  const { canceled, filePaths } = await dialog.showOpenDialog(win, { properties: ['openDirectory'], buttonLabel: 'Dazunehmen', message: 'Diesen Ordner in der Library zeigen. Die App liest dort nur.' });
  return canceled ? null : filePaths[0];
};
globalThis.__cfPickBackup = async (open) => { // Sicherung: Ziel wählen oder eine vorhandene holen (Ordner oder .zip)
  // Unter Windows kann ein Fenster nur Ordner oder nur Dateien zeigen, deshalb vorher fragen
  const art = open && WIN ? (await dialog.showMessageBox(win, { type: 'question', message: 'Was möchtest du zurückholen?', buttons: ['Ordner', 'ZIP-Datei', 'Abbrechen'], defaultId: 0, cancelId: 2 })).response : null;
  if (art === 2) return null;
  const { canceled, filePaths } = await dialog.showOpenDialog(win, open
    ? { properties: art === 0 ? ['openDirectory'] : art === 1 ? ['openFile'] : ['openFile', 'openDirectory'], filters: [{ name: 'Sicherung', extensions: ['zip'] }], buttonLabel: 'Diese holen', message: 'Wähle den Ordner „Content Factory Lite Sicherung“ oder eine gepackte .zip-Datei.' }
    : { properties: ['openDirectory', 'createDirectory'], buttonLabel: 'Hierhin sichern', message: 'Wohin soll die Sicherung? Gut ist eine externe Festplatte oder iCloud Drive.' });
  return canceled ? null : filePaths[0];
};

// Links wie contentfactorylite://bibliothek (Widgets, Kurzbefehle) und Dateien, die man auf das Dock-Symbol zieht
let ready = false;
const waiting = { url: null, files: [] };
const show = () => { if (win) { if (win.isMinimized()) win.restore(); win.show(); win.focus(); } };
const go = (url) => { if (!ready) { waiting.url = url; return; } show(); win.webContents.executeJavaScript(`window.__cfGo?.(${JSON.stringify(String(url).slice(0, 2000))})`).catch(() => {}); };
let addTimer;
const addFiles = () => { clearTimeout(addTimer); addTimer = setTimeout(async () => {
  if (!ready || !waiting.files.length) return;
  const files = waiting.files.splice(0); show();
  const res = await globalThis.__cfAdd(files).catch((e) => [{ error: e.message }]);
  win.webContents.executeJavaScript(`window.__cfAdded?.(${JSON.stringify(res)})`).catch(() => {});
}, 300); };
app.on('open-url', (e, url) => { e.preventDefault(); go(url); });
app.on('open-file', (e, file) => { e.preventDefault(); waiting.files.push(file); addFiles(); });
if (!app.requestSingleInstanceLock()) app.quit();
app.on('second-instance', () => { if (win) { if (win.isMinimized()) win.restore(); win.focus(); } });

async function waitForServer() {
  for (let i = 0; i < 150; i++) {
    try { await fetch(`http://127.0.0.1:${PORT}/api/media`); return; } catch { await new Promise((r) => setTimeout(r, 100)); }
  }
  throw new Error('Backend startet nicht');
}

app.whenReady().then(async () => {
  await import(pathToFileURL(path.join(ROOT, 'server', 'index.js')).href);
  await waitForServer();
  win = new BrowserWindow({
    width: 1440, height: 900, minWidth: 1100, minHeight: 700,
    // Mac: echte Transparenz hinter der App, die Oberfläche legt nur einen Schleier darüber (hell oder dunkel). Windows: gewöhnliches Fenster.
    ...(WIN ? { autoHideMenuBar: true }
      : { titleBarStyle: 'hiddenInset', trafficLightPosition: { x: 18, y: 20 }, vibrancy: 'under-window', visualEffectState: 'active', backgroundColor: '#00000000' }),
    show: false,
    webPreferences: { autoplayPolicy: 'no-user-gesture-required' }, // Sounds sofort abspielen
  });
  win.once('ready-to-show', () => win.show());
  // Beim Schließen erst die letzte Änderung speichern (Autospeichern wartet sonst noch kurz), höchstens 3 s.
  let closing = false;
  win.on('close', async (e) => {
    if (closing) return;
    e.preventDefault();
    closing = true;
    const ask = (js) => Promise.race([win.webContents.executeJavaScript(js), new Promise((r) => setTimeout(r, 3000))]).catch(() => {});
    if (await ask('window.__cfBusy?.()')) {
      const { response } = await dialog.showMessageBox(win, { type: 'question', message: 'Dein Video wird gerade exportiert.', detail: 'Wenn du jetzt beendest, bricht der Export ab.', buttons: ['Weiter exportieren', 'Trotzdem beenden'], defaultId: 0, cancelId: 0 });
      if (response === 0) { closing = false; return; }
    }
    await ask('window.__cfSave?.()');
    win.close();
  });
  win.webContents.setWindowOpenHandler(({ url }) => { shell.openExternal(url); return { action: 'deny' }; });
  win.webContents.once('did-finish-load', () => { win.webContents.setZoomFactor(1); /* wer früher vergrößert hat, bekommt wieder die richtige Größe */ ready = true; if (waiting.url) setTimeout(() => go(waiting.url), 400); addFiles(); });
  win.loadURL(`http://127.0.0.1:${PORT}`);
}).catch((e) => {
  // Ohne diese Meldung bliebe die App unsichtbar im Dock hängen
  const denied = !WIN && ['EPERM', 'EACCES'].includes(e.code);
  dialog.showErrorBox('Content Factory Lite konnte nicht starten', denied
    ? `macOS verweigert den Zugriff auf deinen Arbeitsordner (${e.path ?? ''}). Erlaube ihn unter Systemeinstellungen › Datenschutz & Sicherheit › Dateien und Ordner › Content Factory Lite und starte die App neu.`
    : String(e.message ?? e));
  app.quit();
});

app.on('window-all-closed', () => app.quit());
