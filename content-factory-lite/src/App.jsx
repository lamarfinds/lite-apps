import { listenKeyboard } from './lib/tastatur.js';
import { useEffect, useState } from 'react';
import { useEditor, useUi } from './state/store.js';
import { RESERVED_KEYS, droppedFiles, triggerKey, useLibrary } from './state/library.js';
import { currentTime, pause, seekTime, stepFrames, togglePlay, trimHere } from './lib/player.js';
import { cutBeside } from './state/edit.js';
import { FORMATS, projectDuration } from './remotion/meta.js';
import TopBar, { BottomNav } from './components/TopBar.jsx';
import LeftPanel from './components/LeftPanel.jsx';
import Preview from './components/Preview.jsx';
import Inspector from './components/Inspector.jsx';
import Timeline from './components/Timeline.jsx';
import Ideas from './components/Ideas.jsx';
import Slideshow from './components/Slideshow.jsx';
import { StorageBanner, loadStorage } from './components/Storage.jsx';
import { AskDialog } from './components/AskText.jsx';
import { PausesDialog } from './components/Pauses.jsx';
import { Toast, toast } from './components/ui.jsx';
import Projects from './components/Projects.jsx';
import { ExportCard, ExportViewer } from './components/Exports.jsx';
import { ShortcutsDialog, useShortcutsOpen } from './components/Shortcuts.jsx';
import { Tips } from './components/Tips.jsx';
import { Probe } from './components/Probe.jsx';
import { CropDialog } from './components/CropDialog.jsx';
import Sammlung from './components/Sammlung.jsx';
import Werkzeuge from './components/Werkzeuge.jsx';
import { PhoneDialog } from './components/Handy.jsx';
import { ProfileDialog } from './components/Profile.jsx';
import { RechtDialog } from './components/Recht.jsx';
import Einstellungen from './components/Einstellungen.jsx';
import { UploadDialog, openUpload } from './components/Hochladen.jsx';
import { LibraryDialog } from './components/LibraryPicker.jsx';
import { useIdeaBox } from './components/Ideas.jsx';
import { syncIdeas, useIdeas } from './state/ideas.js';
import { loadProfiles } from './state/profile.js';
import { parseLink, zielOf } from './lib/ziele.js';
import { startNew } from './components/Projects.jsx';
import { isSmall, useHandy } from './state/handy.js';
import { listen } from './state/laden.js';
import { startSwipes } from './lib/wisch.js';
import { listenTicks } from './lib/klang.js';
import LoadBar from './components/LoadBar.jsx';
import { loadProjects, newProject, saveProject, startAutosave } from './state/projects.js';

// Nur echte Textfelder behalten die Tasten. Regler, Schalter und Listen geben sie nach einem Mausklick wieder frei,
// sonst spielt die Leertaste nach jedem Regler nicht mehr ab. Wer per Tab hinspringt, bedient sie weiter mit den Tasten.
const TEXT_FIELD = 'textarea, [contenteditable="true"], input:not([type="range"], [type="checkbox"], [type="color"], [type="radio"], [type="file"])';
let byMouse = false; // wurde zuletzt geklickt (statt mit Tab gewandert)? :focus-visible hilft nicht, das springt beim ersten Tastendruck an
const keepsKeys = (el) => !!el.closest?.(TEXT_FIELD) || (!byMouse && el.matches?.('input, select'));

function useShortcuts() {
  useEffect(() => {
    const onKey = (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 's') { e.preventDefault(); return saveProject(); } // auch beim Tippen
      const el = e.target;
      if (e.key === 'Tab') byMouse = false;
      if (keepsKeys(el)) return;
      if (byMouse && !['Enter', 'Tab', 'Shift', 'Meta', 'Control', 'Alt'].includes(e.key)) el.blur?.(); // kein Rahmen am zuletzt geklickten Knopf
      if (useUi.getState().tab !== 'editor' || document.querySelector('.modal-backdrop')) return; // Ideen und Dialoge: keine Schnitt-Tasten
      const lib = useLibrary.getState();
      const ed = useEditor.getState();

      if (lib.assigning) {
        e.preventDefault();
        if (e.key === 'Escape') return useLibrary.setState({ assigning: null });
        if (e.key === 'Backspace') return lib.assignKey(lib.assigning, null);
        if (!RESERVED_KEYS.has(e.key) && !e.metaKey && !e.ctrlKey) lib.assignKey(lib.assigning, e.key.toLowerCase());
        return;
      }

      const mod = e.metaKey || e.ctrlKey;
      if (mod && e.key.toLowerCase() === 'z') { e.preventDefault(); return e.shiftKey ? ed.redo() : ed.undo(); }
      if (mod) {
        const k = e.key.toLowerCase();
        if (k === 'c') { if (ed.copy()) e.preventDefault(); return; }
        if (e.code === 'KeyV') { if (ed.canPaste()) { e.preventDefault(); e.altKey ? ed.pasteLook() : ed.paste(currentTime()); } return; } // code: ⌥V schreibt sonst √
        if (k === 'x') { if (ed.copy()) { e.preventDefault(); ed.deleteClips(); } return; }
        if (k === 'd') { e.preventDefault(); return ed.duplicate(); }
        if (k === 'a') { e.preventDefault(); return ed.selectMany(ed.project.clips.map((c) => c.id)); }
        return;
      }
      if (e.shiftKey && e.key.toLowerCase() === 'z') return document.querySelector('[data-fit]')?.click();

      switch (e.key) {
        case '?': if (document.fullscreenElement) document.exitFullscreen(); return useShortcutsOpen.setState({ open: true });
        case ' ': e.preventDefault(); return togglePlay();
        case 's': case 'S': return ed.split(currentTime());
        case 'Backspace': case 'Delete': return ed.selectedId && ed.deleteClips();
        case 'ArrowLeft': e.preventDefault(); return stepFrames(e.shiftKey ? -ed.project.fps : -1);
        case 'ArrowRight': e.preventDefault(); return stepFrames(e.shiftKey ? ed.project.fps : 1);
        case 'ArrowUp': e.preventDefault(); return seekTime(cutBeside(ed.project, currentTime(), -1));
        case 'ArrowDown': e.preventDefault(); return seekTime(cutBeside(ed.project, currentTime(), 1));
        case 'Home': return seekTime(0);
        case 'End': return seekTime(projectDuration(ed.project));
        case '+': case '=': return ed.setPps(ed.pps * 1.25);
        case '-': return ed.setPps(ed.pps / 1.25);
        case 'Escape': return ed.select(null);
        case 'q': case 'Q': return trimHere('left');
        case 'w': case 'W': return trimHere('right');
        case 'f': case 'F': return document.querySelector('[data-fullscreen]')?.click();
      }
      if (e.repeat || e.altKey) return;
      if (triggerKey(e.key.toLowerCase())) e.preventDefault();
    };
    const onPointer = () => { byMouse = true; };
    window.addEventListener('keydown', onKey);
    window.addEventListener('pointerdown', onPointer, true);
    return () => { window.removeEventListener('keydown', onKey); window.removeEventListener('pointerdown', onPointer, true); };
  }, []);
}

// Links von Widgets, Kurzbefehlen und der Startseite: contentfactory://bibliothek, contentfactory://idee?text=…
export function goTo(link) {
  const l = parseLink(link);
  if (!l) return false;
  if (l.what === 'idee') {
    useUi.setState({ tab: 'ideas' });
    if (!l.args.text) useIdeaBox.setState({ quick: true });
    else { const s = useIdeas.getState(), wo = (l.args.projekt ?? '').trim().slice(0, 40), i = s.addIdea(l.args.text.slice(0, 500), { ...(wo && { projectId: s.addProject(wo) }), hook: (l.args.hook ?? '').slice(0, 300), notes: (l.args.notiz ?? '').slice(0, 2000) }); if (i) toast('Idee gemerkt'); }
  } else if (l.what === 'neu') startNew({ title: l.args.titel?.slice(0, 60) });
  else if (l.what === 'album') useUi.setState({ tab: 'library', stock: { bereich: (l.args.name ?? '').slice(0, 40) } });
  else if (zielOf(l.what)) { zielOf(l.what).go(); }
  else return false;
  return true;
}

// Dateien aus dem Finder überall ins Fenster ziehen. Ohne das öffnet Electron die Datei anstelle der App.
function useFileDrop() {
  const [over, setOver] = useState(false);
  useEffect(() => {
    let depth = 0;
    const isFiles = (e) => e.dataTransfer?.types.includes('Files');
    const enter = (e) => { if (isFiles(e)) { depth++; setOver(true); } };
    const leave = (e) => { if (isFiles(e) && --depth <= 0) { depth = 0; setOver(false); } };
    const overFn = (e) => { if (isFiles(e)) { e.preventDefault(); e.dataTransfer.dropEffect = 'copy'; } };
    const drop = async (e) => {
      if (!isFiles(e)) return;
      depth = 0; setOver(false);
      if (e.defaultPrevented) return; // Sticker-, Sound- oder Zeitleisten-Feld hat die Dateien schon genommen
      e.preventDefault();
      if (useUi.getState().tab === 'library') return openUpload((await droppedFiles(e.dataTransfer)).flatMap(([, files]) => files), useUi.getState().stock?.bereich ?? '');
      const lib = useLibrary.getState();
      let media = [];
      for (const [folder, files] of await droppedFiles(e.dataTransfer)) {
        const rest = files.filter((f) => !/\.(mp3|wav|m4a|aac|ogg|flac|ttf|otf|woff2?)$/i.test(f.name));
        await lib.importDropped(files.filter((f) => !rest.includes(f)), folder);
        media = media.concat(rest);
      }
      if (!media.length) return;
      try { if (useUi.getState().tab === 'projects') await newProject(); } catch (err) { return toast(err.message); } // auf die Projekte-Seite gezogen: neues Video damit
      useUi.setState({ tab: 'editor', leftTab: 'media' });
      lib.importToVideo(media);
    };
    const all = [['dragenter', enter], ['dragleave', leave], ['dragover', overFn], ['drop', drop]];
    for (const [n, f] of all) window.addEventListener(n, f);
    return () => { for (const [n, f] of all) window.removeEventListener(n, f); };
  }, []);
  return over;
}

export default function App() {
  const tab = useUi((s) => s.tab);
  // Hochformat: das Bild bekommt rechts die ganze Höhe (Umschalter in der Vorschau). Wert = Breite durch Höhe
  const layout = useUi((s) => s.layout);
  const tall = useEditor((s) => { const f = FORMATS[s.project.format] ?? FORMATS['9:16']; return layout !== 'wide' && f.height > f.width ? f.width / f.height : null; });
  const dropping = useFileDrop();
  const theme = useUi((s) => s.theme ?? 'auto');
  useShortcuts();
  useEffect(() => { document.documentElement.dataset.theme = theme; }, [theme]);
  useEffect(() => { if (tab !== 'editor') { pause(); if (document.fullscreenElement) document.exitFullscreen(); } useHandy.setState({ sheet: null }); }, [tab]);
  const { small, sheet, upright } = useHandy();
  const [been, setBeen] = useState(tab === 'editor'); // Editor erst aufbauen, wenn man ihn öffnet: das Handy lädt sonst schon beim Start alle Videos
  useEffect(() => { if (tab === 'editor') setBeen(true); }, [tab]);

  useEffect(() => {
    const lib = useLibrary.getState();
    lib.loadMedia(); lib.loadLibrary(); lib.loadBoard();
    loadStorage(); loadProfiles(); syncIdeas();
    startAutosave();
    if (isSmall() && !useEditor.getState().project.clips.length) useUi.setState({ tab: 'projects' }); // Handy: mit der Übersicht anfangen, nicht mit einem leeren Video
    startSwipes(); listenTicks(); listenKeyboard();
    window.__cfGo = goTo;
    window.__cfAdded = (res) => { const bad = res.filter((r) => r.error); useUi.setState({ tab: 'library', stock: {} }); toast(bad.length ? bad.map((b) => b.error).join(' · ') : res.length === 1 ? `Liegt jetzt in „${res[0].bereich}“` : `${res.length} Dateien liegen jetzt in der Library`); };
    if (location.search.includes('ziel=')) { const link = location.search; history.replaceState(null, '', '/'); goTo(link); }
    return listen((news) => {
      const l = useLibrary.getState();
      if (news === 'media') l.loadMedia();
      else if (news === 'library') l.loadLibrary().then(l.loadBoard);
      else if (news === 'projects') loadProjects();
      else if (news === 'ideen') return syncIdeas();
      else if (news === 'profile') return loadProfiles();
      else if (news === 'sicherung') return window.dispatchEvent(new Event('cf-sicherung'));
      window.dispatchEvent(new Event('cf-neu')); // Library
    });
  }, []);

  return (
    <div className="app">
      <TopBar />
      <StorageBanner />
      {/* Der Editor bleibt beim Reiterwechsel stehen: Zeitzeiger, Scrollstand und Auswahl gehen nicht verloren */}
      {(been || tab === 'editor') && <main className={`editor ${tall && !small && !upright ? 'tall' : ''} ${sheet ? `sheet-${sheet}` : ''}`} style={tall ? { '--ratio': tall } : undefined} hidden={tab !== 'editor'}>
        <LeftPanel />
        <Preview />
        <Inspector />
        <Timeline />
      </main>}
      {tab === 'projects' && <Projects />}
      {tab === 'library' && <Sammlung />}
      {tab === 'tools' && <Werkzeuge />}
      {tab === 'ideas' && <Ideas />}
      {tab === 'settings' && <Einstellungen />}
      <Slideshow visible={tab === 'slides'} />
      <BottomNav />
      <PhoneDialog />
      <ProfileDialog />
      <RechtDialog />
      <UploadDialog />
      <LibraryDialog />
      <AskDialog />
      <PausesDialog />
      <ShortcutsDialog />
      <ExportCard />
      <ExportViewer />
      <Toast />
      <LoadBar />
      <CropDialog />
      <Probe />
      <Tips />
      {dropping && <div className="drop-hint"><span>Loslassen zum Importieren</span></div>}
    </div>
  );
}
