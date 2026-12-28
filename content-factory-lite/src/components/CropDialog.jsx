// Bild zuschneiden: Rahmen ziehen, frei oder in einem festen Format. Ändert nie die Bilddatei.
import { useEffect, useRef, useState } from 'react';
import { create } from 'zustand';
import { Crop, X } from 'lucide-react';
import { FULL, fitRatio, isWhole, moveCrop, resizeCrop } from '../lib/crop.js';

const useCrop = create(() => ({ job: null }));
// job: { src, crop?, own?: [Name, Verhältnis], lock?: nur dieses Verhältnis, maxZoom? }
// Liefert { x, y, w, h, a } (ganzes Bild = 0, 0, 1, 1) oder undefined bei Abbrechen.
export const askCrop = (job) => new Promise((resolve) => useCrop.setState({ job: { ...job, resolve } }));

const RATIOS = [['Frei', null], ['Original', 0], ['9:16', 9 / 16], ['4:5', 4 / 5], ['1:1', 1], ['16:9', 16 / 9]];
const GRIPS = ['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w'];

export function CropDialog() {
  const job = useCrop((s) => s.job);
  return job && <Dialog key={job.src} job={job} />;
}

function Dialog({ job }) {
  const [size, setSize] = useState(null); // { a, w, h } Verhältnis und Größe auf dem Schirm
  const [crop, setCrop] = useState(job.crop ?? FULL);
  const [ratio, setRatio] = useState(job.lock ? job.own[1] : null);
  const [error, setError] = useState(false);
  const stage = useRef(), drag = useRef(null), frame = useRef();
  const done = (result) => { useCrop.setState({ job: null }); job.resolve(result); };
  const k = size && ratio != null ? (ratio || size.a) / size.a : null;
  const min = job.maxZoom && k ? Math.min(1, k) / job.maxZoom : 0.05;

  const loaded = (e) => {
    const { naturalWidth: nw, naturalHeight: nh } = e.currentTarget;
    if (!nw || !nh) return setError(true);
    const a = nw / nh, w = Math.min(innerWidth - 110, 620, (innerHeight - 290) * a);
    setSize({ a, w, h: w / a });
    if (job.own && !job.crop) setCrop(fitRatio(FULL, job.own[1] / a));
    if (job.own && !job.crop) setRatio(job.own[1]);
    requestAnimationFrame(() => frame.current?.focus());
  };
  useEffect(() => {
    const key = (e) => { if (e.key === 'Escape') { e.stopPropagation(); done(); } };
    window.addEventListener('keydown', key, true);
    return () => window.removeEventListener('keydown', key, true);
  }, []);

  const at = (e) => { const r = stage.current.getBoundingClientRect(); return [(e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height]; };
  const down = (e) => {
    const grip = e.target.dataset.grip ?? (e.target.closest('.crop-frame') ? 'move' : null);
    if (!grip || e.button) return;
    e.preventDefault();
    frame.current.focus();
    stage.current.setPointerCapture(e.pointerId);
    drag.current = { grip, from: at(e), start: crop };
  };
  const move = (e) => {
    const d = drag.current;
    if (!d) return;
    const [x, y] = at(e);
    setCrop(d.grip === 'move' ? moveCrop(d.start, x - d.from[0], y - d.from[1]) : resizeCrop(d.start, d.grip, x, y, k, min));
  };
  const up = () => { drag.current = null; };
  const arrows = (e) => {
    const step = e.shiftKey ? 0.05 : 0.01, to = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }[e.key];
    if (to) { e.preventDefault(); setCrop((c) => moveCrop(c, ...to)); }
    if (e.key === 'Enter') { e.preventDefault(); done({ ...crop, a: size.a }); }
  };
  const pick = (r) => { setRatio(r); if (r != null) setCrop((c) => fitRatio(c, (r || size.a) / size.a)); };
  const pc = (v) => `${v * 100}%`;
  return (
    <div className="modal-backdrop" onMouseDown={(e) => e.target === e.currentTarget && done()}>
      <div className="modal crop-modal" role="dialog" aria-label="Bild zuschneiden">
        <div className="modal-head"><h3>Bild zuschneiden</h3><button className="icon-btn" onClick={() => done()} title="Schließen"><X size={18} /></button></div>
        {error ? <p className="error-text">Dieses Bild lässt sich nicht öffnen.</p> : (
          <div ref={stage} className="crop-stage" style={size ? { width: size.w, height: size.h } : { height: 200 }} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}>
            <img src={job.src} alt="" draggable={false} onLoad={loaded} onError={() => setError(true)} style={size ? undefined : { visibility: 'hidden' }} />
            {size && (
              <div ref={frame} className="crop-frame" tabIndex={0} role="group" aria-label="Ausschnitt, mit den Pfeiltasten verschieben" onKeyDown={arrows}
                style={{ left: pc(crop.x), top: pc(crop.y), width: pc(crop.w), height: pc(crop.h) }}>
                {GRIPS.map((g) => <i key={g} data-grip={g} className={`grip ${g}`} />)}
              </div>
            )}
          </div>
        )}
        {!job.lock && size && (
          <div className="picks crop-ratios" role="radiogroup" aria-label="Format">
            {[...(job.own ? [job.own] : []), ...RATIOS].map(([l, r]) => <button key={l} type="button" role="radio" aria-checked={ratio === r} onClick={() => pick(r)}>{l}</button>)}
          </div>
        )}
        <div className="modal-row">
          <button className="btn" disabled={!size || (!job.lock && isWhole(crop))} onClick={() => { if (job.lock) setCrop(fitRatio(FULL, k)); else { setRatio(null); setCrop(FULL); } }}>Ganzes Bild</button>
          <span className="grow" />
          <button className="btn" onClick={() => done()}>Abbrechen</button>
          <button className="btn primary" disabled={!size} onClick={() => done({ ...crop, a: size.a })}><Crop size={15} /> Übernehmen</button>
        </div>
      </div>
    </div>
  );
}
