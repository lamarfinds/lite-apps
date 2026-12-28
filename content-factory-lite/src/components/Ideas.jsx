// Ideencenter: Einfall notieren, sortieren, planen, daraus ein Video machen. Auf allen Geräten derselbe Stand.
import { useEffect, useRef, useState } from 'react';
import { create } from 'zustand';
import { CalendarDays, Check, Clapperboard, Columns3, Folder, FolderPlus, Kanban, Lightbulb, List, Pencil, Plus, Star, Trash2, X } from 'lucide-react';
import { pflichtAn, PROJECT_COLORS, STATUS, statusOf, syncIdeas, useIdeas } from '../state/ideas.js';
import { inProfile, useProfiles } from '../state/profile.js';
import { useProjects } from '../state/projects.js';
import { useUi } from '../state/store.js';
import { isSmall, useHandy } from '../state/handy.js';
import { askChoice, askConfirm, askText } from './AskText.jsx';
import { SearchField } from './LibraryBits.jsx';
import { openAndEdit, startNew } from './Projects.jsx';
import { Pick, Seg, toast } from './ui.jsx';

export const useIdeaBox = create(() => ({ open: null, quick: false })); // open: Kennung der Idee, quick: Eingabe gleich anwählen
const A = useIdeas.getState();
const day = (d) => new Date(`${d}T12:00`).toLocaleDateString('de-DE', { weekday: 'short', day: 'numeric', month: 'short' });
const today = () => new Date(Date.now() - new Date().getTimezoneOffset() * 6e4).toISOString().slice(0, 10);

// Projekt aussuchen oder gleich ein neues anlegen. Liefert die Kennung, null für „Ohne Projekt“ oder undefined bei Abbruch
async function pickProject(now, label = 'Projekt') {
  const { projects, addProject } = useIdeas.getState(), pflicht = pflichtAn(useIdeas.getState());
  const v = await askChoice(label, [...(pflicht ? [] : [['', 'Ohne Projekt']]), ...projects.map((p) => [p.id, p.name, p.color])], now ?? '', 'Neues Projekt');
  if (v == null) return undefined;
  if (!v) return null;
  return projects.some((p) => p.id === v) ? v : addProject(v.replace(/^\+/, ''));
}

function Card({ i, topic, drag, stand }) {
  const status = statusOf(i), done = status === 'fertig';
  return (
    <article className={`idea ${done ? 'done' : ''}`} draggable={drag || undefined} onDragStart={(e) => { e.dataTransfer.setData('cf/idee', i.id); e.dataTransfer.effectAllowed = 'move'; }}>
      <button className={`idea-check ${done ? 'on' : ''}`} onClick={() => A.updateIdea(i.id, { status: done ? 'idee' : 'fertig' })} title={done ? 'Wieder öffnen' : 'Erledigt'}>{done && <Check size={14} strokeWidth={3} />}</button>
      <button className="idea-body" onClick={() => useIdeaBox.setState({ open: i.id })} title="Ansehen und bearbeiten">
        <strong>{i.text}</strong>
        {i.hook && <span className="idea-hook">„{i.hook}“</span>}
        {(topic || i.datum || i.notes || i.video || (stand && status !== 'idee')) && <span className="idea-meta">{stand && status !== 'idee' && <b>{STATUS.find(([k]) => k === status)[1]}</b>}{topic && <em style={{ '--c': topic.color }}>{topic.name}</em>}{i.datum && <span className={!done && i.datum < today() ? 'late' : ''}><CalendarDays size={12} /> {day(i.datum)}</span>}{i.video && <span><Clapperboard size={12} /> Video</span>}{i.notes && <span className="ellipsis">{i.notes}</span>}</span>}
      </button>
      <button className={`idea-star ${i.stern ? 'on' : ''}`} aria-pressed={!!i.stern} onClick={() => A.updateIdea(i.id, { stern: !i.stern })} title={i.stern ? 'Stern entfernen' : 'Wichtig'}><Star size={16} fill={i.stern ? 'currentColor' : 'none'} /></button>
    </article>
  );
}

function Detail({ i, topics }) {
  const close = () => useIdeaBox.setState({ open: null }), set = (patch) => A.updateIdea(i.id, patch), profiles = useProfiles((s) => s.list), videos = useProjects((s) => s.list);
  const video = i.video && videos.find((v) => v.id === i.video);
  const start = async () => { close(); await startNew({ title: i.text.trim().slice(0, 60), idee: i.id }); };
  const mine = topics.find((p) => p.id === i.projectId), pflicht = useIdeas(pflichtAn);
  const topic = async () => { const id = await pickProject(i.projectId); if (id !== undefined) set({ projectId: id }); };
  const remove = () => { close(); toast('Idee gelöscht', false, ['Rückgängig', A.deleteIdea(i.id)]); };
  return (
    <div className="modal-backdrop" onMouseDown={(e) => e.target === e.currentTarget && close()} onKeyDown={(e) => { if (e.key === 'Escape' && !document.querySelector('.ask')) close(); }}>
      <div className="modal idea-modal" role="dialog" aria-label="Idee">
        <div className="modal-head"><button className={`icon-btn idea-star ${i.stern ? 'on' : ''}`} aria-pressed={!!i.stern} onClick={() => set({ stern: !i.stern })} title="Wichtig"><Star size={18} fill={i.stern ? 'currentColor' : 'none'} /></button><button className="icon-btn" onClick={close} title="Schließen (Esc)"><X size={18} /></button></div>
        <textarea className="idea-title" rows={2} value={i.text} aria-label="Idee" autoFocus={!isSmall()} onChange={(e) => set({ text: e.target.value })} />
        <Pick label="Stand" value={statusOf(i)} options={STATUS} onChange={(status) => set({ status })} />
        <label className="field"><span>Hook, der erste Satz</span><input className="text-input" value={i.hook ?? ''} onChange={(e) => set({ hook: e.target.value })} /></label>
        <label className="field"><span>Notizen</span><textarea className="text-edit" rows={4} value={i.notes ?? ''} onChange={(e) => set({ notes: e.target.value })} /></label>
        <div className="idea-pair">
          <div className="field"><span>Projekt</span><button className={`btn ${pflicht && !mine ? 'fehlt' : ''}`} onClick={topic}>{mine && <i className="dot" style={{ background: mine.color }} />}{mine?.name ?? (pflicht ? 'Bitte wählen' : 'Ohne Projekt')}</button></div>
          <label className="field"><span>Geplant für</span><input type="date" className="text-input" value={i.datum ?? ''} onChange={(e) => set({ datum: e.target.value || null, ...(e.target.value && statusOf(i) === 'idee' && { status: 'geplant' }) })} /></label>
          <div className="field"><span>Profil</span><select value={i.profil ?? ''} onChange={(e) => set({ profil: e.target.value || undefined })}><option value="">Kein Profil</option>{profiles.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></div>
        </div>
        <div className="stock-acts">
          {video ? <button className="btn primary" onClick={() => { close(); openAndEdit(video.id); }}><Clapperboard size={16} /> Video öffnen</button> : <button className="btn primary" disabled={!i.text.trim()} onClick={start}><Clapperboard size={16} /> Video anfangen</button>}
          <button className="btn danger" onClick={remove}><Trash2 size={16} /> Löschen</button>
        </div>
      </div>
    </div>
  );
}

export default function Ideas() {
  const { projects: topics, ideas, active, last } = useIdeas(), pflicht = useIdeas(pflichtAn), profil = useUi((s) => s.profil ?? ''), view = useUi((s) => s.ideenAnsicht ?? 'tafel'), small = useHandy((s) => s.small);
  const { open, quick } = useIdeaBox(), [text, setText] = useState(''), [query, setQuery] = useState(''), [stand, setStand] = useState('offen'), [over, setOver] = useState(null), input = useRef();
  useEffect(() => { syncIdeas(); const again = () => { if (!document.hidden) syncIdeas(); }; document.addEventListener('visibilitychange', again); return () => document.removeEventListener('visibilitychange', again); }, []);
  useEffect(() => { if (quick) { input.current?.focus(); useIdeaBox.setState({ quick: false }); } }, [quick]);
  const topic = topics.find((p) => p.id === active), byId = Object.fromEntries(topics.map((p) => [p.id, p])), q = query.trim().toLowerCase(), goal = topic ?? (active === 'ohne' ? null : byId[last]); // goal: hier landet die nächste Idee
  const mine = ideas.filter((i) => inProfile(i, profil)), fit = mine.filter((i) => (active === 'all' || (active === 'ohne' ? !byId[i.projectId] : i.projectId === active)) && (!q || `${i.text} ${i.hook ?? ''} ${i.notes ?? ''} ${byId[i.projectId]?.name ?? ''}`.toLowerCase().includes(q)));
  const sorted = fit.toSorted((a, b) => !!b.stern - !!a.stern || (a.datum ?? '9').localeCompare(b.datum ?? '9') || b.created - a.created);
  const mode = small ? 'liste' : view, opened = ideas.find((i) => i.id === open), ohne = pflicht ? 'Braucht ein Projekt' : 'Ohne Projekt', lose = mine.filter((i) => !byId[i.projectId] && statusOf(i) !== 'fertig').length;
  const add = async (e) => {
    e.preventDefault();
    let id = goal?.id ?? null;
    if (pflicht && !id) { id = await pickProject(null, 'Zu welchem Projekt gehört die Idee?'); if (!id) return; }
    if (A.addIdea(text, { projectId: id })) { setText(''); if (active === 'ohne' && id) useIdeas.setState({ active: 'all' }); }
  };
  const aim = async () => { const id = await pickProject(goal?.id, 'Neue Ideen kommen zu'); if (id !== undefined) useIdeas.setState({ last: id, active: active === 'all' ? 'all' : id ?? 'all' }); };
  const rename = async (p) => { const name = await askText('Projekt umbenennen', p.name); if (name) A.updateProject(p.id, { name }); };
  const remove = () => toast(`„${topic.name}“ gelöscht. Die Ideen bleiben.`, false, ['Rückgängig', A.deleteProject(topic.id)]);
  const newTopic = async () => { const id = await pickNew(); if (id) useIdeas.setState({ last: id }); };
  const pickNew = async () => { const name = await askText('Name des Projekts', '', 'Anlegen'); return name && A.addProject(name); };
  const list = stand === 'offen' ? sorted.filter((i) => statusOf(i) !== 'fertig') : stand === 'alle' ? sorted : sorted.filter((i) => statusOf(i) === stand);
  const dropTo = (key, patch) => ({ onDragOver: (e) => { if (e.dataTransfer.types.includes('cf/idee')) { e.preventDefault(); setOver(key); } }, onDragLeave: (e) => { if (!e.currentTarget.contains(e.relatedTarget)) setOver(null); }, onDrop: (e) => { const id = e.dataTransfer.getData('cf/idee'); setOver(null); if (id) { e.preventDefault(); A.updateIdea(id, patch); } } });
  // Nach Projekt: jedes bekommt seinen Abschnitt, was kein Projekt hat, steht zuletzt
  const shown = topic ? [topic] : active === 'ohne' ? [] : topics, rest = list.filter((i) => !byId[i.projectId]);
  const groups = [...shown.map((p) => [p, list.filter((i) => i.projectId === p.id)]), ...(rest.length ? [[null, rest]] : [])];
  const head = (p, n) => <h2 className={!p && pflicht ? 'fehlt' : ''}><i className="dot" style={{ background: p?.color ?? 'var(--faint)' }} /><span>{p?.name ?? ohne}</span> <em>{n || ''}</em>{p && <><button className="icon-btn" onClick={() => rename(p)} title={`„${p.name}“ umbenennen`}><Pencil size={14} /></button><button className="icon-btn" onClick={() => { useIdeas.setState({ last: p.id, active: active === 'all' ? 'all' : p.id }); input.current?.focus(); }} title={`Neue Idee für „${p.name}“`}><Plus size={16} /></button></>}</h2>;
  const stages = <div className="stock-chips kinds" role="radiogroup" aria-label="Stand">{[['offen', 'Offen'], ...STATUS, ['alle', 'Alle']].map(([k, l]) => <button key={k} role="radio" aria-checked={stand === k} onClick={() => setStand(k)}>{l}</button>)}</div>;
  return (
    <main className="ideas-page">
      <form className="idea-input" onSubmit={add}>
        <Lightbulb size={19} />
        <input ref={input} value={text} onChange={(e) => setText(e.target.value)} placeholder={small ? 'Neue Idee' : goal ? `Neue Idee für „${goal.name}“` : 'Neue Idee notieren'} aria-label="Neue Idee" enterKeyHint="done" />
        <button type="button" className="btn idea-goal" onClick={aim} title={goal ? `Kommt zu „${goal.name}“, tippen zum Ändern` : 'Projekt wählen'}>{goal ? <i className="dot" style={{ background: goal.color }} /> : <Folder size={16} />}<span>{goal?.name ?? 'Projekt'}</span></button>
        <button className="btn primary" disabled={!text.trim()}><Plus size={16} /> Merken</button>
      </form>
      <div className="stock-head">
        <SearchField value={query} onChange={setQuery} placeholder={`${mine.length} ${mine.length === 1 ? 'Idee' : 'Ideen'} durchsuchen`} />
        {!small && <Seg label="Ansicht" value={view} onChange={(v) => useUi.setState({ ideenAnsicht: v })} options={[['tafel', 'Nach Stand', Columns3], ['projekte', 'Nach Projekt', Kanban], ['liste', 'Liste', List]]} />}
      </div>
      <div className="stock-chips" role="radiogroup" aria-label="Projekt">
        <button role="radio" aria-checked={active === 'all'} onClick={() => useIdeas.setState({ active: 'all' })}>Alle Projekte</button>
        {topics.map((p) => <button key={p.id} role="radio" aria-checked={active === p.id} onClick={() => useIdeas.setState({ active: p.id })}><i className="dot" style={{ background: p.color }} />{p.name} <em>{mine.filter((i) => i.projectId === p.id && statusOf(i) !== 'fertig').length || ''}</em></button>)}
        {(lose > 0 || active === 'ohne') && topics.length > 0 && <button role="radio" className={pflicht ? 'fehlt' : ''} aria-checked={active === 'ohne'} onClick={() => useIdeas.setState({ active: 'ohne' })}>{ohne} <em>{lose || ''}</em></button>}
        <button className="add" onClick={newTopic}><Plus size={14} /> Projekt</button>
      </div>
      {topic ? <div className="topic-row"><span className="muted small">Projekt „{topic.name}“</span><button className="project-dot big" style={{ background: topic.color }} title="Nächste Farbe" onClick={() => A.updateProject(topic.id, { color: PROJECT_COLORS[(PROJECT_COLORS.indexOf(topic.color) + 1) % PROJECT_COLORS.length] })} /><button className="icon-btn" onClick={() => rename(topic)} title="Umbenennen"><Pencil size={15} /></button><button className="icon-btn danger" onClick={remove} title="Projekt löschen, Ideen behalten"><Trash2 size={15} /></button></div>
        : <label className="field toggle idea-rule"><span>Jede Idee braucht ein Projekt</span><input type="checkbox" checked={pflicht} onChange={(e) => A.setPflicht(e.target.checked)} /></label>}
      {mode === 'tafel' ? (
        <div className="idea-board">{STATUS.map(([k, label]) => {
          const col = sorted.filter((i) => statusOf(i) === k);
          return (
            <section key={k} className={over === k ? 'over' : ''} {...dropTo(k, { status: k })}>
              <h2>{label} <em>{col.length || ''}</em></h2>
              {col.map((i) => <Card key={i.id} i={i} topic={!topic && byId[i.projectId]} drag />)}
              {!col.length && <p className="muted small">{k === 'idee' ? 'Oben eintippen, Enter, gemerkt.' : 'Zieh eine Karte hierher.'}</p>}
            </section>
          );
        })}</div>
      ) : mode === 'projekte' ? (
        <>
          {stages}
          <div className="idea-board nach-projekt">
            {[...groups, ...(rest.length || active !== 'all' || pflicht || !topics.length ? [] : [[null, []]])].map(([p, col]) => (
              <section key={p?.id ?? 'ohne'} className={over === (p?.id ?? 'ohne') ? 'over' : ''} {...dropTo(p?.id ?? 'ohne', { projectId: p?.id ?? null })}>
                {head(p, col.length)}
                {col.map((i) => <Card key={i.id} i={i} drag stand />)}
                {!col.length && <p className="muted small">{p ? 'Zieh eine Karte hierher oder tipp auf +.' : 'Alles hat ein Projekt.'}</p>}
              </section>
            ))}
            {active === 'all' && <button className="idea-new" onClick={newTopic}><FolderPlus size={22} />Neues Projekt</button>}
          </div>
        </>
      ) : (
        <>
          {stages}
          {topics.length && !topic ? groups.map(([p, l]) => (l.length || !q) && <section key={p?.id ?? 'ohne'} className="idea-group">{head(p, l.length)}<div className="idea-list">{l.map((i) => <Card key={i.id} i={i} stand />)}</div></section>)
            : <div className="idea-list">{list.map((i) => <Card key={i.id} i={i} stand />)}</div>}
          {!list.length && (!topics.length || topic || q || active === 'ohne') && <p className="empty muted">{q ? `Nichts zu „${query}“ gefunden.` : profil && ideas.length > mine.length && !mine.length ? 'In diesem Profil ist noch keine Idee. Unter „Alle Profile“ siehst du alle.' : active === 'ohne' ? 'Jede Idee hat ein Projekt.' : stand === 'offen' ? 'Noch keine offene Idee. Schreib oben die erste auf.' : 'Hier ist noch nichts.'}</p>}
        </>
      )}
      {opened && <Detail i={opened} topics={topics} />}
    </main>
  );
}
