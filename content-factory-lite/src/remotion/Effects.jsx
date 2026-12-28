// Vollbild-Effekte: Farbfläche (Hintergrund ersetzen / Spotlight) und Konfetti.
// Alles aus der Frame-Nummer berechnet, damit Vorschau und Export gleich sind.
import { AbsoluteFill, Img, interpolate, useCurrentFrame, useVideoConfig } from 'remotion';
import { applyKeyframes, fade } from './animations.js';

export const BLUR_MODES = ['blur', 'focus'];
// Unschärfe/Fokus als CSS-Filter fürs Video. Nicht als backdrop-filter: der spiegelt in der skalierten Vorschau
// das Bild und macht den Export um ein Vielfaches langsamer.
export function blurFilter(layers, t, fps, width) {
  const l = layers.find((c) => t >= c.start && t < c.start + c.duration);
  if (!l) return undefined;
  const c = applyKeyframes(l, t - l.start);
  const o = fade(Math.round((t - c.start) * fps), Math.max(1, Math.round(c.duration * fps)), fps) * (c.opacity ?? 1);
  const focus = c.mode === 'focus';
  const px = (c.amount ?? 1) * width * (focus ? 0.012 : 0.022) * o;
  const dim = 1 - (1 - (focus ? c.dim ?? 0.55 : 1)) * o;
  // leicht vergrößert, damit am Rand kein dunkler Saum entsteht
  return { filter: `blur(${px.toFixed(1)}px) brightness(${dim.toFixed(3)})${focus ? '' : ' saturate(115%)'}`, transform: `scale(${1 + 0.04 * o})` };
}

const clamp = { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' };


// Modi: fill (Farbe oder Verlauf), spotlight (runder Lichtkegel), blur (Hintergrund unscharf),
// mono (Hintergrund schwarz-weiß), flash (kurzer heller Blitz). Liegt meist hinter der Person.
export function ColorLayer({ clip: raw, mediaBase = '' }) {
  const frame = useCurrentFrame();
  const { fps, width } = useVideoConfig();
  const clip = applyKeyframes(raw, frame / fps);
  const total = Math.max(1, Math.round(clip.duration * fps));
  const mode = clip.mode ?? 'fill';
  const c1 = clip.color ?? '#000000';
  let style;
  let o = fade(frame, total, fps);
  if (mode === 'spotlight') {
    style = { background: `radial-gradient(ellipse 46% 34% at ${clip.x ?? 50}% ${clip.y ?? 38}%, ${c1}00 0%, ${c1}99 55%, ${c1} 100%)` };
  } else if (BLUR_MODES.includes(mode)) {
    return null; // wirkt direkt aufs Video (blurFilter in Main)
  } else if (mode === 'mono') {
    const m = 'grayscale(1) contrast(1.12) brightness(0.92)';
    style = { backdropFilter: m, WebkitBackdropFilter: m };
  } else if (mode === 'flash') {
    style = { background: c1 };
    o = interpolate(frame, [0, 2, Math.max(3, Math.round(0.35 * fps))], [0, 1, 0], clamp);
  } else if (clip.bgImage) {
    // Bild statt Farbe (z. B. als Raum hinter dir)
    return <Img src={mediaBase + clip.bgImage} style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover', opacity: (clip.opacity ?? 1) * o }} />;
  } else if (clip.color2) {
    // Verlauf plus weiches Licht von oben: wirkt wie ein ausgeleuchteter Studio-Hintergrund
    style = { background: `radial-gradient(ellipse 80% 55% at 50% 28%, rgba(255,255,255,0.28), rgba(255,255,255,0) 70%), linear-gradient(170deg, ${c1}, ${clip.color2})` };
  } else {
    style = { background: c1 };
  }
  return <AbsoluteFill style={{ ...style, opacity: (clip.opacity ?? 1) * o }} />;
}

// Kleiner fester Zufallsgenerator: gleiche Teilchen bei jedem Render.
const rand = (i, k) => {
  const x = Math.sin(i * 127.1 + k * 311.7) * 43758.5453;
  return x - Math.floor(x);
};
const CONFETTI_COLORS = ['#ff5d8f', '#ffd23f', '#3dd6b5', '#4cc9f0', '#a78bfa', '#ff9a62', '#ffffff'];

export function Confetti({ clip }) {
  const frame = useCurrentFrame();
  const { fps, width, height } = useVideoConfig();
  const t = frame / fps;
  if (clip.variant === 'money') return <MoneyRain clip={clip} frame={frame} fps={fps} width={width} height={height} />;
  if (clip.variant === 'emoji') return <EmojiRain clip={clip} frame={frame} fps={fps} width={width} height={height} />;
  const n = clip.count ?? 90;
  const ox = ((clip.x ?? 50) / 100) * width;
  const oy = ((clip.y ?? 30) / 100) * height;
  const g = height * 1.4; // Schwerkraft in px/s²
  const total = Math.max(1, Math.round(clip.duration * fps));
  const out = interpolate(frame, [total - 0.4 * fps, total], [1, 0], clamp);
  return (
    <AbsoluteFill style={{ overflow: 'hidden', pointerEvents: 'none' }}>
      {Array.from({ length: n }, (_, i) => {
        const angle = -Math.PI / 2 + (rand(i, 1) - 0.5) * Math.PI * 1.4;
        const speed = height * (0.6 + rand(i, 2) * 0.9);
        const drag = Math.exp(-t * 1.2);
        const x = ox + Math.cos(angle) * speed * (1 - drag) / 1.2;
        const y = oy + Math.sin(angle) * speed * (1 - drag) / 1.2 + 0.5 * g * t * t * 0.35;
        const size = width * (0.011 + rand(i, 3) * 0.012) * (i % 3 === 0 ? 0.8 : 1);
        const spin = (rand(i, 4) - 0.5) * 1440 * t;
        const flip = Math.abs(Math.cos(t * (4 + rand(i, 5) * 8)));
        return (
          <div key={i} style={{
            position: 'absolute', left: x, top: y, width: size, height: i % 3 === 0 ? size : size * 0.5,
            background: `linear-gradient(135deg, ${CONFETTI_COLORS[i % CONFETTI_COLORS.length]}, ${CONFETTI_COLORS[(i + 3) % CONFETTI_COLORS.length]})`,
            borderRadius: i % 3 === 0 ? '50%' : size * 0.15, boxShadow: '0 1px 2px rgba(0,0,0,0.15)',
            transform: `translate(-50%, -50%) rotate(${spin}deg) scaleY(${0.3 + flip * 0.7})`, opacity: out,
          }} />
        );
      })}
    </AbsoluteFill>
  );
}

// Geldregen: Scheine fallen von oben, flattern (3D-Drehung) und pendeln. Nahe Scheine groß, ferne klein und blasser.
function MoneyRain({ clip, frame, fps, width, height }) {
  const t = frame / fps;
  const n = clip.count ?? 26;
  const total = Math.max(1, Math.round(clip.duration * fps));
  const o = interpolate(frame, [0, 0.25 * fps, total - 0.5 * fps, total], [0, 1, 1, 0], clamp);
  return (
    <AbsoluteFill style={{ overflow: 'hidden', pointerEvents: 'none', opacity: o * (clip.opacity ?? 1), perspective: width * 1.2 }}>
      {Array.from({ length: n }, (_, i) => {
        const depth = 0.45 + rand(i, 1) * 0.75;
        const w = width * 0.2 * depth;
        const speed = height * (0.32 + 0.3 * depth);
        const delay = rand(i, 2) * 1.4;
        const y = -w + (t + delay) * speed - delay * speed * 0.15;
        const x = width * rand(i, 3) + Math.sin((t + i) * (1.3 + rand(i, 4))) * width * 0.05;
        return (
          <div key={i} style={{
            position: 'absolute', left: x, top: y, width: w, height: w * 0.48, borderRadius: w * 0.05,
            background: 'linear-gradient(160deg, #d9f2d0, #8fc98a 45%, #5e9e5c)', border: `${Math.max(1, w * 0.025)}px solid #eaf7e4`,
            boxShadow: `inset 0 0 0 ${w * 0.06}px rgba(46,110,52,0.35), 0 ${w * 0.04}px ${w * 0.1}px rgba(0,0,0,0.25)`,
            transform: `translate(-50%, -50%) rotateZ(${(rand(i, 5) - 0.5) * 70 + Math.sin(t * 2 + i) * 25}deg) rotateX(${Math.sin(t * (2 + rand(i, 6) * 3) + i) * 65}deg) rotateY(${Math.cos(t * 1.7 + i) * 35}deg)`,
            opacity: 0.7 + 0.3 * depth, display: 'grid', placeItems: 'center', // Tiefe über Größe und Deckkraft, kein Blur-Filter (teuer)
          }}>
            <div style={{ width: w * 0.2, height: w * 0.2, borderRadius: '50%', border: `${w * 0.018}px solid #3f7d43`, color: '#3f7d43', font: `900 ${w * 0.15}px "Helvetica Neue", sans-serif`, display: 'grid', placeItems: 'center' }}>$</div>
          </div>
        );
      })}
    </AbsoluteFill>
  );
}

// Emoji-Regen: die Zeichen aus clip.emoji fallen abwechselnd, drehen und pendeln
function EmojiRain({ clip, frame, fps, width, height }) {
  const t = frame / fps;
  const total = Math.max(1, Math.round(clip.duration * fps));
  const o = interpolate(frame, [0, 0.15 * fps, total - 0.4 * fps, total], [0, 1, 1, 0], clamp);
  const list = [...new Intl.Segmenter('de', { granularity: 'grapheme' }).segment(clip.emoji || '😂')].map((x) => x.segment).filter((x) => x.trim());
  return (
    <AbsoluteFill style={{ overflow: 'hidden', pointerEvents: 'none', opacity: o * (clip.opacity ?? 1) }}>
      {Array.from({ length: clip.count ?? 26 }, (_, i) => {
        const depth = 0.5 + rand(i, 1) * 0.8, size = width * 0.1 * depth;
        const y = -size + (t - rand(i, 2) * clip.duration * 0.6) * height * (0.45 + 0.35 * depth);
        const x = width * rand(i, 3) + Math.sin((t + i) * (1.2 + rand(i, 4))) * width * 0.04;
        if (y < -size || y > height + size) return null;
        return <div key={i} style={{ position: 'absolute', left: x, top: y, fontSize: size, lineHeight: 1, fontFamily: '"Apple Color Emoji"', transform: `translate(-50%, -50%) rotate(${(rand(i, 5) - 0.5) * 80 + Math.sin(t * 2 + i) * 20}deg)` }}>{list[i % Math.max(1, list.length)]}</div>;
      })}
    </AbsoluteFill>
  );
}
