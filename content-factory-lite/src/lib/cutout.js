// Freistellen anstoßen und Fortschritt merken (für Inspector und Effekte-Tab).
import { create } from 'zustand';
import { api } from './api.js';
import { useEditor } from '../state/store.js';

export const useCutout = create(() => ({ jobs: {} })); // src -> { progress, error }

const setJob = (src, job) => useCutout.setState((s) => ({ jobs: { ...s.jobs, [src]: job } }));

// Person aus einem Video freistellen; danach bekommen alle Clips mit diesem Video die Freistellung.
export async function cutoutVideo(src) {
  if (useCutout.getState().jobs[src]?.progress < 1) return; // läuft schon
  setJob(src, { progress: 0 });
  try {
    const { id } = await api.post('/api/cutout/video', { url: src });
    for (;;) {
      await new Promise((r) => setTimeout(r, 800));
      const job = await api.get(`/api/cutout/${id}`);
      if (job.status === 'error') throw new Error(job.error);
      setJob(src, { progress: job.progress });
      if (job.status === 'done') {
        const ed = useEditor.getState();
        ed.setProject({ clips: ed.project.clips.map((c) => (c.src === src ? { ...c, personSrc: job.url } : c)) });
        return;
      }
    }
  } catch (e) {
    setJob(src, { progress: 1, error: e.message });
  }
}

// Hintergrund eines Fotos entfernen: Clip zeigt danach das freigestellte PNG.
export async function cutoutPhoto(clip) {
  setJob(clip.src, { progress: 0.5 });
  try {
    const r = await api.post('/api/cutout/photo', { url: clip.src, crop: clip.crop });
    useEditor.getState().updateClip(clip.id, { src: r.url, thumb: r.url, aspect: r.width / r.height, crop: undefined, fit: 'contain', shadow: true });
    setJob(clip.src, { progress: 1 });
  } catch (e) {
    setJob(clip.src, { progress: 1, error: e.message });
  }
}
