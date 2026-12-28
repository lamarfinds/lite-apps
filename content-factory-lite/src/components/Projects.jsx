// Projekte-Seite: alle Videos, an denen man arbeitet, dazu die fertigen Exporte und die Vorlagen.
import { openLeft } from '../state/handy.js';
import { useEffect, useRef, useState } from 'react';
import { useIdeas } from '../state/ideas.js';
import { inProfile, useProfiles } from '../state/profile.js';
import { Bookmark, Clapperboard, Copy, Download, Film, FolderOpen, MoreHorizontal, Pencil, Play, Plus, Share, Trash2, UserRound } from 'lucide-react';
import { useEditor, useUi } from '../state/store.js';
import { applyTemplate, deleteProject, deleteTemplate, duplicateProject, keepProject, loadProjects, loadTemplates, newProject, openProject, renameProject, restoreTemplate, setProjectProfile, useProjects } from '../state/projects.js';
import { useExport } from '../state/exports.js';
import { api, fmtTime } from '../lib/api.js';
import { askText } from './AskText.jsx';
import { chooseProfile } from './Profile.jsx';
import { exportUrl } from './Exports.jsx';
import { SearchField } from './LibraryBits.jsx';
import { probeOn, wholeProject } from './Probe.jsx';
import { useStorage } from './Storage.jsx';
import { ContextMenu, Seg, toast } from './ui.jsx';
import { download } from '../lib/sammlung.js';

export const when = (iso) => {
  if (!iso) return '';
  const d = new Date(iso), day = (n) => new Date(Date.now() - n * 864e5).toDateString();
  const time = d.toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' });
  return d.toDateString() === day(0) ? `heute ${time}` : d.toDateString() === day(1) ? `gestern ${time}` : d.toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit', year: '2-digit' });
};
// Fehler als Meldung zeigen, nie als Dialog des Systems
export const guarded = (fn) => async (...a) => { try { return await fn(...a); } catch (e) { toast(e.message); } };
const edit = () => useUi.setState({ tab: 'editor' });
export const startNew = guarded(async (opts) => {
  await newProject(opts); openLeft({ leftTab: 'media' });
  if (opts?.idee) await keepProject();
  if (opts?.idee) useIdeas.getState().updateIdea(opts.idee, { video: useEditor.getState().project.id, status: 'arbeit' }); // die Idee kennt ihr Video
});
export const openAndEdit = guarded(async (id) => { await openProject(id); edit(); });
export const copyAndEdit = guarded(async (id) => { await openProject(await duplicateProject(id)); edit(); toast('Du arbeitest jetzt in der Kopie. Das Original bleibt, wie es ist.'); });
// Löschen ohne Nachfrage, dafür mit Rückgängig
export const removeProject = guarded(async (p) => {
  const undo = await deleteProject(p.id);
  toast(`„${p.title || 'Ohne Titel'}“ gelöscht`, false, ['Rückgängig', guarded(undo)]);
});
export const templateProbe = (t) => probeOn(() => {
  const p = useEditor.getState().project;
  return t.clips.length ? wholeProject({ ...p, clips: [...p.clips, ...t.clips.map((c, i) => ({ ...c, id: `t${i}` }))] }, Math.min(...t.clips.map((c) => c.start))) : null;
});

const stop = (fn) => (e) => { e.stopPropagation(); fn(e); };
// Maus: Knöpfe beim Drüberfahren, Rechtsklick öffnet dasselbe als Menü. Finger: ein Knopf mit drei Punkten, das Bild bleibt frei.
function Acts({ list }) {
  const [menu, setMenu] = useState(null), box = useRef();
  useEffect(() => { const card = box.current.closest('.project-card'), open = (e) => { e.preventDefault(); setMenu({ x: e.clientX, y: e.clientY }); }; card.addEventListener('contextmenu', open); return () => card.removeEventListener('contextmenu', open); }, []);
  return (
    <div className="card-acts" ref={box}>
      {list.map((a) => <Act key={a.label} icon={a.Icon} title={a.title ?? a.label} danger={a.danger} onClick={a.run} />)}
      <button className="icon-btn more" title="Mehr" onClick={stop((e) => { const r = e.currentTarget.getBoundingClientRect(); setMenu({ x: r.right - 220, y: r.bottom + 6 }); })}><MoreHorizontal size={18} /></button>
      {menu && <ContextMenu {...menu} items={list} onClose={() => setMenu(null)} />}
    </div>
  );
}
const Act = ({ icon: Icon, title, onClick, danger }) => <button className={`icon-btn ${danger ? 'danger' : ''}`} title={title} onClick={stop(onClick)}><Icon size={14} /></button>;

function ProjectCard({ p, current }) {
  const rename = async () => { const title = await askText('Projekt umbenennen', p.title); if (title) guarded(renameProject)(p.id, title); };
  const profile = useProfiles((s) => s.list.find((x) => x.id === p.profil));
  const assign = async () => { const id = await chooseProfile(p.profil); if (id != null) guarded(setProjectProfile)(p.id, id); };
  return (
    <article className={`project-card ${current ? 'active' : ''}`}>
      <button className="project-face" onClick={() => openAndEdit(p.id)} title="Klick öffnet dieses Projekt" style={{ backgroundImage: p.thumb ? `url("${p.thumb}")` : undefined }}
        {...probeOn(async () => { const x = await api.get(`/api/projects/${p.id}`); return x.clips?.length ? wholeProject(x) : { note: 'Hier ist noch nichts drin.' }; })}>
        {!p.thumb && <Clapperboard size={26} />}
        <span className="badge">{fmtTime(p.duration)}</span>{current && <span className="badge now">Offen</span>}
      </button>
      <strong className="ellipsis" title={`${p.title}\nDoppelklick: umbenennen`} onDoubleClick={rename}>{p.title || 'Ohne Titel'}</strong>
      <span className="muted small">{when(p.updatedAt)} · {p.format}{profile && <i className="dot" style={{ background: profile.color }} title={profile.name} />}</span>
      <Acts list={[{ Icon: UserRound, label: 'Profil zuordnen', run: assign }, { Icon: Pencil, label: 'Umbenennen', run: rename }, { Icon: Copy, label: 'Kopie bearbeiten', title: 'Kopie anlegen und darin weiterarbeiten', run: () => copyAndEdit(p.id) },
        { Icon: Trash2, label: 'Löschen', title: 'Löschen (kommt in den Papierkorb, deine Aufnahmen bleiben in der Library)', danger: true, run: () => removeProject(p) }]} />
    </article>
  );
}

function ExportItem({ file }) {
  const canShare = useStorage((s) => s.info?.share), fern = useStorage((s) => s.info?.fern);
  const send = (route) => guarded(() => api.post(`/api/${route}`, { file: file.name }));
  return (
    <article className="project-card">
      <button className="project-face" onClick={() => useExport.setState({ watch: file.name })} title="Ansehen">
        <video src={`${exportUrl(file.name)}#t=0.5`} muted preload="metadata" /><Play className="face-play" size={24} fill="currentColor" />
      </button>
      <strong className="ellipsis" title={file.name}>{file.name.replace(/^\d{4}-\d\d-\d\d_|\.mp4$/g, '')}</strong>
      <span className="muted small">{when(file.date)} · {Math.max(1, Math.round(file.size / 1e6))} MB</span>
      <Acts list={fern ? [{ Icon: Download, label: 'Aufs Handy laden', run: () => download(exportUrl(file.name), file.name) }] : [{ Icon: FolderOpen, label: 'Im Finder zeigen', run: send('reveal') }, ...(canShare ? [{ Icon: Share, label: 'Teilen', title: 'Teilen, z. B. mit AirDrop ans Handy', run: send('share') }] : [])]} />
    </article>
  );
}

function TemplateCard({ t }) {
  const title = useEditor((s) => s.project.title);
  const fresh = guarded(async () => { await newProject({ format: t.format }); applyTemplate(t); openLeft({ leftTab: 'media' }); toast('Zieh jetzt deine Aufnahme hinein'); });
  return (
    <article className="template-card" {...templateProbe(t)}>
      <Bookmark size={16} />
      <div className="grow"><strong className="ellipsis">{t.name}</strong><span className="muted small">{t.caption ? 'Untertitel-Look · ' : ''}{t.clips.length} Einblendungen und Sounds</span></div>
      <button className="btn small primary" onClick={fresh} title="Neues Projekt mit diesen Texten, Stickern und Sounds. Dein Video ziehst du danach hinein.">Neues Video damit</button>
      <button className="btn small" onClick={() => { applyTemplate(t); edit(); }} title={`Kommt in „${title}“ dazu`}>Ins offene Video</button>
      <Act icon={Trash2} danger title="Vorlage löschen" onClick={guarded(async () => { await deleteTemplate(t.id); toast(`Vorlage „${t.name}“ gelöscht`, false, ['Rückgängig', guarded(() => restoreTemplate(t))]); })} />
    </article>
  );
}

export default function Projects() {
  const { list: every, templates, error } = useProjects(), profil = useUi((s) => s.profil), list = every.filter((p) => inProfile(p, profil));
  const currentId = useEditor((s) => s.project.id);
  const view = useUi((s) => s.projectsView ?? 'projects');
  const [files, setFiles] = useState(null);
  const [ready, setReady] = useState(false);
  const [query, setQuery] = useState('');
  const job = useExport((s) => s.job);
  useEffect(() => { Promise.all([loadProjects(), loadTemplates()]).then(() => setReady(true)); }, []);
  useEffect(() => { api.get('/api/exports').then(setFiles).catch(() => {}); }, [job?.status]);
  const q = query.trim().toLowerCase(), has = (s) => (s ?? '').toLowerCase().includes(q);
  const shown = { projects: list.filter((p) => has(p.title)), exports: (files ?? []).filter((f) => has(f.name)), templates: templates.filter((t) => has(t.name)) }[view];
  return (
    <main className="projects-page">
      <div className="projects-head">
        <Seg label="Ansicht" value={view} onChange={(projectsView) => useUi.setState({ projectsView })}
          options={[['projects', `Projekte ${list.length || ''}`, Clapperboard, 'Alle Videos, an denen du arbeitest'], ['exports', `Fertige Videos ${files?.length || ''}`, Film, 'Alles, was du exportiert hast'], ['templates', `Vorlagen ${templates.length || ''}`, Bookmark, 'Gespeicherte Looks mit Texten, Stickern und Sounds']]} />
        <SearchField value={query} onChange={setQuery} placeholder="Suchen" />
        <button className="btn primary" onClick={() => startNew()}><Plus size={16} /> Neues Video</button>
      </div>
      {error && <p className="error-text small">Speichern fehlgeschlagen: {error}</p>}
      <div className={view === 'templates' ? 'template-list' : 'project-grid'} key={view}>
        {view === 'projects' && !q && <button className="project-card new" onClick={() => startNew()} title="Leeres Projekt anfangen"><span className="project-face"><Plus size={26} /></span><strong>Neues Video</strong><span className="muted small">oder Aufnahmen hierher ziehen</span></button>}
        {view === 'projects' && shown.map((p) => <ProjectCard key={p.id} p={p} current={p.id === currentId} />)}
        {view === 'exports' && shown.map((f) => <ExportItem key={f.name} file={f} />)}
        {view === 'templates' && shown.map((t) => <TemplateCard key={t.id} t={t} />)}
      </div>
      {!shown.length && (!ready || !files ? <p className="empty muted">Lädt …</p> : q ? <p className="empty muted">Nichts zu „{query}“ gefunden.</p>
        : view === 'exports' ? <p className="empty muted">Noch nichts exportiert. Im Editor oben rechts auf „Exportieren“.</p>
          : view === 'templates' && <p className="empty muted">Noch keine Vorlagen. Bau einmal den Look eines Videos und wähl neben dem Titel „Als Vorlage speichern“.</p>)}
    </main>
  );
}
