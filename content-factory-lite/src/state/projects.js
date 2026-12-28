// Projekte als Dateien im Arbeitsordner (projects/): automatisch speichern, wechseln, neu anlegen, löschen.
// Das aktuelle Projekt liegt zusätzlich im Browser-Speicher, damit die App sofort damit startet.
import { create } from 'zustand';
import { api } from '../lib/api.js';
import { seekTime } from '../lib/player.js';
import { emptyProject, uid, useEditor, useUi, withLayers } from './store.js';
import { lookOf, ownStyleProps } from '../remotion/captionStyles.js';
import { toast } from '../components/ui.jsx';

// saveState: saved | pending (Änderung wartet) | saving | error
export const useProjects = create(() => ({ list: [], error: null, saveState: 'saved', savedAt: null, templates: [] }));

const saved = new Set(); // Projekte, die schon eine Datei haben
let timer = null;
let lastSaved = null;
let chain = Promise.resolve(true); // Speichern nacheinander: nie überschreibt ein älterer Stand einen neueren

// Mac und Handy: auf welchem Stand der Datei beruht das offene Projekt? sauber = hier nichts daran geändert
const BASE = 'cf-stand';
let base = (() => { try { return JSON.parse(localStorage.getItem(BASE)) ?? {}; } catch { return {}; } })();
const setBase = (b) => { base = b; try { localStorage.setItem(BASE, JSON.stringify(b)); } catch { /* voll: dann ohne Merker */ } };
const resting = () => !timer && base.sauber && ['saved'].includes(useProjects.getState().saveState);

// Auf dem anderen Gerät weitergearbeitet: den neuen Stand zeigen, solange hier nichts Ungespeichertes liegt
async function followFile(list) {
  const p = useEditor.getState().project, item = list.find((x) => x.id === p.id);
  if (!item || base.id !== p.id || !base.at || item.updatedAt === base.at || !resting()) return;
  const fresh = await api.get(`/api/projects/${p.id}`).catch(() => null);
  if (fresh && useEditor.getState().project === p && resting()) show(fresh, true);
}

export async function loadProjects() {
  try {
    const list = await api.get('/api/projects');
    list.forEach((p) => saved.add(p.id));
    useProjects.setState({ list });
    await followFile(list);
  } catch { /* Backend noch nicht bereit: beim nächsten Speichern erneut */ }
}

const save = () => (chain = chain.then(saveNow));
export const saveProject = save;
export const keepProject = () => { saved.add(useEditor.getState().project.id); lastSaved = null; return save(); }; // auch leer behalten, z. B. aus einer Idee
window.__cfSave = save; // Mac-App: vor dem Schließen noch speichern

async function saveNow() {
  clearTimeout(timer);
  timer = null;
  const p = useEditor.getState().project;
  if (!p.id || p === lastSaved || (!p.clips.length && !saved.has(p.id))) { // leere neue Projekte nicht als Datei anlegen
    if (useProjects.getState().saveState === 'pending') useProjects.setState({ saveState: 'saved' });
    return true;
  }
  useProjects.setState({ saveState: 'saving' });
  try {
    const { updatedAt } = await api.put(`/api/projects/${p.id}${base.id === p.id && base.at ? `?basis=${encodeURIComponent(base.at)}` : ''}`, p);
    saved.add(p.id);
    lastSaved = p;
    const newer = useEditor.getState().project !== p; // während des Speicherns weiter bearbeitet
    setBase({ id: p.id, at: updatedAt, sauber: !newer });
    useProjects.setState({ error: null, saveState: newer ? 'pending' : 'saved', savedAt: Date.now() });
    loadProjects();
    return true;
  } catch (e) {
    if (e.status === 409) { // beide haben geändert: nichts verlieren, diese Fassung wird eine Kopie
      const now = useEditor.getState().project;
      setBase({});
      useEditor.setState({ project: { ...now, id: uid(), title: freeTitle(`${now.title || 'Ohne Titel'} Kopie`, useProjects.getState().list.map((x) => x.title)) } });
      toast('Das Projekt wurde auch auf einem anderen Gerät geändert. Deine Fassung hier ist jetzt eine eigene Kopie.');
      return saveNow();
    }
    useProjects.setState({ error: e.message, saveState: 'error' });
    timer = setTimeout(save, 3000); // z. B. während des Umzugs: später nochmal
    return false;
  }
}

// Vor dem Wechsel muss das aktuelle Projekt gespeichert sein, sonst gingen die letzten Änderungen verloren.
async function leaveCurrent() {
  if (!(await save())) throw new Error('Das aktuelle Projekt konnte gerade nicht gespeichert werden. Bitte gleich nochmal versuchen.');
}

export function startAutosave() {
  // Projekt aus der Zeit vor den Projektdateien: Kennung nachtragen (kein Undo-Schritt)
  if (!useEditor.getState().project.id) useEditor.setState((s) => ({ project: { ...s.project, id: uid() } }));
  useEditor.setState((s) => ({ project: withLayers({ ...emptyProject(s.project.format), ...s.project }) })); // ältere Projekte: Ebenen und fehlende Angaben
  useEditor.subscribe((s, prev) => {
    if (s.project === prev.project) return;
    if (s.project === lastSaved) return; // gerade erst geladen
    if (useProjects.getState().saveState !== 'error') useProjects.setState({ saveState: 'pending' });
    if (base.sauber) setBase({ ...base, sauber: false });
    clearTimeout(timer);
    timer = setTimeout(save, 800);
  });
  loadProjects().then(() => (useEditor.getState().project === lastSaved ? true : save()));
  document.addEventListener('visibilitychange', () => { if (!document.hidden) loadProjects(); }); // Handy war gesperrt: sofort nachsehen
}

function show(project, stay = false) {
  // Projekte älterer Versionen: fehlende Angaben (Foto-Dauer, fps …) ergänzen, sonst stürzt die Oberfläche ab
  project = withLayers({ ...emptyProject(project.format), ...project, clips: project.clips ?? [] });
  lastSaved = project;
  setBase({ id: project.id, at: project.updatedAt, sauber: true });
  const { selectedId } = useEditor.getState(), keep = stay && project.clips.some((c) => c.id === selectedId) ? selectedId : null;
  useEditor.setState({ project, past: [], future: [], selectedId: keep, selection: keep ? [keep] : [] });
  if (!stay) seekTime(0);
}

export async function openProject(id) {
  if (id === useEditor.getState().project.id) return;
  await leaveCurrent();
  show(await api.get(`/api/projects/${id}`));
}

// „Video 24.12.“ gibt es schon? Dann „Video 24.12. (2)“, sonst heißen alle gleich.
export function freeTitle(title, taken) {
  let t = title;
  for (let i = 2; taken.includes(t); i++) t = `${title} (${i})`;
  return t;
}
export async function newProject({ format = useEditor.getState().project.format, title, profil = useUi.getState().profil } = {}) {
  await leaveCurrent();
  const p = emptyProject(format);
  show({ ...p, ...(profil && { profil }), title: freeTitle(title || p.title, useProjects.getState().list.map((x) => x.title)) });
}

// Kopie mit neuer Kennung, z. B. für eine zweite Fassung. Das Original bleibt, wie es ist.
export async function duplicateProject(id) {
  if (id === useEditor.getState().project.id) await leaveCurrent(); // sonst fehlen die letzten Änderungen
  const p = await api.get(`/api/projects/${id}`), copy = uid();
  await api.put(`/api/projects/${copy}`, { ...p, id: copy, title: freeTitle(`${p.title || 'Ohne Titel'} Kopie`, useProjects.getState().list.map((x) => x.title)) });
  await loadProjects();
  return copy;
}
export async function renameProject(id, title) {
  if (id === useEditor.getState().project.id) { useEditor.setState((s) => ({ project: { ...s.project, title } })); return void await save(); }
  await api.put(`/api/projects/${id}`, { ...(await api.get(`/api/projects/${id}`)), title });
  await loadProjects();
}

export async function setProjectProfile(id, profil) {
  const next = profil || undefined;
  if (id === useEditor.getState().project.id) { useEditor.setState((s) => ({ project: { ...s.project, profil: next } })); return void await save(); }
  await api.put(`/api/projects/${id}`, { ...(await api.get(`/api/projects/${id}`)), profil: next });
  await loadProjects();
}

// Gibt die Funktion zurück, die das Löschen rückgängig macht.
export async function deleteProject(id) {
  const current = useEditor.getState().project.id === id;
  const copy = current ? useEditor.getState().project : await api.get(`/api/projects/${id}`);
  if (current) {
    clearTimeout(timer);
    lastSaved = useEditor.getState().project; // das gelöschte nicht wieder speichern
    await chain; // laufendes Speichern abwarten, sonst legt es die Datei nach dem Löschen neu an
  }
  await api.del(`/api/projects/${id}`);
  saved.delete(id);
  if (current) {
    const next = useProjects.getState().list.find((p) => p.id !== id);
    show(next ? await api.get(`/api/projects/${next.id}`) : emptyProject(useEditor.getState().project.format));
  }
  await loadProjects();
  return async () => { await api.put(`/api/projects/${id}`, copy); await loadProjects(); if (current) await openProject(id); };
}

// ---------- Vorlagen ----------
// Eine Vorlage ist alles außer dem Video selbst: Untertitel-Look, Texte, Effekte, Sticker, Sounds, Musik (mit ihren Zeiten).
const TEMPLATE_TRACKS = ['overlay', 'sfx', 'music'];
const clean = (o) => Object.fromEntries(Object.entries(o).filter(([, v]) => v != null));

export async function loadTemplates() {
  try { useProjects.setState({ templates: await api.get('/api/templates') }); } catch { /* Backend noch nicht bereit */ }
}
async function putTemplates(templates) {
  useProjects.setState({ templates });
  await api.put('/api/templates', templates);
}

export function templateOf(project, name) {
  const caption = project.clips.find((c) => c.kind === 'caption');
  return {
    id: uid(), name, createdAt: new Date().toISOString(), format: project.format,
    caption: caption ? lookOf(caption) : null,
    clips: project.clips.filter((c) => TEMPLATE_TRACKS.includes(c.track)),
  };
}

export async function saveTemplate(name) {
  const t = templateOf(useEditor.getState().project, name);
  if (!t.clips.length && !t.caption) throw new Error('Im Video ist noch nichts, was in eine Vorlage passt (Untertitel, Texte, Effekte, Sticker, Sounds).');
  const others = useProjects.getState().templates.filter((x) => x.name !== name); // gleicher Name = ersetzen
  await putTemplates([t, ...others]);
}

export const restoreTemplate = (t) => putTemplates([t, ...useProjects.getState().templates]);
export async function deleteTemplate(id) {
  await putTemplates(useProjects.getState().templates.filter((t) => t.id !== id));
}

// Auf das offene Video anwenden: Clips kommen dazu (neue Kennungen), Untertitel bekommen den Look, auch künftige.
export function applyTemplate(t) {
  const ed = useEditor.getState();
  const added = t.clips.map((c) => ({ ...c, id: uid(), layer: undefined })); // freie Ebenen suchen, nichts überdecken
  let clips = [...ed.project.clips, ...added];
  if (t.caption) {
    const { style, ...custom } = ownStyleProps(t.caption);
    useUi.setState({ captionStyle: style, captionCustom: clean(custom), captionOwn: null });
    clips = clips.map((c) => (c.kind === 'caption' ? { ...c, style, ...custom } : c));
  }
  ed.setProject({ clips });
}
