// Zuschnitt als Rahmen in Anteilen des Bildes: { x, y, w, h } von 0 bis 1, dazu a = Seitenverhältnis des ganzen Bildes.
// Die Bilddatei bleibt unverändert, deshalb lässt sich der Rahmen jederzeit ändern.
export const FULL = { x: 0, y: 0, w: 1, h: 1 };
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
export const isWhole = (c) => !c || (c.w > 0.999 && c.h > 0.999);

// k = gewünschtes Verhältnis Breite:Höhe in Anteilen (Pixel-Verhältnis / a). Größter Rahmen um die bisherige Mitte.
export function fitRatio(c, k) {
  const w = Math.min(1, k), h = w / k;
  return { x: clamp(c.x + c.w / 2 - w / 2, 0, 1 - w), y: clamp(c.y + c.h / 2 - h / 2, 0, 1 - h), w, h };
}
export const moveCrop = (c, dx, dy) => ({ ...c, x: clamp(c.x + dx, 0, 1 - c.w), y: clamp(c.y + dy, 0, 1 - c.h) });

// Griff (n, s, e, w oder Ecke wie „nw“) auf die Stelle px/py ziehen; k hält das Verhältnis fest.
export function resizeCrop(c, grip, px, py, k = null, min = 0.05) {
  const has = (s) => grip.includes(s), r = c.x + c.w, b = c.y + c.h;
  const w = has('w') ? r - clamp(px, 0, r - min) : has('e') ? clamp(px, c.x + min, 1) - c.x : c.w;
  const h = has('n') ? b - clamp(py, 0, b - min) : has('s') ? clamp(py, c.y + min, 1) - c.y : c.h;
  const place = (nw, nh) => ({
    x: has('w') ? r - nw : has('e') ? c.x : clamp(c.x + c.w / 2 - nw / 2, 0, 1 - nw),
    y: has('n') ? b - nh : has('s') ? c.y : clamp(c.y + c.h / 2 - nh / 2, 0, 1 - nh), w: nw, h: nh,
  });
  if (!k) return place(w, h);
  const wide = has('e') || has('w'), tall = has('n') || has('s');
  const roomW = has('w') ? r : has('e') ? 1 - c.x : 1, roomH = has('n') ? b : has('s') ? 1 - c.y : 1;
  const nw = Math.min(Math.max(wide && tall ? Math.max(w, h * k) : wide ? w : h * k, min), roomW, roomH * k);
  return place(nw, nw / k);
}

// Schneidet ein Bild beim Anzeigen zu, gleich in Vorschau und Export (beides Chromium)
export const cropStyle = (c) => {
  if (isWhole(c)) return undefined;
  const p = (v) => `${(clamp(v, 0, 1) * 100).toFixed(4)}%`;
  return { objectViewBox: `inset(${p(c.y)} ${p(1 - c.x - c.w)} ${p(1 - c.y - c.h)} ${p(c.x)})` };
};

// Änderung am Clip: Das Motiv behält seine Größe, nur der Rahmen drumherum ändert sich.
export function cropPatch(clip, crop) {
  const f = crop.w / (clip.crop?.w ?? 1);
  return { crop: isWhole(crop) ? undefined : crop, aspect: (crop.a * crop.w) / crop.h, scale: (clip.scale ?? 1) * f,
    ...(clip.keyframes ? { keyframes: clip.keyframes.map((q) => (q.scale == null ? q : { ...q, scale: q.scale * f })) } : {}) };
}
