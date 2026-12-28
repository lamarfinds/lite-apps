import { WIN } from '../lib/system.js';
import { useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { triggerSticker, useLibrary } from '../state/library.js';
import { clipFromMedia, clipFromText, useEditor, usePlayback, useUi } from '../state/store.js';
import { usesFile, withoutFile } from '../../server/fileRefs.js';
import { api } from '../lib/api.js';
import { PLACEMENTS, placementFor } from '../remotion/animations.js';
import { currentTime } from '../lib/player.js';
import { EMOJIS } from '../lib/emojis.js';
import { askConfirm } from './AskText.jsx';
import { Seg, toast } from './ui.jsx';
import { overVideo, probeOn } from './Probe.jsx';
import { Chips, FAV, FavButton, ImportButton, KeyBadge, SearchField, favDragProps, useCategories } from './LibraryBits.jsx';
import { setDragData } from './LeftPanel.jsx';

// Löschen: Datei in den Papierkorb, Clips damit aus allen Projekten (auch aus dem offenen und seinem Undo-Verlauf).
async function removeSticker(sticker) {
  const uses = (c) => usesFile(c, sticker.url);
  const ed = useEditor.getState();
  const q = encodeURIComponent(sticker.id);
  const { projects } = await api.get(`/api/library/usage?id=${q}`).catch(() => ({ projects: [] }));
  const names = new Set(projects);
  if (ed.project.clips.some(uses)) names.add(ed.project.title || 'aktuelles Projekt');
  const warn = names.size ? `\n\nEr steckt noch in: ${[...names].join(', ')}. Diese Clips werden entfernt.` : '';
  if (!(await askConfirm(`Sticker „${sticker.name}“ löschen?`, `Die Datei kommt in den Papierkorb.${warn}`))) return;
  try { await api.del(`/api/library/item?id=${q}`); } catch (e) { return toast(e.message); }
  const strip = (p) => withoutFile(p, sticker.url);
  useEditor.setState((s) => ({ project: strip(s.project), past: s.past.map(strip), future: s.future.map(strip) }));
  const lib = useLibrary.getState();
  await lib.loadLibrary();
  lib.loadBoard();
}

function StickerTile({ sticker, sorting }) {
  const key = useLibrary((s) => s.board.keys[sticker.id]);
  const flash = useLibrary((s) => s.flash[sticker.id]);
  return (
    <div className={`sticker-tile ${sorting ? 'sortable' : ''}`} {...favDragProps(sticker.id, sorting, (e) => setDragData(e, sticker))}>
      <button key={flash} className={`sticker-face ${flash ? 'pressed' : ''}`} onClick={() => triggerSticker(sticker)}
        {...probeOn(() => overVideo([clipFromMedia(sticker, 'overlay', currentTime(), useEditor.getState().project)]))}
        title={`${sticker.name}${key ? ` · Taste ${key.toUpperCase()}` : ''}\n${sorting ? 'Ziehen zum Sortieren' : 'Klick: am Playhead einsetzen · oder auf die Einblendungen-Spur ziehen'}`}>
        {sticker.type === 'video'
          ? <video src={sticker.url} muted loop autoPlay playsInline />
          : <img src={sticker.url} alt="" loading="lazy" />}
      </button>
      <KeyBadge id={sticker.id} />
      <FavButton id={sticker.id} />
      <button className="tile-del" title="Sticker löschen" onClick={(e) => { e.stopPropagation(); removeSticker(sticker); }}><Trash2 size={12} /></button>
      <span className="sticker-name">{sticker.name}</span>
    </div>
  );
}

// Eigene Sticker hochladen: in eine Kategorie (Ordner), Fotos auf Wunsch freigestellt (Apple Vision, lokal).
function StickerImport({ stickers }) {
  const [category, setCategory] = useState('Eigene');
  const [cutout, setCutout] = useState(false);
  const cats = [...new Set(stickers.map((s) => s.category))];
  const query = `?category=${encodeURIComponent(category.trim() || 'Eigene')}${cutout ? '&cutout=1' : ''}`;
  return (
    <div className="sticker-import">
      <ImportButton target="stickers" query={query} accept="image/*,.heic,.svg,.gif,.webm,.mp4,.mov" label="Eigene Sticker hochladen"
        busyLabel={cutout ? 'Stelle frei …' : 'Lade hoch …'} hint="PNG, JPG, HEIC, GIF, SVG oder kurze Clips · oder hierher ziehen" />
      <div className="sticker-import-row">
        <label className="field">
          <span>In Kategorie</span>
          <input className="text-input" list="sticker-cats" value={category} placeholder="Eigene" maxLength={40}
            onChange={(e) => setCategory(e.target.value)} />
          <datalist id="sticker-cats">{cats.map((c) => <option key={c} value={c} />)}</datalist>
        </label>
        {!WIN && <label className="field toggle" title="Bei Fotos: Person oder Gegenstand automatisch ausschneiden">
          <input type="checkbox" checked={cutout} onChange={(e) => setCutout(e.target.checked)} />
          <span>Hintergrund entfernen</span>
        </label>}
      </div>
    </div>
  );
}

// Emoji als Text-Clip: so funktionieren Größe, Animation und Aufnahme wie bei jedem Text
function emojiClip(emoji) {
  const p = useEditor.getState().project, place = placementFor(useUi.getState().placement, p.format);
  return { ...clipFromText('clean', currentTime(), p), text: emoji, name: emoji, font: 'Apple Color Emoji', stroke: 0, shadow: true, x: place.x, y: place.y, scale: place.scale * 2.4, animIn: 'pop' };
}
function addEmoji(emoji) {
  const ed = useEditor.getState(), clip = emojiClip(emoji);
  ed.addClips([clip]);
  if (!usePlayback.getState().playing) ed.select(clip.id);
}

function Emojis({ query }) {
  const groups = EMOJIS.map(([g, list]) => [g, query ? list.filter(([e, words]) => words.includes(query) || e === query) : list]).filter(([, list]) => list.length);
  if (!groups.length) return <p className="empty muted small">Kein Emoji zu „{query}“.</p>;
  return groups.map(([g, list]) => (
    <div key={g}>
      <h4 className="section-title">{g}</h4>
      <div className="emoji-grid">{list.map(([e, words]) => <button key={e} title={words} onClick={() => addEmoji(e)} {...probeOn(() => overVideo([emojiClip(e)]))}>{e}</button>)}</div>
    </div>
  ));
}

const byName = (q) => (s) => `${s.name} ${s.category}`.toLowerCase().includes(q);

export default function Stickers() {
  const stickers = useLibrary((s) => s.stickers);
  const placement = useUi((s) => s.placement);
  const kind = useUi((s) => s.stickerKind ?? 'stickers');
  const { cats, active, setCat, shown, sorting } = useCategories(stickers, 'stickerCat');
  const [query, setQuery] = useState('');
  const [adding, setAdding] = useState(false);
  const q = query.trim().toLowerCase();
  const found = q ? stickers.filter(byName(q)) : shown;
  // „Alle“ nach Kategorien gegliedert, sonst ist es eine endlose Wand
  const groups = !q && active === 'Alle' ? cats.filter((c) => c !== 'Alle' && c !== FAV).map((c) => [c, stickers.filter((s) => s.category === c)]) : [[null, found]];

  return (
    <div className="stickers">
      <div className="search-row">
        <SearchField value={query} onChange={setQuery} placeholder={kind === 'emoji' ? 'Emoji suchen' : `${stickers.length} Sticker durchsuchen`} />
        <button className={`icon-btn raised ${adding ? 'on' : ''}`} onClick={() => setAdding(!adding)} title="Eigene Sticker hochladen" aria-expanded={adding}><Plus size={17} /></button>
      </div>
      {adding && <StickerImport stickers={stickers} />}
      <Seg label="Art" value={kind} onChange={(stickerKind) => useUi.setState({ stickerKind })} options={[['stickers', 'Sticker'], ['emoji', 'Emojis']]} />
      <div className="inline-choice"><span className="muted small">Landet</span>
        <select value={placement} onChange={(e) => useUi.setState({ placement: e.target.value })} aria-label="Neue Sticker platzieren">
          {Object.entries(PLACEMENTS).map(([k, p]) => <option key={k} value={k}>{p.label}</option>)}
        </select>
      </div>
      {kind === 'emoji' ? <Emojis query={q} /> : !stickers.length ? <p className="empty muted small">Noch keine Sticker. Mit + lädst du welche hoch.</p> : (
        <>
          {!q && <Chips cats={cats} active={active} setCat={setCat} />}
          {sorting && !q && <p className="muted small hint-line">Zieh die Sticker, um deine Favoriten zu sortieren.</p>}
          {groups.map(([title, list]) => (
            <div key={title ?? 'x'}>
              {title && <h4 className="section-title">{title}</h4>}
              <div className="sticker-grid">{list.map((s) => <StickerTile key={s.id} sticker={s} sorting={sorting && !q} />)}</div>
            </div>
          ))}
          {q && !found.length && <p className="empty muted small">Kein Sticker zu „{query}“. Schau bei den Emojis.</p>}
        </>
      )}
    </div>
  );
}
