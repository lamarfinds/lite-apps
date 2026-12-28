// Library: alle Bilder, Videos, Sticker, Animationen und Töne an einem Ort, nach Datum.
// Eigene Dateien, weitere Ordner und die bewegten Vorlagen.
import { WIN } from '../lib/system.js';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { create } from 'zustand';
import { Player, Thumbnail } from '@remotion/player';
import { ArrowLeft, AudioLines, Check, CheckSquare, ChevronDown, Download, Eraser, ExternalLink, FileText, Film, FolderInput, FolderOpen, FolderPlus, Images, PictureInPicture2, Play, Plus, Share, Sparkles, Star, Sticker, Trash2, X } from 'lucide-react';
import { api, fmtTime } from '../lib/api.js';
import { KINDS, dayLabel, downloadItem, take, useInVideo } from '../lib/sammlung.js';
import { useEditor, useUi } from '../state/store.js';
import { useLibrary } from '../state/library.js';
import { exportProject, running, useExport } from '../state/exports.js';
import { useHandy } from '../state/handy.js';
import { currentTime } from '../lib/player.js';
import { GRAPHICS } from '../remotion/Graphics.jsx';
import { Main } from '../remotion/Main.jsx';
import { GRAPHIC_DUR, graphic } from './EffectsPanel.jsx';
import { ColorRow } from './Inspector.jsx';
import { askConfirm } from './AskText.jsx';
import { SearchField } from './LibraryBits.jsx';
import { useStorage } from './Storage.jsx';
import { openTool } from './Werkzeuge.jsx';
import { UploadButton, chooseBereich, newBereich } from './Hochladen.jsx';
import { Pick, toast } from './ui.jsx';

export const useStock = create(() => ({ data: null, items: [], busy: false, error: null, open: null }));
const N = 60, NONE = {};
let turn = 0;
const place = { f: null, y: 0 };
const params = (f, from, shown = 0) => new URLSearchParams({ ...(f.bereich && { bereich: f.bereich }), ...(f.art && { art: f.art }), ...(f.q && { q: f.q }), ...(f.fav && { fav: 1 }), ...(f.reihe && { reihe: f.reihe }), ab: from, n: from ? N : Math.max(N, shown) });
async function load(f, more, keep) { // keep: Liste auffrischen, ohne dass sie beim Lesen zusammenschrumpft
  const mine = ++turn, from = more ? useStock.getState().items.length : 0;
  useStock.setState({ busy: true });
  try {
    const data = await api.get(`/api/sammlung?${params(f, from, keep ? useStock.getState().items.length : 0)}`);
    if (mine === turn) useStock.setState((s) => ({ data, items: more ? [...s.items, ...data.items.filter((i) => !s.items.some((o) => o.id === i.id))] : data.items, busy: false, error: null }));
  } catch (e) { if (mine === turn) useStock.setState({ busy: false, error: e.message }); }
}
const guard = (fn) => async (...a) => { try { return await fn(...a); } catch (e) { toast(e.message); } };
const setFav = guard(async (i) => {
  const fav = !i.fav, mark = (x) => (x?.id === i.id ? { ...x, fav } : x);
  useStock.setState((s) => ({ items: s.items.map(mark), open: mark(s.open) }));
  await api.put('/api/sammlung/fav', { id: i.id, on: fav });
});

// ---------- Kachel ----------
const ICON = { ton: AudioLines, video: Film, animation: Sparkles, datei: FileText };
const ending = (i) => (/\.(\w{1,5})$/.exec(i.id)?.[1] ?? 'Datei').toUpperCase();
const moveTo = async (list, bereich) => { const { ok } = await api.put('/api/sammlung/bereich', { ids: list.map((i) => i.id), bereich }); toast(`${ok === 1 ? 'Liegt' : `${ok} Teile liegen`} jetzt in „${bereich}“`); };
function Tile({ item: i, picked, onPick }) {
  const Icon = ICON[i.art], [bad, setBad] = useState(false), pic = i.klein && !bad; // bad: für diese Datei gibt es kein Vorschaubild
  return (
    <button className={`stock-tile ${i.art} ${picked ? 'picked' : ''}`} aria-pressed={onPick ? !!picked : undefined} title={i.name} onClick={() => (onPick ? onPick(i) : useStock.setState({ open: i }))}>
      {pic ? <img src={i.klein} alt="" loading="lazy" decoding="async" onLoad={(e) => e.currentTarget.classList.add('da')} onError={() => setBad(true)} /> : <span className="stock-paper">{i.art === 'ton' ? <AudioLines size={30} strokeWidth={1.5} /> : Icon ? <Icon size={30} strokeWidth={1.5} /> : <Images size={30} strokeWidth={1.5} />}{ending(i)}</span>}
      {Icon && pic && <span className="badge"><Icon size={11} />{i.duration ? ` ${fmtTime(i.duration)}` : i.art === 'datei' ? ` ${ending(i)}` : ''}</span>}
      {i.fav && <span className="stock-fav"><Star size={11} fill="currentColor" /></span>}
      {picked && <span className="stock-check"><Check size={15} strokeWidth={3} /></span>}
      <span className="stock-name">{i.name}</span>
    </button>
  );
}

// ---------- Ein Teil groß, mit allem, was man damit machen kann ----------
function Detail({ item: i, source, reload, own }) {
  const fern = useStorage((s) => s.info?.fern), canShare = useStorage((s) => s.info?.share);
  const [busy, setBusy] = useState(false);
  const big = ['bild', 'video'].includes(i.art), made = i.quelle === 'erstellt';
  const close = () => useStock.setState({ open: null });
  const move = guard(async () => { const b = await chooseBereich(i.bereich, own); if (!b || b === i.bereich) return; await moveTo([i], b); close(); reload(); });
  const look = guard(async () => { if (fern) return void window.open(i.url, '_blank'); await api.post('/api/sammlung/oeffnen', { id: i.id }); });
  const go = (fn) => guard(async () => { setBusy(true); try { await fn(); } finally { setBusy(false); } });
  const paper = i.art === 'datei', [bad, setBad] = useState(false), mine = made || i.quelle === 'dateien', file = i.id.slice(i.id.indexOf('/') + 1);
  const asSticker = go(async () => { if ((await take([i.id], 'sticker')).length) { close(); toast('Liegt jetzt bei deinen Stickern'); } });
  const remove = go(async () => {
    if (!(await askConfirm(`„${i.name}“ löschen?`, 'Die Datei kommt in den Papierkorb.'))) return;
    await api.del(`/api/sammlung?id=${encodeURIComponent(i.id)}`); close(); reload();
  });
  return (
    <div className="modal-backdrop" onMouseDown={(e) => e.target === e.currentTarget && close()}>
      <div className="modal stock-detail" role="dialog" aria-label={i.name}>
        <div className="modal-head"><h3 className="ellipsis" title={i.name}>{i.name}</h3><button className="icon-btn" onClick={() => setFav(i)} aria-pressed={i.fav} title={i.fav ? 'Aus Favoriten entfernen' : 'Zu Favoriten'}><Star size={18} fill={i.fav ? 'currentColor' : 'none'} /></button><button className="icon-btn" onClick={close} title="Schließen (Esc)"><X size={18} /></button></div>
        <div className={`stock-view ${['sticker', 'animation'].includes(i.art) ? 'checker' : ''}`}>
          {i.art === 'video' || /\.(webm|mp4|mov|m4v)$/i.test(i.id) ? <video src={i.url} controls={i.art === 'video'} autoPlay loop muted={i.art !== 'video'} playsInline /> : i.art === 'ton' ? <audio src={i.url} controls autoPlay /> : paper && (!i.klein || bad) ? <span className="stock-paper"><FileText size={54} strokeWidth={1.3} />{ending(i)}</span> : paper ? <img className="sheet" src={i.klein} alt={i.name} onError={() => setBad(true)} /> : <img src={i.url} alt={i.name} onError={(e) => { if (i.klein && !e.currentTarget.src.endsWith(i.klein)) e.currentTarget.src = i.klein; }} />}
        </div>
        <p className="muted small"><button className="link" onClick={move} title="In einen anderen Bereich legen">{i.bereich}</button> · {source} · {i.at ? new Date(i.at).toLocaleString('de-DE', { dateStyle: 'medium', timeStyle: 'short' }) : 'mitgeliefert'}{i.size ? ` · ${i.size < 1e6 ? `${Math.max(1, Math.round(i.size / 1e3))} KB` : `${(i.size / 1e6).toFixed(1).replace('.', ',')} MB`}` : ''}</p>
        {i.marke && <p className="stock-brand small">Im Namen steht eine Marke. Prüf vor dem Posten, ob das Bild okay ist.</p>}
        <div className="stock-acts">
          {paper ? <button className="btn primary" onClick={look}><ExternalLink size={16} /> Öffnen</button> : <button className="btn primary" disabled={busy} onClick={go(() => useInVideo([i]))}><Plus size={16} /> Ins Video</button>}
          {big && <button className="btn" disabled={busy} onClick={go(() => useInVideo([i], 'overlay'))} title="Liegt am Zeitzeiger über dem Video"><PictureInPicture2 size={16} /> Als Einblendung</button>}
          {i.art === 'bild' && <button className="btn" onClick={() => { close(); openTool('sticker', i); }}><Sticker size={16} /> Sticker daraus machen</button>}
          {i.art === 'bild' && !WIN && <button className="btn" onClick={() => { close(); openTool('frei', i); }}><Eraser size={16} /> Hintergrund entfernen</button>}
          {i.art === 'video' && <button className="btn" onClick={() => { close(); openTool('video', i); }}><Film size={16} /> Kleiner, Ton, GIF …</button>}
          {(i.art === 'animation' || i.art === 'sticker') && !['sticker', 'memes'].includes(i.quelle) && <button className="btn" disabled={busy} onClick={asSticker}><Sticker size={16} /> Zu meinen Stickern</button>}
          <button className="btn" onClick={move}><FolderInput size={16} /> Bereich ändern</button>
          <button className="btn" onClick={() => downloadItem(i)}><Download size={16} /> {fern ? 'Aufs Handy laden' : 'Sichern'}</button>
          {mine && !fern && <button className="btn" onClick={guard(() => (made ? api.post('/api/reveal', { file }) : api.post('/api/sammlung/oeffnen', { id: i.id, finder: true })))}><FolderOpen size={16} /> Im Finder zeigen</button>}
          {made && canShare && <button className="btn" onClick={guard(() => api.post('/api/share', { file }))}><Share size={16} /> Teilen</button>}
          {mine && <button className="btn danger" disabled={busy} onClick={remove}><Trash2 size={16} /> Löschen</button>}
        </div>
      </div>
    </div>
  );
}

// ---------- Bewegte Vorlagen: Logo, Rabattcode, Preis … ----------
const TEMPLATES = ['lfIntro', 'lfCode', ...Object.keys(GRAPHICS).filter((k) => GRAPHICS[k].group === 'lf' && !['lfIntro', 'lfCode', 'lfMark'].includes(k)), ...Object.keys(GRAPHICS).filter((k) => GRAPHICS[k].group !== 'lf')];
const stage = (clip, background = '#0a0a0a', format = '1:1') => ({ format, fps: 30, background, clips: [{ ...clip, start: 0 }] });
const lookFor = (key, clip) => ({ ...clip, x: 50, y: 50, scale: Math.min(0.86, Math.max(0.5, (clip.scale ?? 0.7) * 1.05)) });
function TemplateTile({ id }) {
  const props = useMemo(() => ({ project: stage(lookFor(id, graphic(id, 0, 3)), GRAPHICS[id].noDark || GRAPHICS[id].group === 'lf' ? '#0a0a0a' : '#26262b') }), [id]);
  return (
    <button className="stock-tile animation vorlage" title={GRAPHICS[id].label} onClick={() => useStock.setState({ open: { vorlage: id } })}>
      <span className="stock-mini"><Thumbnail component={Main} inputProps={props} compositionWidth={1080} compositionHeight={1080} durationInFrames={90} fps={30} frameToDisplay={55} style={{ width: '100%', height: '100%' }} /></span>
      <span className="stock-name">{GRAPHICS[id].label}</span>
    </button>
  );
}
function Template({ id }) {
  const g = GRAPHICS[id], [clip, setClip] = useState(() => lookFor(id, graphic(id, 0, GRAPHIC_DUR[id] ?? 3)));
  const [format, setFormat] = useState('9:16'), [back, setBack] = useState('#0a0a0a'), [job, setJob] = useState(null);
  const close = () => useStock.setState({ open: null });
  const set = (patch) => setClip((c) => ({ ...c, ...patch }));
  const project = useMemo(() => stage(clip, back, format), [clip, back, format]);
  const [w, h] = { '9:16': [1080, 1920], '1:1': [1080, 1080], '16:9': [1920, 1080] }[format];
  const name = `${g.label}${clip.code ? ` ${clip.code}` : ''}`;
  const insert = () => {
    const ed = useEditor.getState(), mine = graphic(id, currentTime(), clip.duration), { start, x, y, scale, id: _, ...look } = clip;
    ed.addClips([{ ...mine, ...look }]); ed.select(mine.id); close(); useUi.setState({ tab: 'editor' }); toast(`„${g.label}“ liegt im Video`);
  };
  const film = () => { if (running(useExport.getState().job)) return toast('Es wird gerade schon ein Video gespeichert. Warte kurz, bis es fertig ist.'); exportProject({ ...project, title: name, clips: project.clips }); close(); toast('Wird als Video gespeichert. Es liegt danach unter „Fertige Videos“.'); };
  const sticker = guard(async () => {
    setJob(0);
    try {
      const { id: jobId } = await api.post('/api/vorlage/sticker', { clip: { ...clip, x: 50, y: 50 }, name });
      for (;;) {
        const j = await api.get(`/api/export/${jobId}`);
        if (j.status === 'error') throw new Error(j.error);
        if (j.status === 'done') break;
        setJob(j.progress ?? 0);
        await new Promise((r) => setTimeout(r, 500));
      }
      close(); toast('Liegt jetzt bei deinen Stickern unter „Animationen“');
    } finally { setJob(null); }
  });
  return (
    <div className="modal-backdrop" onMouseDown={(e) => e.target === e.currentTarget && close()}>
      <div className="modal stock-detail vorlage" role="dialog" aria-label={g.label}>
        <div className="modal-head"><h3 className="ellipsis">{g.label}</h3><button className="icon-btn" onClick={close} title="Schließen (Esc)"><X size={18} /></button></div>
        <div className="stock-view"><Player key={format} component={Main} inputProps={{ project }} durationInFrames={Math.max(1, Math.round(clip.duration * 30))} compositionWidth={w} compositionHeight={h} fps={30} autoPlay loop acknowledgeRemotionLicense numberOfSharedAudioTags={0} style={{ height: '100%', aspectRatio: `${w} / ${h}`, maxWidth: '100%', borderRadius: 14, overflow: 'hidden' }} /></div>
        <div className="stock-form">
          {g.fields.filter(([k]) => !g.chat || k !== 'text').map(([key, label, options]) => (options
            ? <Pick key={key} label={label} value={clip[key] ?? ''} options={options} onChange={(v) => set({ [key]: v })} />
            : <label key={key} className="field"><span>{label}</span>{/Zeile/.test(label) && !/darunter/.test(label) ? <textarea className="text-edit" rows={2} value={clip[key] ?? ''} onChange={(e) => set({ [key]: e.target.value })} /> : <input className="text-input" value={clip[key] ?? ''} onChange={(e) => set({ [key]: e.target.value })} />}</label>))}
          <label className="field"><span>Dauer<em>{clip.duration.toFixed(1).replace('.', ',')} s</em></span><input type="range" min={1.5} max={10} step={0.5} value={clip.duration} onChange={(e) => set({ duration: Number(e.target.value) })} /></label>
          <label className="field"><span>Größe<em>{Math.round(clip.scale * 100)} %</em></span><input type="range" min={0.3} max={1.2} step={0.02} value={clip.scale} onChange={(e) => set({ scale: Number(e.target.value) })} /></label>
          {!g.noColors && <ColorRow label={g.colorLabels?.[0] ?? 'Farbe 1'} value={clip.color ?? g.c1} onChange={(color) => set({ color })} />}
          {!g.noColors && g.colorLabels?.length !== 1 && <ColorRow label={g.colorLabels?.[1] ?? 'Farbe 2'} value={clip.color2 ?? g.c2} onChange={(color2) => set({ color2 })} />}
          <ColorRow label="Hintergrund im Video" value={back} onChange={setBack} />
          <Pick label="Format" value={format} options={[['9:16', 'Hoch'], ['1:1', 'Quadrat'], ['16:9', 'Quer']]} onChange={setFormat} />
        </div>
        <div className="stock-acts">
          <button className="btn primary" onClick={insert}><Plus size={16} /> Ins Video</button>
          <button className="btn" onClick={film}><Film size={16} /> Als Video speichern</button>
          <button className="btn" onClick={sticker} disabled={job !== null} style={job !== null ? { '--teil': `${Math.max(4, Math.round(job * 100))}%` } : undefined} data-teil={job !== null || undefined} title="Durchsichtig, liegt danach bei deinen Stickern"><Sticker size={16} /> {job === null ? 'Als Sticker speichern' : `Speichert … ${Math.round(job * 100)} %`}</button>
        </div>
      </div>
    </div>
  );
}

// ---------- Alben: jeder Bereich mit seinem neuesten Bild ----------
const FACE = { Töne: AudioLines, Dokumente: FileText, CTAs: Film };
function Albums({ list, open, more }) {
  const small = useHandy((s) => s.small), [all, setAll] = useState(false), many = !small && list.length > 9;
  return (
    <div className={`albums ${all ? 'all' : ''}`}>
      {(many && !all ? list.slice(0, 9) : list).map((b) => { const Icon = b.icon ?? FACE[b.name] ?? Images; return <button key={b.name} className="album" onClick={() => open(b)}><span className={`album-face ${/Sticker|Logos|Memes/.test(b.name) ? 'ganz' : ''}`}>{b.bild ? <img src={b.bild} alt="" loading="lazy" onError={(e) => e.currentTarget.remove()} /> : null}<Icon size={24} strokeWidth={1.6} /></span><strong>{b.name}</strong><em>{b.weg ? 'Ordner fehlt' : b.count.toLocaleString('de-DE')}</em></button>; })}
      {many && !all && <button className="album" onClick={() => setAll(true)}><span className="album-face"><ChevronDown size={24} /></span><strong>Alle zeigen</strong><em>{list.length}</em></button>}
      {more}
    </div>
  );
}

// ---------- Seite ----------
export default function Sammlung() {
  const f = useUi((s) => s.stock) ?? NONE;
  const { data, items, busy, error, open } = useStock();
  const [query, setQuery] = useState(f.q ?? '');
  const [picking, setPicking] = useState(null); // null oder ausgewählte Teile
  const fern = useStorage((s) => s.info?.fern), small = useHandy((s) => s.small);
  const set = (patch) => useUi.setState({ stock: { ...f, ...patch } });
  const end = useRef(), page = useRef();
  const reload = () => load(f, false, true);
  useEffect(() => { const t = setTimeout(() => { if ((f.q ?? '') !== query.trim()) set({ q: query.trim() }); }, 250); return () => clearTimeout(t); }, [query]);
  // Zurück aus einem anderen Bereich: gleiche Liste, gleiche Stelle
  useLayoutEffect(() => { const el = page.current; if (place.f === f) el.scrollTop = place.y; return () => { place.f = useUi.getState().stock ?? NONE; place.y = el.scrollTop; }; }, []);
  const first = useRef(true);
  useEffect(() => { const back = first.current && place.f === f && !!useStock.getState().items.length; first.current = false; if (back) return void reload(); if (f.quelle !== 'vorlagen') load(f); page.current?.scrollTo(0, 0); }, [f.quelle, f.bereich, f.art, f.q, f.fav, f.reihe]);
  useEffect(() => { setQuery(f.q ?? ''); }, [f.bereich, f.quelle]);
  useEffect(() => { // neue Dateien erscheinen von selbst
    let t; const soon = () => { clearTimeout(t); t = setTimeout(reload, 400); };
    window.addEventListener('cf-neu', soon); window.addEventListener('focus', soon);
    return () => { clearTimeout(t); window.removeEventListener('cf-neu', soon); window.removeEventListener('focus', soon); };
  }, [f]);
  const more = !!data && items.length < data.total;
  useEffect(() => {
    if (!more || busy) return;
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) load(f, true); }, { rootMargin: '900px' });
    if (end.current) io.observe(end.current);
    return () => io.disconnect();
  }, [more, busy, items.length]);
  useEffect(() => { const esc = (e) => { if (e.key === 'Escape' && !document.querySelector('.ask')) useStock.setState({ open: null }); }; window.addEventListener('keydown', esc); return () => window.removeEventListener('keydown', esc); }, []);

  const sources = data?.quellen ?? [], nameOf = Object.fromEntries(sources.map((s) => [s.id, s.name]));
  const albums = (data?.bereiche ?? []), own = albums.filter((b) => b.eigen).map((b) => b.name), start = !f.bereich && !f.quelle && !f.fav && !f.q && !f.art;
  const templates = f.quelle === 'vorlagen' || (!f.bereich && !f.quelle && f.art === 'animation' && !f.fav);
  const q = (f.q ?? '').toLowerCase(), shownTemplates = templates ? TEMPLATES.filter((k) => GRAPHICS[k].label.toLowerCase().includes(q)) : [];
  const groups = useMemo(() => {
    if (f.reihe === 'name') return [['', items]];
    const out = [];
    for (const i of items) { const l = dayLabel(i.at); if (out.at(-1)?.[0] === l) out.at(-1)[1].push(i); else out.push([l, [i]]); }
    return out;
  }, [items, f.reihe]);
  const current = sources.find((s) => s.extra && s.name === f.bereich), album = albums.find((b) => b.name === f.bereich);
  const drop = guard(async () => { if (!(await askConfirm(`Bereich „${f.bereich}“ auflösen?`, 'Die Dateien bleiben. Du findest sie danach unter „Sonstiges“ oder in ihrem alten Bereich.', 'Auflösen'))) return; await api.del(`/api/sammlung/bereich?name=${encodeURIComponent(f.bereich)}`); set({ bereich: '' }); });
  const addBereich = guard(async () => { const name = await newBereich(); if (name) { set({ bereich: name }); toast(`„${name}“ ist angelegt. Lade etwas hinein oder verschiebe Teile dorthin.`); } });
  const addFolder = guard(async () => { if ((await api.post('/api/sammlung/ordner')).ok) { toast('Ordner ist dabei. Die App liest dort nur.'); reload(); } });
  const dropFolder = guard(async () => { await api.del(`/api/sammlung/ordner/${current.extra}`); set({ bereich: '' }); toast('Ordner wird nicht mehr gezeigt. Die Dateien darin bleiben.'); });
  const pick = (i) => setPicking((p) => (p.some((x) => x.id === i.id) ? p.filter((x) => x.id !== i.id) : [...p, i]));
  const act = (fn) => guard(async () => { const list = picking; setPicking(null); await fn(list); });
  return (
    <main className="stock-page" ref={page}>
      {(f.bereich || f.quelle === 'vorlagen' || f.fav) && (
        <div className="stock-title">
          <button className="icon-btn raised" onClick={() => set({ bereich: '', quelle: '', fav: false, art: '', q: '' })} title="Zur ganzen Library"><ArrowLeft size={18} /></button>
          <h2>{f.quelle === 'vorlagen' ? 'Bewegte Vorlagen' : f.bereich || 'Favoriten'}</h2>
          {album?.eigen && <button className="btn small" onClick={drop}>Auflösen</button>}
          {current && !fern && <button className="btn small" onClick={dropFolder} title="Der Ordner bleibt auf dem Mac, er wird hier nur nicht mehr gezeigt">Nicht mehr zeigen</button>}
        </div>
      )}
      {f.quelle !== 'vorlagen' && <div className="stock-head">
        <SearchField value={query} onChange={setQuery} placeholder={f.bereich ? `„${f.bereich}“ durchsuchen` : data ? `${albums.reduce((n, s) => n + s.count, 0).toLocaleString('de-DE')} Teile durchsuchen` : 'Suchen'} />
        <button className={`icon-btn raised ${f.fav ? 'on' : ''}`} aria-pressed={!!f.fav} onClick={() => set({ fav: !f.fav, quelle: '' })} title="Nur Favoriten"><Star size={16} fill={f.fav ? 'currentColor' : 'none'} /></button>
        <button className={`icon-btn raised plain ${picking ? 'on' : ''}`} aria-pressed={!!picking} onClick={() => setPicking(picking ? null : [])} title="Mehrere auswählen"><CheckSquare size={16} /></button>
        <select value={f.reihe ?? 'neu'} onChange={(e) => set({ reihe: e.target.value })} aria-label="Reihenfolge"><option value="neu">Neueste zuerst</option><option value="alt">Älteste zuerst</option><option value="name">Name A bis Z</option></select>
        <UploadButton bereich={current ? '' : f.bereich} />
      </div>}
      {start && data && <Albums list={[...albums.filter((b) => b.count || b.eigen), { name: 'Bewegte Vorlagen', count: TEMPLATES.length, icon: Sparkles, vorlagen: true }]} open={(b) => set(b.vorlagen ? { quelle: 'vorlagen', art: '', fav: false } : { bereich: b.name })}
        more={<>{<button className="album" onClick={addBereich}><span className="album-face new"><Plus size={24} /></span><strong>Neuer Bereich</strong><em>eigener Name</em></button>}{!fern && globalThis.navigator?.userAgent.includes('Electron') && <button className="album" onClick={addFolder} title="Einen eigenen Ordner zeigen, z. B. mit alten Logo-Videos. Die App liest dort nur."><span className="album-face new"><FolderPlus size={24} /></span><strong>Ordner zeigen</strong></button>}</>} />}
      {f.quelle !== 'vorlagen' && <div className="stock-chips kinds" role="radiogroup" aria-label="Was">{KINDS.filter(([k]) => !k || data?.kinds[k] || f.art === k || (k === 'animation' && !f.bereich)).map(([k, l]) => <button key={k} role="radio" aria-checked={(f.art ?? '') === k} onClick={() => set({ art: k })}>{l}</button>)}</div>}
      {error && <p className="error-text">{error}</p>}
      {shownTemplates.length > 0 && <section>{f.quelle !== 'vorlagen' && <h2>Bewegte Vorlagen</h2>}<div className="stock-grid">{shownTemplates.map((k) => <TemplateTile key={k} id={k} />)}</div></section>}
      {f.quelle !== 'vorlagen' && groups.map(([label, list], n) => (
        <section key={label || n}>{label && <h2>{label}</h2>}<div className="stock-grid">{list.map((i) => <Tile key={i.id} item={i} picked={picking?.some((x) => x.id === i.id)} onPick={picking && pick} />)}</div></section>
      ))}
      {f.quelle !== 'vorlagen' && busy && !items.length && <div className="stock-grid" aria-hidden>{Array.from({ length: 12 }, (_, n) => <span key={n} className="ghost" style={{ animationDelay: `${n * 60}ms` }} />)}</div>}
      {f.quelle !== 'vorlagen' && <div ref={end} className="stock-end muted small">{busy && !items.length ? '' : more ? 'Lädt weitere …' : !items.length && !shownTemplates.length ? (f.fav ? 'Noch keine Favoriten. Tipp bei einem Teil auf den Stern.' : f.q ? `Nichts zu „${f.q}“ gefunden.` : f.bereich ? 'Hier liegt noch nichts. Lade etwas hoch oder verschiebe Teile hierher.' : 'Hier liegt noch nichts.') : ''}</div>}
      {picking && (
        <div className="stock-bar">
          <span>{picking.length ? <>{picking.length}<i> ausgewählt</i></> : 'Tippe Teile an'}</span>
          <button className="btn primary" disabled={!picking.length} onClick={act((l) => useInVideo(l))}><Plus size={16} /> Ins Video</button>
          <button className="btn" disabled={!picking.some((i) => i.art !== 'ton' && i.art !== 'video')} onClick={act(async (l) => { const n = (await take(l.filter((i) => i.art !== 'ton' && i.art !== 'video').map((i) => i.id), 'sticker')).length; if (n) toast(`${n === 1 ? '1 Sticker liegt' : `${n} Sticker liegen`} bei deinen Stickern`); })}><Sticker size={16} /> {small ? 'Sticker' : 'Zu meinen Stickern'}</button>
          <button className="btn" disabled={!picking.length} title="In einen Bereich legen" onClick={guard(async () => { const list = picking, b = await chooseBereich(f.bereich, own); if (!b) return; setPicking(null); await moveTo(list, b); reload(); })}><FolderInput size={16} /> {small ? '' : 'Bereich'}</button>
          <button className="icon-btn" onClick={() => setPicking(null)} title="Auswahl beenden"><X size={17} /></button>
        </div>
      )}
      {open?.vorlage ? <Template key={open.vorlage} id={open.vorlage} /> : open && <Detail item={open} source={nameOf[open.quelle] ?? ''} reload={reload} own={own} />}
    </main>
  );
}
