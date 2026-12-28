// Bearbeitungen, die eine neue Datei brauchen: Standbild, Rückwärts, Titelbild.
import { useEditor } from '../state/store.js';
import { useLibrary } from '../state/library.js';
import { api } from './api.js';
import { currentFrame } from './player.js';
import { toast } from '../components/ui.jsx';
import { useStorage } from '../components/Storage.jsx';
import { download } from './sammlung.js';

// Ein Bild aus dem Original holen. Im Browser statt mit ffmpeg: so stimmen die Farben (auch bei HDR) mit der Vorschau überein.
async function grabFrame(url, t) {
  const v = Object.assign(document.createElement('video'), { muted: true, preload: 'auto', src: url });
  const on = (name) => new Promise((ok, no) => {
    const timer = setTimeout(() => no(new Error('Das Video antwortet nicht.')), 15000);
    v.addEventListener(name, () => { clearTimeout(timer); ok(); }, { once: true });
    v.addEventListener('error', () => { clearTimeout(timer); no(new Error('Das Video lässt sich nicht lesen.')); }, { once: true });
  });
  await on('loadeddata');
  const seeked = on('seeked');
  v.currentTime = Math.min(Math.max(0, t), v.duration - 0.05);
  await seeked;
  const c = Object.assign(document.createElement('canvas'), { width: v.videoWidth, height: v.videoHeight });
  c.getContext('2d').drawImage(v, 0, 0);
  v.removeAttribute('src'); v.load();
  return new Promise((ok) => c.toBlob(ok, 'image/jpeg', 0.95));
}

const guard = (label, done, fn) => async (...a) => {
  toast(label, true);
  try { await fn(...a); toast(done); } catch (e) { toast(`Das hat nicht geklappt: ${e.message}`); }
};

export const freezeFrame = guard('Standbild wird erstellt …', 'Standbild eingefügt', async (clip, t) => {
  const blob = await grabFrame(clip.src, (clip.trimStart ?? 0) + (t - clip.start) * (clip.speed ?? 1) + 0.001);
  const [m] = await useLibrary.getState().importMedia([new File([blob], `Standbild ${clip.name}.jpg`, { type: 'image/jpeg' })]);
  if (!m) throw new Error('Bild konnte nicht gespeichert werden.');
  useEditor.getState().freeze(clip.id, t, m);
});

export const reverseClip = guard('Clip wird umgedreht …', 'Clip läuft jetzt rückwärts', async (clip) => {
  const sp = clip.speed ?? 1;
  const m = await api.post('/api/reverse', { url: clip.src, from: clip.trimStart ?? 0, duration: clip.duration * sp, name: clip.name });
  useEditor.getState().updateClip(clip.id, { src: m.url, thumb: m.thumb, name: m.name, trimStart: 0, mediaDuration: m.duration, personSrc: undefined, duration: Math.min(clip.duration, m.duration / sp) });
});

export const saveCover = guard('Titelbild wird gerendert …', 'Titelbild gespeichert', async () => {
  const { file } = await api.post('/api/cover', { project: useEditor.getState().project, frame: currentFrame() });
  if (useStorage.getState().info?.fern) download(`/exports/${encodeURIComponent(file)}`, file); else await api.post('/api/reveal', { file });
});
