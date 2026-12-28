// Aussehen eines Bildes: Farbfilter, Vignette, Maske, Mischmodus, Übergang. Für Vorschau und Export gleich.
import { AbsoluteFill, Freeze, useCurrentFrame, useVideoConfig } from 'remotion';
import { colorMatrix, gradeOf, toneCurve } from './grade.js';
import { transitionStyle } from './transitions.js';

export const BLENDS = [['normal', 'Normal'], ['screen', 'Aufhellen'], ['multiply', 'Abdunkeln'], ['overlay', 'Kontrast'], ['soft-light', 'Weiches Licht'], ['plus-lighter', 'Leuchten'], ['difference', 'Differenz']];
export const MASKS = [['none', 'Keine'], ['circle', 'Kreis'], ['soft', 'Weicher Rand'], ['heart', 'Herz'], ['star', 'Stern'], ['split', 'Schräg']];

const HEART = 'M50 91 C18 66 4 48 4 30 C4 15 15 6 27 6 C37 6 46 12 50 21 C54 12 63 6 73 6 C85 6 96 15 96 30 C96 48 82 66 50 91 Z';
const svgMask = (d) => `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 100 100'><path d='${d}'/></svg>`)}") center / contain no-repeat`;
export function maskStyle(mask) {
  switch (mask) {
    case 'circle': return { clipPath: 'circle(closest-side at 50% 50%)' };
    case 'star': return { clipPath: 'polygon(50% 0%, 61% 35%, 98% 35%, 68% 57%, 79% 91%, 50% 70%, 21% 91%, 32% 57%, 2% 35%, 39% 35%)' };
    case 'split': return { clipPath: 'polygon(18% 0%, 100% 0%, 82% 100%, 0% 100%)' };
    case 'soft': { const m = 'radial-gradient(closest-side, #000 62%, transparent 100%)'; return { maskImage: m, WebkitMaskImage: m }; }
    case 'heart': return { mask: svgMask(HEART), WebkitMask: svgMask(HEART) };
    default: return {};
  }
}

export function GradeFilter({ id, grade }) {
  const curve = toneCurve(grade);
  return (
    <svg width="0" height="0" style={{ position: 'absolute' }} aria-hidden="true">
      <filter id={id} x="0" y="0" width="100%" height="100%" colorInterpolationFilters="sRGB">
        <feColorMatrix type="matrix" values={colorMatrix(grade).join(' ')} />
        {curve && <feComponentTransfer>{['feFuncR', 'feFuncG', 'feFuncB'].map((F) => <F key={F} type="table" tableValues={curve.join(' ')} />)}</feComponentTransfer>}
      </filter>
    </svg>
  );
}

// Farbe auf ein Bild oder Video legen. Ohne Einstellung bleibt der Aufbau gleich, nur ohne Filter (kein Neuladen beim Umschalten).
export function Graded({ clip, suffix = '', vignette = true, children }) {
  const grade = gradeOf(clip);
  const id = `cf-g-${clip.id}${suffix}`;
  return (
    <>
      {grade ? <GradeFilter id={id} grade={grade} /> : null}
      <AbsoluteFill style={grade ? { filter: `url(#${id})` } : undefined}>{children}</AbsoluteFill>
      {vignette && grade?.vignette > 0 ? <AbsoluteFill style={{ pointerEvents: 'none', background: `radial-gradient(ellipse 75% 75% at 50% 50%, rgba(0,0,0,0) 45%, rgba(0,0,0,${Math.min(0.95, grade.vignette).toFixed(3)}) 130%)` }} /> : null}
    </>
  );
}

// Hülle um jeden Hauptclip: zeichnet Übergänge am Anfang (inn) und am Ende (out). Läuft die Quelle vor Ende
// des Übergangs aus, bleibt ihr letztes Bild stehen.
export function Transitioned({ clip, inn, out, person, children }) {
  const frame = useCurrentFrame();
  const { fps, width } = useVideoConfig();
  const len = Math.max(1, Math.round((clip.start + clip.duration) * fps) - Math.round(clip.start * fps));
  let s = {};
  if (inn && frame < inn.d * fps) s = transitionStyle(inn.type, (frame + 1) / (inn.d * fps), 'in');
  else if (out && frame >= len) s = transitionStyle(out.type, (frame - len + 1) / (out.d * fps), 'out');
  const { blur, flash, ...style } = s;
  const filter = [style.filter, blur > 0.0005 && `blur(${(blur * width).toFixed(1)}px)`].filter(Boolean).join(' ');
  const left = clip.mediaDuration ? (clip.mediaDuration - (clip.trimStart ?? 0)) / (clip.speed ?? 1) : Infinity;
  const last = out && clip.kind === 'video' ? Math.max(0, Math.min(1e6, Math.floor(left * fps) - 2)) : null;
  return (
    <AbsoluteFill style={{ ...style, filter: filter || undefined, overflow: 'hidden' }}>
      {last === null ? children : <Freeze frame={last} active={(f) => f > last}>{children}</Freeze>}
      {flash > 0 && !person ? <AbsoluteFill style={{ background: '#fff', opacity: flash }} /> : null}
    </AbsoluteFill>
  );
}
