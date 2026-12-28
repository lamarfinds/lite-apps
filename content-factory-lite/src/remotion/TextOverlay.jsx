// Text-Element: Kontur, Kasten, 3D-Extrusion, Glow und Text-Animationen (Schreibmaschine, Wort für Wort).
import { continueRender, delayRender, spring, useCurrentFrame, useVideoConfig } from 'remotion';
import { useEffect, useState } from 'react';
import { animFilters, animTransform, applyKeyframes, overlayAnim } from './animations.js';
import { fontStack } from './text.js';
import { RichText } from './Extras.jsx';
import { hasRich } from './extras.js';

const CHARS_PER_SEC = 18;
// Metall-Look: harte Verlaufskanten wie bei Chrom-Schrift.
const CHROME = {
  background: 'linear-gradient(180deg, #ffffff 0%, #d9dde3 30%, #6f7782 48%, #f4f6f8 52%, #9aa3ad 75%, #ffffff 100%)',
  WebkitBackgroundClip: 'text', backgroundClip: 'text', color: 'transparent',
};
const WORD_GAP_SEC = 0.12;
const OWN_IN = new Set(['type', 'words', 'single', 'count', 'letters', 'letters-up', 'letters-flip', 'letters-blur', 'wave', 'dance']);

// Buchstaben einzeln: jede Art bekommt den Fortschritt ihres Buchstabens (0–1) bzw. die Zeit.
const LETTER = {
  letters: (t, fps) => { const s = t < 0 ? 0 : spring({ frame: t, fps, config: { damping: 11, stiffness: 220, mass: 0.5 } }); return { transform: `scale(${s})`, opacity: t < 0 ? 0 : 1 }; },
  'letters-up': (t, fps) => { const s = t < 0 ? 0 : spring({ frame: t, fps, config: { damping: 15, stiffness: 160, mass: 0.6 } }); return { transform: `translateY(${(1 - s) * 0.9}em)`, opacity: Math.min(1, Math.max(0, s * 1.6)) }; },
  'letters-flip': (t, fps) => { const s = t < 0 ? 0 : spring({ frame: t, fps, config: { damping: 13, stiffness: 130, mass: 0.6 } }); return { transform: `perspective(8em) rotateX(${(1 - s) * -95}deg)`, transformOrigin: '50% 100%', opacity: t < 0 ? 0 : 1 }; },
  'letters-blur': (t, fps) => { const p = Math.min(1, Math.max(0, t / (0.35 * fps))); return { filter: p < 1 ? `blur(${((1 - p) * 0.35).toFixed(3)}em)` : undefined, opacity: p }; },
  wave: (t, fps, i, frame) => ({ transform: `translateY(${(Math.sin((frame / fps) * 6 - i * 0.55) * 0.13).toFixed(4)}em)` }),
  dance: (t, fps, i, frame) => ({ transform: `rotate(${(Math.sin((frame / fps) * 8 + i * 1.7) * 8).toFixed(3)}deg) translateY(${(Math.cos((frame / fps) * 8 + i) * 0.05).toFixed(4)}em)` }),
};
const LETTER_GAP_SEC = 0.035;
function Letters({ text, frame, fps, style }) {
  let i = 0;
  // Wörter bleiben zusammen, damit Zeilen nicht mitten im Wort umbrechen; Segmenter hält Emojis und Umlaute ganz
  return text.split(/(\s+)/).map((part, w) => (/^\s*$/.test(part) ? part : (
    <span key={w} style={{ display: 'inline-block', whiteSpace: 'nowrap' }}>
      {[...new Intl.Segmenter('de').segment(part)].map(({ segment }, l) => {
        const n = i++;
        return <span key={l} style={{ display: 'inline-block', ...LETTER[style](frame - n * LETTER_GAP_SEC * fps, fps, n, frame) }}>{segment}</span>;
      })}
    </span>
  )));
}
// Zahl hochzählen: die erste Zahl im Text läuft von 0 auf ihren Wert, Nachkommastellen und Punkte bleiben wie getippt
export function countText(text, p) {
  return text.replace(/\d+(?:[.,]\d+)*/, (m) => {
    const dec = m.match(/[.,](\d{1,2})$/), digits = dec ? dec[1].length : 0;
    const value = Number(m.replace(/[.,]/g, '')) / 10 ** digits;
    const [whole, rest] = (value * p).toFixed(digits).split('.');
    const sep = m.replace(/[.,]\d{1,2}$/, '').match(/[.,]/)?.[0]; // Tausenderpunkt nur, wenn er im Text steht
    return (sep ? whole.replace(/\B(?=(\d{3})+$)/g, sep) : whole) + (rest ? dec[0][0] + rest : '');
  });
}

function Words({ text, frame, fps }) {
  // Jedes Wort poppt einzeln auf, Leerzeichen bleiben erhalten.
  let i = 0;
  return text.split(/(\s+)/).map((part, idx) => {
    if (/^\s+$/.test(part)) return part;
    const local = frame - Math.round(i++ * WORD_GAP_SEC * fps);
    const s = local < 0 ? 0 : spring({ frame: local, fps, config: { damping: 10, stiffness: 210, mass: 0.6 } });
    return <span key={idx} style={{ display: 'inline-block', transform: `scale(${s})`, opacity: local < 0 ? 0 : 1 }}>{part}</span>;
  });
}

export function TextOverlay({ clip: rawClip }) {
  const frame = useCurrentFrame();
  const { fps, width, height } = useVideoConfig();
  const clip = applyKeyframes(rawClip, frame / fps);
  const animIn = clip.animIn ?? 'pop';
  // Text-eigene Animationen übernehmen das Einblenden selbst; overlayAnim macht dann nur Bewegung und Ausblenden.
  const a = overlayAnim({ ...clip, animIn: OWN_IN.has(animIn) ? 'none' : animIn }, frame, fps, width, height);
  const fs = clip.scale * width * 0.25;
  const raw = clip.upper ? (clip.text ?? '').toUpperCase() : (clip.text ?? '');

  let content = raw;
  const inFrame = frame * (clip.speedIn ?? 1);
  const plain = raw.replace(/\*([^*\n]+)\*/g, '$1'); // zerlegter Text kennt keine *Markierung*: Sternchen nicht mitzeigen
  if (animIn === 'type') content = raw.slice(0, Math.floor((inFrame / fps) * CHARS_PER_SEC));
  else if (animIn === 'words') content = <Words text={plain} frame={inFrame} fps={fps} />;
  else if (LETTER[animIn]) content = <Letters text={plain} frame={inFrame} fps={fps} style={animIn} />;
  else if (animIn === 'count') content = countText(plain, 1 - (1 - Math.min(1, inFrame / (1.2 * fps))) ** 3);
  else if (animIn === 'single') {
    // Untertitel-Look: immer nur ein Wort, gleichmäßig über die Clip-Dauer verteilt, jedes poppt kurz rein.
    const words = raw.split(/\s+/).filter(Boolean);
    const per = Math.max(1, Math.round(clip.duration * fps) / Math.max(1, words.length));
    const i = Math.min(words.length - 1, Math.floor(frame / per));
    const s = spring({ frame: frame - Math.round(i * per), fps, config: { damping: 12, stiffness: 260, mass: 0.5 } });
    content = <span style={{ display: 'inline-block', transform: `scale(${0.75 + 0.25 * s})` }}>{words[i] ?? ''}</span>;
  }

  // *Wort* = Limette (oder gewählte Stufe), gewöhnlich … legendär leuchten von selbst. Hinten eine unsichtbare Kopie für Kontur und Schatten.
  const rich = typeof content === 'string' && hasRich(content);
  const backContent = rich ? <RichText text={content} hc={clip.hc} back /> : content;
  if (rich) content = <RichText text={content} hc={clip.hc} />;

  const font = {
    fontFamily: fontStack(clip.font), fontWeight: clip.weight ?? 700, fontStyle: clip.italic ? 'italic' : 'normal',
    fontSize: fs, lineHeight: 1.08, letterSpacing: `${clip.letterSpacing ?? 0}em`, textAlign: clip.align ?? 'center',
    whiteSpace: 'pre-wrap', overflowWrap: 'break-word',
  };

  // Hintere Ebene: Kontur, 3D-Extrusion und Schatten. Vordere Ebene: saubere Füllung (+ Glow).
  const back = [];
  if (clip.extrude) for (let i = 1; i <= Math.round(fs * 0.07); i++) back.push(`${i}px ${i}px 0 ${clip.extrudeColor ?? '#111'}`);
  if (clip.shadow) back.push(`0 ${fs * 0.06}px ${fs * 0.14}px rgba(0,0,0,0.5)`);
  const g = clip.glowColor ?? clip.color ?? '#ffffff';
  const front = clip.glow ? `0 0 ${fs * 0.04}px ${g}, 0 0 ${fs * 0.18}px ${g}99, 0 0 ${fs * 0.4}px ${g}55` : undefined;
  const stroke = (clip.stroke ?? 0) * fs;

  return (
    <div data-clip-id={clip.id} style={{
      position: 'absolute', left: `${clip.x}%`, top: `${clip.y}%`, width: 'max-content', maxWidth: `${clip.maxWidth ?? 90}%`,
      transform: animTransform(a, clip.rotation ?? 0), clipPath: a.clip ?? undefined,
      opacity: a.opacity * (clip.opacity ?? 1), filter: animFilters(a).join(' ') || undefined,
      mixBlendMode: clip.blend && clip.blend !== 'normal' ? clip.blend : undefined,
    }}>
      <div style={{
        position: 'relative', ...font,
        ...(clip.bg ? { background: clip.bg, padding: '0.12em 0.35em', borderRadius: fs * (clip.radius ?? 0.12) } : {}),
      }}>
        {(stroke > 0 || back.length > 0) && (
          <div aria-hidden style={{
            position: 'absolute', inset: clip.bg ? '0.12em 0.35em' : 0, color: stroke > 0 ? clip.strokeColor ?? '#000' : 'transparent',
            WebkitTextStroke: stroke > 0 ? `${stroke * 2}px ${clip.strokeColor ?? '#000'}` : undefined,
            textShadow: back.join(', ') || undefined, paintOrder: 'stroke fill',
          }}>{backContent}</div>
        )}
        <div style={{ position: 'relative', color: clip.color ?? '#fff', textShadow: front, ...(clip.chrome ? CHROME : {}) }}>
          {clip.color2 && typeof content === 'string' // zweite Farbe ab der 2. Zeile („SPEICHER“ weiß, „DAS VIDEO“ rot)
            ? content.split('\n').map((l, i, all) => <span key={i} style={i ? { color: clip.color2 } : undefined}>{l}{i < all.length - 1 ? '\n' : ''}</span>)
            : content}
        </div>
      </div>
    </div>
  );
}

// Eigene Schriften aus library/fonts laden. Beim Export wartet Remotion, bis sie da sind.
export function useClipFonts(clips, mediaBase) {
  const fonts = [...new Map(clips.filter((c) => c.fontUrl).map((c) => [c.font, c.fontUrl])).entries()];
  const key = fonts.map((f) => f.join('|')).join(',');
  const [handle] = useState(() => (fonts.length ? delayRender('Schriften laden') : null));
  useEffect(() => {
    Promise.all(fonts.map(([family, url]) => {
      const known = [...document.fonts].find((f) => f.family.replace(/"/g, '') === family);
      if (known) return known.load();
      return new FontFace(family, `url("${mediaBase}${url}")`, { weight: '100 900' }).load().then((f) => document.fonts.add(f));
    })).catch((e) => console.error('Schrift konnte nicht geladen werden', e))
      .finally(() => { if (handle !== null) continueRender(handle); });
  }, [key]);
}
