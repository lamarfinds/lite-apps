// Farbe: Filter und Regler werden zu einer einzigen Farbmatrix (plus Kurve für Tiefen und Lichter) verrechnet.
// Ein SVG-Filter statt vieler CSS-Filter: schnell in der Vorschau und Bild für Bild gleich im Export.

export const ADJUST = [
  ['exposure', 'Helligkeit'], ['contrast', 'Kontrast'], ['saturation', 'Sättigung'], ['temp', 'Wärme'], ['tint', 'Tönung'],
  ['highlights', 'Lichter'], ['shadows', 'Tiefen'], ['fade', 'Verblassen', 0], ['vignette', 'Vignette', 0], ['split', 'Kino-Farben', 0],
]; // [Schlüssel, Name, kleinster Wert (sonst -1)]
const KEYS = ADJUST.map(([k]) => k);

export const FILTERS = {
  clear: { label: 'Klar', exposure: 0.12, contrast: 0.18, saturation: 0.14, shadows: 0.15 },
  vivid: { label: 'Kräftig', contrast: 0.2, saturation: 0.5 },
  warm: { label: 'Warm', temp: 0.45, saturation: 0.1, exposure: 0.05 },
  golden: { label: 'Goldene Stunde', temp: 0.75, tint: 0.12, contrast: 0.1, highlights: 0.2, vignette: 0.25 },
  cool: { label: 'Kühl', temp: -0.45, contrast: 0.08 },
  night: { label: 'Nacht', exposure: -0.3, temp: -0.55, contrast: 0.22, vignette: 0.45 },
  cinema: { label: 'Kino', split: 0.6, contrast: 0.18, saturation: -0.1, vignette: 0.3 },
  film: { label: 'Analog', fade: 0.45, temp: 0.2, saturation: -0.15, contrast: 0.08, shadows: 0.2 },
  matte: { label: 'Matt', fade: 0.7, saturation: -0.3, contrast: -0.08 },
  rose: { label: 'Rosé', tint: 0.4, temp: 0.15, fade: 0.25, exposure: 0.08 },
  retro: { label: 'Retro', temp: 0.55, saturation: -0.3, fade: 0.5, contrast: 0.15, vignette: 0.35 },
  mono: { label: 'Schwarz-Weiß', saturation: -1, contrast: 0.15 },
  noir: { label: 'Noir', saturation: -1, contrast: 0.55, vignette: 0.55, exposure: -0.06 },
};

// Filter (mit Stärke) + eigene Regler; null, wenn nichts verändert wird
export function gradeOf(clip) {
  const f = FILTERS[clip.filter];
  const amount = clip.filterAmount ?? 1;
  const g = {};
  for (const k of KEYS) {
    const val = (f?.[k] ?? 0) * amount + (clip.adjust?.[k] ?? 0);
    if (Math.abs(val) > 0.001) g[k] = val;
  }
  return Object.keys(g).length ? g : null;
}

const mul = (a, b) => { // 3×4-Matrizen (letzte Spalte = Verschiebung): erst b, dann a
  const out = [];
  for (let r = 0; r < 3; r++) for (let c = 0; c < 4; c++)
    out.push(a[r * 4] * b[c] + a[r * 4 + 1] * b[4 + c] + a[r * 4 + 2] * b[8 + c] + (c === 3 ? a[r * 4 + 3] : 0));
  return out;
};
const diag = (r, g, b, o = 0) => [r, 0, 0, o, 0, g, 0, o, 0, 0, b, o];
const around = (k) => [k[0], 0, 0, (1 - k[0]) / 2, 0, k[1], 0, (1 - k[1]) / 2, 0, 0, k[2], (1 - k[2]) / 2]; // um Mittelgrau

// Werte für feColorMatrix (20 Zahlen)
export function colorMatrix(g) {
  let m = diag(1, 1, 1);
  const { exposure = 0, contrast = 0, saturation = 0, temp = 0, tint = 0, fade = 0, split = 0 } = g;
  if (exposure) { const e = 2 ** (exposure * 0.9); m = mul(diag(e, e, e), m); }
  if (temp || tint) m = mul(diag(1 + 0.16 * temp + 0.06 * tint, 1 - 0.1 * tint, 1 - 0.18 * temp + 0.05 * tint), m);
  if (saturation) {
    const s = Math.max(0, 1 + saturation), l = [0.2126, 0.7152, 0.0722].map((x) => x * (1 - s));
    m = mul([l[0] + s, l[1], l[2], 0, l[0], l[1] + s, l[2], 0, l[0], l[1], l[2] + s, 0], m);
  }
  if (contrast) { const k = contrast > 0 ? 1 + contrast : 1 + contrast * 0.7; m = mul(around([k, k, k]), m); }
  if (split) m = mul(around([1 + 0.16 * split, 1, 1 - 0.2 * split]), m); // Lichter warm, Tiefen blaugrün
  if (fade) m = mul(diag(1 - 0.2 * fade, 1 - 0.2 * fade, 1 - 0.2 * fade, 0.12 * fade), m);
  const n = (x) => +x.toFixed(4);
  return [...m.slice(0, 3).map(n), 0, n(m[3]), ...m.slice(4, 7).map(n), 0, n(m[7]), ...m.slice(8, 11).map(n), 0, n(m[11]), 0, 0, 0, 1, 0];
}

// Stützstellen für Tiefen und Lichter (null = gerade Linie)
export function toneCurve({ shadows = 0, highlights = 0 }) {
  if (!shadows && !highlights) return null;
  let last = 0;
  return Array.from({ length: 17 }, (_, i) => {
    const x = i / 16;
    const y = x + shadows * 1.1 * x * (1 - x) ** 3 * 2 + highlights * 1.1 * x ** 3 * (1 - x) * 2;
    last = Math.max(last, Math.min(1, Math.max(0, y))); // nie fallend: keine umgekehrten Töne
    return +last.toFixed(4);
  });
}
