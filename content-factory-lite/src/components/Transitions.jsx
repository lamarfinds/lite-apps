// Übergang zwischen zwei Hauptclips wählen (öffnet sich am Knopf zwischen den Clips).
import { Ban } from 'lucide-react';
import { useEditor } from '../state/store.js';
import { mainClips } from '../state/edit.js';
import { TRANSITIONS, TRANS_DEFAULT, transitionStyle } from '../remotion/transitions.js';
import { seekTime, playRange } from '../lib/player.js';
import { Popover } from './ui.jsx';
import { probeOn, tryTransition } from './Probe.jsx';

// Kleines Standbild des Übergangs bei 45 %: alte Seite dunkel, neue Seite hell
function Swatch({ type }) {
  const side = (s) => { const { blur, flash, ...st } = transitionStyle(type, 0.45, s); return { ...st, filter: [st.filter, blur > 0.001 && `blur(${blur * 60}px)`].filter(Boolean).join(' ') || undefined }; };
  return <span className="trans-swatch"><i className="a" style={side('out')} /><i className="b" style={side('in')} /></span>;
}

export function TransitionPicker({ x, y, id, onClose }) {
  const clip = useEditor((s) => s.project.clips.find((c) => c.id === id));
  if (!clip) return null;
  const { edit, live, snapshot, dropSnapshotIfUnchanged } = useEditor.getState();
  const cur = clip.trans;
  const show = (d) => playRange(Math.max(0, clip.start - 0.5), clip.start + d + 0.4);
  const set = (type) => {
    const trans = type ? { type, d: cur?.d ?? TRANS_DEFAULT } : undefined;
    edit((p) => ({ ...p, clips: p.clips.map((c) => (c.id === id ? { ...c, trans } : c)) }));
    if (type) show(trans.d); else seekTime(clip.start);
  };
  const everywhere = () => edit((p) => { const first = mainClips(p)[0]; return { ...p, clips: p.clips.map((c) => (c.track === 'video' && c.id !== first.id ? { ...c, trans: cur } : c)) }; });
  return (
    <Popover x={x} y={y} onClose={onClose} className="trans-pop">
      <div className="tiles">
        <button className={`tile ${cur ? '' : 'active'}`} onClick={() => set(null)} {...probeOn(() => tryTransition(clip, undefined, TRANS_DEFAULT))}><span className="trans-swatch none"><Ban size={16} /></span><span>Keiner</span></button>
        {Object.entries(TRANSITIONS).map(([k, l]) => (
          <button key={k} className={`tile ${cur?.type === k ? 'active' : ''}`} onClick={() => set(k)} {...probeOn(() => { const d = cur?.d ?? TRANS_DEFAULT; return tryTransition(clip, { type: k, d }, d); })}><Swatch type={k} /><span>{l}</span></button>
        ))}
      </div>
      {cur && (
        <>
          <label className="field">
            <span>Dauer<em>{(cur.d ?? TRANS_DEFAULT).toFixed(1)} s</em></span>
            <input type="range" min={0.1} max={2} step={0.1} value={cur.d ?? TRANS_DEFAULT} onPointerDown={snapshot}
              onPointerUp={() => { dropSnapshotIfUnchanged(); show(cur.d ?? TRANS_DEFAULT); }} onChange={(e) => live(id, { trans: { ...cur, d: Number(e.target.value) } })} />
          </label>
          <button className="btn small full" onClick={everywhere}>Zwischen allen Clips</button>
        </>
      )}
    </Popover>
  );
}
