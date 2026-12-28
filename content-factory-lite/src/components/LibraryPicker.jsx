// Die Library dort, wo man sie braucht: als Fenster im Editor (antippen oder in die Zeitleiste ziehen) und als Auswahl
// in Slideshow, Werkzeugen und Bildfeldern. Überall dieselben Dateien, geordnet nach Abteilung und Bereich.
import { useEffect, useRef, useState } from 'react';
import { create } from 'zustand';
import { AudioLines, FileText, Film, Images, Loader2, Sparkles, Upload, X } from 'lucide-react';
import { api, fmtTime } from '../lib/api.js';
import { KINDS, take, useInVideo } from '../lib/sammlung.js';
import { useUi } from '../state/store.js';
import { SearchField } from './LibraryBits.jsx';
import { openUpload } from './Hochladen.jsx';
import { useStock } from './Sammlung.jsx';
import { toast } from './ui.jsx';

const ICON = { ton: AudioLines, video: Film, animation: Sparkles, datei: FileText };
const TYPE = { bild: 'image', video: 'video', sticker: 'image', animation: 'image', ton: 'audio' };
const ending = (i) => (/\.(\w{1,5})$/.exec(i.id)?.[1] ?? '').toUpperCase();
export const isPdf = (i) => /\.pdf$/i.test(i.id);

function Tile({ item: i, onPick, busy, drag }) {
  const [bad, setBad] = useState(false), Icon = ICON[i.art] ?? Images, pic = i.klein && !bad;
  return (
    <button className={`lib-tile ${i.art}`} title={i.name} disabled={busy} draggable={(drag && !!TYPE[i.art]) || undefined}
      onDragStart={(e) => { const item = { type: TYPE[i.art], library: { id: i.id, art: i.art } }; e.dataTransfer.setData('application/x-cf', JSON.stringify(item)); e.dataTransfer.setData(`application/x-cf-${item.type}`, '1'); e.dataTransfer.effectAllowed = 'copy'; }}
      onClick={() => onPick(i)}>
      <span className="lib-face">{pic ? <img src={i.klein} alt="" loading="lazy" onError={() => setBad(true)} /> : <><Icon size={24} strokeWidth={1.5} />{ending(i)}</>}
        {busy && <Loader2 size={20} className="spin" />}
        {pic && (i.duration || i.art === 'datei') && <span className="badge">{i.duration ? fmtTime(i.duration) : ending(i)}</span>}</span>
      <span className="lib-name">{i.name}</span>
    </button>
  );
}

// arts: welche Abteilungen erlaubt sind (leer = alle)
export function LibraryGrid({ arts, onPick, drag, remember, extra }) {
  const kept = useUi((s) => (remember && s.libPanel) || null), [own, setOwn] = useState({}), f = kept ?? own;
  const set = (patch) => (remember ? useUi.setState((s) => ({ libPanel: { ...s.libPanel, ...patch } })) : setOwn((o) => ({ ...o, ...patch })));
  const [q, setQ] = useState(''), [data, setData] = useState(null), [items, setItems] = useState([]), [error, setError] = useState(null), [busy, setBusy] = useState(null);
  const end = useRef(), turn = useRef(0), loading = useRef(false);
  const load = async (more) => {
    const mine = ++turn.current; loading.current = true;
    try {
      const d = await api.get(`/api/sammlung?${new URLSearchParams({ art: f.art || (arts ?? []).join(), ...(f.bereich && { bereich: f.bereich }), ...(q.trim() && { q: q.trim() }), ab: more ? items.length : 0, n: 48 })}`);
      if (mine !== turn.current) return;
      setData(d); setError(null); setItems((l) => (more ? [...l, ...d.items.filter((i) => !l.some((o) => o.id === i.id))] : d.items));
    } catch (e) { if (mine === turn.current) setError(e.message); } finally { if (mine === turn.current) loading.current = false; }
  };
  useEffect(() => { const t = setTimeout(load, q ? 220 : 0); return () => clearTimeout(t); }, [q, f.art, f.bereich]);
  useEffect(() => { let t; const soon = () => { clearTimeout(t); t = setTimeout(load, 400); }; window.addEventListener('cf-neu', soon); return () => { clearTimeout(t); window.removeEventListener('cf-neu', soon); }; }, [q, f.art, f.bereich]);
  const more = !!data && items.length < data.total;
  useEffect(() => {
    if (!more || !end.current) return;
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting && !loading.current) load(true); }, { rootMargin: '500px' });
    io.observe(end.current);
    return () => io.disconnect();
  }, [more, items.length]);
  const kinds = KINDS.filter(([k]) => !k || ((!arts || arts.includes(k)) && (data?.kinds[k] || f.art === k)));
  const pick = async (i) => { setBusy(i.id); try { await onPick(i); } catch (e) { toast(e.message); } finally { setBusy(null); } };
  return (
    <div className="lib-grid-box">
      <div className="lib-head"><SearchField value={q} onChange={setQ} placeholder="Suchen" />
        <select value={f.bereich ?? ''} onChange={(e) => set({ bereich: e.target.value })} aria-label="Bereich"><option value="">Alle Bereiche</option>{(data?.bereiche ?? []).filter((b) => b.count || b.name === f.bereich).map((b) => <option key={b.name} value={b.name}>{b.name} ({b.count})</option>)}</select>{extra}</div>
      <div className="chips lib-kinds" role="radiogroup" aria-label="Abteilung">{kinds.map(([k, l]) => <button key={k} role="radio" aria-checked={(f.art ?? '') === k} className={(f.art ?? '') === k ? 'active' : ''} onClick={() => set({ art: k })}>{l}</button>)}</div>
      {error && <p className="error-text small">{error}</p>}
      <div className="lib-grid">{items.map((i) => <Tile key={i.id} item={i} onPick={pick} busy={busy === i.id} drag={drag} />)}</div>
      {data && !items.length && <p className="muted small">{q ? `Nichts zu „${q}“ gefunden.` : 'Hier liegt noch nichts.'}</p>}
      <div ref={end} className="lib-end muted small">{more ? 'Lädt weitere …' : ''}</div>
    </div>
  );
}

// Im Editor: Bilder und Videos ans Ende, Sticker und Töne an den Zeitzeiger, PDFs als Bild ihrer ersten Seite
export function LibraryPanel() {
  const input = useRef();
  const use = async (i) => {
    if (i.art === 'datei' && !isPdf(i)) { useUi.setState({ tab: 'library', stock: {} }); useStock.setState({ open: i }); return; }
    await useInVideo([i]);
  };
  return (
    <>
      <input ref={input} type="file" hidden multiple onChange={(e) => { openUpload(e.target.files); e.target.value = ''; }} />
      <LibraryGrid onPick={use} drag remember extra={<button className="icon-btn raised" title="Eigene Dateien in die Library laden" onClick={() => input.current.click()}><Upload size={16} /></button>} />
    </>
  );
}

// Etwas aus der Library, das in die Zeitleiste oder auf ein Bildfeld gezogen wurde: so, wie der Editor es kennt
export async function fromLibrary({ id, art }) {
  const [m] = await take([id], art === 'ton' ? 'ton' : ['sticker', 'animation'].includes(art) ? 'sticker' : 'medien');
  return m && (art === 'ton' ? { type: 'audio', url: m.url, name: m.name, duration: m.duration } : m);
}

const usePicker = create(() => ({ pick: null }));
// Öffnet die Library als Auswahl. Liefert das Teil oder null.
export const pickFromLibrary = (arts, title = 'Aus der Library') => new Promise((resolve) => usePicker.setState({ pick: { arts, title, resolve } }));
export function LibraryDialog() {
  const pick = usePicker((s) => s.pick);
  if (!pick) return null;
  const done = (i) => { usePicker.setState({ pick: null }); pick.resolve(i); };
  return (
    <div className="modal-backdrop" onMouseDown={(e) => e.target === e.currentTarget && done(null)} onKeyDown={(e) => { if (e.key === 'Escape') { e.stopPropagation(); done(null); } }}>
      <div className="modal lib-modal" role="dialog" aria-label={pick.title}>
        <div className="modal-head"><h3>{pick.title}</h3><button className="icon-btn" onClick={() => done(null)} title="Schließen (Esc)" autoFocus><X size={18} /></button></div>
        <LibraryGrid arts={pick.arts} onPick={done} />
      </div>
    </div>
  );
}
