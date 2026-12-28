// Kleine Bedienteile, die überall gleich aussehen: Umschalter mit gleitender Markierung, Menü an der Maus, Meldung.
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { create } from 'zustand';
import { Loader2 } from 'lucide-react';
import { probeOn } from './Probe.jsx';
import { klang } from '../lib/klang.js';

// options: [Wert, Name, Icon?, Tooltip?]
// probe(Wert) = Vorschau beim Drüberfahren (siehe Probe.jsx)
export function Seg({ options, value, onChange, className = '', label, probe }) {
  const box = useRef();
  const [ind, setInd] = useState(null);
  useLayoutEffect(() => {
    const measure = () => {
      const el = box.current?.querySelector('[aria-checked="true"]');
      setInd(el ? { width: el.offsetWidth, height: el.offsetHeight, transform: `translate(${el.offsetLeft}px, ${el.offsetTop}px)` } : null);
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(box.current);
    return () => ro.disconnect();
  }, [value, options.length]);
  return (
    <div className={`seg ${className}`} ref={box} role="radiogroup" aria-label={label}>
      {ind && <span className="ind" style={ind} />}
      {options.map(([v, l, Icon, title]) => (
        <button key={v} type="button" role="radio" aria-checked={value === v} title={title ?? (l ? undefined : v)} onClick={() => onChange(v)} {...probeOn(probe && (() => probe(v)))}>
          {Icon && <Icon size={15} />}{l && <span>{l}</span>}
        </button>
      ))}
    </div>
  );
}

// Auswahl als kleine Knöpfe statt als Klappliste, damit jede Möglichkeit beim Drüberfahren zu sehen ist
export function Pick({ label, options, value, onChange, probe }) {
  return (
    <div className="field"><span>{label}</span>
      <div className="picks" role="radiogroup" aria-label={label}>
        {options.map(([v, l]) => <button key={v} type="button" role="radio" aria-checked={value === v} onClick={() => onChange(v)} {...probeOn(probe && (() => probe(v)))}>{l}</button>)}
      </div>
    </div>
  );
}

// Schwebendes Fenster an einer Stelle; bleibt im Bild, schließt bei Klick daneben und mit Esc.
export function Popover({ x, y, onClose, className = '', children }) {
  const ref = useRef();
  const [pos, setPos] = useState({ left: x, top: y, visibility: 'hidden' });
  useLayoutEffect(() => {
    const { offsetWidth: w, offsetHeight: h } = ref.current;
    setPos({ left: Math.max(8, Math.min(x, innerWidth - w - 8)), top: Math.max(8, y + h > innerHeight - 8 ? y - h : y) });
  }, [x, y]);
  useEffect(() => {
    const esc = (e) => { if (e.key === 'Escape') { e.stopPropagation(); onClose(); } };
    window.addEventListener('keydown', esc, true);
    return () => window.removeEventListener('keydown', esc, true);
  }, []);
  return (
    <>
      <div className="menu-backdrop" onPointerDown={onClose} onContextMenu={(e) => { e.preventDefault(); onClose(); }} />
      <div ref={ref} className={`pop ${className}`} style={pos}>{children}</div>
    </>
  );
}

// items: { label, Icon, key?, run, off?, danger? } oder null als Trenner
export function ContextMenu({ x, y, items, onClose }) {
  return (
    <Popover x={x} y={y} onClose={onClose} className="ctx">
      {items.map((it, i) => (it ? (
        <button key={it.label} disabled={it.off} className={it.danger ? 'danger' : ''} onClick={() => { onClose(); it.run(); }}>
          <it.Icon size={14} /><span className="grow">{it.label}</span>{it.key && <kbd>{it.key}</kbd>}
        </button>
      ) : <hr key={i} />))}
    </Popover>
  );
}

// Eine Meldung unten im Bild: busy = läuft noch, sonst verschwindet sie von selbst (lange Texte bleiben länger stehen).
// action: [Name, Funktion], z. B. Rückgängig
const useToast = create(() => ({ text: null, busy: false, action: null }));
let toastTimer;
export function toast(text, busy = false, action = null) {
  clearTimeout(toastTimer);
  useToast.setState({ text, busy, action });
  if (text && !busy) klang(/gelöscht|entfernt|aufgelöst/i.test(text) ? 'weg' : /\bnicht\b|\bkein|fehl|abgelaufen/i.test(text) ? 'nein' : 'da');
  if (text && !busy) toastTimer = setTimeout(() => useToast.setState({ text: null }), Math.max(action ? 7000 : 4000, text.length * 65));
}
export function Toast() {
  const { text, busy, action } = useToast();
  return text ? (
    <div className="toast" role="status">{busy && <Loader2 size={15} className="spin" />}<span>{text}</span>
      {action && <button onClick={() => { toast(null); action[1](); }}>{action[0]}</button>}
    </div>
  ) : null;
}
