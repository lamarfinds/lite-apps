// Rechte Leiste: Einstellungen des ausgewählten Clips, auf Reiter verteilt, damit nie alles auf einmal zu sehen ist.
import { WIN } from '../lib/system.js';
import { openLeft } from '../state/handy.js';
import { useRef, useState } from 'react';
import { AudioLines, Circle, CopyPlus, Keyboard, Crop as CropIcon, Diamond, FlipHorizontal2, ImagePlus, Images, Plus, Reply, Rewind, RotateCw, Snowflake, Trash2, Undo2, Wand2, X } from 'lucide-react';
import { TRACKS, selectedIds, textEditProps, uid, useEditor, usePlayback, useUi } from '../state/store.js';
import { isLocked, maxDuration, setSpeed } from '../state/edit.js';
import { withoutMotion } from '../state/motion.js';
import { useLibrary } from '../state/library.js';
import { currentTime, pause, seekTime } from '../lib/player.js';
import { cutoutPhoto, cutoutVideo, useCutout } from '../lib/cutout.js';
import { freezeFrame, reverseClip } from '../lib/clipActions.js';
import { api } from '../lib/api.js';
import { retext } from '../lib/captions.js';
import { PLACEMENTS, applyKeyframes, placementFor } from '../remotion/animations.js';
import { GRAPHICS } from '../remotion/Graphics.jsx';
import { chatDuration, formatChat, parseChat } from '../remotion/chat.js';
import { ADJUST, FILTERS } from '../remotion/grade.js';
import { BLENDS, Graded, MASKS } from '../remotion/Look.jsx';
import { TIER_OPTIONS, phrases } from '../remotion/extras.js';
import { AnimPicker, CameraPicker } from './AnimPicker.jsx';
import { StorageSettings } from './Storage.jsx';
import { usePauses } from './Pauses.jsx';
import { Pick, Seg, toast } from './ui.jsx';
import { FontList } from './LibraryBits.jsx';
import { useShortcutsOpen } from './Shortcuts.jsx';
import { fontStack } from '../remotion/text.js';
import { probeOn, tryOn } from './Probe.jsx';
import { fromLibrary, pickFromLibrary } from './LibraryPicker.jsx';
import { askCrop } from './CropDialog.jsx';
import { cropPatch, isWhole } from '../lib/crop.js';
import { CARD_RATIO } from '../remotion/extras.js';

export function ColorRow({ label, value, onChange, optional }) {
  return (
    <label className="color-row">
      {optional && <input type="checkbox" checked={!!value} onChange={(e) => onChange(e.target.checked ? optional : null)} />}
      <span>{label}</span>
      {(value || !optional) && <input type="color" value={value ?? '#ffffff'} onChange={(e) => onChange(e.target.value)} />}
    </label>
  );
}

// Bild statt Farbe: anklicken und auswählen, ein Foto aus dem Finder oder der Mediathek darauf ziehen.
function BgImageRow({ value, onChange, label = 'Hintergrundbild', empty = 'Bild entfernen, wieder Farbe', onCrop }) {
  const input = useRef();
  const [busy, setBusy] = useState(false);
  const take = async (files) => {
    const img = files.find((f) => /\.(jpe?g|png|webp|gif|heic|heif)$/i.test(f.name));
    if (!img) return;
    setBusy(true);
    const [m] = await useLibrary.getState().importMedia([img]);
    setBusy(false);
    if (m?.type === 'image') onChange(m.url);
  };
  const onDrop = (e) => {
    e.preventDefault(); // sonst importiert das Fenster die Datei zusätzlich
    const raw = e.dataTransfer.getData('application/x-cf');
    if (!raw) return take([...e.dataTransfer.files]);
    const m = JSON.parse(raw);
    if (m.library) return m.type === 'image' && fromLibrary(m.library).then((x) => x && onChange(x.url)).catch((x) => toast(x.message));
    if (m.type === 'image') onChange(m.url);
  };
  return (
    <div className="bg-image-row" onDragOver={(e) => e.preventDefault()} onDrop={onDrop}>
      <span>{label}</span>
      {value && <div className="bg-thumb" style={{ backgroundImage: `url("${value}")` }} />}
      {value && onCrop && <button className="icon-btn" title="Bild zuschneiden" onClick={onCrop}><CropIcon size={14} /></button>}
      {value && <button className="icon-btn" title={empty} onClick={() => onChange(null)}><X size={14} /></button>}
      <button className="btn small" onClick={() => input.current.click()} disabled={busy} title="Foto wählen oder hierher ziehen">
        <ImagePlus size={14} /> {busy ? 'Lädt …' : value ? 'Ändern' : 'Bild'}
      </button>
      <button className="icon-btn" title="Bild aus der Library" onClick={async () => { const i = await pickFromLibrary(['bild', 'sticker']); if (i) fromLibrary(i).then((x) => x && onChange(x.url)).catch((x) => toast(x.message)); }}><Images size={15} /></button>
      <input ref={input} type="file" hidden accept="image/*,.heic,.heif" onChange={(e) => { take([...e.target.files]); e.target.value = ''; }} />
    </div>
  );
}

// Sticker-Paar wie in den Referenz-Reels: gespiegelte Kopie auf der anderen Seite des Kopfes, ein Rückgängig-Schritt.
export function makePair(clip) {
  const ed = useEditor.getState();
  const mirror = (o) => ({ ...o, ...(o.x != null ? { x: 100 - o.x } : {}), ...(o.rotation != null ? { rotation: -o.rotation } : {}) });
  const centered = Math.abs((clip.x ?? 50) - 50) < 10 && !clip.keyframes?.length;
  const base = centered ? { ...clip, x: 28 } : clip; // mittig: erst nach links rücken, sonst lägen beide übereinander
  const copy = { ...mirror(base), id: uid(), flip: !base.flip, keyframes: base.keyframes?.map(mirror), layer: undefined }; // eigene Ebene
  ed.setProject({ clips: [...ed.project.clips.map((c) => (c.id === clip.id ? base : c)), copy] });
  ed.select(copy.id);
}

function Keyframes({ clip }) {
  const frame = usePlayback((s) => s.frame);
  const fps = useEditor((s) => s.project.fps);
  const { addKeyframe, removeKeyframe } = useEditor.getState();
  const t = frame / fps - clip.start;
  const inside = t >= 0 && t <= clip.duration;
  const main = clip.track === 'video' && clip.fit !== 'card';
  const kfs = (clip.keyframes ?? []).filter((f) => !f.lin); // aufgenommene Bewegung zeigt MotionRecorder
  return (
    <div className="kf-box">
      <div className="kf-head">
        <strong>Keyframes</strong>
        <button className="btn small" disabled={!inside} onClick={() => addKeyframe(clip.id)} title="Hält Position, Größe, Drehung und Deckkraft am Playhead fest">
          <Diamond size={13} /> Setzen
        </button>
      </div>
      {!kfs.length && <p className="muted small hint-line">Hier einen Punkt setzen, Playhead weiterschieben, Clip verändern: dazwischen bewegt es sich weich.</p>}
      {kfs.map((f) => (
        <div key={f.t} className={`kf-row ${Math.abs(f.t - t) < 0.5 / fps ? 'active' : ''}`}>
          <button onClick={() => seekTime(clip.start + f.t)} title="Hinspringen"><Diamond size={11} fill="currentColor" /> {f.t.toFixed(2)} s</button>
          <span className="muted small">{main ? `Zoom ${Math.round((f.zoom ?? 1) * 100)} %` : [f.x !== undefined && `${Math.round(f.x)}/${Math.round(f.y)}`, f.scale !== undefined && `${Math.round(f.scale * 100)} %`, f.rotation !== undefined && `${Math.round(f.rotation)}°`].filter(Boolean).join(' · ')}</span>
          <button className="icon-btn" onClick={() => removeKeyframe(clip.id, f.t)} title="Keyframe löschen"><X size={13} /></button>
        </div>
      ))}
    </div>
  );
}

// Bewegung mit der Maus aufnehmen (die Aufnahme selbst läuft in der Vorschau, siehe Preview.jsx)
function MotionRecorder({ clip }) {
  const armed = usePlayback((s) => s.rec === clip.id);
  const has = clip.keyframes?.some((f) => f.lin);
  const arm = () => {
    if (armed) return usePlayback.setState({ rec: null });
    pause();
    const t = currentTime();
    if (t < clip.start || t > clip.start + clip.duration - 0.3) seekTime(clip.start);
    usePlayback.setState({ rec: clip.id });
  };
  return (
    <div className="kf-box">
      <button className={`btn full rec-btn ${armed ? 'armed' : ''}`} onClick={arm}><Circle size={12} fill="currentColor" /> {armed ? 'Bereit: jetzt in der Vorschau ziehen' : has ? 'Bewegung neu aufnehmen' : 'Bewegung aufnehmen'}</button>
      {has ? (
        <div className="kf-row"><span>Aufgenommene Bewegung</span>
          <button className="icon-btn" title="Bewegung entfernen" onClick={() => useEditor.getState().edit((p) => ({ ...p, clips: p.clips.map((c) => (c.id === clip.id ? withoutMotion(c) : c)) }))}><X size={13} /></button>
        </div>
      ) : <p className="muted small hint-line">Zieh den Clip mit der Maus durchs Bild, während das Video läuft. Er fliegt danach genau so.</p>}
    </div>
  );
}

function PersonCutout({ clip, set }) {
  const job = useCutout((s) => s.jobs[clip.src]);
  if (clip.kind !== 'video' || (WIN && !clip.personSrc)) return null;
  const running = job && job.progress < 1;
  return (
    <div className="kf-box">
      <div className="kf-head"><strong>Person freistellen</strong>
        {!clip.personSrc && !running && <button className="btn small" onClick={() => cutoutVideo(clip.src)}>Freistellen</button>}
      </div>
      {running && <div className="cutout-progress"><div className="bar"><i style={{ width: `${Math.round(job.progress * 100)}%` }} /></div><span className="muted small">{Math.round(job.progress * 100)} %</span></div>}
      {job?.error && <p className="error-text small">{job.error}</p>}
      {clip.personSrc ? (
        <label className="field toggle">
          <input type="checkbox" checked={clip.person !== false} onChange={(e) => set({ person: e.target.checked })} />
          <span>Einblendungen mit „Hinter der Person“ liegen hinter dir</span>
        </label>
      ) : !running && <p className="muted small hint-line">Danach kannst du Texte, Sticker und Farbflächen hinter dich legen. <button type="button" className="link" onClick={() => openLeft({ leftTab: 'effects' })}>Effekte öffnen</button></p>}
    </div>
  );
}

export async function cropClip(clip) {
  const crop = await askCrop({ src: clip.src, crop: clip.crop });
  if (crop) useEditor.getState().updateClip(clip.id, cropPatch(clip, crop));
}
// Bilder und Sticker, außer animierte GIFs: die zeichnet der Player selbst
export const canCrop = (clip) => clip.kind === 'image' && !/\.gif$/i.test(clip.src);
const CropButton = ({ clip }) => canCrop(clip) && (
  <button className="btn small full" style={{ marginBottom: 8 }} title="Ausschnitt wählen. Das Bild selbst bleibt unverändert." onClick={() => cropClip(clip)}><CropIcon size={14} /> {clip.crop ? 'Zuschnitt ändern' : 'Zuschneiden'}</button>
);

// Bild in der Beutekarte: durchsichtige Bilder stehen ganz auf der Stufenfarbe, Fotos füllen die Karte
async function seeThrough(url) {
  const img = new Image();
  img.src = url;
  await img.decode();
  const c = Object.assign(document.createElement('canvas'), { width: 24, height: 24 }), x = c.getContext('2d');
  x.drawImage(img, 0, 0, 24, 24);
  return x.getImageData(0, 0, 24, 24).data.some((v, i) => i % 4 === 3 && v < 200);
}
function CardImage({ clip, set }) {
  const put = async (img) => set(img ? { img, imgCrop: undefined, imgFit: (await seeThrough(img).catch(() => false)) ? 'contain' : 'cover' } : { img: undefined, imgCrop: undefined, imgFit: undefined });
  const cut = async () => {
    const crop = await askCrop({ src: clip.img, crop: clip.imgCrop, own: clip.imgFit === 'contain' ? undefined : ['Karte', CARD_RATIO] });
    if (crop) set({ imgCrop: isWhole(crop) ? undefined : crop });
  };
  return (
    <>
      <BgImageRow label="Bild" value={clip.img} onChange={put} empty="Bild entfernen, die Karte ist wieder durchsichtig" onCrop={cut} />
      {clip.img && <Choice label="Bild zeigen" value={clip.imgFit ?? 'cover'} options={[['cover', 'Füllen'], ['contain', 'Ganz']]} onChange={(imgFit) => set({ imgFit })} probe={(imgFit) => tryOn(clip, { imgFit })} />}
    </>
  );
}

function PhotoTools({ clip }) {
  const job = useCutout((s) => s.jobs[clip.src]);
  const busy = job && job.progress < 1;
  async function saveSticker() {
    try { await api.post('/api/library/sticker-from', { url: clip.src, name: clip.name, crop: clip.crop }); await useLibrary.getState().loadLibrary(); toast('Als Sticker gespeichert', false, ['Zeigen', () => openLeft({ leftTab: 'stickers', stickerKind: 'stickers', stickerCat: 'Eigene' })]); }
    catch (e) { toast(e.message); }
  }
  return (
    <div className="btn-row" style={{ marginBottom: 12 }}>
      {!WIN && <button className="btn small" disabled={busy || /_frei\.png$/.test(clip.src)} title="Hintergrund entfernen" onClick={() => cutoutPhoto(clip)}>{busy ? 'Entferne …' : 'Freistellen'}</button>}
      <button className="btn small" title="In deiner Sticker-Sammlung speichern" onClick={saveSticker}>Als Sticker</button>
      {job?.error && <p className="error-text small" style={{ gridColumn: '1 / -1' }}>{job.error}</p>}
    </div>
  );
}

function TextSettings({ clip, set }) {
  return (
    <>
      <textarea className="text-edit" value={clip.text ?? ''} rows={2} placeholder="Dein Text" {...textEditProps()}
        onChange={(e) => useEditor.getState().live(clip.id, { text: e.target.value, name: e.target.value.split('\n')[0] || 'Text' })} />
      <details className="more font-pick"><summary>Schrift<em style={{ fontFamily: fontStack(clip.font) }}>{clip.font.replace(/^CF /, '')}</em></summary>
        <FontList short value={clip} onPick={set} probe={(look) => tryOn(clip, look)} />
      </details>
      <p className="muted small hint-line"><strong>*Wort*</strong> = markiert · gewöhnlich, selten, episch, legendär … leuchten von selbst</p>
      {[...new Set(phrases(clip.text))].map((p) => (
        <label key={p} className="field row">
          <span>„{p}“</span>
          <select value={clip.hc?.[p] ?? ''} onChange={(e) => set({ hc: { ...clip.hc, [p]: e.target.value || undefined } })}>
            <option value="">Limette</option>
            {TIER_OPTIONS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </select>
        </label>
      ))}
      <ColorRow label="Farbe" value={clip.color} onChange={(color) => set({ color })} />
      {(clip.text ?? '').includes('\n') && <ColorRow label="Farbe ab 2. Zeile" value={clip.color2} optional="#ff2d2d" onChange={(color2) => set({ color2 })} />}
      <ColorRow label="Kasten dahinter" value={clip.bg} optional="#000000" onChange={(bg) => set({ bg })} />
      <ColorRow label="Kontur" value={clip.stroke ? clip.strokeColor ?? '#000000' : null} optional="#000000"
        onChange={(c) => set(c ? { stroke: clip.stroke || 0.1, strokeColor: c } : { stroke: 0 })} />
      {clip.stroke > 0 && <Slider clip={clip} field={{ key: 'stroke', label: 'Konturstärke' }} min={0.02} max={0.3} format={(v) => Math.round(v * 100)} />}
      <ColorRow label="3D-Kante" value={clip.extrude ? clip.extrudeColor ?? '#111111' : null} optional="#111111"
        onChange={(c) => set({ extrude: !!c, extrudeColor: c ?? clip.extrudeColor })} />
      <div className="field toggle-row">
        <label className="field toggle" {...probeOn(() => tryOn(clip, { upper: !clip.upper }))}><input type="checkbox" checked={!!clip.upper} onChange={(e) => set({ upper: e.target.checked })} /><span>GROSS</span></label>
        <label className="field toggle" {...probeOn(() => tryOn(clip, { italic: !clip.italic }))}><input type="checkbox" checked={!!clip.italic} onChange={(e) => set({ italic: e.target.checked })} /><span>Kursiv</span></label>
        <label className="field toggle" {...probeOn(() => tryOn(clip, { weight: (clip.weight ?? 700) >= 700 ? 400 : 800 }))}><input type="checkbox" checked={(clip.weight ?? 700) >= 700} onChange={(e) => set({ weight: e.target.checked ? 800 : 400 })} /><span>Fett</span></label>
      </div>
      <Slider clip={clip} field={{ key: 'maxWidth', label: 'Zeilenbreite' }} min={20} max={100} step={1} format={(v) => `${Math.round(v ?? 90)} %`} />
    </>
  );
}

function GraphicSettings({ clip, set }) {
  const g = GRAPHICS[clip.variant];
  if (!g) return null;
  return (
    <>
      {g.chat && <ChatEditor clip={clip} />}
      {g.image && <CardImage clip={clip} set={set} />}
      {g.fields.map(([key, label, options]) => (options ? <Pick key={key} label={label} value={clip[key] ?? ''} options={options} onChange={(v) => set({ [key]: v })} probe={(v) => tryOn(clip, { [key]: v })} /> : (
        <label key={key} className="field">
          <span>{label}</span>
          {/Zeile/.test(label)
            ? <textarea className="text-edit" rows={3} value={clip[key] ?? ''} {...textEditProps()} onChange={(e) => useEditor.getState().live(clip.id, { [key]: e.target.value })} />
            : <input className="text-input" value={clip[key] ?? ''} {...textEditProps()} onChange={(e) => useEditor.getState().live(clip.id, { [key]: e.target.value })} />}
        </label>
      )))}
      {!g.noColors && <ColorRow label={g.colorLabels?.[0] ?? 'Farbe 1'} value={clip.color ?? g.c1} onChange={(color) => set({ color })} />}
      {!g.noColors && g.colorLabels?.length !== 1 && <ColorRow label={g.colorLabels?.[1] ?? 'Farbe 2 (Verlauf)'} value={clip.color2 ?? g.c2} onChange={(color2) => set({ color2 })} />}
      {!g.noDark && <label className="field toggle"><input type="checkbox" checked={!!clip.dark} onChange={(e) => set({ dark: e.target.checked })} /><span>{g.darkLabel ?? 'Dunkles Glas'}</span></label>}
    </>
  );
}

// Gespräch: eine Zeile pro Nachricht, der Pfeil wechselt die Seite
function ChatEditor({ clip }) {
  const msgs = parseChat(clip.text);
  const { live, updateClip } = useEditor.getState();
  const box = useRef();
  const save = (next, extra) => updateClip(clip.id, { text: formatChat(next), ...extra });
  const add = (reply) => {
    save([...msgs, { reply, text: '' }], { duration: Math.max(clip.duration, chatDuration(msgs.length + 1)) }); // sonst käme die neue Nachricht erst nach dem Clipende
    requestAnimationFrame(() => box.current?.querySelector('.chat-row:last-child input')?.focus());
  };
  const last = msgs.at(-1)?.reply ?? true;
  return (
    <div className="chat-editor">
      <div ref={box}>
        {msgs.map((m, i) => (
          <div key={i} className={`chat-row ${m.reply ? 'reply' : ''}`}>
            <button className="icon-btn" title={m.reply ? 'Antwort (links). Klick: nach rechts' : 'Deine Nachricht (rechts). Klick: nach links'}
              onClick={() => save(msgs.map((x, k) => (k === i ? { ...x, reply: !x.reply } : x)))}><Reply size={14} style={m.reply ? undefined : { transform: 'scaleX(-1)' }} /></button>
            <input className="text-input" value={m.text} placeholder={m.reply ? 'Antwort …' : 'Nachricht …'} aria-label={`${m.reply ? 'Antwort' : 'Nachricht'} ${i + 1}`} {...textEditProps()}
              onChange={(e) => live(clip.id, { text: formatChat(msgs.map((x, k) => (k === i ? { ...x, text: e.target.value } : x))) })} />
            <button className="icon-btn danger" disabled={msgs.length < 2} title="Nachricht entfernen" onClick={() => save(msgs.filter((_, k) => k !== i))}><X size={13} /></button>
          </div>
        ))}
      </div>
      <div className="btn-row">
        <button className="btn small" onClick={() => add(last)} title="Noch eine von derselben Person"><Plus size={14} /> Nachricht</button>
        <button className="btn small" onClick={() => add(!last)} title="Die andere Person antwortet"><Reply size={14} /> Antwort</button>
      </div>
    </div>
  );
}

// Regler mit einem Undo-Schritt pro Zug statt einem pro Pixel.
function Slider({ clip: raw, field, min, max, step = 0.01, format = (v) => v }) {
  const { snapshot, live, dropSnapshotIfUnchanged } = useEditor.getState();
  const frame = usePlayback((s) => (raw.keyframes?.length ? s.frame : 0));
  const clip = raw.keyframes?.length ? applyKeyframes(raw, frame / useEditor.getState().project.fps - raw.start) : raw;
  return (
    <label className="field" onDoubleClick={() => field.reset !== undefined && useEditor.getState().updateClip(clip.id, { [field.key]: field.reset })}
      title={field.reset !== undefined ? 'Doppelklick: zurücksetzen' : undefined}>
      <span>{field.label}<em>{format(clip[field.key])}</em></span>
      <input type="range" min={min} max={max} step={step} value={clip[field.key] ?? field.fallback ?? 0}
        onPointerDown={snapshot} onPointerUp={dropSnapshotIfUnchanged}
        onChange={(e) => live(clip.id, { [field.key]: Number(e.target.value) })} />
    </label>
  );
}

function NumberField({ label, value, onChange, step = 0.1, min = 0 }) {
  return (
    <label className="field row">
      <span>{label}</span>
      <input type="number" step={step} min={min} value={Number((value ?? 0).toFixed(2))}
        onChange={(e) => e.target.value !== '' && onChange(Math.max(min, Number(e.target.value)))} />
    </label>
  );
}

export function Choice({ label, value, options, onChange, probe }) {
  return <div className="field"><span>{label}</span><Seg className="small" label={label} value={value} options={options} onChange={onChange} probe={probe} /></div>;
}
const Toggle = ({ label, on, onChange, title, children, probe }) => (
  <label className="field toggle" title={title} {...probeOn(probe && (() => probe(!on)))}><input type="checkbox" checked={!!on} onChange={(e) => onChange(e.target.checked)} /><span>{label}</span>{children}</label>
);
const pct = (v) => `${Math.round((v ?? 1) * 100)} %`;
const comma = (v, n = 1) => v.toFixed(n).replace('.', ',');

function ProjectSettings() {
  const project = useEditor((s) => s.project);
  const setProject = useEditor((s) => s.setProject);
  const hasMusic = project.clips.some((c) => c.track === 'music');
  return (
    <>
      <h3>Projekt</h3>
      <NumberField label="Foto-Dauer (s)" value={project.photoDuration} min={0.5} onChange={(photoDuration) => setProject({ photoDuration })} />
      <Toggle label="Musik unter Sprache leiser" on={project.duck} onChange={(on) => setProject({ duck: on ? 0.25 : undefined })} title="Die Musik geht automatisch runter, sobald gesprochen wird" />
      {project.duck && (
        <label className="field">
          <span>Musik beim Sprechen<em>{pct(project.duck)}</em></span>
          <input type="range" min={0.05} max={0.8} step={0.05} value={project.duck} onChange={(e) => useEditor.getState().liveProject({ ...useEditor.getState().project, duck: Number(e.target.value) })} />
        </label>
      )}
      {project.duck && !hasMusic && <p className="muted small hint-line">In der Musik-Spur liegt noch nichts.</p>}
      <Toggle label="Lautstärke für TikTok anpassen" on={project.loudness !== false} onChange={(loudness) => setProject({ loudness })} title="Der Export wird so laut wie andere Videos (−14 LUFS)" />
      <StorageSettings />
      <button className="btn small full" style={{ marginTop: 14 }} onClick={() => useShortcutsOpen.setState({ open: true })} title="Alle Tasten auf einen Blick (?)"><Keyboard size={14} /> Tastenkürzel</button>
    </>
  );
}

// Tempo: Dauer, Untertitel und alles dahinter ziehen mit
const SPEEDS = [0.25, 0.5, 1, 1.5, 2, 4];
function Speed({ clip }) {
  const base = useRef();
  const { snapshot, dropSnapshotIfUnchanged, liveProject } = useEditor.getState();
  const v = clip.speed ?? 1;
  const down = () => { snapshot(); base.current = useEditor.getState().project; };
  const live = (x) => { if (!base.current) down(); liveProject(setSpeed(base.current, clip.id, Math.abs(x - 1) < 0.04 ? 1 : +x.toFixed(2))); };
  return (
    <div className="field">
      <span>Tempo<em>{comma(v, 2)}×</em></span>
      <input type="range" min={Math.log(0.2)} max={Math.log(8)} step={0.01} value={Math.log(v)} aria-label="Tempo" onPointerDown={down}
        onPointerUp={() => { base.current = null; dropSnapshotIfUnchanged(); }} onBlur={() => { base.current = null; }} onChange={(e) => live(Math.exp(Number(e.target.value)))} />
      <div className="chips tight">{SPEEDS.map((x) => <button key={x} className={Math.abs(v - x) < 0.01 ? 'active' : ''} onClick={() => useEditor.getState().setSpeed(clip.id, x)} {...probeOn(() => tryOn(clip, { speed: x }))}>{String(x).replace('.', ',')}×</button>)}</div>
    </div>
  );
}

// Werte in clip.adjust; Doppelklick setzt einen Regler zurück
function Adjust({ clip }) {
  const { snapshot, live, dropSnapshotIfUnchanged, updateClip } = useEditor.getState();
  const adj = clip.adjust ?? {};
  return (
    <>
      {ADJUST.map(([k, label, min = -1]) => (
        <label key={k} className="field" title="Doppelklick: zurücksetzen" onDoubleClick={() => updateClip(clip.id, { adjust: { ...adj, [k]: undefined } })}>
          <span>{label}<em>{Math.round((adj[k] ?? 0) * 100)}</em></span>
          <input type="range" min={min} max={1} step={0.01} value={adj[k] ?? 0} onPointerDown={snapshot} onPointerUp={dropSnapshotIfUnchanged}
            onChange={(e) => live(clip.id, { adjust: { ...adj, [k]: Number(e.target.value) } })} />
        </label>
      ))}
      {Object.values(adj).some(Boolean) && <button className="btn small full" onClick={() => updateClip(clip.id, { adjust: undefined })}><Undo2 size={14} /> Regler zurücksetzen</button>}
    </>
  );
}

function Filters({ clip, set }) {
  const thumb = clip.thumb ?? clip.src;
  const all = () => {
    const { filter, filterAmount, adjust } = clip;
    useEditor.getState().edit((p) => ({ ...p, clips: p.clips.map((c) => (c.track === 'video' ? { ...c, filter, filterAmount, adjust } : c)) }));
    toast('Farbe gilt jetzt für alle Clips');
  };
  return (
    <>
      <div className="tiles">
        {[[undefined, { label: 'Original' }], ...Object.entries(FILTERS)].map(([k, f]) => (
          <button key={k ?? 'none'} className={`tile ${clip.filter === k ? 'active' : ''}`} aria-pressed={clip.filter === k} onClick={() => set({ filter: k })} {...probeOn(() => tryOn(clip, { filter: k }))}>
            <span className="tile-face"><Graded clip={{ id: `f-${k}`, filter: k }}><img src={thumb} alt="" className="cover" /></Graded></span><span className="ellipsis">{f.label}</span>
          </button>
        ))}
      </div>
      {clip.filter && <Slider clip={clip} field={{ key: 'filterAmount', label: 'Stärke', fallback: 1, reset: 1 }} min={0} max={1.5} format={pct} />}
      <details className="more" open={Object.values(clip.adjust ?? {}).some(Boolean)}><summary>Farbe selbst einstellen</summary><Adjust clip={clip} /></details>
      {clip.track === 'video' && (clip.filter || clip.adjust) && <button className="btn small full" onClick={all}>Auf alle Clips anwenden</button>}
    </>
  );
}

function GreenScreen({ clip, set }) {
  return (
    <>
      <ColorRow label="Farbe entfernen (Greenscreen)" value={clip.keyColor} optional="#00d62f" onChange={(keyColor) => set({ keyColor: keyColor ?? undefined })} />
      {clip.keyColor && <Slider clip={clip} field={{ key: 'keyAmount', label: 'Wie viel davon', fallback: 0.35 }} min={0.05} max={0.8} format={(v) => pct(v ?? 0.35)} />}
    </>
  );
}

function Sound({ clip, set }) {
  const { detachAudio } = useEditor.getState();
  const half = Math.max(0.1, Math.min(5, clip.duration / 2));
  return (
    <>
      <Slider clip={clip} field={{ key: 'volume', label: 'Lautstärke', reset: 1 }} min={0} max={2} format={pct} />
      <Slider clip={clip} field={{ key: 'fadeIn', label: 'Einblenden', reset: 0 }} min={0} max={half} step={0.1} format={(v) => `${comma(v ?? 0)} s`} />
      <Slider clip={clip} field={{ key: 'fadeOut', label: 'Ausblenden', reset: 0 }} min={0} max={half} step={0.1} format={(v) => `${comma(v ?? 0)} s`} />
      {clip.track === 'video' && (
        <div className="stack">
          <button className="btn small full" onClick={() => usePauses.setState({ open: true })}><Wand2 size={14} /> Sprechpausen schneiden</button>
          <button className="btn small full" disabled={!(clip.volume ?? 1)} onClick={() => detachAudio(clip.id)}><AudioLines size={14} /> Ton vom Video lösen</button>
        </div>
      )}
      {clip.track === 'music' && <DuckHint />}
    </>
  );
}
const DuckHint = () => {
  const duck = useEditor((s) => s.project.duck);
  return <Toggle label="Unter Sprache leiser" on={duck} onChange={(on) => useEditor.getState().setProject({ duck: on ? 0.25 : undefined })} title="Gilt für die ganze Musik-Spur" />;
};

// Ausschnitt eines Hauptclips: Zoom, Verschieben, Drehen, Spiegeln
function Crop({ clip, set }) {
  const changed = (clip.zoom ?? 1) !== 1 || clip.panX || clip.panY || clip.tilt || clip.turn || clip.flip;
  return (
    <>
      <Slider clip={clip} field={{ key: 'zoom', label: 'Zoom', fallback: 1, reset: 1 }} min={1} max={4} format={pct} />
      <Slider clip={clip} field={{ key: 'panX', label: 'Waagerecht', reset: 0 }} min={-60} max={60} step={0.5} format={(v) => Math.round(v ?? 0)} />
      <Slider clip={clip} field={{ key: 'panY', label: 'Senkrecht', reset: 0 }} min={-60} max={60} step={0.5} format={(v) => Math.round(v ?? 0)} />
      <Slider clip={clip} field={{ key: 'tilt', label: 'Gerade richten', reset: 0 }} min={-20} max={20} step={0.5} format={(v) => `${comma(v ?? 0)}°`} />
      <div className="btn-row three">
        <button className="btn small" onClick={() => set({ turn: ((clip.turn ?? 0) + 1) % 4 })} title="Um 90° drehen"><RotateCw size={14} /> 90°</button>
        <button className="btn small" onClick={() => set({ flip: !clip.flip })} {...probeOn(() => tryOn(clip, { flip: !clip.flip }))}><FlipHorizontal2 size={14} /> Spiegeln</button>
        <button className="btn small" disabled={!changed} onClick={() => set({ zoom: 1, panX: 0, panY: 0, tilt: 0, turn: 0, flip: false })} title="Ausschnitt zurücksetzen"><Undo2 size={14} /></button>
      </div>
    </>
  );
}

const Position = ({ clip }) => (
  <>
    <Slider clip={clip} field={{ key: 'x', label: 'Waagerecht', reset: 50 }} min={-20} max={120} step={0.5} format={(v) => `${Math.round(v)} %`} />
    <Slider clip={clip} field={{ key: 'y', label: 'Senkrecht', reset: 50 }} min={-20} max={120} step={0.5} format={(v) => `${Math.round(v)} %`} />
    <Slider clip={clip} field={{ key: 'scale', label: 'Größe' }} min={0.03} max={1.5} format={pct} />
  </>
);

function Timing({ clip, set }) {
  return (
    <div className="pair">
      <NumberField label="Start" value={clip.start} onChange={(start) => set({ start })} />
      <NumberField label="Dauer" value={clip.duration} min={0.1} onChange={(d) => set({ duration: Math.min(d, maxDuration(clip)) })} />
    </div>
  );
}

function VideoClip({ clip, set }) {
  const isCard = clip.fit === 'card', isVideo = clip.kind === 'video';
  const t = currentTime();
  const inside = t >= clip.start && t < clip.start + clip.duration;
  const fitted = (fit) => (fit === 'card' && !isCard ? { fit, x: 50, y: 45, scale: 0.78, radius: 2.5, animIn: 'none', animOut: 'none' } : { fit });
  return (
    <>
      {isVideo ? <Speed clip={clip} /> : <NumberField label="Dauer (s)" value={clip.duration} min={0.1} onChange={(duration) => set({ duration })} />}
      <Choice label="Einpassen" value={clip.fit} onChange={(fit) => set(fitted(fit))} probe={(fit) => tryOn(clip, fitted(fit))}
        options={[['cover', 'Füllen'], ['blur', 'Unscharf'], ['contain', 'Ganz'], ['card', 'Karte']]} />
      {isCard ? (
        <>
          <ColorRow label="Hintergrundfarbe" value={clip.bgColor ?? '#a3e635'} onChange={(bgColor) => set({ bgColor })} />
          <BgImageRow value={clip.bgImage} onChange={(bgImage) => set({ bgImage })} />
          <Position clip={clip} />
          <Slider clip={clip} field={{ key: 'radius', label: 'Rundung', reset: 0 }} min={0} max={8} step={0.5} format={(v) => comma(v ?? 0)} />
        </>
      ) : <Crop clip={clip} set={set} />}
      {isVideo && (
        <div className="btn-row">
          <button className="btn small" disabled={!inside} onClick={() => freezeFrame(clip, currentTime())} title="Bild am Playhead für 2 Sekunden einfrieren"><Snowflake size={14} /> Standbild</button>
          <button className="btn small" onClick={() => reverseClip(clip)}><Rewind size={14} /> Rückwärts</button>
        </div>
      )}
      <PersonCutout clip={clip} set={set} />
      <CropButton clip={clip} />
      {clip.kind === 'image' && <PhotoTools clip={clip} />}
    </>
  );
}

function OverlayClip({ clip, set }) {
  const isText = clip.kind === 'text', isGraphic = clip.kind === 'graphic', picture = !isText && !isGraphic;
  const quick = Object.entries(PLACEMENTS).map(([k, p]) => [k, p.label]);
  const placed = (k) => { const { x, y, scale } = placementFor(k, useEditor.getState().project.format); return isText ? { x, y } : { x, y, scale }; };
  return (
    <>
      {isText && <TextSettings clip={clip} set={set} />}
      {isGraphic && <GraphicSettings clip={clip} set={set} />}
      <div className="field"><span>Platz</span><Seg className="small" label="Platz" value={null} options={quick} onChange={(k) => set(placed(k))} probe={(k) => tryOn(clip, placed(k))} /></div>
      <Position clip={clip} />
      <Slider clip={clip} field={{ key: 'rotation', label: 'Drehung', reset: 0 }} min={-180} max={180} step={1} format={(v) => `${Math.round(v ?? 0)}°`} />
      <Toggle label="Hinter der Person" on={clip.behind} onChange={(behind) => set({ behind })} title="Das Video muss dafür freigestellt sein" />
      {picture && (
        <div className="btn-row">
          <button className="btn small" onClick={() => set({ flip: !clip.flip })} {...probeOn(() => tryOn(clip, { flip: !clip.flip }))}><FlipHorizontal2 size={14} /> Spiegeln</button>
          <button className="btn small" onClick={() => makePair(clip)} title="Gespiegelte Kopie auf der anderen Seite"><CopyPlus size={14} /> Als Paar</button>
        </div>
      )}
      {clip.kind === 'video' && <Speed clip={clip} />}
      <CropButton clip={clip} />
      {clip.kind === 'image' && !/\.svg$/.test(clip.src) && <PhotoTools clip={clip} />}
      <Timing clip={clip} set={set} />
    </>
  );
}

function OverlayLook({ clip, set }) {
  const picture = clip.kind !== 'text';
  return (
    <>
      <Slider clip={clip} field={{ key: 'opacity', label: 'Deckkraft', fallback: 1, reset: 1 }} min={0} max={1} format={pct} />
      <Toggle label="Schatten" on={clip.shadow !== false} onChange={(shadow) => set({ shadow })} probe={(shadow) => tryOn(clip, { shadow })} />
      <Toggle label="Leuchten" on={clip.glow} onChange={(glow) => set({ glow })} probe={(glow) => tryOn(clip, { glow })}>
        {clip.glow && <input type="color" value={clip.glowColor ?? clip.color ?? '#ffffff'} onChange={(e) => set({ glowColor: e.target.value })} title="Farbe" />}
      </Toggle>
      {picture && (
        <>
          <Toggle label="Sticker-Rand" on={clip.outline} onChange={(outline) => set({ outline })} probe={(outline) => tryOn(clip, { outline })}>
            {clip.outline && <input type="color" value={clip.outlineColor ?? '#ffffff'} onChange={(e) => set({ outlineColor: e.target.value })} title="Randfarbe" />}
          </Toggle>
          {clip.outline && <Slider clip={clip} field={{ key: 'outlineWidth', label: 'Randstärke', fallback: 1, reset: 1 }} min={0.3} max={3} step={0.1} format={pct} />}
          <Toggle label="Handy-Rahmen (für App-Screenshots)" on={clip.frame === 'phone'} onChange={(on) => set({ frame: on ? 'phone' : null })} probe={(on) => tryOn(clip, { frame: on ? 'phone' : null })} />
          <Slider clip={clip} field={{ key: 'radius', label: 'Rundung', reset: 0 }} min={0} max={8} step={0.5} format={(v) => comma(v ?? 0)} />
          <Pick label="Form" value={clip.mask ?? 'none'} options={MASKS} onChange={(mask) => set({ mask })} probe={(mask) => tryOn(clip, { mask })} />
        </>
      )}
      <Pick label="Mischen mit dem Video" value={clip.blend ?? 'normal'} options={BLENDS} onChange={(blend) => set({ blend })} probe={(blend) => tryOn(clip, { blend })} />
      {picture && <><GreenScreenIf clip={clip} set={set} /><h4 className="section-title">Farbe</h4><Filters clip={clip} set={set} /></>}
    </>
  );
}
const GreenScreenIf = (p) => (p.clip.kind === 'video' ? <GreenScreen {...p} /> : null); // Stanzen geht nur bei Videos, Fotos stellt „Hintergrund entfernen“ frei

function ColorSettings({ clip, set }) {
  return (
    <>
      <Pick label="Art" value={clip.mode ?? 'fill'} onChange={(mode) => set({ mode })} probe={(mode) => tryOn(clip, { mode })}
        options={[['fill', 'Farbe'], ['spotlight', 'Spotlight'], ['blur', 'Unschärfe'], ['focus', 'Fokus'], ['mono', 'Schwarz-Weiß'], ['flash', 'Blitz']]} />
      {['fill', 'spotlight', 'flash', undefined].includes(clip.mode) && <ColorRow label="Farbe" value={clip.color} onChange={(color) => set({ color })} />}
      {(clip.mode ?? 'fill') === 'fill' && !clip.bgImage && <ColorRow label="Verlauf zu" value={clip.color2} optional="#ec4899" onChange={(color2) => set({ color2 })} />}
      {(clip.mode ?? 'fill') === 'fill' && <BgImageRow value={clip.bgImage} onChange={(bgImage) => set({ bgImage })} />}
      {['blur', 'focus'].includes(clip.mode) && <Slider clip={clip} field={{ key: 'amount', label: 'Stärke', fallback: 1, reset: 1 }} min={0.2} max={2.5} format={pct} />}
      <Slider clip={clip} field={{ key: 'opacity', label: 'Deckkraft', fallback: 1, reset: 1 }} min={0} max={1} format={pct} />
      <Toggle label="Hinter der Person" on={clip.behind} onChange={(behind) => set({ behind })} title="Das Video muss dafür freigestellt sein" />
      <Timing clip={clip} set={set} />
      <Keyframes clip={clip} />
    </>
  );
}

function RainSettings({ clip, set }) {
  const rain = clip.variant === 'money' || clip.variant === 'emoji';
  return (
    <>
      {clip.variant === 'emoji' && <label className="field"><span>Emojis</span><input className="text-input" value={clip.emoji ?? ''} {...textEditProps()} onChange={(e) => useEditor.getState().live(clip.id, { emoji: e.target.value })} /></label>}
      {rain ? <Slider clip={clip} field={{ key: 'count', label: 'Anzahl', fallback: 26, reset: 26 }} min={6} max={60} step={1} format={(v) => Math.round(v ?? 26)} />
        : (
          <>
            <Slider clip={clip} field={{ key: 'x', label: 'Startpunkt waagerecht' }} min={0} max={100} step={0.5} format={(v) => `${Math.round(v)} %`} />
            <Slider clip={clip} field={{ key: 'y', label: 'Startpunkt senkrecht' }} min={0} max={100} step={0.5} format={(v) => `${Math.round(v)} %`} />
          </>
        )}
      {rain && <Toggle label="Hinter der Person" on={clip.behind} onChange={(behind) => set({ behind })} title="Das Video muss dafür freigestellt sein" />}
      <Timing clip={clip} set={set} />
    </>
  );
}

const CaptionClip = ({ clip, set }) => (
  <>
    <textarea className="text-edit" rows={2} value={clip.text ?? ''} {...textEditProps()} onChange={(e) => useEditor.getState().live(clip.id, retext(clip, e.target.value))} />
    <p className="muted small hint-line">Stil, Größe, Position und Farben gelten für alle: <button type="button" className="link" onClick={() => openLeft({ leftTab: 'captions', captionTab: 'style' })}>Untertitel-Stil öffnen</button></p>
    <Timing clip={clip} set={set} />
  </>
);

// Reiter je nach Art des Clips: [Schlüssel, Name, Inhalt]
function tabsFor(clip) {
  if (clip.kind === 'caption') return [['clip', 'Text', CaptionClip]];
  if (clip.kind === 'color') return [['clip', 'Fläche', ColorSettings]];
  if (clip.kind === 'confetti') return [['clip', 'Regen', RainSettings]];
  if (clip.kind === 'audio') return [['clip', 'Ton', (p) => <><Sound {...p} /><Speed clip={p.clip} /><Timing {...p} /></>]];
  const sound = clip.kind === 'video' ? [['sound', 'Ton', Sound]] : [];
  if (clip.track === 'video') {
    return [['clip', 'Clip', VideoClip], ['look', 'Farbe', (p) => <><Filters {...p} />{p.clip.kind === 'video' && <GreenScreen {...p} />}</>], ...sound,
      ['move', 'Bewegung', (p) => <><h4 className="section-title first">Kamera</h4><CameraPicker {...p} Slider={Slider} />{p.clip.fit === 'card' && <><h4 className="section-title">Karte</h4><MotionRecorder clip={p.clip} /><AnimPicker {...p} Slider={Slider} /></>}<Keyframes clip={p.clip} /></>]];
  }
  if (clip.kind === 'graphic') return [['clip', 'Grafik', OverlayClip], ['move', 'Bewegung', (p) => <><MotionRecorder clip={p.clip} /><Slider clip={p.clip} field={{ key: 'opacity', label: 'Deckkraft', fallback: 1, reset: 1 }} min={0} max={1} format={pct} /><Keyframes clip={p.clip} /></>]];
  return [['clip', clip.kind === 'text' ? 'Text' : 'Clip', OverlayClip], ['move', 'Animation', (p) => (
    <>
      <MotionRecorder clip={p.clip} />
      <AnimPicker {...p} Slider={Slider} />
      {/^fly/.test(p.clip.animIn ?? '') && <Toggle label="Bewegungsunschärfe" on={p.clip.motionBlur !== false} onChange={(motionBlur) => p.set({ motionBlur })} />}
      <Keyframes clip={p.clip} />
    </>
  )], ['look', 'Look', OverlayLook], ...sound];
}

function Several({ ids }) {
  const ed = useEditor.getState();
  return (
    <>
      <h3>{ids.length} Clips ausgewählt</h3>
      <p className="muted small hint-line">Ziehen verschiebt alle zusammen. ⌘-Klick nimmt einzelne dazu oder heraus.</p>
      <div className="stack">
        <button className="btn full" onClick={ed.duplicate}><CopyPlus size={15} /> Duplizieren</button>
        <button className="btn full" disabled={!ed.canPaste()} onClick={ed.pasteLook}>Kopiertes Aussehen übernehmen</button>
        <button className="btn full" onClick={() => ed.deleteClips()}><Trash2 size={15} /> Löschen</button>
      </div>
    </>
  );
}

export default function Inspector() {
  const clip = useEditor((s) => s.project.clips.find((c) => c.id === s.selectedId));
  const locked = useEditor((s) => clip && isLocked(s.project, clip.track));
  const ids = useEditor(selectedIds);
  const updateClip = useEditor((s) => s.updateClip);
  const wanted = useUi((s) => s.inspectorTab ?? 'clip');
  if (!clip || ids.length > 1) return <aside className="panel right"><div className="panel-scroll">{ids.length > 1 ? <Several ids={ids} /> : <ProjectSettings />}</div></aside>;

  const track = TRACKS.find((t) => t.id === clip.track);
  const set = (patch) => updateClip(clip.id, patch);
  const tabs = tabsFor(clip);
  const tab = tabs.find(([k]) => k === wanted) ?? tabs[0]; // beim Wechsel zum nächsten Clip im selben Reiter bleiben
  const Body = BODIES[`${clip.kind}-${clip.track}-${tab[0]}`] ??= tab[2]; // feste Komponente, sonst verlieren Regler beim Ziehen den Fokus
  return (
    <aside className="panel right">
      <div className="inspector-head">
        <span className="dot" style={{ background: track.color }} />
        <h3 className="ellipsis grow" title={clip.name}>{clip.name}</h3>
        <button className="icon-btn danger" onClick={() => useEditor.getState().deleteClips()} title="Löschen (⌫)"><Trash2 size={15} /></button>
      </div>
      {tabs.length > 1 && <Seg className="inspector-tabs" label="Einstellungen" value={tab[0]} options={tabs.map(([k, l]) => [k, l])} onChange={(inspectorTab) => useUi.setState({ inspectorTab })} />}
      <fieldset className="panel-scroll pane-in" key={clip.id + tab[0]} disabled={locked} onPointerDownCapture={() => showClip(clip)}>
        {locked && <p className="muted small hint-line">Diese Spur ist gesperrt. Das Schloss in der Zeitleiste entsperrt sie.</p>}
        <Body clip={clip} set={set} />
      </fieldset>
    </aside>
  );
}
// Steht der Zeitzeiger woanders, sähe man die Änderung nicht: beim ersten Griff an einen Regler hinspringen
function showClip(clip) {
  const t = currentTime();
  if (clip.kind === 'audio' || usePlayback.getState().playing || (t >= clip.start && t < clip.start + clip.duration)) return;
  seekTime(clip.start + Math.min(1, clip.duration / 2)); // nicht genau am Anfang, da läuft oft noch die Animation
}
const BODIES = {};
