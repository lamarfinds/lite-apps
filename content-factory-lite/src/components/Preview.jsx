import { WIN } from '../lib/system.js';
import { useLoad } from '../state/laden.js';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Player } from '@remotion/player';
import { Clapperboard, ImageDown, Loader2, Maximize, PanelBottom, PanelRight, Pause, Play, Ratio, SkipBack, Smartphone } from 'lucide-react';
import { Main } from '../remotion/Main.jsx';
import { FORMATS, FORMAT_HINT, projectMeta } from '../remotion/meta.js';
import { captionMover } from '../state/captions.js';
import { selectedIds, useEditor, usePlayback, useUi } from '../state/store.js';
import { endOf, isLocked, settled } from '../state/edit.js';
import { motionKeyframes, withMotion } from '../state/motion.js';
import { useLibrary } from '../state/library.js';
import { applyKeyframes } from '../remotion/animations.js';
import { currentTime, pause, play, seekTime, setPlayer, togglePlay } from '../lib/player.js';
import { saveCover } from '../lib/clipActions.js';
import { Popover, toast } from './ui.jsx';
import { fmtTime } from '../lib/api.js';

// Größte Fläche im gewünschten Seitenverhältnis, die in den Bereich passt.
function useFitSize(ratio) {
  const ref = useRef();
  const [size, setSize] = useState({ w: 0, h: 0 });
  useEffect(() => {
    const ro = new ResizeObserver(([e]) => {
      const { width, height } = e.contentRect;
      if (!width || !height) return; // Editor gerade ausgeblendet: Player nicht abbauen
      const w = Math.min(width, height * ratio);
      setSize({ w, h: w / ratio });
    });
    ro.observe(ref.current);
    return () => ro.disconnect();
  }, [ratio]);
  return [ref, size];
}

const clampNum = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

// Bewegung aufnehmen: Der Clip hängt an der Maus, während das Video läuft; Mausrad ändert die Größe.
// Loslassen, Clipende oder Esc beendet. Das Ergebnis ist ein einziger Undo-Schritt.
function record(e, c, w, h) {
  const before = useEditor.getState().project, fps = before.fps;
  const raw = before.clips.find((x) => x.id === c.id);
  const cur = { x: c.x, y: c.y, scale: c.scale };
  const samples = [];
  let last = { x: e.clientX, y: e.clientY }, stopped = false;
  const show = () => useEditor.setState({ project: { ...before, clips: before.clips.map((x) => (x.id === c.id ? { ...x, ...cur,
    keyframes: x.keyframes?.map(({ x: _x, y: _y, scale: _s, ...rest }) => rest) } : x)) } });
  const move = (ev) => { cur.x = clampNum(cur.x + ((ev.clientX - last.x) / w) * 100, -30, 130); cur.y = clampNum(cur.y + ((ev.clientY - last.y) / h) * 100, -30, 130); last = { x: ev.clientX, y: ev.clientY }; };
  const wheel = (ev) => { ev.preventDefault(); cur.scale = clampNum(cur.scale * Math.exp(-ev.deltaY * 0.003), 0.03, 2); };
  const key = (ev) => { if (ev.key === 'Escape') { ev.preventDefault(); ev.stopPropagation(); end(true); } };
  const tick = (s, prev) => {
    if (s.frame === prev.frame) { if (prev.playing && !s.playing) end(); return; }
    const t = s.frame / fps - raw.start;
    if (t > raw.duration - 0.5 / fps || t < -0.5 / fps) return end();
    samples.push({ t: Math.max(0, t), ...cur });
    show();
  };
  const up = () => end();
  function end(cancel) {
    if (stopped) return;
    stopped = true;
    off();
    pause();
    window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up);
    window.removeEventListener('wheel', wheel); window.removeEventListener('keydown', key, true);
    useEditor.setState({ project: before });
    usePlayback.setState({ rec: null });
    if (cancel) { seekTime(raw.start); return toast('Aufnahme verworfen'); }
    if (samples.length < 4) { seekTime(raw.start); return toast('Zu kurz: gedrückt halten und ziehen, solange das Video läuft'); }
    const kfs = motionKeyframes(samples);
    useEditor.getState().edit((p) => ({ ...p, clips: p.clips.map((x) => (x.id === c.id ? withMotion(x, kfs) : x)) }));
    seekTime(raw.start + samples[0].t);
    toast('Bewegung aufgenommen. Leertaste spielt sie ab.');
  }
  samples.push({ t: Math.max(0, currentTime() - raw.start), ...cur });
  const off = usePlayback.subscribe(tick);
  window.addEventListener('pointermove', move); window.addEventListener('pointerup', up);
  window.addEventListener('wheel', wheel, { passive: false }); window.addEventListener('keydown', key, true);
  play();
}

// Rahmen über den sichtbaren Einblendungen: anklicken, verschieben, an der Ecke skalieren, oben drehen.
// Liegt über dem Player und gehört nicht zur Komposition, landet also nicht im Export.
function OverlayHandles({ w, h, compW }) {
  const project = useEditor((s) => s.project);
  const { clips, fps } = project;
  const selection = useEditor(selectedIds);
  const selectedId = useEditor((s) => s.selectedId);
  const { frame, rec } = usePlayback();
  const [guides, setGuides] = useState({});
  const t = frame / fps;
  // Text wird erst nach diesem Render vom Player gezeichnet: einmal nachmessen.
  const [, remeasure] = useState(0);
  useEffect(() => { const id = requestAnimationFrame(() => remeasure((n) => n + 1)); return () => cancelAnimationFrame(id); }, [clips, frame]);
  const visible = clips.filter((c) => (c.track === 'overlay' || c.kind === 'caption' || c.fit === 'card') && c.kind !== 'color' && c.kind !== 'confetti' && t >= c.start && t < endOf(c)
    && !project.tracks?.[c.track]?.hidden && (!rec || rec === c.id))
    .sort((a, b) => (a.layer ?? 0) - (b.layer ?? 0) || a.start - b.start) // vordere Ebene liegt auch beim Anfassen oben
    .map((c) => applyKeyframes(c, t - c.start));

  function drag(e, c, mode) {
    if (e.button !== 0) return;
    e.stopPropagation();
    e.preventDefault();
    if (rec) return record(e, c, w, h);
    const ed = useEditor.getState();
    if (e.metaKey || (WIN && e.ctrlKey) || e.shiftKey) return ed.select(c.id, true);
    ed.select(c.id);
    if (isLocked(project, c.track)) return;
    ed.snapshot();
    const moveCaptions = c.kind === 'caption' && captionMover(clips.find((x) => x.id === c.id));
    const rect = e.currentTarget.closest('.handles').getBoundingClientRect();
    const cx = rect.left + (c.x / 100) * w;
    const cy = rect.top + (c.y / 100) * h;
    const startDist = Math.max(4, Math.hypot(e.clientX - cx, e.clientY - cy));
    const startAngle = Math.atan2(e.clientY - cy, e.clientX - cx);
    const sx = e.clientX, sy = e.clientY;
    // Zweiter Finger: Größe und Drehung auf einmal, wie bei Fotos
    const fingers = new Map([[e.pointerId, [e.clientX, e.clientY]]]);
    let pinch = null;
    const spread = () => { const [a, b] = [...fingers.values()]; return [Math.max(20, Math.hypot(b[0] - a[0], b[1] - a[1])), Math.atan2(b[1] - a[1], b[0] - a[0])]; };
    const second = (ev) => {
      if (ev.pointerType !== 'touch') return;
      ev.stopPropagation(); ev.preventDefault();
      if (fingers.size > 1 || c.kind === 'caption') return;
      fingers.set(ev.pointerId, [ev.clientX, ev.clientY]);
      const [d, a] = spread(); pinch = { d, a }; setGuides({});
    };
    const move = (ev) => {
      if (!fingers.has(ev.pointerId)) return;
      fingers.set(ev.pointerId, [ev.clientX, ev.clientY]);
      if (pinch) {
        const [d, a] = spread(), deg = (((c.rotation ?? 0) + ((a - pinch.a) * 180) / Math.PI + 900) % 360) - 180, flat = Math.round(deg / 90) * 90;
        return ed.live(c.id, { scale: clampNum((c.scale * d) / pinch.d, 0.03, 2), rotation: Math.round(Math.abs(deg - flat) < 5 ? flat : deg) });
      }
      if (mode === 'move') {
        let x = c.x + ((ev.clientX - sx) / w) * 100, y = c.y + ((ev.clientY - sy) / h) * 100;
        const mx = Math.abs(x - 50) < 1.5, my = Math.abs(y - 50) < 1.5;
        if (mx) x = 50; // an den Mittelachsen einrasten
        if (my) y = 50;
        setGuides({ x: mx, y: my });
        if (moveCaptions) return moveCaptions({ x: clampNum(Math.round(x * 2) / 2, 15, 85), y: clampNum(Math.round(y * 2) / 2, 8, 92) });
        ed.live(c.id, { x: clampNum(x, -20, 120), y: clampNum(y, -20, 120) });
      } else if (mode === 'rotate') {
        let deg = (c.rotation ?? 0) + ((Math.atan2(ev.clientY - cy, ev.clientX - cx) - startAngle) * 180) / Math.PI;
        deg = ((deg + 540) % 360) - 180;
        const flat = Math.round(deg / 45) * 45;
        ed.live(c.id, { rotation: Math.round(Math.abs(deg - flat) < 4 ? flat : deg) });
      } else {
        ed.live(c.id, { scale: clampNum(c.scale * (Math.hypot(ev.clientX - cx, ev.clientY - cy) / startDist), 0.03, 2) });
      }
    };
    const up = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', up);
      window.removeEventListener('pointerdown', second, true);
      setGuides({});
      ed.dropSnapshotIfUnchanged();
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', up);
    window.addEventListener('pointerdown', second, true);
  }

  // Klick aufs Bild: der Hauptclip unter dem Zeitzeiger. Nochmal: Auswahl aufheben.
  const main = clips.find((c) => c.track === 'video' && t >= c.start && t < endOf(c));
  const pickMain = (e) => { if (e.button === 0 && !rec) useEditor.getState().select(main && main.id !== selectedId ? main.id : null); };
  // Doppelklick auf einen Text: rechts gleich losschreiben
  const write = (c) => { useUi.setState({ inspectorTab: 'clip' }); requestAnimationFrame(() => document.querySelector('.panel.right .text-edit, .panel.right .text-input')?.select()); };

  return (
    <div className={`handles ${rec ? 'recording' : ''}`}>
      <div className="stage-hit" onPointerDown={pickMain} />
      {guides.x && <i className="guide v" />}{guides.y && <i className="guide h" />}
      {visible.map((c) => {
        // Text hat kein festes Seitenverhältnis: Größe direkt am gerenderten Element messen (ohne Animations-Transform).
        const el = (c.kind === 'text' || c.kind === 'graphic' || c.kind === 'caption') && document.querySelector(`.stage [data-clip-id="${c.id}"]`);
        const k = w / compW;
        const size = el
          ? { width: el.offsetWidth * k, height: el.offsetHeight * k }
          : { width: `${c.scale * 100}%`, aspectRatio: c.aspect ?? 1 };
        const caption = c.kind === 'caption';
        const half = (el ? size.height : (c.scale * w) / (c.aspect ?? 1)) / 2, low = (c.y / 100) * h - half < 40 && Math.cos(((c.rotation ?? 0) * Math.PI) / 180) > 0; // Drehgriff unten, wenn er oben abgeschnitten wäre
        if (caption && !el) return null; // wird erst mit dem nächsten Bild gezeichnet
        return (
          <div key={c.id} className={`handle-box ${selection.includes(c.id) ? 'selected' : ''} ${rec ? 'rec' : ''}`}
            style={{ left: `${c.x}%`, top: `${c.y}%`, ...size, transform: `translate(-50%, -50%) rotate(${c.rotation ?? 0}deg)` }}
            onPointerDown={(e) => drag(e, c, 'move')} onDoubleClick={() => write(c)}
            title={rec ? undefined : caption ? 'Untertitel · ziehen verschiebt alle an dieser Stelle, Doppelklick ändert den Text' : `${c.name} · ziehen zum Verschieben`}>
            {c.id === selectedId && !rec && !caption && <>
              <div className="corner" onPointerDown={(e) => drag(e, c, 'scale')} title="Größe ändern" />
              <div className={`turner ${low ? 'low' : ''}`} onPointerDown={(e) => drag(e, c, 'rotate')} title="Drehen" />
            </>}
          </div>
        );
      })}
    </div>
  );
}

// Bereiche, die TikTok und Reels mit Knöpfen und Text überdecken. Nur in der Vorschau.
const SafeZone = () => <div className="safe-zone"><i style={{ inset: '0 0 88% 0' }} /><i style={{ inset: '80% 0 0 0' }} /><i style={{ inset: '42% 0 20% 86%' }} /><span>Hier liegen Knöpfe und Text der App</span></div>;

function FormatButton({ format }) {
  const [at, setAt] = useState(null);
  return (
    <>
      <button className="btn ghost small" title="Format des Videos" onClick={(e) => { const r = e.currentTarget.getBoundingClientRect(); setAt({ x: r.left, y: r.top - 6 }); }}><Ratio size={15} /> {format}</button>
      {at && (
        <Popover {...at} onClose={() => setAt(null)} className="format-pop">
          {Object.entries(FORMATS).map(([f, { width, height }]) => (
            <button key={f} className={f === format ? 'active' : ''} onClick={() => { useEditor.getState().setProject({ format: f }); setAt(null); }}>
              <i style={{ aspectRatio: `${width} / ${height}`, [width > height ? 'width' : 'height']: 22 }} /><strong>{f}</strong><span className="muted">{FORMAT_HINT[f]}</span>
            </button>
          ))}
        </Popover>
      )}
    </>
  );
}

// Leeres Projekt: der erste Schritt steht mitten im Bild
function EmptyStage() {
  const input = useRef();
  const busy = useLibrary((s) => s.importing), part = useLoad((s) => s.part);
  return (
    <div className="stage-empty"><div className="stage-start">
      {busy ? <><Loader2 size={22} className="spin" /> {part != null && part < 1 ? `Wird geladen … ${Math.round(part * 100)} %` : busy === 1 ? 'Dein Video wird vorbereitet …' : `${busy} Dateien werden vorbereitet …`}<span className="meter"><i className={part != null && part < 1 ? '' : 'flow'} style={{ width: `${Math.round((part ?? 1) * 100)}%` }} /></span></> : (
        <>
          <Clapperboard size={26} /><span>Zieh deine Aufnahmen hierher</span>
          <button className="btn" onClick={() => input.current.click()} title="Videos oder Fotos von deinem Mac holen">Dateien auswählen</button>
          <button className="link" onClick={() => useUi.setState({ tab: 'projects', projectsView: 'projects' })}>oder ein Projekt öffnen</button>
        </>
      )}
      <input ref={input} type="file" multiple hidden accept="video/*,image/*,.heic,.heif" onChange={(e) => { useLibrary.getState().importToVideo([...e.target.files]); e.target.value = ''; }} />
    </div></div>
  );
}

export default function Preview() {
  const project = useEditor((s) => s.project);
  const { frame, playing, mutedIds, rec } = usePlayback();
  const safe = useUi((s) => s.safeZone);
  const meta = projectMeta(project);
  const portrait = meta.height > meta.width;
  const wide = useUi((s) => s.layout === 'wide');
  const media = useLibrary((s) => s.media);
  // Vorschau spielt die leichte Proxy-Kopie (falls vorhanden), der Export immer das Original
  // Angehalten auf dem ersten Bild der ausgewählten Einblendung: schon fertig zeigen
  const still = useEditor((s) => (playing || rec ? null : s.project.clips.find((c) => c.id === s.selectedId && c.track === 'overlay' && Math.round(c.start * s.project.fps) === frame)?.id));
  const inputProps = useMemo(() => {
    const proxy = Object.fromEntries(media.filter((m) => m.proxy).map((m) => [m.url, m.proxy]));
    const clips = project.clips.map((c) => (c.id === still ? settled(c) : c)).map((c) => (proxy[c.src] ? { ...c, src: proxy[c.src] } : c));
    return { project: { ...project, clips }, mediaBase: '', mutedIds };
  }, [project, mutedIds, media, still]);
  const playerRef = useRef(null);
  const sectionRef = useRef(null);
  const fullscreen = () => (document.fullscreenElement ? document.exitFullscreen() : sectionRef.current.requestFullscreen());
  const [areaRef, size] = useFitSize(meta.width / meta.height);

  useEffect(() => {
    const p = playerRef.current;
    if (!p) return;
    setPlayer(p);
    if (usePlayback.getState().frame) p.seekTo(usePlayback.getState().frame); // Zeitzeiger wurde schon bewegt, bevor der Player da war
    const onFrame = (e) => usePlayback.setState({ frame: e.detail.frame });
    const onPlay = () => usePlayback.setState({ playing: true });
    const onPause = () => usePlayback.setState({ playing: false, mutedIds: [] });
    p.addEventListener('frameupdate', onFrame);
    p.addEventListener('play', onPlay);
    p.addEventListener('pause', onPause);
    p.addEventListener('ended', onPause);
    return () => {
      p.removeEventListener('frameupdate', onFrame);
      p.removeEventListener('play', onPlay);
      p.removeEventListener('pause', onPause);
      p.removeEventListener('ended', onPause);
    };
  }, [size.w > 0]);
  // Der Player begrenzt Sprünge auf seine bisherige Länge. Wird das Video länger, holt er den Zeiger hier ein.
  useEffect(() => {
    const p = playerRef.current, { frame } = usePlayback.getState();
    if (p && !p.isPlaying() && p.getCurrentFrame() !== frame) p.seekTo(frame);
  }, [meta.durationInFrames]);

  return (
    <section className="preview" ref={sectionRef}>
      <div className="preview-area" ref={areaRef} onPointerDown={(e) => e.target === e.currentTarget && useEditor.getState().select(null)}>
        {size.w > 0 && (
          <div className="stage" style={{ width: size.w, height: size.h }}>
            <Player
              ref={playerRef}
              component={Main}
              inputProps={inputProps}
              durationInFrames={meta.durationInFrames}
              compositionWidth={meta.width}
              compositionHeight={meta.height}
              fps={meta.fps}
              style={{ width: '100%', height: '100%' }}
              // 0 = kein Pool mit max. 5 Audio-Tags; sonst stürzt die Vorschau ab, sobald >5 Sounds gleichzeitig liegen
              numberOfSharedAudioTags={0}
              errorFallback={({ error }) => <div className="stage-empty">Vorschau-Fehler: {error.message}</div>}
              acknowledgeRemotionLicense
            />
            {safe && portrait && <SafeZone />}
            <OverlayHandles w={size.w} h={size.h} compW={meta.width} />
            {project.clips.length === 0 && <EmptyStage />}
          </div>
        )}
      </div>
      {/* Hinweis statt Abspielleiste: gleiche Höhe, sonst springt das Bild beim Start der Aufnahme */}
      {rec ? <div className="transport rec"><div className="rec-hint"><i /> Anfassen und ziehen, Mausrad ändert die Größe <button onClick={() => usePlayback.setState({ rec: null })}>Abbrechen</button></div></div> : <div className="transport">
        <div className="transport-side"><FormatButton format={project.format} /></div>
        <div className="transport-center">
          <button className="icon-btn" onClick={() => seekTime(0)} title="Zum Anfang (Pos1)"><SkipBack size={18} /></button>
          <button className="play-btn" onClick={togglePlay} title="Abspielen / Pause (Leertaste)">
            {playing ? <Pause size={20} fill="currentColor" /> : <Play size={20} fill="currentColor" />}
          </button>
          <span className="timecode">{fmtTime(frame / meta.fps, true, meta.fps)} <span className="muted">/ {fmtTime(meta.durationInFrames / meta.fps)}</span></span>
        </div>
        <div className="transport-side end">
          {portrait && <button className="icon-btn" onClick={() => useUi.setState({ layout: wide ? 'tall' : 'wide' })}
            title={wide ? 'Große Vorschau rechts über die ganze Höhe' : 'Kleinere Vorschau, dafür Zeitleiste über die ganze Breite'}>{wide ? <PanelRight size={16} /> : <PanelBottom size={16} />}</button>}
          {portrait && <button className={`icon-btn ${safe ? 'on' : ''}`} aria-pressed={!!safe} onClick={() => useUi.setState({ safeZone: !safe })} title="Zeigen, was TikTok und Reels überdecken"><Smartphone size={16} /></button>}
          <button className="icon-btn" disabled={!project.clips.length} onClick={saveCover} title="Aktuelles Bild als Titelbild speichern (PNG)"><ImageDown size={16} /></button>
          <button className="icon-btn" onClick={fullscreen} title="Vollbild (F)" data-fullscreen><Maximize size={16} /></button>
        </div>
      </div>}
    </section>
  );
}
