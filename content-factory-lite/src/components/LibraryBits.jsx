// Gemeinsame Bausteine für Soundboard, Sticker und Text: Taste, Favorit, Kategorien, Import.
import { useEffect, useRef, useState } from 'react';
import { Search, Star, Upload, X } from 'lucide-react';
import { fontFamilyFor, useLibrary } from '../state/library.js';
import { useUi } from '../state/store.js';
import { SYSTEM_FONTS, fontStack } from '../remotion/text.js';
import { probeOn } from './Probe.jsx';

export function KeyBadge({ id }) {
  const key = useLibrary((s) => s.board.keys[id]);
  const assigning = useLibrary((s) => s.assigning === id);
  return (
    <button className={`key-badge ${key ? '' : 'empty'} ${assigning ? 'assigning' : ''}`} title="Taste zuweisen (Esc: abbrechen, ⌫: entfernen)"
      onClick={(e) => { e.stopPropagation(); useLibrary.setState({ assigning: assigning ? null : id }); }}>
      {assigning ? 'Taste …' : key ? key.toUpperCase() : '+ Taste'}
    </button>
  );
}

export function FavButton({ id }) {
  const fav = useLibrary((s) => s.board.favorites.includes(id));
  return (
    <button className={`fav ${fav ? 'on' : ''}`} title={fav ? 'Aus Favoriten entfernen' : 'Zu Favoriten'}
      onClick={(e) => { e.stopPropagation(); useLibrary.getState().toggleFavorite(id); }}>
      <Star size={13} fill={fav ? 'currentColor' : 'none'} />
    </button>
  );
}

export function SearchField({ value, onChange, placeholder }) {
  return (
    <label className="search">
      <Search size={14} />
      <input value={value} placeholder={placeholder} aria-label={placeholder} onChange={(e) => onChange(e.target.value)} onKeyDown={(e) => { if (e.key === 'Escape') { onChange(''); e.currentTarget.blur(); } }} />
      {value && <button type="button" onClick={() => onChange('')} title="Suche leeren"><X size={13} /></button>}
    </label>
  );
}

export const FAV = '★ Favoriten';

// Kategorien als Chips; "Favoriten" steht vorne, wenn es welche gibt.
// key: unter diesem Namen bleibt die Auswahl gemerkt, auch nach einem Reiterwechsel
export function useCategories(items, key) {
  const favorites = useLibrary((s) => s.board.favorites);
  const favItems = favorites.map((id) => items.find((i) => i.id === id)).filter(Boolean); // in deiner Reihenfolge
  const cat = useUi((s) => s[key]) ?? (favItems.length ? FAV : 'Alle');
  const setCat = (c) => useUi.setState({ [key]: c });
  const cats = [...(favItems.length ? [FAV] : []), 'Alle', ...new Set(items.map((i) => i.category))];
  const active = cats.includes(cat) ? cat : 'Alle';
  const shown = active === FAV ? favItems : active === 'Alle' ? items : items.filter((i) => i.category === active);
  return { cats, active, setCat, shown, sorting: active === FAV };
}

export function Chips({ cats, active, setCat }) {
  const row = useRef();
  useEffect(() => { // gewählte Kategorie immer sichtbar, ohne das Panel darum zu scrollen
    const el = row.current.querySelector('.active');
    if (el) row.current.scrollLeft = el.offsetLeft - row.current.offsetLeft - 40;
  }, [active]);
  return (
    <div ref={row} className="chips" onWheel={(e) => { if (!e.deltaX) e.currentTarget.scrollLeft += e.deltaY; }}>
      {cats.map((c) => <button key={c} className={c === active ? 'active' : ''} onClick={() => setCat(c)}>{c}</button>)}
    </div>
  );
}

// Props für eine Kachel, die in der Favoriten-Ansicht per Ziehen umsortiert werden kann.
export function favDragProps(id, sorting, extraDragStart) {
  return {
    draggable: true,
    onDragStart: (e) => {
      extraDragStart?.(e);
      e.dataTransfer.setData('application/x-cf-fav', id);
      e.dataTransfer.effectAllowed = 'copyMove';
    },
    onDragOver: (e) => { if (sorting && e.dataTransfer.types.includes('application/x-cf-fav')) { e.preventDefault(); e.currentTarget.classList.add('drop-target'); } },
    onDragLeave: (e) => e.currentTarget.classList.remove('drop-target'),
    onDrop: (e) => {
      e.currentTarget.classList.remove('drop-target');
      const from = e.dataTransfer.getData('application/x-cf-fav');
      if (sorting && from) { e.preventDefault(); useLibrary.getState().moveFavorite(from, id); }
    },
  };
}

// Eigene Schriften zuerst, dann die des Systems. probe(font) = Vorschau beim Drüberfahren
export function FontList({ value, onPick, probe, disabled, short }) {
  const fonts = useLibrary((s) => s.fonts);
  const all = [...fonts.map((f) => ({ name: f.name, font: fontFamilyFor(f), fontUrl: f.url })), ...SYSTEM_FONTS.map((f) => ({ name: f, font: f, fontUrl: null }))];
  if (value && !all.some((f) => f.font === value.font)) all.unshift({ name: value.font, font: value.font, fontUrl: value.fontUrl ?? null });
  return (
    <div className={`font-list ${short ? 'short' : ''}`}>
      {all.map(({ name, font, fontUrl }) => (
        <button key={font} className={`font-row ${value?.font === font ? 'active' : ''}`} aria-disabled={disabled} onClick={() => !disabled && onPick({ font, fontUrl })} {...probeOn(() => probe({ font, fontUrl }))}>
          <span style={{ fontFamily: fontStack(font), fontSize: short ? 15 : 17 }}>{name}</span>{fontUrl && <span className="badge-own">eigene</span>}
        </button>
      ))}
    </div>
  );
}

// query: Zusatz für den Server (Kategorie, Hintergrund entfernen). onDone bekommt die Namen der neuen Dateien.
export function ImportButton({ target, query, accept, label, hint, busyLabel = 'Importiere …', onDone }) {
  const input = useRef();
  const [busy, setBusy] = useState(false);
  const [errors, setErrors] = useState([]);
  async function run(files) {
    if (!files.length) return;
    setBusy(true);
    try {
      const res = await useLibrary.getState().importFiles(target, files, query);
      setErrors(res.filter((r) => r.error).map((r) => r.error));
      onDone?.(res.filter((r) => r.ok).map((r) => r.ok));
    } catch (e) { setErrors([e.message]); }
    setBusy(false);
  }
  return (
    <>
      <button className="import-btn compact" onClick={() => input.current.click()} disabled={busy}
        onDragOver={(e) => { if (e.dataTransfer.types.includes('Files')) e.preventDefault(); }}
        onDrop={(e) => {
          if ([...e.dataTransfer.items].some((i) => i.webkitGetAsEntry?.()?.isDirectory)) return; // Ordner nimmt das Fenster (App.jsx) und macht eine Kategorie daraus
          e.preventDefault(); run([...e.dataTransfer.files]);
        }}>
        <Upload size={16} />
        <div><strong>{busy ? busyLabel : label}</strong><span>{hint}</span></div>
      </button>
      <input ref={input} type="file" multiple hidden accept={accept} onChange={(e) => { run([...e.target.files]); e.target.value = ''; }} />
      {errors.map((err) => <p key={err} className="error-text small">{err}</p>)}
    </>
  );
}
