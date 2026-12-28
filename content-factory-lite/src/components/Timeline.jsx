import { WIN } from '../lib/system.js';
import { isSmall, openLeft } from '../state/handy.js';
// Zeitleiste: auswählen, verschieben, kürzen, schneiden, Übergänge, Spuren stummschalten/ausblenden/sperren.
import { memo, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeftToLine, AudioLines, Blend, ClipboardPaste, Copy, CopyPlus, Eye, EyeOff, Lock, LockOpen, Magnet, Maximize2, Paintbrush, Plus, Redo2, Rewind,
  LocateFixed, Scissors, Snowflake, Trash2, Undo2, UnfoldHorizontal, Volume2, VolumeX, Wand2, X, ZoomIn, ZoomOut,
  Crop,
} from 'lucide-react';
import { TRACKS, clipFromMedia, layerCount, layerOf, selectedIds, useEditor, usePlayback, useUi } from '../state/store.js';
import { closeGaps, endOf, isLocked, mainClips, moveMain, packRows, trimClip, cutOverhang, overhang } from '../state/edit.js';
import { useLibrary } from '../state/library.js';
import { clipsEnd, projectDuration } from '../remotion/meta.js';
import { TRANSITIONS } from '../remotion/transitions.js';
import { currentTime, seekTime, trimHere } from '../lib/player.js';
import { freezeFrame, reverseClip } from '../lib/clipActions.js';
import { fmtTime } from '../lib/api.js';
import { ClipCanvas } from './ClipCanvas.jsx';
import { TransitionPicker } from './Transitions.jsx';
import { usePauses } from './Pauses.jsx';
import { ContextMenu, toast } from './ui.jsx';
import { fromLibrary } from './LibraryPicker.jsx';
import { klang } from '../lib/klang.js';
import { canCrop, cropClip } from './Inspector.jsx';

const SNAP_PX = 8;
const heads = () => (isSmall() ? 34 : 156); // Breite der Spurnamen, siehe .tl-heads
const HEIGHT = { overlay: 38, subtitle: 28, video: 60, sfx: 32, music: 32 }; // Clip-Höhen, Zeilen sind 6 px höher
const SMALL = 22; // Clip-Höhe, wenn es viele Ebenen gibt oder mehrere Sounds gleichzeitig laufen

// Liefert den nächsten Snap-Punkt innerhalb der Schwelle, sonst null.
function nearest(t, points, pps) {
  let best = null;
  for (const p of points) if (Math.abs(p - t) * pps <= SNAP_PX && (best === null || Math.abs(p - t) < Math.abs(best - t))) best = p;
  return best;
}
const snapPoints = (clips, skip = []) => [0, currentTime(), ...clips.filter((c) => !skip.includes(c.id)).flatMap((c) => [c.start, endOf(c)])];

function Ruler({ pps, width, onScrub, children }) {
  const step = [0.5, 1, 2, 5, 10, 15, 30, 60].find((s) => s * pps >= 64) ?? 120;
  const labels = [];
  for (let t = 0; t * pps < width; t += step) labels.push(t);
  return (
    <div className="ruler" onPointerDown={onScrub} style={{ '--minor': `${(step / 5) * pps}px` }}>
      {labels.map((t) => <span key={t} className="tick" style={{ left: t * pps }}>{fmtTime(t)}{step < 1 && t % 1 ? ',5' : ''}</span>)}
      {children}
    </div>
  );
}

// Scrollt die Zeitleiste absichtlich nie mit: Der Ausschnitt gehört dem Nutzer.
// Zweimal gezeichnet: der Griff im Lineal, das oben stehen bleibt, und die Linie über den Spuren.
function Playhead({ pps, onScrub }) {
  const frame = usePlayback((s) => s.frame);
  const fps = useEditor((s) => s.project.fps);
  const x = (frame / fps) * pps;
  return (
    <div className="playhead" style={{ transform: `translateX(${x}px)` }}>
      {onScrub && <div className="playhead-head" onPointerDown={onScrub} />}
    </div>
  );
}

// Zeitzeiger außerhalb des Ausschnitts: ein Klick holt ihn zurück ins Bild (von selbst scrollt nichts)
function FindPlayhead({ scroller, pps }) {
  const [away, setAway] = useState(false);
  const check = () => {
    const el = scroller.current;
    if (!el?.clientWidth) return; // Editor gerade ausgeblendet
    const x = (usePlayback.getState().frame / useEditor.getState().project.fps) * pps - el.scrollLeft;
    setAway(x < -4 || x > el.clientWidth - heads() + 4);
  };
  useEffect(() => {
    const el = scroller.current, off = usePlayback.subscribe(check), ro = new ResizeObserver(check); // meldet sich auch gleich am Anfang
    ro.observe(el);
    el.addEventListener('scroll', check, { passive: true });
    return () => { off(); ro.disconnect(); el.removeEventListener('scroll', check); };
  }, [pps]);
  const show = () => { const el = scroller.current; el.scrollTo({ left: currentTime() * pps - (el.clientWidth - heads()) / 2, behavior: 'smooth' }); };
  return away && <button className="find-playhead" onClick={show} title="Der Zeitzeiger ist außerhalb des Ausschnitts. Klick scrollt zu ihm."><LocateFixed size={12} /> Zum Zeitzeiger</button>;
}

// Leere Spuren sagen, wie etwas hineinkommt
const LANE_HINTS = {
  video: ['+ Aufnahme aussuchen oder hierher ziehen', { leftTab: 'media', mediaFilter: 'all' }, 'Öffnet links deine Videos und Fotos'],
  subtitle: ['+ Untertitel erstellen', { leftTab: 'captions' }, 'Öffnet links die Untertitel'],
  sfx: ['+ Sound aussuchen', { leftTab: 'sounds' }, 'Öffnet links deine Soundeffekte'],
  music: ['+ Musik aussuchen', { leftTab: 'media', mediaFilter: 'music' }, 'Öffnet links deine Musik'],
};

const Clip = memo(function Clip({ c, color, pps, view, h, row, selected, locked, shift, label, onDown, onMenu, onOpen }) {
  const w = Math.max(4, c.duration * pps), x = c.start * pps + (shift ?? 0);
  const film = ['video', 'image'].includes(c.kind) && c.track !== 'sfx' && !!c.thumb;
  const sound = c.kind === 'audio' || (c.track === 'video' && c.kind === 'video' && (c.volume ?? 1) > 0);
  const left = Math.max(0, view.from - x), width = Math.min(w, view.to - x) - left;
  const recorded = c.keyframes?.filter((f) => f.lin);
  return (
    <div className={`clip ${film ? 'film' : ''} ${selected ? 'selected' : ''} ${shift != null ? 'dragging' : ''} ${locked ? 'locked' : ''}`} data-id={c.id}
      style={{ left: x, width: w, top: 3 + row * (h + 3), height: h, '--c': color }} onPointerDown={(e) => onDown(e, c, 'move')} onContextMenu={(e) => onMenu(e, c)} onDoubleClick={() => onOpen(c)}
      title={shift != null ? undefined : `${c.name} · ${c.duration.toFixed(2)} s${c.speed && c.speed !== 1 ? ` · ${c.speed.toFixed(2)}×` : ''}`}>
      {(film || sound) && width > 0 && (
        <ClipCanvas src={c.src} thumb={c.thumb} kind={c.kind} film={film} sound={sound} trimStart={c.trimStart} speed={c.speed} duration={c.duration} volume={c.volume}
          pps={pps} height={h} left={left} width={width} />
      )}
      <span className="clip-name" style={{ paddingLeft: left }}>
        {c.speed && c.speed !== 1 ? <b>{+c.speed.toFixed(2)}×</b> : null}{c.name}
      </span>
      {recorded?.length > 1 && <span className="kf-path" style={{ left: recorded[0].t * pps, width: (recorded.at(-1).t - recorded[0].t) * pps }} title="Aufgenommene Bewegung" />}
      {c.keyframes?.map((f) => !f.lin && <span key={f.t} className="kf-dot" style={{ left: f.t * pps }} title={`Keyframe ${f.t.toFixed(2)} s`} />)}
      {!locked && <><div className="handle l" onPointerDown={(e) => onDown(e, c, 'left')} /><div className="handle r" onPointerDown={(e) => onDown(e, c, 'right')} /></>}
      {label && <span className="drag-label">{label}</span>}
    </div>
  );
});

const Tool = ({ Icon, title, on, ...p }) => <button className={`icon-btn ${on ? 'on' : ''}`} title={title} aria-label={title} {...p}><Icon size={16} /></button>;

export default function Timeline() {
  const project = useEditor((s) => s.project);
  const pps = useEditor((s) => s.pps);
  const selection = useEditor(selectedIds);
  const canUndo = useEditor((s) => s.past.length > 0);
  const canRedo = useEditor((s) => s.future.length > 0);
  const snap = useUi((s) => s.snap ?? true);
  const ripple = useUi((s) => s.ripple !== false);
  const ed = useEditor.getState();
  const scrollRef = useRef();
  const contentRef = useRef();
  const [view, setView] = useState({ from: 0, to: 3000 }); // sichtbarer Ausschnitt in Pixeln, grob gerundet
  const [drag, setDrag] = useState(null); // { id, shift, label }
  const [line, setLine] = useState(null); // Linie, an der gerade eingerastet wird
  const [box, setBox] = useState(null); // Auswahlrahmen
  const [menu, setMenu] = useState(null);
  const [trans, setTrans] = useState(null);

  const end = projectDuration(project);
  const width = Math.max(clipsEnd(project) + 10, 30) * pps;
  const layers = layerCount(project);
  const tlHeight = useUi((s) => s.tlHeight); // selbst gezogene Höhe, sonst wächst die Zeitleiste mit den Spuren
  // Einblendungen als schmale Zeilen, sobald es viele sind; gleichzeitige Sounds untereinander
  const packed = useMemo(() => Object.fromEntries(['sfx', 'music'].map((t) => [t, packRows(project.clips.filter((c) => c.track === t), drag ? [drag.id] : [])])), [project.clips, drag?.id]);
  const clipH = (t) => ((t.id === 'overlay' && layers > 3) || packed[t.id]?.n > 1 ? SMALL : HEIGHT[t.id]);
  const rowH = (t) => 6 + clipH(t) + ((packed[t.id]?.n ?? 1) - 1) * (SMALL + 3);
  // Einblendungen als mehrere Zeilen (Ebenen), oberste Zeile = vorderste Ebene
  const rows = TRACKS.flatMap((t) => (t.id !== 'overlay' ? [{ ...t, key: t.id }]
    : Array.from({ length: layers }, (_, i) => layers - 1 - i).map((k) => ({ ...t, key: `overlay-${k}`, layer: k, label: layers > 1 ? `Ebene ${k + 1}` : t.label }))));
  const inRow = (c, r) => c.track === r.id && (r.layer == null || layerOf(c) === r.layer);
  const topEmpty = layers > 1 && !project.clips.some((c) => c.track === 'overlay' && layerOf(c) === layers - 1);
  const main = mainClips(project);

  // Anderes Projekt mit vielen Ebenen: unten anfangen, dort liegt das Video
  useLayoutEffect(() => { scrollRef.current.scrollTop = scrollRef.current.scrollHeight; }, [project.id]);

  const measure = () => {
    const el = scrollRef.current;
    if (!el?.clientWidth) return;
    const from = Math.max(0, Math.floor((el.scrollLeft - 400) / 400) * 400), to = Math.ceil((el.scrollLeft + el.clientWidth - heads() + 400) / 400) * 400;
    setView((v) => (v.from === from && v.to === to ? v : { from, to }));
  };
  useEffect(() => {
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(scrollRef.current);
    return () => ro.disconnect();
  }, []);

  // ⌘ + Scrollen / Pinch: Zoom um die Mausposition. Nicht passiv, sonst zoomt die ganze Seite mit.
  useEffect(() => {
    const el = scrollRef.current;
    const wheel = (e) => {
      if (!(e.metaKey || e.ctrlKey)) return;
      e.preventDefault();
      const at = e.clientX - el.getBoundingClientRect().left - heads();
      const before = useEditor.getState().pps, t = (el.scrollLeft + at) / before;
      useEditor.getState().setPps(before * Math.exp(-e.deltaY * 0.004));
      requestAnimationFrame(() => { el.scrollLeft = t * useEditor.getState().pps - at; });
    };
    let grip = null; // zwei Finger: Abstand, Zoom und Zeitpunkt beim Aufsetzen
    const two = (e) => [Math.abs(e.touches[0].clientX - e.touches[1].clientX) + 1, (e.touches[0].clientX + e.touches[1].clientX) / 2 - el.getBoundingClientRect().left - heads()];
    const down = (e) => { if (e.touches.length !== 2) return; const [d, at] = two(e), pps = useEditor.getState().pps; grip = { d, pps, t: (el.scrollLeft + at) / pps }; };
    const pinch = (e) => {
      if (!grip || e.touches.length !== 2) return;
      e.preventDefault();
      const [d, at] = two(e), { t } = grip;
      useEditor.getState().setPps((grip.pps * d) / grip.d);
      requestAnimationFrame(() => { el.scrollLeft = t * useEditor.getState().pps - at; });
    };
    const lift = () => { grip = null; };
    el.addEventListener('wheel', wheel, { passive: false });
    el.addEventListener('touchstart', down, { passive: true }); el.addEventListener('touchmove', pinch, { passive: false }); el.addEventListener('touchend', lift);
    return () => { el.removeEventListener('wheel', wheel); el.removeEventListener('touchstart', down); el.removeEventListener('touchmove', pinch); el.removeEventListener('touchend', lift); };
  }, []);

  const timeAt = (clientX) => (clientX - contentRef.current.getBoundingClientRect().left) / useEditor.getState().pps;
  const follow = (move, up) => {
    const end = (e) => { window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', end); window.removeEventListener('pointercancel', end); up(e); };
    window.addEventListener('pointermove', move); window.addEventListener('pointerup', end); window.addEventListener('pointercancel', end);
  };
  // Beim Ziehen eines Clips an den Rand weiterscrollen
  const edgeScroll = (x) => {
    const el = scrollRef.current, r = el.getBoundingClientRect();
    if (x > r.right - 30) el.scrollLeft += 14; else if (x < r.left + heads() + 30) el.scrollLeft -= 14;
  };

  function scrub(e) {
    if (e.button !== 0) return;
    e.preventDefault();
    e.stopPropagation();
    const go = (ev) => { seekTime(Math.max(0, timeAt(ev.clientX))); };
    go(e);
    follow(go, () => {});
  }

  // Leere Fläche: Klick springt dorthin, Ziehen spannt einen Auswahlrahmen auf
  function laneDown(e) {
    if (e.button !== 0) return;
    const sx = e.clientX, sy = e.clientY, area = contentRef.current;
    if (e.pointerType === 'touch') return tapped(e, () => { ed.select(null); seekTime(Math.max(0, timeAt(sx))); });
    let moved = false;
    follow((ev) => {
      if (!moved && Math.hypot(ev.clientX - sx, ev.clientY - sy) < 5) return;
      moved = true;
      const r = area.getBoundingClientRect();
      const [l, t, rr, b] = [Math.min(sx, ev.clientX), Math.min(sy, ev.clientY), Math.max(sx, ev.clientX), Math.max(sy, ev.clientY)];
      setBox({ left: l - r.left, top: t - r.top, width: rr - l, height: b - t });
      ed.selectMany([...area.querySelectorAll('.clip')].filter((el) => { const q = el.getBoundingClientRect(); return q.left < rr && q.right > l && q.top < b && q.bottom > t; }).map((el) => el.dataset.id));
    }, () => {
      setBox(null);
      if (!moved) { ed.select(null); seekTime(Math.max(0, timeAt(sx))); }
    });
  }

  // Finger kurz aufgesetzt und nicht gewischt? Beim Wischen übernimmt der Browser und scrollt (pointercancel).
  function tapped(e, run) {
    const { clientX: x, clientY: y } = e;
    let far = false;
    follow((ev) => { if (Math.hypot(ev.clientX - x, ev.clientY - y) > 9) far = true; }, (ev) => { if (!far && ev.type === 'pointerup') run(); });
  }

  function dragClip(e, clip, mode) {
    if (e.button !== 0) return;
    e.stopPropagation();
    const was = selectedIds(useEditor.getState());
    if (e.pointerType === 'touch' && !was.includes(clip.id)) return tapped(e, () => ed.select(clip.id));
    if (e.metaKey || (WIN && e.ctrlKey) || e.shiftKey) return ed.select(clip.id, true);
    if (!was.includes(clip.id) || mode !== 'move') ed.select(clip.id);
    const base = useEditor.getState().project;
    if (isLocked(base, clip.track)) return;
    const rip = ripple && clip.track === 'video';
    const reorder = mode === 'move' && rip;
    const ids = mode === 'move' && was.includes(clip.id) ? was : [clip.id];
    const movers = new Set(base.clips.filter((c) => ids.includes(c.id) && !isLocked(base, c.track) && !(ripple && c.track === 'video')).map((c) => c.id));
    const points = snap ? snapPoints(base.clips, ids) : [];
    const from = timeAt(e.clientX), sx = e.clientX;
    let moved = false, held = null, order = null;
    follow((ev) => {
      if (!moved && Math.abs(ev.clientX - sx) < 3 && mode === 'move' && Math.abs(ev.clientY - e.clientY) < 6) return;
      if (!moved) { moved = true; ed.snapshot(); }
      edgeScroll(ev.clientX);
      const p = useEditor.getState().pps;
      let dt = timeAt(ev.clientX) - from, hit = null;
      if (reorder) {
        const next = moveMain(base, clip.id, clip.start + clip.duration / 2 + dt);
        ed.liveProject(next);
        const now = mainClips(next).map((c) => c.id).join(); if (order !== null && order !== now) klang('rast'); order = now;
        setDrag({ id: clip.id, shift: (clip.start + dt - next.clips.find((c) => c.id === clip.id).start) * p });
        return;
      }
      if (mode === 'move') {
        dt = Math.max(dt, -Math.min(...base.clips.filter((c) => movers.has(c.id)).map((c) => c.start)));
        const s = clip.start + dt, a = nearest(s, points, p), b = nearest(s + clip.duration, points, p);
        if (a !== null && (b === null || Math.abs(a - s) <= Math.abs(b - s - clip.duration))) { dt = a - clip.start; hit = a; }
        else if (b !== null && b >= clip.duration) { dt = b - endOf(clip); hit = b; }
        // einzelne Einblendung hoch/runter auf eine andere Ebene ziehen
        const row = clip.track === 'overlay' && movers.size === 1 && document.elementFromPoint(ev.clientX, ev.clientY)?.closest('.lane.overlay');
        const layer = row ? Number(row.dataset.layer) : null;
        ed.liveProject({ ...base, clips: base.clips.map((c) => (movers.has(c.id) ? { ...c, start: Math.max(0, c.start + dt), ...(layer != null ? { layer } : {}) } : c)) });
        setDrag({ id: clip.id, label: fmtTime(Math.max(0, clip.start + dt), true, base.fps) });
      } else {
        const edge = mode === 'left' ? clip.start : endOf(clip);
        hit = nearest(edge + dt, points, p);
        const next = trimClip(base, clip.id, mode, hit ?? edge + dt, rip);
        ed.liveProject(next);
        setDrag({ id: clip.id, label: `${next.clips.find((c) => c.id === clip.id).duration.toFixed(2).replace('.', ',')} s` });
      }
      if (hit !== held) { held = hit; if (hit !== null) klang('rast'); }
      setLine(hit);
    }, () => {
      setDrag(null); setLine(null);
      if (moved) ed.dropSnapshotIfUnchanged();
      else if (was.length > 1 && was.includes(clip.id)) ed.select(clip.id);
    });
  }

  const fromDrag = async (raw) => { const m = JSON.parse(raw); if (!m.library) return m; try { return await fromLibrary(m.library); } catch (e) { toast(e.message); return null; } };
  async function onDrop(e, track) {
    setLine(null);
    const raw = e.dataTransfer.getData('application/x-cf');
    const files = [...e.dataTransfer.files];
    if (!track.accepts.length || (!raw && !files.length)) return;
    e.preventDefault();
    if (isLocked(project, track.id)) return;
    let t = Math.max(0, timeAt(e.clientX));
    // Dateien aus dem Finder: importieren und direkt an der Stelle in diese Spur legen
    const items = (raw ? [await fromDrag(raw)].filter(Boolean) : await useLibrary.getState().importDropped(files)).filter((m) => track.accepts.includes(m.type));
    if (!items.length) return;
    if (track.id === 'video') return ed.dropMain(items, t);
    if (snap) t = nearest(t, snapPoints(project.clips), pps) ?? t;
    const clips = items.map((m) => { const c = { ...clipFromMedia(m, track.id, t, useEditor.getState().project), ...(track.layer != null ? { layer: track.layer } : {}) }; t += c.duration; return c; });
    ed.addClips(clips);
    ed.select(clips.at(-1).id);
    klang('da');
  }

  function openMenu(e, c) {
    e.preventDefault();
    e.stopPropagation();
    if (!selectedIds(useEditor.getState()).includes(c.id)) ed.select(c.id);
    const t = currentTime(), inside = t > c.start && t < endOf(c), isVideo = c.kind === 'video';
    setMenu({ x: e.clientX, y: e.clientY, items: [
      { label: 'Teilen', Icon: Scissors, key: 'S', off: !inside, run: () => ed.split(t) },
      { label: 'Duplizieren', Icon: CopyPlus, key: '⌘D', run: ed.duplicate },
      ...(canCrop(c) ? [{ label: 'Zuschneiden', Icon: Crop, run: () => cropClip(c) }] : []),
      { label: 'Kopieren', Icon: Copy, key: '⌘C', run: ed.copy },
      { label: 'Einfügen', Icon: ClipboardPaste, key: '⌘V', off: !ed.canPaste(), run: () => ed.paste(currentTime()) },
      { label: 'Nur Aussehen einfügen', Icon: Paintbrush, key: '⌥⌘V', off: !ed.canPaste(), run: ed.pasteLook },
      ...(isVideo && c.track === 'video' ? [null,
        { label: 'Standbild am Playhead', Icon: Snowflake, off: !inside, run: () => freezeFrame(c, t) },
        { label: 'Rückwärts abspielen', Icon: Rewind, run: () => reverseClip(c) },
        { label: 'Ton vom Video lösen', Icon: AudioLines, off: !(c.volume ?? 1), run: () => ed.detachAudio(c.id) }] : []),
      null,
      { label: 'Löschen', Icon: Trash2, key: '⌫', danger: true, run: () => ed.deleteClips() },
    ] });
  }

  const fit = () => { ed.setPps((scrollRef.current.clientWidth - heads() - 40) / Math.max(1, end)); scrollRef.current.scrollLeft = 0; };
  // Doppelklick auf Text oder Untertitel: gleich losschreiben
  const openText = (c) => { useUi.setState({ inspectorTab: 'clip' }); requestAnimationFrame(() => document.querySelector('.panel.right .text-edit, .panel.right .text-input')?.select()); };
  function resize(e) {
    e.preventDefault();
    const y = e.clientY, h = e.currentTarget.parentElement.offsetHeight;
    follow((ev) => useUi.setState({ tlHeight: Math.round(Math.max(170, Math.min(innerHeight - 330, h + y - ev.clientY))) }), () => {});
  }
  const gaps = main.some((c, i) => c.start - (i ? Math.max(...main.slice(0, i).map(endOf)) : 0) > 0.02);
  const over = overhang(project);

  return (
    <section className="timeline" style={tlHeight ? { height: tlHeight, minHeight: 0, maxHeight: 'calc(100vh - 330px)' } : undefined}>
      <div className="tl-resize" onPointerDown={resize} onDoubleClick={() => useUi.setState({ tlHeight: undefined })} title="Ziehen: Zeitleiste höher oder flacher. Doppelklick: automatisch." />
      <div className="tl-toolbar">
        <Tool Icon={Undo2} title="Rückgängig (⌘Z)" disabled={!canUndo} onClick={ed.undo} />
        <Tool Icon={Redo2} title="Wiederholen (⇧⌘Z)" disabled={!canRedo} onClick={ed.redo} />
        <span className="divider" />
        <Tool Icon={Scissors} title="Am Playhead teilen (S)" onClick={() => ed.split(currentTime())} />
        <Tool Icon={ArrowLeftToLine} title="Alles links vom Playhead wegschneiden (Q)" disabled={!main.length} onClick={() => trimHere('left')} />
        <Tool Icon={ArrowLeftToLine} style={{ transform: 'scaleX(-1)' }} title="Alles rechts vom Playhead wegschneiden (W)" disabled={!main.length} onClick={() => trimHere('right')} />
        <Tool Icon={CopyPlus} title="Duplizieren (⌘D)" disabled={!selection.length} onClick={ed.duplicate} />
        <Tool Icon={Trash2} title="Löschen (⌫)" disabled={!selection.length} onClick={() => ed.deleteClips()} />
        <span className="divider" />
        <button className="btn ghost small" onClick={() => usePauses.setState({ open: true })} title="Sprechpausen automatisch herausschneiden"><Wand2 size={15} /> Pausen schneiden</button>
        {gaps && <button className="btn ghost small" onClick={() => ed.edit(closeGaps)} title="Lücken in der Video-Spur schließen"><UnfoldHorizontal size={15} /> Lücken schließen</button>}
        {over > 0.1 && <button className="btn ghost small" onClick={() => ed.edit(cutOverhang)} title={`Einblendungen laufen ${over.toFixed(1).replace('.', ',')} s länger als dein Video, dahinter ist das Bild schwarz. Klick: am Videoende abschneiden.`}><Scissors size={15} /> Überstand abschneiden</button>}
        <div className="grow" />
        <Tool Icon={UnfoldHorizontal} on={ripple} title={`Video-Spur ohne Lücken: ${ripple ? 'an' : 'aus'}. Beim Löschen und Kürzen rückt alles nach, Clips lassen sich umsortieren.`} aria-pressed={ripple} onClick={() => useUi.setState({ ripple: !ripple })} />
        <Tool Icon={Magnet} on={snap} title={`Einrasten: ${snap ? 'an' : 'aus'}`} aria-pressed={snap} onClick={() => useUi.setState({ snap: !snap })} />
        <span className="divider" />
        <Tool Icon={ZoomOut} title="Kleiner (−)" onClick={() => ed.setPps(pps / 1.25)} />
        <input className="zoom" type="range" min={Math.log(8)} max={Math.log(600)} step={0.01} value={Math.log(pps)} aria-label="Zoom"
          onChange={(e) => ed.setPps(Math.exp(Number(e.target.value)))} title="Zoom (+ / −, ⌘ + Scrollen)" />
        <Tool Icon={ZoomIn} title="Größer (+)" onClick={() => ed.setPps(pps * 1.25)} />
        <Tool Icon={Maximize2} title="Ganzes Video zeigen (⇧Z)" onClick={fit} data-fit />
      </div>
      <div className="tl-body" ref={scrollRef} onScroll={measure}>
        <div className="tl-heads">
          <div className="ruler-spacer"><FindPlayhead scroller={scrollRef} pps={pps} /></div>
          {rows.map((t) => {
            const st = project.tracks?.[t.id] ?? {};
            const first = t.layer == null || t.layer === layers - 1;
            return (
              <div key={t.key} className={`track-head ${t.id}`} style={{ height: rowH(t) }}>
                <span className="dot" style={{ background: t.color }} /><span className="ellipsis grow">{t.label}</span>
                {t.layer === layers - 1 && (topEmpty
                  ? <button className="icon-btn tiny" title="Leere Ebene entfernen" onClick={() => ed.setProject({ overlayLayers: layers - 1 })}><X size={12} /></button>
                  : <button className="icon-btn tiny" title="Neue Ebene (liegt vorn)" onClick={() => ed.setProject({ overlayLayers: layers + 1 })}><Plus size={13} /></button>)}
                {first && (
                  <span className={`track-btns ${st.muted || st.hidden || st.locked ? 'keep' : ''}`}>
                    {!['overlay', 'subtitle'].includes(t.id) && <button className={`icon-btn tiny ${st.muted ? 'on' : ''}`} title={st.muted ? 'Ton an' : 'Spur stumm'} onClick={() => ed.toggleTrack(t.id, 'muted')}>{st.muted ? <VolumeX size={13} /> : <Volume2 size={13} />}</button>}
                    {!['sfx', 'music'].includes(t.id) && <button className={`icon-btn tiny ${st.hidden ? 'on' : ''}`} title={st.hidden ? 'Einblenden' : 'Spur ausblenden (auch im Export)'} onClick={() => ed.toggleTrack(t.id, 'hidden')}>{st.hidden ? <EyeOff size={13} /> : <Eye size={13} />}</button>}
                    <button className={`icon-btn tiny ${st.locked ? 'on' : ''}`} title={st.locked ? 'Entsperren' : 'Spur sperren'} onClick={() => ed.toggleTrack(t.id, 'locked')}>{st.locked ? <Lock size={12} /> : <LockOpen size={12} />}</button>
                  </span>
                )}
              </div>
            );
          })}
        </div>
          <div className="tl-content" ref={contentRef} style={{ width }}>
            <Ruler pps={pps} width={width} onScrub={scrub}><Playhead pps={pps} onScrub={scrub} /></Ruler>
            {rows.map((t) => {
              const st = project.tracks?.[t.id] ?? {};
              return (
                <div key={t.key} className={`lane ${t.id} ${st.hidden || st.muted ? 'off' : ''}`} style={{ height: rowH(t) }} data-layer={t.layer} onPointerDown={laneDown}
                  onDragOver={(e) => {
                    if (!t.accepts.some((a) => e.dataTransfer.types.includes(`application/x-cf-${a}`)) && !(t.accepts.length && e.dataTransfer.types.includes('Files'))) return;
                    e.preventDefault();
                  }}
                  onDrop={(e) => onDrop(e, t)}>
                  {LANE_HINTS[t.id] && project.clips.length > 0 && !project.clips.some((c) => c.track === t.id) && <button className="lane-hint" title={LANE_HINTS[t.id][2]} onPointerDown={(e) => e.stopPropagation()} onClick={() => openLeft(LANE_HINTS[t.id][1])}>{LANE_HINTS[t.id][0]}</button>}
                  {project.clips.filter((c) => inRow(c, t) && (drag?.id === c.id || (endOf(c) * pps > view.from && c.start * pps < view.to))).map((c) => (
                    <Clip key={c.id} c={c} color={t.color} pps={pps} view={view} h={clipH(t)} row={packed[t.id]?.row.get(c.id) ?? 0} selected={selection.includes(c.id)} locked={!!st.locked}
                      shift={drag?.id === c.id ? drag.shift : undefined} label={drag?.id === c.id ? drag.label : undefined} onDown={dragClip} onMenu={openMenu} onOpen={openText} />
                  ))}
                  {t.id === 'video' && !drag && main.map((c, i) => i > 0 && Math.abs(endOf(main[i - 1]) - c.start) < 0.05 && Math.min(c.duration, main[i - 1].duration) * pps > 26 && (
                    <button key={c.id} className={`trans-btn ${c.trans ? 'on' : ''}`} style={{ left: c.start * pps }} title={c.trans ? `Übergang: ${TRANSITIONS[c.trans.type]}` : 'Übergang hinzufügen'}
                      onPointerDown={(e) => e.stopPropagation()} onClick={(e) => { const r = e.currentTarget.getBoundingClientRect(); setTrans({ id: c.id, x: r.left - 150, y: r.top - 8 }); }}>
                      {c.trans ? <Blend size={12} /> : <Plus size={12} />}
                    </button>
                  ))}
                </div>
              );
            })}
            {end > 0 && <div className="after-end" style={{ left: end * pps }} />}
            {line != null && <div className="snap-line" style={{ left: line * pps }} />}
            {box && <div className="marquee" style={box} />}
            <Playhead pps={pps} />
            {project.clips.length === 0 && <div className="tl-empty">Videos und Fotos hierher ziehen</div>}
          </div>
      </div>
      {menu && <ContextMenu {...menu} onClose={() => setMenu(null)} />}
      {trans && <TransitionPicker {...trans} onClose={() => setTrans(null)} />}
    </section>
  );
}
