// Wellenformen und Filmstreifen für die Zeitleiste: einmal vom Server holen, eins nach dem anderen (sonst liefen bei
// vielen Clips Dutzende ffmpeg gleichzeitig).
import { create } from 'zustand';
import { api } from './api.js';

export const useClipMedia = create(() => ({ peaks: {}, strips: {} })); // Adresse → Werte
const asked = new Map();
let queue = Promise.resolve();
const ask = (key, fn) => {
  if (!asked.has(key)) asked.set(key, (queue = queue.then(fn).catch(() => null)));
  return asked.get(key);
};

export const loadPeaks = (url) => ask(`p${url}`, async () => {
  const peaks = (await api.get(`/api/peaks?url=${encodeURIComponent(url)}`)).map((v) => v / 100);
  useClipMedia.setState((s) => ({ peaks: { ...s.peaks, [url]: peaks } }));
  return peaks;
});
export const loadStrip = (url) => ask(`s${url}`, async () => {
  const strip = await api.get(`/api/strip?url=${encodeURIComponent(url)}`);
  const img = new Image();
  img.src = strip.url;
  await img.decode();
  useClipMedia.setState((s) => ({ strips: { ...s.strips, [url]: { ...strip, img } } }));
});
