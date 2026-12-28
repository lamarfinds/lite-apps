// Aus Wortzeiten Untertitel-Clips machen und wieder zusammenführen (für Stil- und Längenwechsel ohne Korrekturen zu verlieren).
import { evenWords } from '../remotion/captionStyles.js';

const ENDS = /[.,!?…:;]$/;

// words: [{w, t (Zeit auf der Timeline), e}] → Clips mit höchstens maxWords Wörtern.
// Neue Einblendung auch bei Satzzeichen, Sprechpausen > 0,45 s oder mehr als 22 Zeichen.
export function chunkWords(words, maxWords, base) {
  const chunks = [];
  let cur = [];
  const flush = () => { if (cur.length) chunks.push(cur); cur = []; };
  words.forEach((w, i) => {
    const prev = words[i - 1];
    const chars = cur.reduce((n, x) => n + x.w.length + 1, 0) + w.w.length;
    if (cur.length && (cur.length >= maxWords || chars > 22 || (prev && w.t - prev.e > 0.45))) flush();
    cur.push(w);
    if (ENDS.test(w.w)) flush();
  });
  flush();
  return chunks.map((c, i) => {
    const start = c[0].t;
    const next = chunks[i + 1]?.[0].t ?? Infinity;
    // bis zum nächsten Clip stehen lassen, höchstens 0,4 s nach dem letzten Wort, nie übers Ende des Videos (x) hinaus
    const end = Math.min(next, c.at(-1).x ?? Infinity, Math.max(start + 0.3, c.at(-1).e + 0.4));
    return {
      ...base, id: base.id(), start: +start.toFixed(3), duration: +(+end.toFixed(3) - +start.toFixed(3)).toFixed(3),
      text: c.map((w) => w.w).join(' '), name: c.map((w) => w.w).join(' '),
      words: c.map((w) => ({ w: w.w, s: +(w.t - start).toFixed(3), e: +(w.e - start).toFixed(3) })),
    };
  });
}

// Transkript eines Video-Clips auf die Timeline legen (nur der sichtbare, getrimmte Teil).
export function wordsForClip(transcript, clip) {
  const sp = clip.speed ?? 1; // Wortzeiten gehören zur Datei, bei anderem Tempo liegen sie auf der Timeline enger oder weiter
  const from = clip.trimStart ?? 0, to = from + clip.duration * sp;
  return transcript
    .filter((w) => w.s >= from - 0.05 && w.s < to)
    .map((w) => ({ w: w.w, t: clip.start + (w.s - from) / sp, e: clip.start + (Math.min(w.e, to) - from) / sp, x: clip.start + clip.duration }));
}

// Alle Untertitel-Clips zurück in eine Wortliste mit Timeline-Zeiten (inkl. Korrekturen).
export function flattenCaptions(clips) {
  return clips.filter((c) => c.kind === 'caption').sort((a, b) => a.start - b.start).flatMap((c) => {
    const words = c.words?.length ? c.words : evenWords(c.text, c.duration);
    return words.map((w) => ({ w: w.w, t: c.start + w.s, e: c.start + w.e, x: c.start + c.duration }));
  });
}

// Geänderter Text eines Clips: Wortzeiten behalten, wenn die Wortzahl gleich bleibt, sonst gleichmäßig verteilen.
export function retext(clip, text) {
  const parts = text.split(/\s+/).filter(Boolean);
  const words = parts.length === clip.words?.length
    ? clip.words.map((w, i) => ({ ...w, w: parts[i] }))
    : evenWords(text, clip.duration);
  return { text, name: text, words };
}

export { styleProps } from '../remotion/captionStyles.js';

// Untertitel als SRT-Datei, z. B. für YouTube
export function toSrt(clips) {
  const at = (s) => { const ms = Math.round(s * 1000), p = (n, l = 2) => String(Math.floor(n)).padStart(l, '0'); return `${p(ms / 3600e3)}:${p((ms / 60e3) % 60)}:${p((ms / 1000) % 60)},${p(ms % 1000, 3)}`; };
  return clips.filter((c) => c.kind === 'caption').sort((a, b) => a.start - b.start).map((c, i) => `${i + 1}\n${at(c.start)} --> ${at(c.start + c.duration)}\n${c.text}\n`).join('\n');
}
