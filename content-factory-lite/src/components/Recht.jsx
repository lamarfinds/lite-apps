// EU-Check: zeigt neben dem Export, was im offenen Video gegen EU-Recht verstoßen könnte. Warnt nur, sperrt und ändert nichts.
import { useEffect, useState } from 'react';
import { create } from 'zustand';
import { Check, ExternalLink, ShieldAlert, ShieldCheck, X } from 'lucide-react';
import { api } from '../lib/api.js';
import { pruefeProjekt } from '../lib/pruefung.js';
import { STAND, pruefeVideo, veraltet } from '../lib/recht.js';
import { useLibrary } from '../state/library.js';
import { useEditor, useUi } from '../state/store.js';
import { toast } from './ui.jsx';

export const useRecht = create(() => ({ open: false, loaded: {} }));
const loadOrigin = () => {};
const okay = (key) => useUi.setState((s) => ({ rechtOk: [key, ...(s.rechtOk ?? []).filter((k) => k !== key)].slice(0, 300) }));
const undo = (key) => useUi.setState((s) => ({ rechtOk: (s.rechtOk ?? []).filter((k) => k !== key) }));
const open = (list, done) => list.filter((f) => !done.includes(f.key));
const check = () => pruefeProjekt(useEditor.getState().project, useLibrary.getState().media, useRecht.getState().loaded);

// Rechnet erst, wenn kurz nichts mehr passiert: beim Ziehen eines Clips ändert sich das Projekt viele Male pro Sekunde
function useFindings() {
  const project = useEditor((s) => s.project), media = useLibrary((s) => s.media), loaded = useRecht((s) => s.loaded), done = useUi((s) => s.rechtOk) ?? [];
  const [list, setList] = useState([]);
  useEffect(() => { loadOrigin(); }, []);
  useEffect(() => { const t = setTimeout(() => setList(check()), 400); return () => clearTimeout(t); }, [project, media, loaded]);
  return { list, left: open(list, done), done };
}

export function Findings({ list, empty }) {
  const done = useUi((s) => s.rechtOk) ?? [], left = open(list, done), gone = list.filter((f) => done.includes(f.key));
  return (
    <div className="eu-list">
      {!left.length && <p className="eu-ok"><ShieldCheck size={18} /> {gone.length ? 'Sonst nichts gefunden.' : empty}</p>}
      {left.map((f) => (
        <article key={f.key} className={`eu-item ${f.stufe}`}>
          <strong>{f.titel}</strong><span className="eu-level">{f.stufe === 'rot' ? 'Dringend' : 'Bitte prüfen'}</span>
          {f.fund && <p className="eu-find">{f.fund}</p>}
          <p>{f.warum}</p><p><b>So geht’s:</b> {f.tun}</p>
          <div className="eu-foot"><a href={f.gesetz[1]} target="_blank" rel="noreferrer">{f.gesetz[0]} <ExternalLink size={12} /></a><button className="btn small" onClick={() => okay(f.key)}><Check size={14} /> Passt so</button></div>
        </article>
      ))}
      {gone.length > 0 && <details className="eu-gone"><summary>{gone.length === 1 ? '1 Hinweis' : `${gone.length} Hinweise`} von dir abgehakt</summary>{gone.map((f) => <div key={f.key} className="list-row"><span className="grow">{f.titel}</span><button className="btn small" onClick={() => undo(f.key)}>Wieder zeigen</button></div>)}</details>}
    </div>
  );
}
const Foot = () => <p className="muted small">Der EU-Check erkennt Muster und ersetzt keinen Rechtsrat. Er sperrt nichts. Regeln vom {new Date(STAND).toLocaleDateString('de-DE')}{veraltet() ? ': Sie sind schon älter, es kann neue Gesetze geben' : ''}.</p>;

export function RechtButton() {
  const { left } = useFindings(), red = left.some((f) => f.stufe === 'rot'), empty = useEditor((s) => !s.project.clips.length);
  if (empty) return null;
  const Icon = left.length ? ShieldAlert : ShieldCheck;
  return <button className={`icon-btn eu-btn ${red ? 'red' : left.length ? 'yellow' : ''}`} onClick={() => useRecht.setState({ open: true })} title={left.length ? `EU-Check: ${left.length === 1 ? '1 Hinweis' : `${left.length} Hinweise`}` : 'EU-Check: nichts gefunden'}><Icon size={17} />{left.length > 0 && <i>{left.length}</i>}</button>;
}

export function RechtDialog() {
  const isOpen = useRecht((s) => s.open);
  const close = () => useRecht.setState({ open: false });
  useEffect(() => {
    if (!isOpen) return;
    const key = (e) => { if (e.key === 'Escape') { e.stopPropagation(); close(); } };
    window.addEventListener('keydown', key, true);
    return () => window.removeEventListener('keydown', key, true);
  }, [isOpen]);
  return isOpen ? <Dialog close={close} /> : null;
}
function Dialog({ close }) {
  const { list } = useFindings();
  return (
    <div className="modal-backdrop" onMouseDown={(e) => e.target === e.currentTarget && close()}>
      <div className="modal eu-modal" role="dialog" aria-label="EU-Check">
        <div className="modal-head"><h3>EU-Check</h3><button className="icon-btn" onClick={close} title="Schließen (Esc)"><X size={18} /></button></div>
        <Findings list={list} empty="Im offenen Video ist nichts aufgefallen." />
        <Foot />
      </div>
    </div>
  );
}

// Beim Exportieren: ein Hinweis, der Export läuft trotzdem
export function warnOnExport() {
  const red = open(check(), useUi.getState().rechtOk ?? []).filter((f) => f.stufe === 'rot');
  if (red.length) toast(red.length === 1 ? `EU-Check: ${red[0].titel}. Der Export läuft trotzdem.` : `EU-Check: ${red.length} dringende Hinweise. Der Export läuft trotzdem.`, false, ['Ansehen', () => useRecht.setState({ open: true })]);
}

// ---------- Werkzeug: Text für einen Beitrag prüfen ----------
export function RechtTool() {
  const [text, setText] = useState(''), { list } = useFindings(), title = useEditor((s) => s.project.title), empty = useEditor((s) => !s.project.clips.length);
  return (
    <div className="tool-stack">
      <label className="field"><span>Text für deinen Beitrag</span><textarea className="text-edit" rows={5} maxLength={5000} value={text} placeholder="Füg hier die Beschreibung für TikTok, Instagram oder YouTube ein" onChange={(e) => setText(e.target.value)} /></label>
      {text.trim() && <Findings list={pruefeVideo({ texte: [{ t: text, von: 0 }] })} empty="Im Text ist nichts aufgefallen." />}
      {!empty && <><h4 className="section-title">Offenes Video: {title || 'Ohne Titel'}</h4><Findings list={list} empty="Im offenen Video ist nichts aufgefallen." /></>}
      <Foot />
    </div>
  );
}
