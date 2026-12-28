// Hochladen in die Library: jede Art von Datei, vom Mac, Handy oder iPad, in den gewünschten Bereich.
import { WIN } from '../lib/system.js';
import { useEffect, useRef, useState } from 'react';
import { create } from 'zustand';
import { Plus, Upload, X } from 'lucide-react';
import { api } from '../lib/api.js';
import { useLoad } from '../state/laden.js';
import { useLibrary } from '../state/library.js';
import { askChoice, askText } from './AskText.jsx';
import { toast } from './ui.jsx';

export const BEREICHE = ['CTAs', 'Fertige Videos', 'Aufnahmen', 'Produkte', 'Produkt-Sticker', 'Sticker', 'Logos', 'Memes', 'Töne', 'Dokumente', 'Sonstiges'];
const useUpload = create(() => ({ files: null, bereich: '' }));
export const openUpload = (files, bereich = '') => { const list = [...files]; if (list.length) useUpload.setState({ files: list, bereich }); };
const size = (b) => (b >= 1e9 ? `${(b / 1e9).toFixed(1).replace('.', ',')} GB` : b >= 1e6 ? `${Math.round(b / 1e6)} MB` : `${Math.max(1, Math.round(b / 1e3))} KB`);
const PHOTO = /\.(jpe?g|png|webp|heic|heif)$/i;

// Bereich wählen oder neu anlegen. Liefert den Namen oder null.
export async function chooseBereich(now, own = []) {
  return askChoice('In welchen Bereich?', [...new Set([...BEREICHE, ...own])].map((b) => [b, b]), now, 'Eigener Bereich');
}
export async function newBereich() {
  const name = await askText('Name des Bereichs', '', 'Anlegen');
  if (!name) return null;
  return (await api.post('/api/sammlung/bereich', { name })).name;
}

export function UploadButton({ bereich, className = 'btn primary', children }) {
  const input = useRef();
  return <><button className={className} onClick={() => input.current.click()} title="Bilder, Videos, PDFs und alle anderen Dateien"><Upload size={16} /> {children ?? 'Hochladen'}</button><input ref={input} type="file" multiple hidden data-hochladen onChange={(e) => { openUpload(e.target.files, bereich); e.target.value = ''; }} /></>;
}

export function UploadDialog() {
  const { files, bereich } = useUpload(), [to, setTo] = useState(''), [cut, setCut] = useState(false), [own, setOwn] = useState([]), [busy, setBusy] = useState(false), part = useLoad((s) => s.part);
  useEffect(() => { if (!files) return; setTo(bereich); setCut(false); setBusy(false); api.get('/api/sammlung?n=1').then((d) => setOwn(d.bereiche.filter((b) => !BEREICHE.includes(b.name) && b.eigen).map((b) => b.name))).catch(() => {}); }, [files]);
  if (!files) return null;
  const close = () => { if (!busy) useUpload.setState({ files: null }); }, photos = files.some((f) => PHOTO.test(f.name) || /^image\/(jpeg|png|webp|hei)/.test(f.type));
  const save = async () => {
    setBusy(true);
    try {
      const res = await api.upload(`/api/sammlung/hoch?${new URLSearchParams({ ...(to && { bereich: to }), ...(cut && photos && { frei: 1 })})}`, files);
      const bad = res.filter((r) => r.error), good = res.length - bad.length;
      useUpload.setState({ files: null });
      window.dispatchEvent(new Event('cf-neu')); const l = useLibrary.getState(); l.loadMedia(); l.loadLibrary();
      toast(bad.length ? `${good} abgelegt. ${bad.map((b) => b.error).join(' · ')}` : `${good === 1 ? `„${files[0].name}“ liegt` : `${good} Dateien liegen`} jetzt in ${to ? `„${to}“` : 'der Library'}`);
    } catch (e) { toast(e.message); setBusy(false); }
  };
  return (
    <div className="modal-backdrop" onMouseDown={(e) => e.target === e.currentTarget && close()} onKeyDown={(e) => { if (e.key === 'Escape' && !document.querySelector('.ask')) close(); }}>
      <div className="modal upload-modal" role="dialog" aria-label="Hochladen">
        <div className="modal-head"><h3 className="ellipsis">{files.length === 1 ? files[0].name : `${files.length} Dateien`}</h3><span className="muted small">{size(files.reduce((n, f) => n + f.size, 0))}</span><button className="icon-btn" onClick={close} title="Schließen (Esc)"><X size={18} /></button></div>
        <div className="field"><span>Bereich</span><div className="picks" role="radiogroup" aria-label="Bereich">
          <button role="radio" aria-checked={!to} onClick={() => setTo('')} title="Videos und Fotos zu den Aufnahmen, PDFs zu den Dokumenten …">Von selbst</button>
          {[...BEREICHE, ...own].map((b) => <button key={b} role="radio" aria-checked={to === b} onClick={() => setTo(b)}>{b}</button>)}
          <button onClick={async () => { try { const n = await newBereich(); if (n) { setOwn((o) => [...new Set([...o, n])]); setTo(n); } } catch (e) { toast(e.message); } }}><Plus size={13} /> Neu</button>
        </div></div>
        {photos && !WIN && <label className="field toggle"><input type="checkbox" checked={cut} onChange={(e) => setCut(e.target.checked)} /><span>Hintergrund entfernen und als Sticker ablegen</span></label>}
        <button className="btn primary full" disabled={busy} onClick={save} style={busy ? { '--teil': `${Math.round((part ?? 1) * 100)}%` } : undefined} data-teil={busy || undefined}>{busy ? (part != null && part < 1 ? `Lädt hoch … ${Math.round(part * 100)} %` : 'Wird abgelegt …') : 'Ablegen'}</button>
      </div>
    </div>
  );
}
