import { clipFromText, useEditor } from '../state/store.js';
import { currentTime } from '../lib/player.js';
import { TEXT_STYLES, fontStack } from '../remotion/text.js';
import { FontList, ImportButton } from './LibraryBits.jsx';
import { overVideo, probeOn, tryOn } from './Probe.jsx';

// Grobe Vorschau einer Vorlage im Panel (die echte Darstellung macht TextOverlay).
function previewStyle(st) {
  return {
    fontFamily: fontStack(st.font), fontWeight: st.weight, fontStyle: st.italic ? 'italic' : 'normal',
    textTransform: st.upper ? 'uppercase' : 'none', color: st.color, background: st.bg ?? 'transparent',
    padding: st.bg ? '1px 6px' : 0, borderRadius: 3,
    WebkitTextStroke: st.stroke ? `1.5px ${st.strokeColor}` : undefined, paintOrder: 'stroke fill',
    textShadow: [st.glow && `0 0 8px ${st.glowColor}`, st.extrude && `2px 2px 0 ${st.extrudeColor}`].filter(Boolean).join(', ') || undefined,
  };
}

export function addText(styleKey) {
  const ed = useEditor.getState();
  const clip = clipFromText(styleKey, currentTime(), ed.project);
  ed.addClips([clip]);
  ed.select(clip.id);
  setTimeout(() => document.querySelector('.text-edit')?.select(), 50); // gleich lostippen
}

export default function TextPanel() {
  const selected = useEditor((s) => s.project.clips.find((c) => c.id === s.selectedId && c.kind === 'text'));
  const updateClip = useEditor((s) => s.updateClip);

  return (
    <div className="text-panel">
      <div className="text-styles">
        {Object.entries(TEXT_STYLES).map(([k, st]) => (
          <button key={k} className="text-style" onClick={() => addText(k)} {...probeOn(() => overVideo([clipFromText(k, currentTime(), useEditor.getState().project)]))} title={`${st.label}: am Playhead einfügen`}>
            <span className="text-style-sample" style={previewStyle(st)}>{st.text.length > 14 ? st.text.slice(0, 13) + '…' : st.text}</span>
            <span className="text-style-label">{st.label}</span>
          </button>
        ))}
      </div>

      <h4 className="section-title">Schriftarten</h4>
      <p className="muted small hint-line">{selected ? 'Klick auf eine Schrift, um sie dem ausgewählten Text zu geben.' : 'Wähl einen Text aus, um seine Schrift zu ändern.'}</p>
      <ImportButton target="fonts" accept=".ttf,.otf,.woff,.woff2" label="Schriften importieren" hint="TTF, OTF, WOFF · landen in library/fonts" />
      <FontList value={selected} disabled={!selected} onPick={(look) => updateClip(selected.id, look)}
        probe={(look) => (selected ? tryOn(selected, look) : overVideo([{ ...clipFromText('clean', currentTime(), useEditor.getState().project), ...look }]))} />
    </div>
  );
}
