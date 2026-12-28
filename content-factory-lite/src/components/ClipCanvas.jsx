// Inhalt eines Clips in der Zeitleiste: Filmstreifen und Wellenform. Gezeichnet wird nur, was gerade zu sehen ist,
// deshalb bleibt auch ein langes Video bei starkem Zoom flüssig.
import { memo, useEffect, useRef, useState } from 'react';
import { loadPeaks, loadStrip, useClipMedia } from '../lib/clipMedia.js';
import { useUi } from '../state/store.js';

const images = new Map();
function useImage(url) {
  const [img, setImg] = useState(images.get(url));
  useEffect(() => {
    if (!url || images.has(url)) return setImg(images.get(url));
    const i = new Image();
    i.src = url;
    i.decode().then(() => { images.set(url, i); setImg(i); }).catch(() => {});
  }, [url]);
  return img;
}

export const ClipCanvas = memo(function ClipCanvas({ src, thumb, kind, film, sound, trimStart = 0, speed = 1, duration, pps, height, left, width, volume = 1 }) {
  const ref = useRef();
  const peaks = useClipMedia((s) => (sound ? s.peaks[src] : null));
  const strip = useClipMedia((s) => (film && kind === 'video' ? s.strips[src] : null));
  const theme = useUi((s) => s.theme);
  const still = useImage(film ? thumb : null);
  useEffect(() => { if (sound) loadPeaks(src); if (film && kind === 'video' && src.startsWith('/media/')) loadStrip(src); }, [src, film, sound, kind]);
  useEffect(() => {
    const c = ref.current, k = window.devicePixelRatio || 1;
    c.width = Math.max(1, Math.round(width * k)); c.height = Math.round(height * k);
    const g = c.getContext('2d');
    g.scale(k, k);
    if (film && (strip || still)) {
      const img = strip?.img ?? still;
      const w = strip ? img.naturalWidth / strip.count : img.naturalWidth, h = img.naturalHeight;
      const tile = Math.max(12, (w / h) * height);
      for (let i = Math.floor(left / tile); i * tile < left + width; i++) {
        const t = trimStart + ((i + 0.5) * tile / pps) * speed;
        const n = strip ? Math.min(strip.count - 1, Math.max(0, Math.floor((t / strip.duration) * strip.count))) : 0;
        g.drawImage(img, n * w, 0, w, h, i * tile - left, 0, tile + 0.5, height);
      }
    }
    if (peaks?.length) {
      const band = film ? Math.min(18, height * 0.36) : height - 6;
      const mid = film ? height : height / 2;
      if (film) { g.fillStyle = 'rgba(0,0,0,.42)'; g.fillRect(0, height - band, width, band); }
      g.fillStyle = film ? 'rgba(255,255,255,.78)' : getComputedStyle(c).color;
      for (let x = 0; x < width; x += 2) {
        const a = Math.floor((trimStart + ((left + x) / pps) * speed) * 50), b = Math.max(a + 1, Math.ceil((trimStart + ((left + x + 2) / pps) * speed) * 50));
        let v = 0;
        for (let i = a; i < b; i++) v = Math.max(v, peaks[i] ?? 0);
        const y = Math.max(0.8, Math.min(1, Math.sqrt(v) * volume) * (film ? band - 2 : band / 2));
        film ? g.fillRect(x, mid - y, 1.4, y) : g.fillRect(x, mid - y, 1.4, y * 2);
      }
    }
  }, [peaks, strip, still, theme, trimStart, speed, duration, pps, height, left, width, volume, film]);
  return <canvas ref={ref} className="clip-canvas" style={{ left, width, height }} />;
});
