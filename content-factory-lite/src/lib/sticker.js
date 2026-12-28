// Sticker zusammensetzen: Bild zuschneiden, Rand, Schatten, Text. Rechnet nur im Browser auf einer Zeichenfläche.
const sheet = (w, h) => Object.assign(document.createElement('canvas'), { width: Math.max(1, Math.round(w)), height: Math.max(1, Math.round(h)) });
export const loadImage = (src) => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => no(new Error('Das Bild lässt sich hier nicht öffnen.')); i.src = src; });

// Leeren Rand abschneiden: [links, oben, Breite, Höhe] des sichtbaren Teils
export function visibleBox(data, w, h, min = 12) {
  let l = w, t = h, r = -1, b = -1;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (data[(y * w + x) * 4 + 3] > min) { if (x < l) l = x; if (x > r) r = x; if (y < t) t = y; if (y > b) b = y; }
  return r < 0 ? [0, 0, w, h] : [l, t, r - l + 1, b - t + 1];
}

// Bild verkleinert und ohne leeren Rand, damit jede weitere Änderung schnell ist
export function prepare(img, max = 1000) {
  const k = Math.min(1, max / Math.max(img.naturalWidth || img.width, img.naturalHeight || img.height)), w = Math.round((img.naturalWidth || img.width) * k), h = Math.round((img.naturalHeight || img.height) * k);
  const c = sheet(w, h), x = c.getContext('2d', { willReadFrequently: true });
  x.drawImage(img, 0, 0, w, h);
  const [l, t, bw, bh] = visibleBox(x.getImageData(0, 0, w, h).data, w, h);
  if (bw === w && bh === h) return c;
  const o = sheet(bw, bh);
  o.getContext('2d').drawImage(c, l, t, bw, bh, 0, 0, bw, bh);
  return o;
}

const filled = (src, color) => { const c = sheet(src.width, src.height), x = c.getContext('2d'); x.drawImage(src, 0, 0); x.globalCompositeOperation = 'source-in'; x.fillStyle = color; x.fillRect(0, 0, c.width, c.height); return c; };

export const STICKER = { rand: 14, randFarbe: '#ffffff', schatten: true, text: '', ort: 'unten', textFarbe: '#0a0a0a', schrift: 'LF Grotesk', gross: 1, dreh: 0 };
export const FONTS = [['LF Grotesk', 'Grotesk'], ['LF Inter', 'Inter'], ['LF Mono', 'Mono'], ['CF Anton-Regular', 'Anton'], ['CF Montserrat-Black', 'Montserrat'], ['CF PermanentMarker-Regular', 'Marker']];

export function compose(base, o) {
  const s = Math.max(base.width, base.height), edge = (o.rand / 1000) * s, lines = o.text.trim() ? o.text.trim().split('\n') : [];
  // 1. Motiv und Text auf eine Fläche
  const size = (s * 0.17 * o.gross) / Math.max(1, Math.max(0, ...lines.map((l) => l.length)) / 11), probe = sheet(1, 1).getContext('2d'), font = `800 ${size}px "${o.schrift}", "LF Grotesk", sans-serif`;
  probe.font = font;
  const tw = Math.max(0, ...lines.map((l) => probe.measureText(l).width)) + size * 0.7, th = lines.length ? lines.length * size * 1.02 + size * 0.42 : 0;
  const lap = o.ort === 'mitte' ? 0 : Math.min(th * 0.45, base.height * 0.2), w = Math.max(base.width, lines.length ? tw : 0), h = base.height + (lines.length && o.ort !== 'mitte' ? th - lap : 0);
  const art = sheet(w, h), x = art.getContext('2d'), top = lines.length && o.ort === 'oben' ? th - lap : 0;
  x.drawImage(base, (w - base.width) / 2, top);
  if (lines.length) {
    const y = o.ort === 'oben' ? 0 : o.ort === 'mitte' ? (h - th) / 2 : h - th;
    x.fillStyle = o.randFarbe; x.beginPath(); x.roundRect((w - tw) / 2, y, tw, th, size * 0.32); x.fill();
    x.font = font; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = o.textFarbe;
    lines.forEach((l, i) => x.fillText(l, w / 2, y + size * 0.24 + size * 1.02 * (i + 0.5)));
  }
  // 2. Rand drumherum, dann drehen, Schatten zuletzt (fällt immer nach unten)
  const a = (o.dreh * Math.PI) / 180, W = w + edge * 2, H = h + edge * 2, rw = Math.abs(W * Math.cos(a)) + Math.abs(H * Math.sin(a)), rh = Math.abs(W * Math.sin(a)) + Math.abs(H * Math.cos(a));
  const cut = sheet(W, H), c = cut.getContext('2d');
  if (edge > 0.5) { const shape = filled(art, o.randFarbe), n = Math.max(24, Math.min(72, Math.round(edge * 2.5))); for (let i = 0; i < n; i++) { const t = (i / n) * Math.PI * 2; c.drawImage(shape, edge + Math.cos(t) * edge, edge + Math.sin(t) * edge); } }
  c.drawImage(art, edge, edge);
  const pad = o.schatten ? s * 0.05 : 2, out = sheet(rw + pad * 2, rh + pad * 2), z = out.getContext('2d');
  if (o.schatten) { z.shadowColor = 'rgba(0,0,0,.34)'; z.shadowBlur = s * 0.03; z.shadowOffsetY = s * 0.014; }
  z.translate(out.width / 2, out.height / 2); z.rotate(a); z.drawImage(cut, -W / 2, -H / 2);
  return out;
}

// Freigestelltes Bild vor eine Farbe oder ein anderes Bild setzen, in der Größe des Originals
export function onBackground(img, back) {
  const c = sheet(img.naturalWidth || img.width, img.naturalHeight || img.height), x = c.getContext('2d');
  if (typeof back === 'string') { x.fillStyle = back; x.fillRect(0, 0, c.width, c.height); }
  else if (back) { const k = Math.max(c.width / back.width, c.height / back.height); x.drawImage(back, (c.width - back.width * k) / 2, (c.height - back.height * k) / 2, back.width * k, back.height * k); }
  x.drawImage(img, 0, 0);
  return c;
}
export const toBlob = (canvas, type = 'image/png') => new Promise((ok, no) => canvas.toBlob((b) => (b ? ok(b) : no(new Error('Das Bild konnte nicht gespeichert werden.'))), type, 0.93));
