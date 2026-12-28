// Library: Dinge aus allen Quellen benutzen, speichern, herunterladen.
import { api } from './api.js';
import { currentTime } from './player.js';
import { triggerSticker, useLibrary } from '../state/library.js';
import { clipFromMedia, useEditor, useUi } from '../state/store.js';
import { closeSheet } from '../state/handy.js';
import { toast } from '../components/ui.jsx';

export const KINDS = [['', 'Alles'], ['bild', 'Bilder'], ['video', 'Videos'], ['sticker', 'Sticker'], ['animation', 'Animationen'], ['ton', 'Töne'], ['datei', 'PDFs & Dateien']];
const toEditor = (leftTab) => { closeSheet(); useUi.setState({ tab: 'editor', ...(leftTab && { leftTab }) }); };

// Kopie in Mediathek, Sticker oder Sounds. Gibt die neuen Einträge zurück, so wie der Editor sie kennt.
export async function take(ids, ziel) {
  const res = await api.post('/api/sammlung/nehmen', { ids, ziel }), bad = res.filter((r) => r.error);
  if (bad.length) toast(bad.map((r) => r.error).join(' · '));
  const lib = useLibrary.getState();
  if (ziel === 'medien') { await lib.loadMedia(); return res.map((r) => useLibrary.getState().media.find((m) => m.id === r.id)).filter(Boolean); }
  await lib.loadLibrary();
  const { stickers, sounds } = useLibrary.getState(), url = (ok) => `/library/${ok.split('/').map(encodeURIComponent).join('/')}`;
  return res.filter((r) => r.ok).map((r) => (ziel === 'ton' ? sounds : stickers).find((s) => decodeURIComponent(s.url) === decodeURIComponent(url(r.ok)))).filter(Boolean);
}

// Ins offene Video: Aufnahmen hinten an, Sticker und Töne an die Stelle des Zeitzeigers
export async function useInVideo(items, how) {
  const ed = useEditor.getState(), sound = items.filter((i) => i.art === 'ton'), small = items.filter((i) => ['sticker', 'animation'].includes(i.art)), big = items.filter((i) => ['bild', 'video'].includes(i.art) || /\.pdf$/i.test(i.id));
  let n = 0;
  if (big.length) {
    const media = await take(big.map((i) => i.id), 'medien');
    if (how === 'overlay') { let t = currentTime(); ed.addClips(media.map((m) => { const c = clipFromMedia(m, 'overlay', t, ed.project); t += c.duration; return c; })); } else if (media.length) ed.appendToVideo(media);
    n += media.length;
  }
  if (small.length) for (const s of await take(small.map((i) => i.id), 'sticker')) { triggerSticker(s); n++; }
  if (sound.length) {
    let t = currentTime();
    const list = await take(sound.map((i) => i.id), 'ton');
    ed.addClips(list.map((s) => { const c = clipFromMedia({ type: 'audio', url: s.url, name: s.name, duration: s.duration }, 'sfx', t, ed.project); t += c.duration; return c; }));
    n += list.length;
  }
  if (!n) return;
  toEditor();
  toast(`${n === 1 ? 'Liegt' : `${n} Teile liegen`} jetzt in „${useEditor.getState().project.title || 'Ohne Titel'}“`, false, ['Rückgängig', () => useEditor.getState().undo()]);
}

export function download(url, name) {
  const a = Object.assign(document.createElement('a'), { href: url, download: name ?? '' });
  document.body.append(a); a.click(); a.remove();
}
export const downloadItem = (i) => download(i.url.startsWith('/api/sammlung/') ? `${i.url}&laden=1` : i.url, `${i.name}${/\.\w{2,5}$/.exec(decodeURIComponent(i.id))?.[0] ?? ''}`);
export function saveBlob(blob, name) { const url = URL.createObjectURL(blob); download(url, name); setTimeout(() => URL.revokeObjectURL(url), 60e3); }

// Heute, Gestern, dann der Tag, ältere Monate zusammengefasst
export function dayLabel(at, now = Date.now()) {
  if (!at) return 'Mitgeliefert';
  const d = new Date(at), day = new Date(now); day.setHours(0, 0, 0, 0);
  const days = Math.ceil((day - d) / 864e5);
  if (days <= 0) return 'Heute';
  if (days === 1) return 'Gestern';
  if (days < 7) return d.toLocaleDateString('de-DE', { weekday: 'long', day: 'numeric', month: 'long' });
  return d.toLocaleDateString('de-DE', { month: 'long', year: 'numeric' });
}
