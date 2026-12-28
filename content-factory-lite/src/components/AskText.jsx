// Eigene Dialoge statt der des Systems: Namen abfragen (window.prompt gibt es in der Mac-App nicht) und nachfragen.
import { useEffect, useRef, useState } from 'react';
import { create } from 'zustand';

const useAsk = create(() => ({ ask: null }));

// Liefert den eingegebenen Text (getrimmt) oder null bei Abbrechen/leer.
export const askText = (label, value = '', ok = 'Speichern') => new Promise((resolve) => useAsk.setState({ ask: { label, value, ok, resolve } }));
// Liefert true oder false. Esc und Klick daneben zählen als Nein.
export const askConfirm = (label, text, ok = 'Löschen', danger = true) => new Promise((resolve) => useAsk.setState({ ask: { label, text, ok, danger, resolve } }));

// Auswahl aus einer Liste [Wert, Name, Farbe]. Mit neu darf man auch etwas Eigenes eintippen. Liefert den Wert oder null.
export const askChoice = (label, options, now, neu) => new Promise((resolve) => useAsk.setState({ ask: { label, options, now, neu, resolve } }));

function Choice({ ask, done }) {
  const [text, setText] = useState('');
  return (
    <form className="modal" role="dialog" aria-label={ask.label} onSubmit={(e) => { e.preventDefault(); if (text.trim()) done(text.trim()); }}>
      <h3>{ask.label}</h3>
      <div className="choices">{ask.options.map(([v, l, c]) => <button type="button" key={v} className={v === ask.now ? 'on' : ''} aria-pressed={v === ask.now} autoFocus={v === ask.now} onClick={() => done(v)}>{c && <i style={{ background: c }} />}{l}</button>)}</div>
      {ask.neu && <div className="choice-new"><input className="ask-input" value={text} maxLength={40} placeholder={ask.neu} aria-label={ask.neu} onChange={(e) => setText(e.target.value)} /><button className="btn primary" disabled={!text.trim()}>Anlegen</button></div>}
      <div className="modal-row end"><button type="button" className="btn" onClick={() => done(null)}>Abbrechen</button></div>
    </form>
  );
}

export function AskDialog() {
  const ask = useAsk((s) => s.ask);
  const [text, setText] = useState('');
  const input = useRef();
  const typing = ask && ask.value !== undefined;
  useEffect(() => {
    if (!ask || ask.options) return;
    setText(ask.value ?? '');
    requestAnimationFrame(() => (typing ? input.current?.select() : input.current?.focus()));
  }, [ask]);
  if (!ask) return null;
  if (ask.options) {
    const pick = (v) => { useAsk.setState({ ask: null }); ask.resolve(v); };
    return <div className="modal-backdrop ask" onMouseDown={(e) => e.target === e.currentTarget && pick(null)} onKeyDown={(e) => { if (e.key === 'Escape') { e.stopPropagation(); pick(null); } }}><Choice ask={ask} done={pick} /></div>;
  }
  const done = (result) => { useAsk.setState({ ask: null }); ask.resolve(typing ? result || null : !!result); };
  return (
    <div className="modal-backdrop ask" onMouseDown={(e) => e.target === e.currentTarget && done(null)} onKeyDown={(e) => { if (e.key === 'Escape') { e.stopPropagation(); done(null); } }}>
      <form className="modal" role="alertdialog" aria-label={ask.label} onSubmit={(e) => { e.preventDefault(); done(typing ? text.trim() : true); }}>
        <h3>{ask.label}</h3>
        {typing ? <input ref={input} className="ask-input" value={text} maxLength={60} autoFocus onChange={(e) => setText(e.target.value)} />
          : <p className="muted ask-text">{ask.text}</p>}
        <div className="modal-row end">
          <button type="button" className="btn" onClick={() => done(null)}>Abbrechen</button>
          <button type="submit" ref={typing ? undefined : input} className={`btn primary ${ask.danger ? 'danger' : ''}`} disabled={typing && !text.trim()}>{ask.ok}</button>
        </div>
      </form>
    </div>
  );
}
