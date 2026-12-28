// Export im Hintergrund: Der Server rendert eine Kopie des Projekts, man kann dabei weiterarbeiten.
import { create } from 'zustand';
import { api } from '../lib/api.js';
import { klang } from '../lib/klang.js';
import { useEditor, useUi } from './store.js';

const DONE = ['done', 'error', 'cancelled'];
export const running = (job) => !!job && !DONE.includes(job.status);
// job: { id, title, status, progress, file, error, detail }; watch: Datei, die gerade im Betrachter läuft
export const useExport = create(() => ({ job: null, watch: null }));
window.__cfBusy = () => running(useExport.getState().job); // Mac-App: vor dem Beenden nachfragen

export const startExport = () => exportProject(useEditor.getState().project);
export async function exportProject(project) { // auch für bewegte Vorlagen aus der Library
  if (running(useExport.getState().job)) return;
  const title = project.title || 'Ohne Titel';
  let stop = false; // Abbrechen gilt sofort, auch wenn der Server noch vorbereitet
  const set = (job) => useExport.setState({ job: { title, ...job, ...(stop && running(job) && { status: 'cancelling' }) } });
  cancel = () => { stop = true; const { job } = useExport.getState(); set(job); if (job.id) api.post(`/api/export/${job.id}/cancel`, {}).catch(() => {}); };
  set({ status: 'starting', progress: 0 });
  try {
    const { id } = await api.post('/api/export', { project, quality: useUi.getState().exportQuality ?? 'standard' });
    useExport.setState((s) => ({ job: { ...s.job, id } }));
    if (stop) cancel();
    for (let misses = 0; ;) { // der Server kann beim Rendern kurz blockiert sein: eine verpasste Abfrage ist kein Fehlschlag
      try {
        const job = { ...(await api.get(`/api/export/${id}`)), id };
        misses = 0;
        set(job);
        if (!running(job)) return klang(job.status === 'done' ? 'fertig' : job.status === 'error' ? 'nein' : 'weg');
      } catch (e) { if (++misses > 5) throw e; }
      await new Promise((r) => setTimeout(r, misses ? 1500 : 500));
    }
  } catch (e) { set({ status: 'error', error: e.message }); klang('nein'); }
}
let cancel = () => {};
export const cancelExport = () => cancel();
