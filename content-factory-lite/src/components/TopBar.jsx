import { useState } from 'react';
import { Bookmark, BookmarkPlus, Check, ChevronDown, Clapperboard, Copy, Download, ChevronLeft, Ellipsis, Loader2, Plus, Save, Settings, SlidersHorizontal, TriangleAlert, X } from 'lucide-react';
import { useEditor, useUi } from '../state/store.js';
import { applyTemplate, loadProjects, loadTemplates, saveProject, saveTemplate, useProjects } from '../state/projects.js';
import { cancelExport, running, startExport, useExport } from '../state/exports.js';
import { api, fmtTime } from '../lib/api.js';
import { FORMATS } from '../remotion/meta.js';
import { askConfirm, askText } from './AskText.jsx';
import { copyAndEdit, guarded, openAndEdit, startNew, templateProbe, when } from './Projects.jsx';
import { Seg, toast } from './ui.jsx';
import { probeOn, wholeProject } from './Probe.jsx';
import { PhoneButton } from './Handy.jsx';
import { ProfileMenu } from './Profile.jsx';
import { RechtButton, warnOnExport } from './Recht.jsx';
import { START_BAR, START_TOP, ZIELE, barOf, isAt, zielOf } from '../lib/ziele.js';

// Export-Qualität (Bitraten im Server, QUALITY): Faktor auf die Maße des Formats
const QUALITIES = [
  ['draft', 'Schnell · 720p', 2 / 3, 'Zum Anschauen und Verschicken, rendert am schnellsten'],
  ['standard', 'Standard · 1080p', 1, 'Für TikTok, Reels, Shorts'],
  ['high', 'Hoch · 1080p HQ', 1, 'Höhere Bitrate, schärfere Schrift und Kanten, größere Datei'],
  ['max', 'Maximal · 4K', 2, '4K: nur aus 4K-Material wirklich schärfer, dauert etwa dreimal so lange'],
];

// Neben dem Titel: schneller Wechsel, Kopie und Vorlagen. Alles andere steht auf der Projekte-Seite.
function ProjectMenu() {
  const [open, setOpen] = useState(false);
  const list = useProjects((s) => s.list);
  const templates = useProjects((s) => s.templates);
  const current = useEditor((s) => s.project.id);
  const empty = useEditor((s) => !s.project.clips.length);
  const run = (fn) => () => { setOpen(false); guarded(fn)(); };
  const others = list.filter((p) => p.id !== current).slice(0, 5);
  const asTemplate = async () => {
    const name = await askText('Name der Vorlage', useEditor.getState().project.title || 'Meine Vorlage');
    if (!name) return;
    if (templates.some((t) => t.name === name) && !(await askConfirm('Vorlage ersetzen?', `„${name}“ gibt es schon.`, 'Ersetzen'))) return;
    await saveTemplate(name);
    toast(`Vorlage „${name}“ gespeichert`);
  };
  const apply = (t) => { applyTemplate(t); toast(`Vorlage „${t.name}“ eingesetzt`, false, ['Rückgängig', () => useEditor.getState().undo()]); };
  return (
    <div className="project-menu">
      <button className={`icon-btn ${open ? 'on' : ''}`} aria-expanded={open} onClick={() => { if (!open) { loadProjects(); loadTemplates(); } setOpen(!open); }} title="Neues Video, Kopie, Vorlagen, anderes Projekt"><ChevronDown size={16} /></button>
      {open && (
        <>
          <div className="menu-backdrop" onClick={() => setOpen(false)} />
          <div className="menu-pop">
            <button className="menu-row" onClick={run(startNew)}><Plus size={15} /> Neues Video</button>
            <button className="menu-row" disabled={empty} onClick={run(() => copyAndEdit(current))} title="Zweite Fassung anlegen und darin weiterarbeiten"><Copy size={15} /> Kopie von diesem Video</button>
            <button className="menu-row" disabled={empty} onClick={run(asTemplate)} title="Untertitel-Look, Texte, Effekte, Sticker und Sounds dieses Videos als Vorlage merken"><BookmarkPlus size={15} /> Als Vorlage speichern</button>
            {templates.length > 0 && <h4 className="section-title">Vorlage einsetzen</h4>}
            <div className="menu-list templates">
              {templates.map((t) => <button key={t.id} className="menu-row" title="Untertitel-Look und alle Einblendungen kommen in dieses Video dazu" onClick={run(() => apply(t))} {...templateProbe(t)}><Bookmark size={15} /><span className="grow ellipsis">{t.name}</span></button>)}
            </div>
            {others.length > 0 && <h4 className="section-title">Zuletzt bearbeitet</h4>}
            {others.map((p) => (
              <button key={p.id} className="menu-item" onClick={run(() => openAndEdit(p.id))} title="Klick öffnet dieses Projekt"
                {...probeOn(async () => { const x = await api.get(`/api/projects/${p.id}`); return x.clips?.length ? wholeProject(x) : { note: 'Hier ist noch nichts drin.' }; })}>
                <span className={`menu-thumb ${p.format === '16:9' ? 'wide' : ''}`} style={{ backgroundImage: p.thumb ? `url("${p.thumb}")` : 'none' }} />
                <span className="grow"><strong className="ellipsis">{p.title || 'Ohne Titel'}</strong><span className="muted small">{when(p.updatedAt)} · {fmtTime(p.duration)}</span></span>
              </button>
            ))}
            <button className="menu-row" onClick={run(() => useUi.setState({ tab: 'projects', projectsView: 'projects' }))}><Clapperboard size={15} /> Alle Projekte ansehen</button>
          </div>
        </>
      )}
    </div>
  );
}

// Der Export läuft im Hintergrund weiter: Der Knopf zeigt den Stand, daneben kann man abbrechen.
function ExportButton() {
  const job = useExport((s) => s.job);
  const empty = useEditor((s) => !s.project.clips.length);
  const format = useEditor((s) => s.project.format);
  const quality = useUi((s) => s.exportQuality ?? 'standard');
  const [, , factor, hint] = QUALITIES.find(([k]) => k === quality) ?? QUALITIES[1];
  const { width, height } = FORMATS[format] ?? FORMATS['9:16'];
  const size = `${Math.round(width * factor)}×${Math.round(height * factor)}`;
  if (running(job)) {
    const pct = Math.round((job.progress ?? 0) * 100);
    const label = { rendering: `Exportiere … ${pct} %`, mastering: 'Lautstärke …', cancelling: 'Breche ab …' }[job.status] ?? 'Bereite vor …';
    return (
      <div className="export-run" role="progressbar" aria-valuenow={pct} aria-label={`Export von ${job.title}`} title={`„${job.title}“ wird exportiert. Du kannst solange weiterarbeiten.`}>
        <i style={{ width: `${Math.max(4, pct)}%` }} /><Loader2 size={14} className="spin" /><span>{label}</span>
        <button onClick={cancelExport} disabled={job.status === 'cancelling'} title="Export abbrechen"><X size={14} /></button>
      </div>
    );
  }
  return (
    <div className="export-group">
      <select className="quality-select" value={quality} onChange={(e) => useUi.setState({ exportQuality: e.target.value })}
        title={`Export-Qualität (${size}): ${hint}`} aria-label="Export-Qualität">
        {QUALITIES.map(([k, label]) => <option key={k} value={k}>{label}</option>)}
      </select>
      <button className="btn primary" onClick={() => { startExport(); warnOnExport(); }} disabled={empty} title={empty ? 'In der Zeitleiste liegt noch nichts' : `Exportieren als ${size} MP4`}><Download size={16} /> Exportieren</button>
    </div>
  );
}

// Speichern-Knopf mit Stand: gespeichert wird ohnehin automatisch (kurz nach jeder Änderung), ⌘S speichert sofort.
function SaveButton() {
  const state = useProjects((s) => s.saveState);
  const at = useProjects((s) => s.savedAt);
  const error = useProjects((s) => s.error);
  const time = at ? new Date(at).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' }) : '';
  const [Icon, label] = {
    saved: [Check, 'Gespeichert'], pending: [Save, 'Speichern'], saving: [Loader2, 'Speichert …'], error: [TriangleAlert, 'Nicht gespeichert'],
  }[state];
  return (
    <button className={`btn ghost save-btn ${state}`} onClick={() => saveProject()}
      title={state === 'error' ? `Speichern fehlgeschlagen: ${error}. Klicken zum erneut Versuchen.` : `Jetzt speichern (⌘S). Speichert auch automatisch.${time ? ` Zuletzt ${time}.` : ''}`}>
      <Icon size={15} className={state === 'saving' ? 'spin' : undefined} /> <span>{label}</span>
    </button>
  );
}

// Handy: unten, wo der Daumen ist, liegt genau das, was man sich ausgesucht hat. Im Editor stehen dort die Werkzeuge des Editors.
export function BottomNav() {
  const ui = useUi(), [more, setMore] = useState(false);
  const bar = barOf(ui.leiste, START_BAR).slice(0, 4).map(zielOf), rest = ZIELE.filter((z) => !bar.includes(z)), here = bar.find((z) => isAt(z, ui)) ?? bar.find((z) => z.tab === ui.tab);
  const go = (z) => () => { setMore(false); z.go(); };
  if (ui.tab === 'editor') return null;
  return (
    <>
      {more && <div className="menu-backdrop dim handy-only" onClick={() => setMore(false)} />}
      {more && (
        <div className="more-sheet handy-only" role="dialog" aria-label="Alle Bereiche">
          <div className="more-grid">{rest.map((z) => { const { id, name, kurz, icon: Icon } = z; return <button key={id} className={isAt(z, ui) ? 'active' : ''} onClick={go(z)}><Icon size={22} /><span>{kurz ?? name}</span></button>; })}</div>
          <button className="btn full" onClick={() => { setMore(false); useUi.setState({ tab: 'settings', settings: 'leiste' }); }}><SlidersHorizontal size={16} /> Leiste anpassen</button>
        </div>
      )}
      <nav className="bottom-nav handy-only" aria-label="Bereiche">
        {bar.map((z) => { const { id, name, kurz, icon: Icon } = z, on = z === here && !more; return <button key={id} className={on ? 'active' : ''} aria-current={on ? 'page' : undefined} onClick={go(z)}><Icon size={21} strokeWidth={1.9} /><span>{kurz ?? name}</span></button>; })}
        <button className={more || !here ? 'active' : ''} aria-expanded={more} onClick={() => setMore(!more)}><Ellipsis size={21} /><span>Mehr</span></button>
      </nav>
    </>
  );
}

export default function TopBar() {
  const ui = useUi(), { tab } = ui, bar = barOf(ui.leiste, START_TOP).map(zielOf);
  const title = useEditor((s) => s.project.title);
  const busy = useExport((s) => running(s.job));
  return (
    <header className="topbar">
      <div className="brand">
        <div className="logo" title="Content Factory Lite"><i>[</i>cf<i>]</i></div>
        {tab === 'editor' ? (
          <>
            <button className="icon-btn handy-only back-btn" onClick={() => useUi.setState({ tab: 'projects' })} title="Zu den Projekten"><ChevronLeft size={22} /></button>
            <input className="title-input" value={title} title="Projekttitel (wird Teil des Dateinamens)" placeholder="Ohne Titel" spellCheck={false}
              onKeyDown={(e) => { if (e.key === 'Enter' || e.key === 'Escape') e.currentTarget.blur(); }}
              onChange={(e) => useEditor.setState((s) => ({ project: { ...s.project, title: e.target.value } }))} />
            <ProjectMenu />
            <SaveButton />
          </>
        ) : <><strong className="handy-only area-name">{ZIELE.find((z) => z.tab === tab)?.name}</strong><ProfileMenu /></>}
      </div>
      <Seg className="tabs" label="Bereich" value={bar.find((z) => isAt(z, ui))?.id ?? bar.find((z) => z.tab === tab)?.id} onChange={(v) => zielOf(v).go()}
        options={bar.map((z) => [z.id, z.kurz ?? z.name, z.icon])} />
      <div className="topbar-right">
        <PhoneButton />
        <button className={`icon-btn ${tab === 'settings' ? 'on' : ''}`} onClick={() => useUi.setState({ tab: 'settings' })} title="Einstellungen: Leiste, Profile, Sicherung"><Settings size={16} /></button>
        {tab === 'editor' && <RechtButton />}
        {(tab === 'editor' || busy) && <ExportButton />}
      </div>
    </header>
  );
}
