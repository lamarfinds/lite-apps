// Übergänge zwischen zwei Clips der Hauptspur. Gespeichert am zweiten Clip: trans = { type, d }.
// Sie beginnen am Schnitt; der erste Clip läuft so lange darunter weiter. Die Länge des Videos ändert sich dadurch nicht.
export const TRANSITIONS = {
  fade: 'Überblenden', black: 'Über Schwarz', white: 'Weißblitz', blur: 'Unschärfe', slide: 'Schieben', up: 'Hochschieben',
  whip: 'Reißschwenk', zoom: 'Reinzoomen', out: 'Rauszoomen', wipe: 'Wischen', circle: 'Kreis', spin: 'Drehen',
};
export const TRANS_DEFAULT = 0.5;

const smooth = (p) => p * p * (3 - 2 * p);
const strong = (p) => (p < 0.5 ? 8 * p ** 4 : 1 - (-2 * p + 2) ** 4 / 2);

// Aussehen einer Seite bei Fortschritt p (0–1). side 'in' = neuer Clip (liegt oben), 'out' = alter Clip.
export function transitionStyle(type, raw, side) {
  const p = Math.min(1, Math.max(0, raw));
  const e = smooth(p), s = strong(p), isIn = side === 'in';
  const hump = Math.sin(Math.PI * p); // 0 → 1 → 0
  const half = isIn ? Math.max(0, p * 2 - 1) : Math.max(0, 1 - p * 2);
  switch (type) {
    case 'black': return { opacity: isIn ? (p < 0.5 ? 0 : 1) : 1, filter: `brightness(${smooth(half).toFixed(3)})` };
    case 'white': return { opacity: isIn ? (p < 0.25 ? 0 : 1) : 1, flash: p < 0.25 ? p * 4 : 1 - (p - 0.25) / 0.75 };
    case 'blur': return { opacity: isIn ? e : 1, blur: hump * 0.03, transform: `scale(${1 + hump * 0.06})` };
    case 'slide': return { transform: `translateX(${((isIn ? 1 - s : -s) * 100).toFixed(3)}%)` };
    case 'up': return { transform: `translateY(${((isIn ? 1 - s : -s) * 100).toFixed(3)}%)` };
    case 'whip': return { transform: `translateX(${((isIn ? 1 - s : -s) * 100).toFixed(3)}%) scaleX(${1 + hump * 0.12})`, blur: hump * 0.022 };
    case 'zoom': return isIn ? { opacity: smooth(Math.max(0, p * 2 - 0.6) / 1.4), transform: `scale(${1.35 - 0.35 * e})`, blur: (1 - p) * 0.012 } : { transform: `scale(${1 + 0.8 * e})`, blur: p * 0.015 };
    case 'out': return isIn ? { opacity: e, transform: `scale(${1.35 - 0.35 * e})` } : { blur: p * 0.015 }; // der alte Clip schrumpft nicht, sonst wird sein Rand sichtbar
    case 'wipe': return isIn ? { clipPath: `inset(0 0 0 ${((1 - s) * 100).toFixed(3)}%)` } : {};
    case 'circle': return isIn ? { clipPath: `circle(${(s * 75).toFixed(3)}% at 50% 50%)` } : { transform: `scale(${1 + 0.08 * e})` };
    case 'spin': return { opacity: isIn ? (p < 0.5 ? 0 : 1) : 1, blur: hump * 0.012,
      transform: `rotate(${(isIn ? (1 - s) * -60 : s * 60).toFixed(3)}deg) scale(${1 + hump * 0.7})` }; // größer, damit keine Ecken frei werden
    default: return { opacity: isIn ? e : 1 };
  }
}

// Paare direkt aneinanderliegender Clips mit Übergang: Map Clip-id → { in, out } (jeweils { type, d })
export function transitionPairs(videos, fps) {
  const map = new Map();
  const at = (id) => map.get(id) ?? map.set(id, {}).get(id);
  videos.forEach((c, i) => {
    const prev = videos[i - 1];
    if (!c.trans?.type || !prev || Math.abs(prev.start + prev.duration - c.start) > 1.5 / fps) return;
    const t = { type: c.trans.type, d: Math.min(c.trans.d ?? TRANS_DEFAULT, c.duration) };
    at(c.id).in = t;
    at(prev.id).out = t;
  });
  return map;
}
