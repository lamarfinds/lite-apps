import { create } from 'zustand';
import { api } from '../lib/api.js';
import { currentTime } from '../lib/player.js';
import { clipFromMedia, useEditor, usePlayback, useUi } from './store.js';
import { toast } from '../components/ui.jsx';

export const useLibrary = create((set, get) => ({
  media: [],
  sounds: [],
  music: [],
  stickers: [], // Sticker + Memes aus library/stickers und library/memes
  fonts: [], // eigene Schriftdateien aus library/fonts
  board: { keys: {}, favorites: [] }, // keys: soundId -> Taste
  assigning: null, // soundId, dem gerade eine Taste zugewiesen wird
  flash: {}, // soundId -> Zeitstempel für das Drück-Feedback
  importing: 0, // Anzahl Dateien, die gerade in die Mediathek kommen
  importErrors: [],
  lastImport: [], // ids der zuletzt importierten Medien (Mediathek wählt sie aus)

  loadMedia: async () => set({ media: await api.get('/api/media') }),
  // Videos und Fotos in die Mediathek; gibt die neuen Einträge zurück.
  importMedia: async (files) => {
    if (!files.length) return [];
    set({ importing: files.length, importErrors: [] });
    try {
      const res = await api.upload('/api/media', files);
      await get().loadMedia();
      const added = res.filter((r) => r.id);
      set({ importErrors: res.filter((r) => r.error).map((r) => r.error), lastImport: added.map((r) => r.id) });
      return added;
    } catch (e) {
      set({ importErrors: [e.message] });
      return [];
    } finally {
      set({ importing: 0 });
    }
  },
  // Liegt noch kein Video in der Hauptspur, landet Importiertes gleich darin: dann will man damit anfangen.
  importToVideo: async (files) => {
    const added = await get().importMedia(files);
    const ed = useEditor.getState();
    if (!added.length || ed.project.clips.some((c) => c.track === 'video')) return added;
    ed.appendToVideo(added);
    if (/^Video \d\d\.\d\d\./.test(ed.project.title)) { // noch kein eigener Name: sprechenden Dateinamen übernehmen
      const title = nameFromFile(added[0].name);
      if (title) useEditor.setState((s) => ({ project: { ...s.project, title } }));
    }
    set({ lastImport: [] }); // schon eingefügt, nicht noch einmal anbieten
    return added;
  },
  // Irgendwo ins Fenster gezogene Dateien: Sounds und Schriften in die Library, alles andere in die Mediathek.
  // folder: Name eines gezogenen Ordners, wird bei Sounds zur Kategorie
  importDropped: async (files, folder) => {
    const of = (re) => files.filter((f) => re.test(f.name));
    const sounds = of(/\.(mp3|wav|m4a|aac|ogg|flac)$/i);
    const fonts = of(/\.(ttf|otf|woff2?)$/i);
    const media = files.filter((f) => !sounds.includes(f) && !fonts.includes(f));
    const { tab, leftTab, mediaFilter } = useUi.getState();
    if (sounds.length && tab === 'editor' && leftTab === 'media' && mediaFilter === 'music') { // Musik-Ansicht offen: dann ist es Musik
      await get().importFiles('music', sounds);
      toast(sounds.length === 1 ? 'Musik importiert' : `${sounds.length} Musikstücke importiert`);
    } else if (sounds.length) {
      toast(`${sounds.length === 1 ? 'Sound wird' : `${sounds.length} Sounds werden`} importiert …`, true);
      try {
        const ok = (await get().importFiles('sounds', sounds, folder ? `?category=${encodeURIComponent(folder)}` : '')).filter((r) => r.ok).length;
        useUi.setState({ tab: 'editor', leftTab: 'sounds', soundCat: folder ?? 'Eigene' });
        toast(`${ok === 1 ? '1 Sound liegt' : `${ok} Sounds liegen`} jetzt links unter SFX › ${folder ?? 'Eigene'}`);
      } catch (e) { toast(`Import hat nicht geklappt: ${e.message}`); }
    }
    if (fonts.length) {
      await get().importFiles('fonts', fonts);
      useUi.setState({ tab: 'editor', leftTab: 'text' });
      toast(`${fonts.length === 1 ? 'Schrift' : `${fonts.length} Schriften`} importiert`);
    }
    return get().importMedia(media);
  },
  loadLibrary: async () => {
    const { sounds, music, stickers, fonts } = await api.get('/api/library');
    set({ sounds, music, stickers, fonts });
    if (!matchMedia('(pointer: coarse)').matches) for (const s of sounds) preload(s.url); // am Handy erst beim Antippen
    registerFonts(fonts);
  },
  loadBoard: async () => set({ board: await api.get('/api/soundboard') }),
  saveBoard: (board) => {
    set({ board });
    api.put('/api/soundboard', board).catch(console.error);
  },
  assignKey: (soundId, key) => {
    const keys = Object.fromEntries(Object.entries(get().board.keys).filter(([id, k]) => k !== key && id !== soundId));
    if (key) keys[soundId] = key;
    get().saveBoard({ ...get().board, keys });
    set({ assigning: null });
  },
  // Favoriten-Reihenfolge per Ziehen ändern: fromId landet an der Stelle von toId.
  moveFavorite: (fromId, toId) => {
    const fav = [...get().board.favorites];
    const from = fav.indexOf(fromId);
    const to = fav.indexOf(toId);
    if (from < 0 || to < 0 || from === to) return;
    fav.splice(from, 1);
    fav.splice(to, 0, fromId);
    get().saveBoard({ ...get().board, favorites: fav });
  },
  // Dateien in die Library laden (target: stickers, memes, sounds, fonts; query z. B. ?category=…&cutout=1).
  importFiles: async (target, files, query = '') => {
    const res = await api.upload(`/api/library/${target}${query}`, files);
    await get().loadLibrary();
    return res; // [{ ok: dateiname } | { error }]
  },
  toggleFavorite: (soundId) => {
    const fav = get().board.favorites;
    get().saveBoard({ ...get().board, favorites: fav.includes(soundId) ? fav.filter((f) => f !== soundId) : [...fav, soundId] });
  },
}));

// „Beste Schuhe.MOV“ → „Beste Schuhe“. Kamera-Namen wie IMG_0412 oder copy_08CC21D7 sagen nichts, dann null.
export function nameFromFile(file) {
  const name = file.replace(/\.[^.]+$/, '').replace(/[_]+/g, ' ').trim();
  return !name || /^(img|dji|copy|vid|mvi|mov|pxl|gx|rpreplay|screen|bildschirm|photo|foto|video|standbild)\b/i.test(name) || /\d{5,}|[0-9a-f]{8}/i.test(name) ? null : name.slice(0, 60);
}

// Gezogene Dateien und Ordner einsammeln: [[Ordnername oder undefined, Dateien]]. Ordner liefert der Browser nur über Entries,
// und die gibt es nur, solange das Ereignis läuft: deshalb zuerst alles ohne await holen.
export async function droppedFiles(dt) {
  const entries = [...dt.items].map((i) => i.webkitGetAsEntry?.()).filter(Boolean), flat = [...dt.files];
  if (!entries.some((e) => e.isDirectory)) return [[undefined, flat]];
  const groups = new Map();
  const walk = async (entry, folder) => {
    if (entry.name.startsWith('.')) return;
    if (entry.isFile) return groups.set(folder, [...(groups.get(folder) ?? []), await new Promise((ok, no) => entry.file(ok, no))]);
    const reader = entry.createReader();
    for (let batch; (batch = await new Promise((ok, no) => reader.readEntries(ok, no))).length;) for (const e of batch) await walk(e, entry.name); // liefert höchstens 100 auf einmal
  };
  for (const e of entries) await walk(e, undefined);
  return [...groups];
}

// Eigene Schriften im Dokument anmelden, damit Auswahl und Vorschau sie zeigen können.
export const fontFamilyFor = (font) => `CF ${font.name}`;
function registerFonts(fonts) {
  for (const f of fonts) {
    const family = fontFamilyFor(f);
    if ([...document.fonts].some((x) => x.family === family || x.family === `"${family}"`)) continue;
    document.fonts.add(new FontFace(family, `url("${f.url}")`, { weight: '100 900' })); // geladen wird sie erst, wenn etwas sie benutzt
  }
}

const audioCache = new Map();
const preload = (url) => {
  if (audioCache.has(url)) return audioCache.get(url);
  const a = new Audio(url);
  a.preload = 'auto';
  audioCache.set(url, a);
  return a;
};

// Vorhören: Maus kurz über einem Sound halten spielt ihn ab, ohne ihn zu setzen. Kurze Verzögerung,
// damit beim Drüberwischen über das Raster nicht alles losgeht.
let hover = { timer: null, audio: null };
export function previewSound(sound) {
  stopPreview();
  hover.timer = setTimeout(() => {
    hover.audio = preload(sound.url).cloneNode();
    hover.audio.play().catch(() => {});
  }, 220);
}
export function stopPreview() {
  clearTimeout(hover.timer);
  hover.audio?.pause();
  hover = { timer: null, audio: null };
}

// Modus „Anhören“ (Umschalter oben im SFX-Tab): Klick oder Taste spielt nur ab, nochmal = Stopp, setzt nichts.
let listening = null;
export function listenSound(sound) {
  stopPreview();
  const again = listening?.dataset.id === sound.id && !listening.paused;
  listening?.pause();
  listening = null;
  if (again) return;
  listening = preload(sound.url).cloneNode();
  listening.dataset.id = sound.id;
  listening.play().catch(() => {});
  useLibrary.setState((s) => ({ flash: { ...s.flash, [sound.id]: Date.now() } }));
}

// Herzstück des Soundboards: sofort live abspielen und an der Playhead-Position in die SFX-Spur setzen.
export function triggerSound(sound) {
  if (useUi.getState().soundMode === 'listen') return listenSound(sound);
  stopPreview(); // sonst liefe der Sound doppelt
  const live = preload(sound.url).cloneNode();
  live.play().catch(() => {});

  const editor = useEditor.getState();
  const clip = clipFromMedia({ type: 'audio', url: sound.url, name: sound.name, duration: sound.duration },
    'sfx', currentTime(), editor.project);
  editor.addClips([clip]);

  // Während der Wiedergabe würde der Player den neuen Clip zusätzlich abspielen (doppelt).
  // Deshalb bleibt er in der Vorschau stumm, bis pausiert oder gesprungen wird.
  if (usePlayback.getState().playing) usePlayback.setState((s) => ({ mutedIds: [...s.mutedIds, clip.id] }));

  useLibrary.setState((s) => ({ flash: { ...s.flash, [sound.id]: Date.now() } }));
}

// Tasten, die der Editor selbst belegt und die das Soundboard nicht bekommen darf.
export const RESERVED_KEYS = new Set([' ', 's', 'S', 'Backspace', 'Delete', 'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown',
  'q', 'Q', 'w', 'W', 'f', 'F', 'Escape', 'Tab', 'Enter', '+', '-', '=', 'Home', 'End', '?', 'Meta', 'Shift', 'Control', 'Alt', 'CapsLock']);

// Sticker per Klick oder Taste: an der Playhead-Position auf die Einblendungen-Spur setzen.
export function triggerSticker(sticker) {
  const editor = useEditor.getState();
  const clip = clipFromMedia(sticker, 'overlay', currentTime(), editor.project);
  editor.addClips([clip]);
  if (!usePlayback.getState().playing) editor.select(clip.id); // beim Live-Setzen nicht die Auswahl wechseln
  useLibrary.setState((s) => ({ flash: { ...s.flash, [sticker.id]: Date.now() } }));
}

// Taste → Sound oder Sticker (eine gemeinsame Tastenbelegung).
export function triggerKey(key) {
  const { board, sounds, stickers } = useLibrary.getState();
  const id = Object.entries(board.keys).find(([, k]) => k === key)?.[0];
  if (!id) return false;
  const sound = sounds.find((s) => s.id === id);
  if (sound) { triggerSound(sound); return true; }
  const sticker = stickers.find((s) => s.id === id);
  if (sticker) { triggerSticker(sticker); return true; }
  return false;
}
