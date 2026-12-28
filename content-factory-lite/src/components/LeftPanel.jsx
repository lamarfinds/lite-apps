import { WIN } from '../lib/system.js';
import { useEffect, useMemo, useRef, useState } from 'react';
import { AudioLines, Captions, Check, Film, Image as ImageIcon, Images, Layers, LayoutGrid, Music, PictureInPicture2, Plus, Sparkles, SlidersHorizontal, Sticker, Trash2, Type, Upload, Volume2, X } from 'lucide-react';
import { useEditor, useUi, clipFromMedia, gridClips, stackClips } from '../state/store.js';
import { previewSound, stopPreview, useLibrary } from '../state/library.js';
import { usesFile, withoutFile } from '../../server/fileRefs.js';
import { api, fmtTime } from '../lib/api.js';
import { currentTime } from '../lib/player.js';
import Soundboard from './Soundboard.jsx';
import Stickers from './Stickers.jsx';
import TextPanel from './TextPanel.jsx';
import EffectsPanel from './EffectsPanel.jsx';
import CaptionsPanel from './CaptionsPanel.jsx';
import { ImportButton, SearchField } from './LibraryBits.jsx';
import { LibraryPanel } from './LibraryPicker.jsx';
import { askConfirm } from './AskText.jsx';
import { Seg } from './ui.jsx';
import { probeOn, wholeProject } from './Probe.jsx';
import { closeSheet, isSmall, useHandy } from '../state/handy.js';

export const setDragData = (e, item) => {
  e.dataTransfer.setData('application/x-cf', JSON.stringify(item));
  e.dataTransfer.setData(`application/x-cf-${item.type}`, '1');
  e.dataTransfer.effectAllowed = 'copy';
};

function MediaLibrary() {
  const media = useLibrary((s) => s.media);
  const music = useLibrary((s) => s.music);
  const appendToVideo = useEditor((s) => s.appendToVideo);
  const [selected, setSelected] = useState([]);
  const busy = useLibrary((s) => s.importing);
  const errors = useLibrary((s) => s.importErrors);
  const setErrors = (importErrors) => useLibrary.setState({ importErrors });
  const lastImport = useLibrary((s) => s.lastImport);
  useEffect(() => setSelected(lastImport), [lastImport]); // frisch importierte direkt auswählen
  const input = useRef();
  const filter = useUi((s) => s.mediaFilter ?? 'all');
  const [query, setQuery] = useState('');
  const srcs = useEditor((s) => s.project.clips.map((c) => c.src).join('\n')); // Text statt Liste: rendert nur neu, wenn sich etwas ändert
  const used = useMemo(() => new Set(srcs.split('\n')), [srcs]);
  const has = (m) => m.name.toLowerCase().includes(query.trim().toLowerCase());
  const shown = filter === 'music' ? [] : [...media].reverse().filter((m) => (filter === 'all' || m.type === filter) && has(m));
  const songs = ['all', 'music'].includes(filter) ? music.filter(has) : [];

  const toggle = (id, multi) => setSelected((s) => (multi ? (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]) : [id]));
  const addSelected = () => {
    appendToVideo(selected.map((id) => media.find((m) => m.id === id)).filter(Boolean));
    setSelected([]);
  };
  const selectedItems = selected.map((id) => media.find((m) => m.id === id)).filter(Boolean);
  const canStack = selectedItems.length >= 2 && selectedItems.every((m) => m.type === 'image');
  const addLayout = (fn) => {
    const ed = useEditor.getState();
    ed.addClips(fn(selectedItems, currentTime(), ed.project));
    setSelected([]);
  };
  const addOverlay = () => {
    const ed = useEditor.getState();
    let t = currentTime(); // mehrere nacheinander
    const clips = selectedItems.map((m) => { const c = clipFromMedia(m, 'overlay', t, ed.project); t += c.duration; return c; });
    ed.addClips(clips);
    ed.select(clips[0].id);
    setSelected([]);
  };
  // Löschen: Datei samt Vorschau-Kopie und Freistellung in den Papierkorb, Clips damit aus allen Projekten entfernen.
  async function removeMedia(m) {
    const ref = `/media/${m.id}`;
    const uses = (c) => usesFile(c, ref);
    const ed = useEditor.getState();
    const { projects } = await api.get(`/api/media/${m.id}/usage`).catch(() => ({ projects: [] }));
    const names = new Set(projects);
    if (ed.project.clips.some(uses)) names.add(ed.project.title || 'aktuelles Projekt');
    const warn = names.size ? `\n\nSie steckt noch in: ${[...names].join(', ')}. Diese Clips werden entfernt.` : '';
    if (!(await askConfirm(`„${m.name}“ löschen?`, `Die Datei kommt in den Papierkorb.${warn}`))) return;
    try {
      await api.del(`/api/media/${m.id}`);
    } catch (e) { return setErrors([e.message]); }
    // auch aus dem Undo-Verlauf, sonst holt ⌘Z einen Clip ohne Datei zurück
    const strip = (p) => withoutFile(p, ref);
    useEditor.setState((s) => ({ project: strip(s.project), past: s.past.map(strip), future: s.future.map(strip) }));
    setSelected((sel) => sel.filter((id) => id !== m.id));
    useLibrary.getState().loadMedia();
  }
  const addMusic = (m) => {
    const ed = useEditor.getState();
    ed.addClips([clipFromMedia({ ...m, type: 'audio' }, 'music', currentTime(), ed.project)]);
  };

  return (
    <div className="media-lib">
      {filter !== 'music' && <button className="import-btn" onClick={() => input.current.click()} disabled={!!busy}>
        <Upload size={18} />
        <div>
          <strong>{busy ? `Importiere ${busy} Datei(en) …` : 'Medien importieren'}</strong>
          <span>MP4, MOV, JPG, PNG, HEIC · oder hierher ziehen</span>
        </div>
      </button>}
      <input ref={input} type="file" multiple hidden accept="video/*,image/*,.heic,.heif"
        onChange={(e) => { useLibrary.getState().importToVideo([...e.target.files]); e.target.value = ''; }} />
      {errors.map((err) => <p key={err} className="error-text small">{err}</p>)}
      <div className="media-tools">
        <Seg label="Was zeigen" value={filter} onChange={(mediaFilter) => useUi.setState({ mediaFilter })} options={[['all', 'Alle'], ['video', 'Videos'], ['image', 'Fotos'], ['music', 'Musik']]} />
        {(filter === 'music' ? music : media).length > 8 && <SearchField value={query} onChange={setQuery} placeholder="Medien durchsuchen" />}
      </div>

      {media.length === 0 && !busy && filter !== 'music' && <p className="empty muted">Noch keine Medien. Importiere Videos oder Fotos, um loszulegen.</p>}
      <div className="media-grid">
        {shown.map((m) => (
          <div key={m.id} draggable
            className={`media-item ${selected.includes(m.id) ? 'selected' : ''}`}
            onDragStart={(e) => setDragData(e, m)}
            onClick={(e) => toggle(m.id, e.metaKey || (WIN && e.ctrlKey) || e.shiftKey)}
            onDoubleClick={() => appendToVideo([m])}
            {...probeOn(() => { const p = useEditor.getState().project; return wholeProject({ ...p, clips: [clipFromMedia(m, 'video', 0, p)] }); })}
            title={`${m.name}\nDoppelklick oder +: ans Ende des Videos · ⌘-Klick: mehrere auswählen`}>
            <img src={m.thumb} alt="" loading="lazy" />
            <button className="tile-del" title="Aus der Mediathek löschen" onClick={(e) => { e.stopPropagation(); removeMedia(m); }}><Trash2 size={12} /></button>
            <span className="badge">{m.type === 'video' ? <><Film size={11} /> {fmtTime(m.duration)}</> : <ImageIcon size={11} />}</span>
            {used.has(m.url) && <span className="used" title="Ist schon im Video"><Check size={12} strokeWidth={3} /></span>}
            <button className="tile-add" title="Ans Ende des Videos setzen" onClick={(e) => { e.stopPropagation(); appendToVideo([m]); }} onDoubleClick={(e) => e.stopPropagation()}><Plus size={17} /></button>
            <span className="media-name">{m.name}</span>
          </div>
        ))}
      </div>

      {selected.length > 0 && (
        <div className="sticky-add">
          <div className="btn-row">
            <button className="btn primary" onClick={addSelected} title="In dieser Reihenfolge ans Ende der Video-Spur"><Plus size={16} /> {selected.length === 1 ? 'Ans Ende' : `${selected.length} hintereinander`}</button>
            <button className="btn" onClick={addOverlay} title="Liegt am Zeitzeiger über dem Video, z. B. für B-Roll oder ein Foto im Bild"><PictureInPicture2 size={16} /> Als Einblendung</button>
          </div>
          {canStack && (
            <div className="btn-row">
              <button className="btn" onClick={() => addLayout(stackClips)} title="Fotos poppen am Playhead nacheinander auf und stapeln sich schräg">
                <Layers size={16} /> Als Stapel
              </button>
              <button className="btn" onClick={() => addLayout(gridClips)} title="Fotos poppen am Playhead nacheinander in Reihen zu je 3 auf (Collage)">
                <LayoutGrid size={16} /> Als Raster
              </button>
            </div>
          )}
        </div>
      )}

      {['all', 'music'].includes(filter) && (
        <>
          {filter === 'all' && <h4 className="section-title"><Music size={14} /> Musik</h4>}
          <ImportButton target="music" accept="audio/*,.mp3,.wav,.m4a,.aac" label="Musik importieren" hint="MP3, WAV, M4A · oder hierher ziehen" />
          {songs.map((m) => (
            <div key={m.id} className="list-row" draggable onDragStart={(e) => setDragData(e, { ...m, type: 'audio' })}
              onDoubleClick={() => { stopPreview(); addMusic(m); }} onPointerEnter={() => previewSound(m)} onPointerLeave={stopPreview} onPointerDown={stopPreview} title="Drüberfahren: anhören. Einsetzen: +, doppelklicken oder auf die Musik-Spur ziehen">
              <Volume2 size={14} /> <span className="grow ellipsis">{m.name}</span> <span className="muted small">{fmtTime(m.duration)}</span>
              <button className="icon-btn" title="Am Zeitzeiger auf die Musik-Spur setzen" onDoubleClick={(e) => e.stopPropagation()} onClick={() => { stopPreview(); addMusic(m); }}><Plus size={15} /></button>
            </div>
          ))}
        </>
      )}
      {query && !shown.length && !songs.length && <p className="empty muted small">Nichts zu „{query}“ gefunden.</p>}
    </div>
  );
}

const LEFT_TABS = [
  ['media', 'Medien', Film, MediaLibrary],
  ['library', 'Library', Images, LibraryPanel],
  ['stickers', 'Sticker', Sticker, Stickers],
  ['text', 'Text', Type, TextPanel],
  ['effects', 'Effekte', Sparkles, EffectsPanel],
  ['captions', 'Untertitel', Captions, CaptionsPanel],
  ['sounds', 'SFX', AudioLines, Soundboard],
];

export default function LeftPanel() {
  const leftTab = useUi((s) => s.leftTab), { small, sheet } = useHandy(), chosen = useEditor((s) => !!s.selectedId);
  // Handy: Antippen öffnet das Fenster von unten, nochmal antippen schließt es
  const tap = (id) => { const same = isSmall() && sheet === 'left' && leftTab === id; useUi.setState({ leftTab: id }); if (isSmall()) useHandy.setState({ sheet: same ? null : 'left' }); };
  const lit = (id) => leftTab === id && (!small || sheet === 'left');
  const [, title, , Panel] = LEFT_TABS.find(([id]) => id === leftTab) ?? LEFT_TABS[0];
  return (
    <aside className="panel left">
      <nav className="left-tabs" aria-label="Bereiche">
        {LEFT_TABS.map(([id, label, Icon]) => (
          <button key={id} className={lit(id) ? 'active' : ''} onClick={() => tap(id)}>
            <Icon size={17} strokeWidth={1.9} /><span>{label}</span>
          </button>
        ))}
        <button className={`handy-only edit-tab ${sheet === 'right' ? 'active' : ''} ${chosen ? 'ready' : ''}`} onClick={() => useHandy.setState({ sheet: sheet === 'right' ? null : 'right' })}><SlidersHorizontal size={17} strokeWidth={1.9} /><span>Bearbeiten</span></button>
      </nav>
      <div className="left-body">
        <h2 className="panel-title">{title}</h2><button className="icon-btn handy-only sheet-close" onClick={closeSheet} title="Schließen"><X size={18} /></button>
        <div className="panel-scroll pane-in" key={leftTab}><Panel /></div>
      </div>
    </aside>
  );
}
