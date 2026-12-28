// Untertitel: eine Einblendung (2–4 Wörter) pro Clip auf der Untertitel-Spur, mit Wortzeiten aus der
// Spracherkennung. Das gerade gesprochene Wort wird je nach Stil hervorgehoben (Farbe, Box, Glow, Marker).
// Alles aus der Frame-Nummer berechnet, damit Vorschau und Export Bild für Bild gleich sind.
import { spring, useCurrentFrame, useVideoConfig } from 'remotion';
import { applyKeyframes } from './animations.js';
import { fontStack } from './text.js';
import { PUNCT, captionLook, evenWords, wordColorOf } from './captionStyles.js';

export { CAPTION_STYLES, CAPTION_KEYS, evenWords } from './captionStyles.js';

// Kontur über Textschatten in 16 Richtungen: sauberer als -webkit-text-stroke bei dicken Schriften.
function outline(px, color) {
  if (px <= 0) return [];
  return Array.from({ length: 16 }, (_, i) => {
    const a = (i / 16) * Math.PI * 2;
    return `${(Math.cos(a) * px).toFixed(1)}px ${(Math.sin(a) * px).toFixed(1)}px 0 ${color}`;
  });
}

export function Caption({ clip: raw }) {
  const frame = useCurrentFrame();
  const { fps, width } = useVideoConfig();
  const clip = applyKeyframes(raw, frame / fps);
  const st = captionLook(clip); // Vorlage + eigene Einstellungen
  const t = frame / fps;
  const words = (clip.words?.length ? clip.words : evenWords(clip.text, clip.duration))
    .map((w) => ({ ...w, w: st.strip ? w.w.replace(PUNCT, '') : w.w }))
    .filter((w) => w.w);
  if (!words.length) return null;
  let ai = 0;
  words.forEach((w, i) => { if (t >= w.s - 0.03) ai = i; });

  const { color, accent } = st;
  const accent2 = st.accent2 ?? accent;
  const fs = st.size * width * (clip.scale ?? 1);
  const anim = st.anim ?? 'pop'; // pop, fade, slide, none
  const still = anim === 'none';
  const appear = still ? 1 : spring({ frame, fps, config: { damping: 14, stiffness: 220, mass: 0.6 } });
  const wordPop = (i) => (still ? 1 : spring({ frame: frame - Math.round(words[i].s * fps), fps, config: { damping: 12, stiffness: 260, mass: 0.5 } }));
  const hasShadow = st.shadow ?? (st.stroke > 0);
  const shadow = [...outline((st.stroke ?? 0) * fs * 0.5, st.strokeColor ?? '#000'), hasShadow ? `0 ${fs * 0.06}px ${fs * 0.16}px rgba(0,0,0,0.45)` : null].filter(Boolean).join(', ');

  const shown = st.single ? [ai] : words.map((_, i) => i);
  const spans = shown.map((i) => {
    const w = words[i];
    const text = st.upper ? w.w.toUpperCase() : w.w;
    const active = i === ai;
    const upcoming = i > ai;
    const p = active ? wordPop(i) : 1;
    const wordColor = wordColorOf(w.w, st); // Zahlen grün, Warnwörter rot (wenn eingestellt)
    const glow = st.glow ? (wordColor === color ? st.glow : wordColor) : null;
    const glowShadow = glow ? `0 0 ${fs * 0.06}px ${wordColor}, 0 0 ${fs * 0.22}px ${glow}, 0 0 ${fs * 0.5}px ${glow}99` : '';
    const style = { display: 'inline-block', position: 'relative', margin: `0 ${fs * (st.look === 'box' || st.look === 'marker' ? 0.2 : 0.12)}px` /* Box ragt 0,14 fs über: Abstand muss größer sein */,
      color: wordColor, textShadow: [shadow, glowShadow].filter(Boolean).join(', ') || undefined };
    if (st.reveal && upcoming) style.opacity = 0;
    if (st.single) style.transform = `scale(${0.7 + 0.3 * p})`;
    let behind = null;
    if (active) {
      if (st.look === 'color') { style.color = accent; style.transform = `scale(${1 + 0.08 * p})`; }
      if (st.look === 'gradient') {
        Object.assign(style, { background: `linear-gradient(135deg, ${accent}, ${accent2})`, WebkitBackgroundClip: 'text', backgroundClip: 'text', color: 'transparent', textShadow: 'none', transform: `scale(${1 + 0.06 * p})` });
      }
      if (st.look === 'glow') style.textShadow = `0 0 ${fs * 0.05}px #fff, 0 0 ${fs * 0.2}px ${accent}, 0 0 ${fs * 0.45}px ${accent}`;
      if (st.look === 'box' || st.look === 'marker') {
        const marker = st.look === 'marker';
        behind = (
          <span style={{
            position: 'absolute', zIndex: -1, left: -fs * 0.14, right: -fs * 0.14, top: marker ? '18%' : '-4%', bottom: marker ? '2%' : '-2%',
            borderRadius: marker ? fs * 0.08 : fs * 0.16, background: `linear-gradient(135deg, ${accent}, ${accent2})`,
            transform: `scale(${0.7 + 0.3 * p}) ${marker ? 'skewX(-6deg)' : ''}`, opacity: marker ? 0.95 : 1,
            boxShadow: marker ? undefined : `0 ${fs * 0.06}px ${fs * 0.2}px rgba(0,0,0,0.35)`,
          }} />
        );
        if (marker) { style.color = '#15151c'; style.textShadow = 'none'; }
        style.transform = `scale(${1 + 0.05 * p})`;
      }
    } else if (st.look === 'glow') {
      style.opacity = (style.opacity ?? 1) * 0.55;
      style.textShadow = `0 0 ${fs * 0.15}px ${accent}88`;
    } else if (st.look === 'dim' && !upcoming) {
      style.opacity = 0.75;
    }
    return <span key={i} style={style}>{behind}{text}</span>;
  });

  const pill = st.pill === 'glass'
    ? { background: 'linear-gradient(160deg, rgba(30,30,40,0.62), rgba(12,12,18,0.5))', backdropFilter: `blur(${fs * 0.3}px)`, WebkitBackdropFilter: `blur(${fs * 0.3}px)`, border: '1px solid rgba(255,255,255,0.14)', borderRadius: fs * 0.5, padding: `${fs * 0.25}px ${fs * 0.45}px`, boxShadow: `0 ${fs * 0.15}px ${fs * 0.5}px rgba(0,0,0,0.3)` }
    : st.pill === 'white' || st.pill === 'box'
      ? { background: st.pillColor ?? 'rgba(255,255,255,0.94)', borderRadius: fs * 0.55, padding: `${fs * 0.22}px ${fs * 0.45}px`, boxShadow: `0 ${fs * 0.15}px ${fs * 0.5}px rgba(0,0,0,0.3)` }
      : st.pill === 'pixel'
        ? { background: st.pillColor ?? accent, padding: `${fs * 0.12}px ${fs * 0.3}px`, boxShadow: `${fs * 0.08}px ${fs * 0.08}px 0 rgba(0,0,0,0.5)` }
        : {};
  const enter = anim === 'pop' ? ` scale(${0.88 + 0.12 * appear})` : anim === 'slide' ? ` translateY(${((1 - appear) * fs * 0.6).toFixed(2)}px)` : '';
  return (
    <div data-clip-id={clip.id} style={{
      position: 'absolute', left: `${clip.x ?? 50}%`, top: `${clip.y ?? 70}%`, width: 'max-content', maxWidth: '88%',
      transform: `translate(-50%, -50%)${enter}`, opacity: Math.min(1, appear * (anim === 'fade' ? 1 : 2)) * (clip.opacity ?? 1),
      textAlign: 'center', fontFamily: fontStack(st.font), fontWeight: st.weight ?? 700, fontStyle: st.italic ? 'italic' : undefined, fontSize: fs, lineHeight: 1.15,
      letterSpacing: st.spacing ? `${st.spacing}em` : undefined,
      isolation: 'isolate', ...pill,
    }}>
      {spans}
    </div>
  );
}
