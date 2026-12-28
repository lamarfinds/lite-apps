// Werkzeuge: kleine Helfer rund ums Video. Alles rechnet auf diesem Gerät oder auf dem Mac, nichts wird hochgeladen.
import { WIN } from '../lib/system.js';
import { useEffect, useMemo, useRef, useState } from 'react';
import { create } from 'zustand';
import qrcode from 'qrcode-generator';
import { ArrowLeft, AudioLines, Captions, Check, Download, Eraser, FileVideo, ImageDown, Images, Loader2, Plus, QrCode, Scale, Sparkles, Sticker, Upload, X } from 'lucide-react';
import { api, fmtTime } from '../lib/api.js';
import { saveBlob, take } from '../lib/sammlung.js';
import { FONTS, STICKER, compose, loadImage, onBackground, prepare, toBlob } from '../lib/sticker.js';
import { triggerSticker, useLibrary } from '../state/library.js';
import { useEditor, useUi } from '../state/store.js';
import { newProject } from '../state/projects.js';
import { captionsOf } from '../state/captions.js';
import { createCaptions, useCaptionJob } from './CaptionsPanel.jsx';
import { ColorRow } from './Inspector.jsx';
import { usePauses } from './Pauses.jsx';
import { Pick, Seg, toast } from './ui.jsx';
import { pickFromLibrary } from './LibraryPicker.jsx';
import { RechtTool } from './Recht.jsx';

const useTool = create(() => ({ item: null, n: 0 })); // Teil aus der Library, mit dem das Werkzeug anfangen soll
export const openTool = (tool, item = null) => { useTool.setState((s) => ({ item, n: s.n + 1 })); useUi.setState({ tab: 'tools', tool }); };
const takeItem = () => { const { item } = useTool.getState(); useTool.setState({ item: null }); return item; };
const PHOTO = 'image/*,.heic,.heif';
const plainName = (n) => n.replace(/\.[^.]+$/, '').trim() || 'Bild';

// Hintergrund weg. quelle = Datei oder Teil aus der Library, zurück kommt ein PNG
async function cutOut(quelle) {
  const file = quelle instanceof Blob, res = await fetch(`/api/werkzeug/frei?${new URLSearchParams(file ? { name: quelle.name } : { id: quelle.id })}`, file ? { method: 'POST', headers: { 'Content-Type': 'application/octet-stream' }, body: quelle } : { method: 'POST' });
  if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || 'Hintergrund konnte nicht entfernt werden.');
  return res.blob();
}
const showable = (q) => (q instanceof Blob ? URL.createObjectURL(q) : /\.hei[cf]$/i.test(q.id) ? q.klein : q.url);
const toFile = (blob, name) => new File([blob], name, { type: blob.type });
async function saveSticker(blob, name) {
  const lib = useLibrary.getState(), before = new Set(lib.stickers.map((s) => s.id));
  const [r] = await lib.importFiles('stickers', [toFile(blob, `${name}.png`)], '?category=Eigene');
  if (r?.error) throw new Error(r.error);
  return useLibrary.getState().stickers.find((s) => !before.has(s.id));
}
const inVideo = (sticker) => { if (sticker) { useUi.setState({ tab: 'editor' }); triggerSticker(sticker); } };

// Bild holen: Datei, Kamera (Handy) oder aus der Library
function Source({ accept = PHOTO, multiple, onFiles, art, onItem, label, hint, busy }) {
  const input = useRef(), [list, setList] = useState([]);
  useEffect(() => { api.get(`/api/sammlung?art=${art}&n=24`).then((d) => setList(d.items)).catch(() => {}); }, [art]);
  return (
    <div className="tool-source" onDragOver={(e) => { if (e.dataTransfer.types.includes('Files')) e.preventDefault(); }} onDrop={(e) => { e.preventDefault(); onFiles([...e.dataTransfer.files]); }}>
      <button className="import-btn" onClick={() => input.current.click()} disabled={busy}>{busy ? <Loader2 size={18} className="spin" /> : <Upload size={18} />}<div><strong>{busy ? 'Wird geladen …' : label}</strong><span>{hint}</span></div></button>
      <input ref={input} type="file" hidden multiple={multiple} accept={accept} onChange={(e) => { onFiles([...e.target.files]); e.target.value = ''; }} />
      {list.length > 0 && <><h4 className="section-title">Oder aus der Library<button className="btn small" disabled={busy} onClick={async () => { const i = await pickFromLibrary(art === 'bild' ? ['bild', 'sticker'] : [art]); if (i) onItem(i); }}>Alle zeigen</button></h4><div className="tool-strip">{list.map((i) => <button key={i.id} title={i.name} disabled={busy} onClick={() => onItem(i)}><img src={i.klein} alt={i.name} loading="lazy" />{i.duration ? <span className="badge">{fmtTime(i.duration)}</span> : null}</button>)}</div></>}
    </div>
  );
}

// ---------- Sticker-Ersteller ----------
function StickerMaker() {
  const [src, setSrc] = useState(null); // { name, quelle }
  const [cut, setCut] = useState(!WIN), [base, setBase] = useState(null), [busy, setBusy] = useState(false), [error, setError] = useState(null);
  const [o, setO] = useState(STICKER), set = (patch) => setO((x) => ({ ...x, ...patch }));
  const view = useRef(), made = useRef(), cache = useRef(new Map());
  const start = (quelle) => { if (!quelle) return; cache.current = new Map(); setSrc({ quelle, name: plainName(quelle.name) }); setBase(null); setError(null); };
  useEffect(() => { start(takeItem()); }, []);
  useEffect(() => {
    if (!src) return;
    let off = false;
    (async () => {
      setBusy(true); setError(null);
      try {
        if (!cache.current.has(cut)) {
          const url = cut ? URL.createObjectURL(await cutOut(src.quelle)) : showable(src.quelle);
          cache.current.set(cut, prepare(await loadImage(url)));
        }
        if (!off) setBase(cache.current.get(cut));
      } catch (e) { if (!off) { setError(e.message); if (cut) setCut(false); } }
      if (!off) setBusy(false);
    })();
    return () => { off = true; };
  }, [src, cut]);
  useEffect(() => {
    if (!base) return;
    const id = requestAnimationFrame(async () => {
      if (o.text) await document.fonts.load(`800 40px "${o.schrift}"`).catch(() => {});
      const c = compose(base, o), v = view.current;
      if (!v) return;
      made.current = c; v.width = c.width; v.height = c.height; v.getContext('2d').drawImage(c, 0, 0);
    });
    return () => cancelAnimationFrame(id);
  }, [base, o]);
  const save = (then) => async () => { try { setBusy(true); await then(await toBlob(made.current), src.name); } catch (e) { toast(e.message); } finally { setBusy(false); } };
  if (!src) return <Source label="Foto wählen" hint="JPG, PNG, WebP oder HEIC" onFiles={([f]) => start(f)} art="bild" onItem={start} />;
  return (
    <div className="tool-split">
      <div className="tool-view checker">{base ? <canvas ref={view} /> : null}{busy && <span className="tool-wait"><Loader2 size={18} className="spin" /> {cut && !base ? 'Hintergrund wird entfernt …' : 'Einen Moment …'}</span>}</div>
      <div className="tool-form">
        {error && <p className="error-text small">{error}</p>}
        {!WIN && <label className="field toggle"><input type="checkbox" checked={cut} onChange={(e) => setCut(e.target.checked)} /><span>Hintergrund entfernen</span></label>}
        <label className="field"><span>Rand<em>{o.rand ? o.rand : 'ohne'}</em></span><input type="range" min={0} max={50} value={o.rand} onChange={(e) => set({ rand: Number(e.target.value) })} /></label>
        <ColorRow label="Farbe vom Rand" value={o.randFarbe} onChange={(randFarbe) => set({ randFarbe })} />
        <label className="field toggle"><input type="checkbox" checked={o.schatten} onChange={(e) => set({ schatten: e.target.checked })} /><span>Schatten</span></label>
        <label className="field"><span>Drehen<em>{o.dreh}°</em></span><input type="range" min={-30} max={30} value={o.dreh} onChange={(e) => set({ dreh: Number(e.target.value) })} /></label>
        <label className="field"><span>Text (leer = ohne)</span><textarea className="text-edit" rows={2} maxLength={80} value={o.text} placeholder="z. B. NEU" onChange={(e) => set({ text: e.target.value })} /></label>
        {o.text.trim() && <>
          <Pick label="Schrift" value={o.schrift} options={FONTS} onChange={(schrift) => set({ schrift })} />
          <Pick label="Wo" value={o.ort} options={[['oben', 'Oben'], ['mitte', 'Mitte'], ['unten', 'Unten']]} onChange={(ort) => set({ ort })} />
          <label className="field"><span>Größe vom Text<em>{Math.round(o.gross * 100)} %</em></span><input type="range" min={0.5} max={2} step={0.05} value={o.gross} onChange={(e) => set({ gross: Number(e.target.value) })} /></label>
          <ColorRow label="Farbe vom Text" value={o.textFarbe} onChange={(textFarbe) => set({ textFarbe })} />
        </>}
      </div>
      <div className="tool-acts">
        <button className="btn primary" disabled={!base || busy} onClick={save(async (b, n) => { await saveSticker(b, n); toast('Liegt jetzt bei deinen Stickern unter „Eigene“'); })}><Sticker size={16} /> Sticker speichern</button>
        <button className="btn" disabled={!base || busy} onClick={save(async (b, n) => inVideo(await saveSticker(b, n)))}><Plus size={16} /> Ins Video</button>
        <button className="btn" disabled={!base || busy} onClick={save(async (b, n) => saveBlob(b, `${n} Sticker.png`))}><Download size={16} /> Sichern</button>
        <button className="btn ghost" onClick={() => { setSrc(null); setBase(null); setO(STICKER); setCut(!WIN); }}>Anderes Foto</button>
      </div>
    </div>
  );
}

// ---------- Hintergrund entfernen, auch mehrere auf einmal ----------
function CutTool() {
  const [list, setList] = useState([]); // { id, name, url, img, error }
  const [back, setBack] = useState('ohne'), [color, setColor] = useState('#ffffff'), [pic, setPic] = useState(null), input = useRef();
  const add = (items) => {
    const fresh = items.map((quelle, i) => ({ key: `${Date.now()}-${i}`, name: plainName(quelle.name), quelle }));
    setList((l) => [...fresh, ...l]);
    (async () => { // nacheinander: das Freistellen lastet den Mac allein schon aus
      for (const f of fresh) {
        const patch = await cutOut(f.quelle).then(async (b) => { const url = URL.createObjectURL(b); return { url, img: await loadImage(url) }; }).catch((e) => ({ error: e.message }));
        setList((l) => l.map((x) => (x.key === f.key ? { ...x, ...patch } : x)));
      }
    })();
  };
  useEffect(() => { const i = takeItem(); if (i) add([i]); }, []);
  const ready = list.filter((x) => x.img), behind = back === 'farbe' ? color : back === 'bild' ? pic?.img : null;
  const render = async (x) => (behind ? toBlob(onBackground(x.img, behind), 'image/jpeg') : (await fetch(x.url)).blob());
  const ext = behind ? 'jpg' : 'png';
  const all = (fn) => async () => { try { await fn(await Promise.all(ready.map(async (x) => [await render(x), x.name]))); } catch (e) { toast(e.message); } };
  return (
    <div className="tool-stack">
      <Source multiple label="Fotos wählen" hint="Eins oder viele auf einmal" onFiles={add} art="bild" onItem={(i) => add([i])} />
      {list.length > 0 && <>
        <Seg label="Neuer Hintergrund" value={back} onChange={(b) => { setBack(b); if (b === 'bild' && !pic) input.current.click(); }} options={[['ohne', 'Durchsichtig'], ['farbe', 'Farbe'], ['bild', 'Bild']]} />
        {back === 'farbe' && <ColorRow label="Hintergrund" value={color} onChange={setColor} />}
        {back === 'bild' && <button className="btn small" onClick={() => input.current.click()}><Images size={14} /> {pic ? 'Anderes Bild' : 'Bild wählen'}</button>}
        <input ref={input} type="file" hidden accept="image/*" onChange={async (e) => { const f = e.target.files[0]; e.target.value = ''; if (f) try { const url = URL.createObjectURL(f); setPic({ url, img: await loadImage(url) }); } catch (err) { toast(err.message); } }} />
        <div className="tool-grid">{list.map((x) => (
          <div key={x.key} className={`tool-result ${behind ? '' : 'checker'}`} style={back === 'farbe' ? { background: color } : back === 'bild' && pic ? { background: `url("${pic.url}") center / cover` } : undefined}>
            {x.url ? <img src={x.url} alt={x.name} /> : x.error ? <p className="error-text small">{x.error}</p> : <Loader2 size={20} className="spin" />}
            <button className="tile-del" title="Entfernen" onClick={() => setList((l) => l.filter((y) => y !== x))}><X size={12} /></button>
          </div>))}</div>
        <div className="tool-acts">
          <button className="btn primary" disabled={!ready.length} onClick={all(async (r) => { for (const [b, n] of r) { saveBlob(b, `${n} frei.${ext}`); await new Promise((ok) => setTimeout(ok, 450)); } })}><Download size={16} /> {ready.length > 1 ? `Alle ${ready.length} sichern` : 'Sichern'}</button>
          <button className="btn" disabled={!ready.length} onClick={all(async (r) => { const added = await useLibrary.getState().importMedia(r.map(([b, n]) => toFile(b, `${n} frei.${ext}`))); toast(`${added.length === 1 ? '1 Bild liegt' : `${added.length} Bilder liegen`} in deinen Medien`); })}><Images size={16} /> Zu meinen Medien</button>
          {!behind && <button className="btn" disabled={!ready.length} onClick={all(async (r) => { for (const [b, n] of r) await saveSticker(b, n); toast(`${r.length === 1 ? '1 Sticker liegt' : `${r.length} Sticker liegen`} bei deinen Stickern`); })}><Sticker size={16} /> Als Sticker</button>}
        </div>
      </>}
    </div>
  );
}

// Video wählen: hochladen oder aus der Library. Gibt den Eintrag der Library weiter.
function VideoSource({ onItem }) {
  const [busy, setBusy] = useState(false);
  const files = async ([f]) => {
    if (!f) return;
    setBusy(true);
    try { const [m] = await useLibrary.getState().importMedia([f]); if (m?.type === 'video') onItem({ id: `medien/${decodeURIComponent(m.url.split('/').at(-1))}`, name: plainName(m.name), url: m.url, klein: m.thumb, art: 'video', quelle: 'medien' }); else toast(useLibrary.getState().importErrors[0] ?? 'Bitte ein Video wählen.'); }
    finally { setBusy(false); }
  };
  return <Source accept="video/*" label="Video wählen" hint="Vom Handy oder vom Mac" onFiles={files} art="video" onItem={onItem} busy={busy} />;
}

// ---------- Untertitel automatisch ----------
function CaptionTool() {
  const job = useCaptionJob((s) => s.job), [name, setName] = useState(null), lang = useUi((s) => s.captionLang ?? 'auto');
  const go = async (item) => {
    setName(item.name);
    try {
      const [m] = await take([item.id], 'medien');
      if (!m) throw new Error('Das Video konnte nicht geöffnet werden.');
      await newProject({ title: item.name, format: m.width > m.height ? '16:9' : m.width === m.height ? '1:1' : '9:16' });
      useEditor.getState().appendToVideo([m]);
      await createCaptions();
      if (captionsOf(useEditor.getState().project).length) useUi.setState({ tab: 'editor', leftTab: 'captions' });
    } catch (e) { toast(e.message); }
    setName(null);
  };
  useEffect(() => { const i = takeItem(); if (i) go(i); }, []);
  return (
    <div className="tool-stack">
      <p className="muted">Video wählen, der Rest geht von selbst: Die Sprache wird erkannt, die Untertitel liegen danach fertig im Editor. Dort änderst du Text und Stil und exportierst.</p>
      <label className="field"><span>Sprache im Video</span><select value={lang} onChange={(e) => useUi.setState({ captionLang: e.target.value })}>{[['auto', 'Automatisch (Deutsch)'], ['de', 'Deutsch'], ['en', 'Englisch'], ['tr', 'Türkisch'], ['ar', 'Arabisch'], ['fr', 'Französisch'], ['es', 'Spanisch']].map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></label>
      {name && !job?.error ? <div className="cutout-progress"><span>{job?.phase === 'download' ? 'Sprache wird einmalig geladen …' : `Höre „${name}“ an …`}</span><div className="bar"><i style={{ width: `${Math.max(4, Math.round((job?.progress ?? 0) * 100))}%` }} /></div></div> : <VideoSource onItem={go} />}
      {job?.error && <p className="error-text">{job.error}</p>}
    </div>
  );
}

// ---------- Video: kleiner, Ton heraus, bewegter Sticker, Standbild ----------
const JOBS = [['klein', 'Kleiner'], ['ton', 'Nur Ton'], ['gif', 'GIF'], ['bild', 'Standbild']];
function VideoTool() {
  const [item, setItem] = useState(null), [art, setArt] = useState('klein'), [mb, setMb] = useState('25'), [long, setLong] = useState('3'), [job, setJob] = useState(null);
  const [at, setAt] = useState(0), [len, setLen] = useState(0), video = useRef();
  useEffect(() => { setItem(takeItem()); }, []);
  if (!item) return <VideoSource onItem={setItem} />;
  const run = async () => {
    setJob({ progress: 0 });
    try {
      if (art === 'bild') {
        const v = video.current, c = Object.assign(document.createElement('canvas'), { width: v.videoWidth, height: v.videoHeight });
        c.getContext('2d').drawImage(v, 0, 0);
        const blob = await toBlob(c), name = `${item.name} Standbild.png`;
        const [m] = await useLibrary.getState().importMedia([toFile(blob, name)]);
        return setJob({ status: 'done', file: name, url: m?.url, size: blob.size, note: 'Liegt auch in deinen Medien.' });
      }
      const { id } = await api.post('/api/werkzeug/video', { id: item.id, name: item.name, art, mb: Number(mb), von: at, dauer: Number(long) });
      for (;;) {
        const j = await api.get(`/api/werkzeug/${id}`);
        if (j.status === 'error') throw new Error(j.error);
        if (j.status !== 'running') return setJob({ ...j, note: { klein: 'Liegt unter „Fertige Videos“.', ton: 'Liegt bei deinen Sounds unter „Eigene“.', gif: 'Liegt bei deinen Stickern unter „Animationen“.' }[art] });
        setJob(j);
        await new Promise((r) => setTimeout(r, 400));
      }
    } catch (e) { setJob({ status: 'error', error: e.message }); }
  };
  const busy = job && !job.status?.match(/done|error/);
  return (
    <div className="tool-split">
      <div className="tool-view"><video ref={video} src={item.url} controls playsInline preload="auto" onLoadedMetadata={(e) => setLen(e.currentTarget.duration || 0)} onTimeUpdate={(e) => setAt(e.currentTarget.currentTime)} /></div>
      <div className="tool-form">
        <Seg label="Was soll passieren" value={art} onChange={(a) => { setArt(a); setJob(null); }} options={JOBS} />
        {art === 'klein' && <Pick label="Höchstens so groß" value={mb} onChange={setMb} options={[['8', '8 MB'], ['16', '16 MB'], ['25', '25 MB'], ['50', '50 MB'], ['100', '100 MB']]} />}
        {art === 'ton' && <p className="muted small">Holt den Ton heraus, z. B. für einen Sound, den du mehrmals brauchst.</p>}
        {art === 'gif' && <Pick label="So lang" value={long} onChange={setLong} options={[['1', '1 s'], ['2', '2 s'], ['3', '3 s'], ['5', '5 s'], ['8', '8 s']]} />}
        {['gif', 'bild'].includes(art) && <label className="field"><span>{art === 'gif' ? 'Ab dieser Stelle' : 'Dieses Bild'}<em>{at.toFixed(1).replace('.', ',')} s</em></span><input type="range" min={0} max={Math.max(0.1, len - 0.1)} step={0.05} value={at} onChange={(e) => { const t = Number(e.target.value); setAt(t); video.current.pause(); video.current.currentTime = t; }} /></label>}
        {busy && <div className="cutout-progress"><span>Rechnet … {Math.round((job.progress ?? 0) * 100)} %</span><div className="bar"><i style={{ width: `${Math.max(4, Math.round((job.progress ?? 0) * 100))}%` }} /></div></div>}
        {job?.error && <p className="error-text">{job.error}</p>}
        {job?.status === 'done' && <div className="tool-done"><Check size={17} /><div className="grow"><strong className="ellipsis">{job.file}</strong><span className="muted small">{(job.size / 1e6).toFixed(1).replace('.', ',')} MB · {job.note}</span></div></div>}
      </div>
      <div className="tool-acts">
        <button className="btn primary" disabled={!!busy} onClick={run}><FileVideo size={16} /> {{ klein: 'Kleiner machen', ton: 'Ton herausholen', gif: 'GIF erstellen', bild: 'Bild speichern' }[art]}</button>
        {job?.status === 'done' && job.url && <a className="btn" href={job.url} download={job.file}><Download size={16} /> Sichern</a>}
        <button className="btn ghost" onClick={() => { setItem(null); setJob(null); }}>Anderes Video</button>
      </div>
    </div>
  );
}

// ---------- QR-Code ----------
export function qrPath(text) {
  const q = qrcode(0, 'M'); q.addData(unescape(encodeURIComponent(text)), 'Byte'); q.make();
  const n = q.getModuleCount(); let d = '';
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (q.isDark(y, x)) d += `M${x + 4} ${y + 4}h1v1h-1z`;
  return { size: n + 8, d };
}
function QrTool() {
  const [text, setText] = useState('https://example.com'), [ink, setInk] = useState('#0a0a0a'), [paper, setPaper] = useState('#ffffff');
  const qr = useMemo(() => { try { return text.trim() ? qrPath(text.trim()) : null; } catch { return null; } }, [text]);
  const svg = qr && `<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024" viewBox="0 0 ${qr.size} ${qr.size}" shape-rendering="crispEdges"><rect width="${qr.size}" height="${qr.size}" rx="3" fill="${paper}"/><path fill="${ink}" d="${qr.d}"/></svg>`;
  const png = async () => { const img = await loadImage(`data:image/svg+xml,${encodeURIComponent(svg)}`), c = Object.assign(document.createElement('canvas'), { width: 1024, height: 1024 }); c.getContext('2d').drawImage(img, 0, 0, 1024, 1024); return toBlob(c); };
  const act = (fn) => async () => { try { await fn(await png()); } catch (e) { toast(e.message); } };
  return (
    <div className="tool-split">
      <div className="tool-view">{svg ? <img className="qr" src={`data:image/svg+xml,${encodeURIComponent(svg)}`} alt="QR-Code" /> : <p className="muted">{text.trim() ? 'Der Text ist zu lang für einen QR-Code.' : 'Gib eine Adresse ein.'}</p>}</div>
      <div className="tool-form">
        <label className="field"><span>Adresse oder Text</span><input className="text-input" value={text} inputMode="url" autoCapitalize="none" onChange={(e) => setText(e.target.value)} /></label>
        <ColorRow label="Farbe" value={ink} onChange={setInk} /><ColorRow label="Hintergrund" value={paper} onChange={setPaper} />
        <p className="muted small">Dunkel auf Hell lesen Handys am sichersten.</p>
      </div>
      <div className="tool-acts">
        <button className="btn primary" disabled={!qr} onClick={act(async (b) => { await saveSticker(b, 'QR-Code'); toast('Liegt jetzt bei deinen Stickern unter „Eigene“'); })}><Sticker size={16} /> Als Sticker speichern</button>
        <button className="btn" disabled={!qr} onClick={act(async (b) => saveBlob(b, 'QR-Code.png'))}><Download size={16} /> Sichern</button>
      </div>
    </div>
  );
}

const TOOLS = [
  ['sticker', 'Sticker-Ersteller', WIN ? 'Rand, Schatten und Text' : 'Foto ausschneiden, Rand, Schatten und Text', Sticker, StickerMaker],
  ['frei', 'Hintergrund entfernen', 'Ein Foto oder viele, durchsichtig oder mit neuem Hintergrund', Eraser, CutTool],
  ['untertitel', 'Untertitel automatisch', 'Video wählen, die Untertitel entstehen von selbst', Captions, CaptionTool],
  ['video', 'Video umwandeln', 'Kleiner machen, Ton herausholen, GIF oder Standbild', FileVideo, VideoTool],
  ['qr', 'QR-Code', 'Für deine Seite oder jeden anderen Link', QrCode, QrTool],
  ['recht', 'EU-Check', 'Warnt, wenn ein Text oder Video gegen EU-Recht verstoßen könnte', Scale, RechtTool],
].filter(([k]) => !WIN || !['frei', 'untertitel'].includes(k));
const LINKS = [
  ['Bewegte Vorlagen', 'Logo-Animation, Rabattcode, Preise', Sparkles, () => useUi.setState({ tab: 'library', stock: { quelle: 'vorlagen' } })],
  ['Pausen herausschneiden', 'Stille Stellen im offenen Video entfernen', AudioLines, () => { useUi.setState({ tab: 'editor' }); usePauses.setState({ open: true }); }],
  ['Titelbild', 'Aktuelles Bild des offenen Videos speichern', ImageDown, () => { useUi.setState({ tab: 'editor' }); toast('Stell den Zeitzeiger auf dein Bild, dann unter der Vorschau auf das Bild-Symbol.'); }],
];

export default function Werkzeuge() {
  const id = useUi((s) => s.tool), n = useTool((s) => s.n), tool = TOOLS.find(([k]) => k === id);
  if (!tool) return (
    <main className="tools-page"><h2 className="vh">Werkzeuge</h2><div className="tool-cards">
      {TOOLS.map(([k, name, hint, Icon]) => <button key={k} className="tool-card" onClick={() => useUi.setState({ tool: k })}><Icon size={22} /><strong>{name}</strong><span>{hint}</span></button>)}
      {LINKS.map(([name, hint, Icon, run]) => <button key={name} className="tool-card" onClick={run}><Icon size={22} /><strong>{name}</strong><span>{hint}</span></button>)}
    </div><p className="muted small">Alles rechnet auf deinem Mac oder Handy. Es wird nichts hochgeladen.</p></main>
  );
  const [, name, , , Panel] = tool;
  return (
    <main className="tools-page"><div className="tool-head"><button className="btn ghost" onClick={() => useUi.setState({ tool: null })}><ArrowLeft size={16} /> Werkzeuge</button><h2>{name}</h2></div><Panel key={`${id}${n}`} /></main>
  );
}
