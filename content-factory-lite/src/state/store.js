import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { KEYED, KEY_DEFAULTS, applyKeyframes, placementFor } from '../remotion/animations.js';
import { TEXT_STYLES } from '../remotion/text.js';
import { FORMATS } from '../remotion/meta.js';
import { stickerMove } from '../lib/stickerMoves.js';
import { klang } from '../lib/klang.js';
import { MIN_DUR, cutRanges, endOf, fitEnd, insertGap, insertMain, isLocked, removeClips, setSpeed, splitClip, trimClip, uid } from './edit.js';

export { splitClip, uid };

export const TRACKS = [
  { id: 'overlay', label: 'Einblendungen', color: 'var(--t-overlay)', accepts: ['image', 'video'] },
  { id: 'subtitle', label: 'Untertitel', color: 'var(--t-subtitle)', accepts: [] },
  { id: 'video', label: 'Video', color: 'var(--t-video)', accepts: ['image', 'video'] },
  { id: 'sfx', label: 'SFX', color: 'var(--t-sfx)', accepts: ['audio'] },
  { id: 'music', label: 'Musik', color: 'var(--t-music)', accepts: ['audio'] },
];


// Sobald ein Clip Keyframes hat, landen Änderungen an x/y/Größe/Drehung/Deckkraft im Keyframe am Playhead
// (wird angelegt, falls dort keiner ist). So kann man einfach Playhead setzen und Sticker verschieben.
export function keyPatch(c, patch, project) {
  if (!c.keyframes?.length || 'keyframes' in patch || !KEYED.some((k) => k in patch)) return { ...c, ...patch };
  const fps = project.fps;
  const t = Math.round((usePlayback.getState().frame / fps - c.start) * fps) / fps;
  // nur Werte, die der Clip schon animiert (z. B. bewegt eine Aufnahme nur die Position: die Größe gilt dann für den ganzen Clip)
  const used = KEYED.filter((k) => c.keyframes.some((f) => f[k] !== undefined));
  const keyed = {}, rest = {};
  for (const [k, v] of Object.entries(patch)) (used.includes(k) ? keyed : rest)[k] = v;
  if (!Object.keys(keyed).length) return { ...c, ...rest };
  const at = c.keyframes.find((f) => Math.abs(f.t - t) < 0.5 / fps);
  const current = applyKeyframes(c, t);
  const kfs = at
    ? c.keyframes.map((f) => (f === at ? { ...f, ...keyed } : f))
    : [...c.keyframes, { t, ...Object.fromEntries(used.map((k) => [k, current[k] ?? KEY_DEFAULTS[k]])), ...keyed }]
        .sort((a, b) => a.t - b.t);
  return { ...c, ...rest, keyframes: kfs };
}

const today = () => new Date().toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit' });
// ---------- Ebenen der Einblendungen ----------
// Jede Einblendung liegt auf einer Ebene (0 = unten, direkt über dem Video); höhere Ebenen liegen im Video weiter vorn.
export const layerOf = (c) => c.layer ?? 0;
const overlaps = (a, b) => a.start < b.start + b.duration && b.start < a.start + a.duration;
// Unterste Ebene, auf der sich der Clip zeitlich mit nichts überschneidet
export function freeLayer(clips, c) {
  const busy = new Set(clips.filter((o) => o.track === 'overlay' && o.id !== c.id && o.layer != null && overlaps(o, c)).map(layerOf));
  let l = 0;
  while (busy.has(l)) l++;
  return l;
}
// Einblendungen ohne Ebene (neu angelegt oder aus älteren Projekten) bekommen eine freie, in Startreihenfolge:
// so liegt wie bisher der später beginnende Clip vorn.
export function withLayers(p) {
  const todo = p.clips.filter((c) => c.track === 'overlay' && c.layer == null);
  if (!todo.length) return p;
  const placed = p.clips.filter((c) => !todo.includes(c));
  const layer = new Map();
  for (const c of [...todo].sort((a, b) => a.start - b.start)) {
    const l = freeLayer(placed, c);
    layer.set(c, l);
    placed.push({ ...c, layer: l });
  }
  return { ...p, clips: p.clips.map((c) => (layer.has(c) ? { ...c, layer: layer.get(c) } : c)) };
}
// Anzahl Ebenen-Zeilen in der Zeitleiste: mindestens so viele, wie Clips belegen
export const layerCount = (p) => Math.max(p.overlayLayers ?? 1, ...p.clips.filter((c) => c.track === 'overlay').map((c) => layerOf(c) + 1));

export const emptyProject = (format = '9:16') => ({ id: uid(), title: `Video ${today()}`, format, fps: 30, photoDuration: 3, clips: [] });

// Texteingaben: ein Undo-Schritt pro Bearbeitung statt einer pro Buchstabe. onChange nutzt dazu live().
export const textEditProps = () => ({
  onFocus: () => useEditor.getState().snapshot(),
  onBlur: () => useEditor.getState().dropSnapshotIfUnchanged(),
});

export function clipFromMedia(m, track, start, project, placement = useUi.getState().placement) {
  const isAudio = m.type === 'audio';
  const overlay = track === 'overlay';
  const ratio = m.width && m.height ? m.width / m.height : null;
  const frame = FORMATS[project.format] ?? FORMATS['9:16'];
  const target = frame.width / frame.height;
  const fits = ratio && Math.abs(ratio - target) / target < 0.1;
  return {
    id: uid(), track, kind: m.type, src: m.url, thumb: m.thumb ?? (m.type === 'image' ? m.url : null), name: m.name,
    start, duration: m.type === 'image' ? (overlay ? 2 : project.photoDuration) : m.duration,
    mediaDuration: m.type === 'image' ? null : m.duration,
    trimStart: 0, volume: 1,
    fit: isAudio ? undefined : fits ? 'cover' : 'blur',
    kenBurns: m.type === 'image' && track === 'video',
    aspect: ratio ?? 1,
    ...placementFor(overlay ? placement : 'center', project.format),
    animIn: 'pop', animLoop: 'none', animOut: 'fade', rotation: 0, glow: false, motionBlur: true,
    ...(overlay ? stickerMove(m) : {}),
  };
}

// Text-Element aus einer Vorlage (siehe TEXT_STYLES).
export function clipFromText(styleKey, start, project) {
  const { label, ...style } = TEXT_STYLES[styleKey] ?? TEXT_STYLES.haul;
  const small = project.format === '16:9' ? 0.6 : 1;
  return {
    id: uid(), track: 'overlay', kind: 'text', name: style.text, start, duration: 2.5, trimStart: 0, volume: 1,
    x: 50, rotation: 0, animIn: 'pop', animLoop: 'none', animOut: 'fade', glow: false, motionBlur: true,
    fontUrl: null, maxWidth: 90,
    ...style, scale: style.scale * small,
  };
}

// Foto-Raster: Bilder poppen nacheinander in Reihen zu je 3 auf (Collage-Look).
export function gridClips(items, start, project, gap = 0.15) {
  const cols = 3;
  const w = project.format === '16:9' ? 0.16 : 0.29;
  const wh = FORMATS[project.format].width / FORMATS[project.format].height; // Breite / Höhe des Bildes
  const rowH = w * wh * 100 * 1.08; // Zeilenhöhe in % (quadratisch angenommen + Abstand)
  return items.map((m, i) => {
    const c = clipFromMedia(m, 'overlay', start + i * gap, project);
    const row = Math.floor(i / cols);
    return { ...c, x: [17.5, 50, 82.5][i % cols], y: 12 + rowH / 2 + row * rowH, scale: w, rotation: 0, aspect: 1, fit: 'card',
      duration: (items.length - 1 - i) * gap + 3, shadow: true, thumb: m.thumb ?? m.url };
  });
}

// Foto-Stapel: Fotos poppen nacheinander auf und liegen schräg übereinander wie hingeworfene Polaroids.
const STACK = [[-12, 0, -8], [10, -4, 6], [-5, 5, -3], [13, -2, 9], [-14, 3, -10], [6, -5, 4]];
export function stackClips(items, start, project, gap = 0.3) {
  const n = items.length;
  return items.map((m, i) => {
    const [dx, dy, rot] = STACK[i % STACK.length];
    const c = clipFromMedia(m, 'overlay', start + i * gap, project, 'bottom');
    return { ...c, x: 50 + dx, y: 66 + dy, rotation: rot, scale: project.format === '16:9' ? 0.2 : 0.42,
      duration: (n - 1 - i) * gap + 2.5, kind: 'image', thumb: m.thumb ?? m.url };
  });
}

const pick = (o, keys) => Object.fromEntries(keys.filter((k) => o[k] !== undefined).map((k) => [k, o[k]]));
const trackEnd = (clips, track) => Math.max(0, ...clips.filter((c) => c.track === track).map((c) => c.start + c.duration));

// Alle ausgewählten Clips; selectedId ist der zuletzt angeklickte (ihn zeigt die rechte Leiste)
const NONE = [];
let single = NONE;
export const selectedIds = (s) => {
  if (s.selection?.includes(s.selectedId)) return s.selection;
  if (!s.selectedId) return NONE;
  if (single[0] !== s.selectedId) single = [s.selectedId]; // gleiche Auswahl = gleiche Liste, sonst zeichnet React endlos neu
  return single;
};

// Zwischenablage für ⌘C / ⌘V. Aussehen (Farbe, Animation, Stil …) lässt sich getrennt einfügen.
let clipboard = null;
const LOOK_KEYS = ['filter', 'filterAmount', 'adjust', 'animIn', 'animLoop', 'animOut', 'motionBlur', 'glow', 'glowColor', 'shadow', 'outline', 'outlineColor', 'outlineWidth', 'radius', 'mask', 'blend', 'frame', 'opacity'];
const TEXT_KEYS = ['font', 'fontUrl', 'weight', 'italic', 'upper', 'color', 'color2', 'bg', 'stroke', 'strokeColor', 'extrude', 'extrudeColor', 'maxWidth', 'scale'];
const VIDEO_KEYS = ['fit', 'zoom', 'panX', 'panY', 'bgColor', 'bgImage', 'volume', 'fadeIn', 'fadeOut'];

export const useEditor = create(persist((set, get) => {
  // Jede Änderung über commit() landet im Undo-Verlauf.
  const commit = (fn) => {
    const prev = get().project;
    set({ project: withLayers(fn(prev)), past: [...get().past.slice(-99), prev], future: [] });
  };
  const mapClips = (p, fn) => ({ ...p, clips: p.clips.map(fn) });

  return {
    project: emptyProject(),
    past: [],
    future: [],
    selectedId: null,
    selection: [],
    pps: 80, // Pixel pro Sekunde (Timeline-Zoom)

    setProject: (patch) => commit((p) => ({ ...p, ...patch })),
    // add: Auswahl erweitern oder wieder herausnehmen (⌘- oder ⇧-Klick)
    select: (id, add) => {
      if (!add || !id) return set({ selectedId: id, selection: id ? [id] : [] });
      const cur = selectedIds(get());
      const next = cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id];
      set({ selection: next, selectedId: next.at(-1) ?? null });
    },
    selectMany: (ids) => set({ selection: ids, selectedId: ids.at(-1) ?? null }),
    edit: commit, // beliebige Änderung als ein Undo-Schritt: edit((projekt) => neuesProjekt)
    liveProject: (project) => set({ project }), // beim Ziehen, nach snapshot()
    setPps: (pps) => set({ pps: Math.min(600, Math.max(8, pps)) }),

    // Für Drag-Aktionen: einmal snapshot(), dann beliebig oft live(), ein Undo-Schritt.
    snapshot: () => set({ past: [...get().past.slice(-99), get().project], future: [] }),
    dropSnapshotIfUnchanged: () => {
      const { past, project } = get();
      if (past.length && JSON.stringify(past.at(-1)) === JSON.stringify(project)) set({ past: past.slice(0, -1) });
    },
    live: (id, patch) => set({ project: mapClips(get().project, (c) => (c.id === id ? keyPatch(c, patch, get().project) : c)) }),

    updateClip: (id, patch) => commit((p) => mapClips(p, (c) => (c.id === id ? keyPatch(c, patch, p) : c))),
    // Keyframe am Playhead setzen: hält die aktuell sichtbaren Werte fest.
    addKeyframe: (id) => {
      const c = get().project.clips.find((x) => x.id === id);
      if (!c) return;
      const fps = get().project.fps;
      const t = Math.min(c.duration, Math.max(0, Math.round((usePlayback.getState().frame / fps - c.start) * fps) / fps));
      const cur = applyKeyframes(c, t);
      const kf = { t, ...Object.fromEntries(KEYED.map((k) => [k, cur[k] ?? KEY_DEFAULTS[k]])) };
      const kfs = [...(c.keyframes ?? []).filter((f) => Math.abs(f.t - t) >= 0.5 / fps), kf].sort((a, b) => a.t - b.t);
      get().updateClip(id, { keyframes: kfs });
    },
    removeKeyframe: (id, t) => {
      const c = get().project.clips.find((x) => x.id === id);
      const kfs = (c?.keyframes ?? []).filter((f) => f.t !== t);
      // Letzten Keyframe entfernt: aktuelle Werte als feste Werte behalten
      get().updateClip(id, kfs.length ? { keyframes: kfs } : { keyframes: [], ...pick(c.keyframes[0], KEYED) });
    },
    addClips: (clips) => commit((p) => ({ ...p, clips: [...p.clips, ...fitEnd(p, clips)] })),
    appendToVideo: (items) => commit((p) => {
      let t = trackEnd(p.clips, 'video');
      const added = items.map((m) => {
        const c = clipFromMedia(m, 'video', t, p);
        t += c.duration;
        return c;
      });
      return { ...p, clips: [...p.clips, ...added] };
    }),
    deleteClip: (id) => get().deleteClips([id]),
    deleteClips: (ids = selectedIds(get())) => {
      const p = get().project;
      const next = removeClips(p, ids, useUi.getState().ripple !== false);
      if (next.clips.length === p.clips.length && next.clips.every((c, i) => c === p.clips[i])) return; // alles gesperrt
      commit(() => next);
      set({ selectedId: null, selection: [] });
      klang('weg');
    },
    copy: () => {
      const ids = selectedIds(get());
      if (ids.length) clipboard = get().project.clips.filter((c) => ids.includes(c.id));
      return ids.length;
    },
    canPaste: () => !!clipboard?.length,
    // Am Playhead einfügen: Hauptclips an der nächsten Schnittkante, alles andere mit gleichem Abstand zueinander
    paste: (t, clips = clipboard) => {
      if (!clips?.length) return;
      const from = Math.min(...clips.map((c) => c.start));
      const fresh = clips.map((c) => ({ ...c, id: uid(), layer: undefined, start: t + c.start - from }));
      const main = fresh.filter((c) => c.track === 'video').sort((a, b) => a.start - b.start);
      commit((p) => {
        const q = main.length ? insertMain(p, main, t) : p;
        const at = main.length ? q.clips.find((c) => c.id === main[0].id).start - main[0].start : 0;
        return { ...q, clips: [...q.clips, ...fitEnd(q, fresh.filter((c) => c.track !== 'video').map((c) => ({ ...c, start: c.start + at })))] };
      });
      get().selectMany(fresh.map((c) => c.id));
    },
    duplicate: () => {
      const ids = selectedIds(get());
      const clips = get().project.clips.filter((c) => ids.includes(c.id));
      if (clips.length) get().paste(Math.max(...clips.map(endOf)), clips);
    },
    // Nur das Aussehen des kopierten Clips übernehmen
    pasteLook: () => {
      const src = clipboard?.[0];
      const ids = selectedIds(get());
      if (!src || !ids.length) return;
      commit((p) => mapClips(p, (c) => {
        if (!ids.includes(c.id) || c.kind === 'caption') return c;
        const keys = [...LOOK_KEYS, ...(c.kind === 'text' && src.kind === 'text' ? TEXT_KEYS : []), ...(c.track === 'video' && src.track === 'video' ? VIDEO_KEYS : [])];
        return { ...c, ...Object.fromEntries(keys.filter((k) => c[k] !== undefined || src[k] !== undefined).map((k) => [k, src[k]])) };
      }));
    },
    setSpeed: (id, speed) => commit((p) => setSpeed(p, id, speed)),
    // Bereiche aus dem ganzen Video schneiden (z. B. Sprechpausen)
    cut: (ranges) => commit((p) => cutRanges(p, ranges)),
    // Ton vom Video lösen: eigener Clip in der SFX-Spur, das Video wird stumm
    detachAudio: (id) => {
      const c = get().project.clips.find((x) => x.id === id);
      if (c?.kind !== 'video' || !(c.volume ?? 1)) return;
      const audio = { id: uid(), track: 'sfx', kind: 'audio', src: c.src, name: `Ton: ${c.name}`, start: c.start, duration: c.duration, mediaDuration: c.mediaDuration,
        trimStart: c.trimStart ?? 0, speed: c.speed, volume: c.volume ?? 1, fadeIn: c.fadeIn, fadeOut: c.fadeOut, linked: true };
      commit((p) => ({ ...p, clips: [...p.clips.map((x) => (x.id === id ? { ...x, volume: 0, fadeIn: 0, fadeOut: 0 } : x)), audio] }));
      get().select(audio.id);
    },
    // Standbild: Hauptclip bei t teilen, dazwischen das Foto zeigen
    freeze: (id, t, media, seconds = 2) => commit((p) => {
      const c = p.clips.find((x) => x.id === id);
      if (!c) return p;
      const cut = Math.min(c.duration, Math.max(0, t - c.start));
      const parts = cut < MIN_DUR || cut > c.duration - MIN_DUR ? [c] : splitClip(c, cut);
      const at = cut < MIN_DUR ? c.start : c.start + cut;
      const still = { ...c, id: uid(), kind: 'image', src: media.url, thumb: media.thumb ?? media.url, name: 'Standbild', start: at, duration: seconds, mediaDuration: null, trimStart: 0,
        speed: undefined, personSrc: undefined, keyframes: undefined, trans: undefined, kenBurns: false, fadeIn: 0, fadeOut: 0, ...(c.keyframes?.length ? pick(applyKeyframes(c, cut), KEYED) : {}) };
      const q = insertGap({ ...p, clips: p.clips.flatMap((x) => (x === c ? parts : [x])) }, at, seconds);
      return { ...q, clips: [...q.clips, still] };
    }),
    // Mediathek → Hauptspur an der nächsten Schnittkante (Magnet) oder genau bei t
    dropMain: (items, t) => {
      const p = get().project;
      const clips = items.map((m) => clipFromMedia(m, 'video', t, p));
      if (useUi.getState().ripple !== false) commit((q) => insertMain(q, clips, t));
      else { let at = t; get().addClips(clips.map((c) => { const x = { ...c, start: at }; at += c.duration; return x; })); }
      get().select(clips.at(-1)?.id ?? null);
    },
    toggleTrack: (track, key) => commit((p) => ({ ...p, tracks: { ...p.tracks, [track]: { ...p.tracks?.[track], [key]: !p.tracks?.[track]?.[key] } } })),
    split: (t) => {
      const { project } = get();
      const chosen = selectedIds(get());
      const inside = (c) => t > c.start + MIN_DUR && t < c.start + c.duration - MIN_DUR && !isLocked(project, c.track);
      const sel = project.clips.filter((c) => chosen.includes(c.id) && inside(c));
      const targets = sel.length ? sel : project.clips.filter((c) => c.track === 'video' && inside(c));
      if (!targets.length) return;
      const ids = new Set(targets.map((c) => c.id));
      commit((p) => ({
        ...p,
        clips: p.clips.flatMap((c) => (ids.has(c.id) ? splitClip(c, t - c.start) : [c])),
      }));
      klang('schnitt');
    },
    // Hauptclip unter dem Playhead bis dorthin kürzen (Q / W)
    cutToPlayhead: (side) => {
      const t = usePlayback.getState().frame / get().project.fps;
      const c = get().project.clips.find((x) => x.track === 'video' && t > x.start + 0.01 && t < endOf(x) - 0.01);
      if (!c || isLocked(get().project, 'video')) return;
      commit((p) => trimClip(p, c.id, side, t, useUi.getState().ripple !== false));
      if (side === 'left' && useUi.getState().ripple !== false) return c.start; // dort geht es weiter
    },
    undo: () => {
      const { past, project, future } = get();
      if (past.length) set({ project: past.at(-1), past: past.slice(0, -1), future: [project, ...future] });
    },
    redo: () => {
      const { past, project, future } = get();
      if (future.length) set({ project: future[0], future: future.slice(1), past: [...past, project] });
    },
  };
}, {
  name: 'content-factory-editor', // aktuelles Projekt für den schnellen Start; die Projektdateien speichert state/projects.js
  partialize: (s) => ({ project: s.project, pps: s.pps }),
}));

// Wiedergabe-Zustand getrennt halten: ändert sich 30x pro Sekunde und gehört nicht ins Undo.
// rec: id des Clips, dessen Bewegung gerade aufgenommen wird
export const usePlayback = create(() => ({ frame: 0, playing: false, mutedIds: [], rec: null }));

export const useUi = create(persist(() => ({ tab: 'editor', leftTab: 'media', placement: 'head', snap: true, ripple: true, soundMode: 'place' }), { name: 'content-factory-ui' }));
