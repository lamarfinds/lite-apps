// Untertitel-Stile und Hilfen ohne JSX (auch in Node-Tests nutzbar).
const MONTSERRAT = { font: 'CF Montserrat-Black', fontUrl: '/library/fonts/Montserrat-Black.ttf', weight: 400 };
const INTER = { font: 'CF Inter', fontUrl: '/library/fonts/Inter.ttf' };
const ANTON = { font: 'CF Anton-Regular', fontUrl: '/library/fonts/Anton-Regular.ttf', weight: 400 };

// size = Schriftgröße relativ zur Videobreite. single = immer nur ein Wort. reveal = Wörter erscheinen erst, wenn gesprochen.
// strip = Satzzeichen weglassen. look = Art der Hervorhebung.
export const CAPTION_STYLES = {
  karaoke: { label: 'Karaoke', ...MONTSERRAT, size: 0.085, upper: true, strip: true, color: '#ffffff', accent: '#ffd23f', stroke: 0.14, look: 'color', words: 3 },
  box: { label: 'Wort-Box', ...MONTSERRAT, size: 0.08, upper: true, strip: true, color: '#ffffff', accent: '#7c3aed', accent2: '#ec4899', stroke: 0.12, look: 'box', words: 3 },
  single: { label: 'Einzelwort', ...MONTSERRAT, size: 0.12, upper: true, strip: true, color: '#ffffff', accent: '#ffffff', stroke: 0.14, look: 'none', single: true, words: 3 },
  gradient: { label: 'Verlauf', ...MONTSERRAT, size: 0.085, upper: true, strip: true, color: '#ffffff', accent: '#22d3ee', accent2: '#a78bfa', stroke: 0, shadow: true, look: 'gradient', words: 3 },
  clean: { label: 'Clean', ...INTER, weight: 700, size: 0.058, strip: false, color: '#ffffff', accent: '#ffffff', look: 'dim', reveal: true, pill: 'glass', words: 5 },
  bubble: { label: 'Sprechblase', ...INTER, weight: 800, size: 0.06, strip: false, color: '#15151c', accent: '#ff3d6e', look: 'color', pill: 'white', words: 4 },
  neon: { label: 'Neon', ...INTER, weight: 850, size: 0.075, upper: true, strip: true, color: '#ffffff', accent: '#ff4fd8', look: 'glow', words: 3 },
  marker: { label: 'Marker', font: 'CF PermanentMarker-Regular', fontUrl: '/library/fonts/PermanentMarker-Regular.ttf', weight: 400, size: 0.08, strip: false, color: '#ffffff', accent: '#ffe14d', accent2: '#ffb020', stroke: 0.1, look: 'marker', words: 3 },
  // Aus den Referenz-Reels: leuchtendes kursives Einzelwort (Zahlen grün), fette weiße Großbuchstaben, schlichtes Einzelwort.
  glowy: { label: 'Glow', ...ANTON, italic: true, size: 0.11, strip: false, color: '#ffe347', accent: '#ffe347', glow: '#ffb800', numColor: '#6dff4f', warnColor: '#ff3b4f', look: 'none', single: true, words: 2 },
  finds: { label: 'Finds', ...MONTSERRAT, size: 0.068, upper: true, strip: false, spacing: -0.04, color: '#ffffff', accent: '#ffffff', shadow: true, look: 'none', words: 3 },
  simple: { label: 'Schlicht', ...INTER, weight: 800, size: 0.062, strip: true, color: '#ffffff', accent: '#ffffff', shadow: true, look: 'none', single: true, words: 2 },
  pixel: { label: 'Pixel', font: 'CF Silkscreen-Regular', fontUrl: '/library/fonts/Silkscreen-Regular.ttf', weight: 400, size: 0.075, upper: true, strip: true, color: '#ffffff', accent: '#2f3cff', look: 'none', single: true, pill: 'pixel', words: 3 },
};
export const CAPTION_KEYS = Object.keys(CAPTION_STYLES);

// Warnwörter (warnColor): wie in den Referenz-Reels rot leuchtend. Ganze Wörter, Groß/Klein egal.
const WARN = /^(achtung|vorsicht|warnung|gefahr|stopp?|niemals|bevor|zoll|fehler|falsch|verboten|scam|fake|betrug|teuer|problem|risiko|never|don'?t|stop|warning|danger)$/i;
export const isWarnWord = (w) => WARN.test(String(w).replace(PUNCT_ALL, ''));
// Farbe eines Wortes: Zahlen (40%, 5KG) vor Warnwörtern vor Textfarbe.
export const wordColorOf = (w, st) => (st.numColor && /\d/.test(w) ? st.numColor : st.warnColor && isWarnWord(w) ? st.warnColor : st.color);
const PUNCT_ALL = /[.,!?;:…"„“”«»()]+/g;
export const PUNCT = /[.,!?;:…"„“”«»()]+/g;

// Wörter ohne Zeiten (z. B. nach dem Korrigieren mit anderer Wortzahl) gleichmäßig über die Dauer verteilen.
export function evenWords(text, duration) {
  const parts = String(text ?? '').split(/\s+/).filter(Boolean);
  const per = duration / Math.max(1, parts.length);
  return parts.map((w, i) => ({ w, s: +(i * per).toFixed(3), e: +((i + 1) * per).toFixed(3) }));
}


// Alles, was sich an einem Untertitel-Stil einstellen lässt. Werte am Clip überschreiben die Vorlage (clip.style).
// stroke = Konturstärke relativ zur Schriftgröße, pill = Hintergrund (glass, box, white, pixel), anim = Einblenden,
// spacing = Buchstabenabstand in em, glow = Leuchtfarbe für alle Wörter, numColor = Farbe für Wörter mit Zahlen (40%, 5KG).
export const LOOK_KEYS = ['font', 'fontUrl', 'weight', 'upper', 'strip', 'color', 'accent', 'accent2', 'stroke', 'strokeColor',
  'shadow', 'look', 'reveal', 'single', 'pill', 'pillColor', 'anim', 'spacing', 'italic', 'glow', 'numColor', 'warnColor'];
const cleared = () => Object.fromEntries(LOOK_KEYS.map((k) => [k, undefined]));

export function captionLook(clip) {
  const out = { ...(CAPTION_STYLES[clip.style] ?? CAPTION_STYLES.karaoke) };
  for (const k of LOOK_KEYS) if (clip[k] != null) out[k] = clip[k];
  return out;
}

// Vorlage anwenden: setzt alle eigenen Änderungen zurück. Schrift-Adresse muss am Clip stehen (lädt sie für den Export).
export function styleProps(key) {
  const st = CAPTION_STYLES[key] ?? CAPTION_STYLES.karaoke;
  return { ...cleared(), style: key, font: st.font, fontUrl: st.fontUrl, color: st.color, accent: st.accent, accent2: st.accent2 ?? st.accent };
}

// Eigene Vorlage: kompletter Stil eines Untertitels inkl. Größe und Position.
export function lookOf(clip) {
  const l = captionLook(clip);
  return { base: CAPTION_STYLES[clip.style] ? clip.style : 'karaoke', ...Object.fromEntries(LOOK_KEYS.map((k) => [k, l[k]])), scale: clip.scale ?? 1, x: clip.x ?? 50, y: clip.y ?? 70 };
}
export function ownStyleProps({ id, label, base, ...look }) {
  return { ...cleared(), style: base ?? 'karaoke', ...look };
}
