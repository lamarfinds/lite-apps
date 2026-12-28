// Sprechpausen schneiden: Wortzeiten aus der Spracherkennung, genaue Schnittstelle aus der Lautstärke.
import { useEffect, useMemo, useState } from 'react';
import { create } from 'zustand';
import { Loader2, Scissors, X } from 'lucide-react';
import { useEditor, useUi } from '../state/store.js';
import { mainClips, pausesIn } from '../state/edit.js';
import { transcribe } from '../lib/transcribe.js';
import { loadPeaks } from '../lib/clipMedia.js';
import { toast } from './ui.jsx';
import { createCaptions } from './CaptionsPanel.jsx';

export const usePauses = create(() => ({ open: false }));
const close = () => usePauses.setState({ open: false });

export function PausesDialog() {
  const open = usePauses((s) => s.open);
  return open ? <Dialog /> : null;
}

function Dialog() {
  const project = useEditor((s) => s.project);
  const videos = useMemo(() => mainClips(project).filter((c) => c.kind === 'video' && (c.volume ?? 1) > 0), []);
  const [data, setData] = useState(null); // Adresse → { words, peaks }
  const [error, setError] = useState(null);
  const [min, setMin] = useState(0.5);
  useEffect(() => {
    let alive = true;
    (async () => {
      const out = {};
      for (const src of new Set(videos.map((v) => v.src))) out[src] = { words: await transcribe(src, useUi.getState().captionLang ?? 'auto'), peaks: await loadPeaks(src) };
      if (alive) setData(out);
    })().catch((e) => alive && setError(e.message));
    return () => { alive = false; };
  }, []);
  const ranges = useMemo(() => (data ? videos.flatMap((v) => pausesIn(v, data[v.src].words, { min, peaks: data[v.src].peaks })) : []), [data, min]);
  const total = ranges.reduce((n, [s, e]) => n + e - s, 0);
  // Ohne Untertitel im Video ist das meistens der nächste Schritt
  const canCaption = !project.clips.some((c) => c.kind === 'caption');
  const captions = useUi((s) => s.captionsAfterCut ?? false);
  const cut = () => {
    useEditor.getState().cut(ranges); close();
    if (canCaption && captions) { useUi.setState({ leftTab: 'captions' }); createCaptions(); }
    toast(`${ranges.length} Pausen geschnitten, ${total.toFixed(1).replace('.', ',')} s kürzer`);
  };
  return (
    <div className="modal-backdrop" onMouseDown={(e) => e.target === e.currentTarget && close()}>
      <div className="modal">
        <div className="modal-head"><h3>Sprechpausen schneiden</h3><button className="icon-btn" onClick={close} title="Schließen"><X size={18} /></button></div>
        {!videos.length ? <p className="muted">In der Video-Spur liegt kein Video mit Ton.</p>
          : error ? <p className="error-text">{error}</p>
            : !data ? <p className="muted busy-line"><Loader2 size={15} className="spin" /> Höre dein Video durch. Beim ersten Mal dauert das einen Moment.</p>
              : (
                <>
                  <label className="field" style={{ marginTop: 18 }}>
                    <span>Pausen ab<em>{min.toFixed(1).replace('.', ',')} s</em></span>
                    <input type="range" min={0.3} max={2} step={0.1} value={min} onChange={(e) => setMin(Number(e.target.value))} />
                  </label>
                  <p className="muted">{ranges.length ? `${ranges.length} Pausen gefunden, das Video wird ${total.toFixed(1).replace('.', ',')} s kürzer.` : 'Keine Pausen in dieser Länge gefunden.'}</p>
                  <p className="muted small">Sticker, Texte und Untertitel wandern mit. Musik läuft durch. Mit ⌘Z machst du alles auf einmal rückgängig.</p>
                  {canCaption && <label className="field toggle"><input type="checkbox" checked={captions} onChange={(e) => useUi.setState({ captionsAfterCut: e.target.checked })} /><span>Danach gleich Untertitel erstellen</span></label>}
                  <div className="modal-row end">
                    <button className="btn" onClick={close}>Abbrechen</button>
                    <button className="btn primary" disabled={!ranges.length} onClick={cut}><Scissors size={15} /> Schneiden</button>
                  </div>
                </>
              )}
      </div>
    </div>
  );
}
