// Spracherkennung auf dem Server anstoßen und warten. onStep bekommt den Stand { phase, progress }.
import { api } from './api.js';

export async function transcribe(url, language, onStep) {
  const { id } = await api.post('/api/transcribe', { url, language });
  for (;;) {
    const job = await api.get(`/api/transcribe/${id}`);
    if (job.status === 'error') throw new Error(job.error);
    if (job.status === 'done') return job.words ?? [];
    onStep?.({ phase: job.phase, progress: job.progress });
    await new Promise((r) => setTimeout(r, 700));
  }
}
