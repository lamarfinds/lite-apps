// Schnitt-Rechnungen ohne Oberfläche: jede Funktion nimmt ein Projekt und gibt ein neues zurück.
// Grundsatz: Einblendungen, Untertitel und Sounds gehören zur Stelle im Video und wandern beim Schneiden mit.
// Musik und gesperrte Spuren bleiben immer stehen.
import { KEYED, KEY_DEFAULTS, applyKeyframes } from '../remotion/animations.js';

export const uid = () => Math.random().toString(36).slice(2, 10);
export const MIN_DUR = 0.1;
const EPS = 1e-4;
const r4 = (n) => Math.round(n * 1e4) / 1e4;

export const speedOf = (c) => c.speed ?? 1;
export const endOf = (c) => c.start + c.duration;
// Längste Dauer auf der Timeline, die die Quelldatei ab dem Anschnitt hergibt
export const maxDuration = (c) => (c.mediaDuration ? (c.mediaDuration - (c.trimStart ?? 0)) / speedOf(c) : Infinity);
export const isLocked = (p, track) => !!p.tracks?.[track]?.locked;
export const mainClips = (p) => p.clips.filter((c) => c.track === 'video').sort((a, b) => a.start - b.start);

const stays = (p, c) => c.track === 'music' || isLocked(p, c.track);
// Ein kurzer Soundeffekt klingt am Stück aus; vom Video gelöster Ton (linked) wird wie das Video geschnitten.
const isShot = (c) => c.track === 'sfx' && !c.linked;
const hasTime = (c) => c.track === 'video' || c.mediaDuration != null || c.kind === 'caption';

// Keyframes und Untertitel-Wörter zählen ab dem Clipstart: beim Schneiden aufteilen und verschieben.
export function splitClip(c, cut) {
  const a = { ...c, duration: cut };
  const b = { ...c, id: uid(), start: c.start + cut, duration: c.duration - cut, trimStart: (c.trimStart ?? 0) + cut * speedOf(c) };
  if (c.trans) delete b.trans; // der Übergang gehört zum Anfang des Clips
  if (c.fadeOut) a.fadeOut = 0;
  if (c.fadeIn) b.fadeIn = 0;
  if (c.track === 'overlay' && c.animIn) { a.animOut = 'none'; b.animIn = 'none'; } // am Schnitt nicht aus- und wieder einblenden
  if (c.keyframes?.length) {
    const at = applyKeyframes(c, cut);
    const mid = { t: cut, ...(c.keyframes.find((f) => f.t > cut)?.lin ? { lin: true } : {}), ...Object.fromEntries(KEYED.map((k) => [k, at[k] ?? KEY_DEFAULTS[k]])) };
    a.keyframes = [...c.keyframes.filter((f) => f.t < cut - 1e-6), mid];
    b.keyframes = [{ ...mid, t: 0 }, ...c.keyframes.filter((f) => f.t > cut + 1e-6).map((f) => ({ ...f, t: +(f.t - cut).toFixed(4) }))];
  }
  if (c.words?.length) {
    a.words = c.words.filter((w) => w.s < cut);
    b.words = c.words.filter((w) => w.s >= cut).map((w) => ({ ...w, s: +(w.s - cut).toFixed(3), e: +(w.e - cut).toFixed(3) }));
    a.text = a.name = a.words.map((w) => w.w).join(' ');
    b.text = b.name = b.words.map((w) => w.w).join(' ');
  }
  return [a, b];
}

// Zeitbereich [s, e] herausschneiden, alles danach rückt nach.
export function cutRange(p, s, e) {
  const len = e - s;
  if (len <= EPS) return p;
  const clips = [];
  for (const c of p.clips) {
    const end = endOf(c);
    if (stays(p, c) || end <= s + EPS) clips.push(c);
    else if (c.start >= e - EPS) clips.push({ ...c, start: r4(Math.max(s, c.start - len)) });
    else if (isShot(c)) clips.push(c.start > s ? { ...c, start: r4(s) } : c);
    else if (c.start >= s - EPS && end <= e + EPS) continue; // liegt ganz im entfernten Stück
    else if (!hasTime(c)) { // Texte, Sticker, Effekte: nur kürzer, damit ihre Animation am Stück bleibt
      const start = Math.min(c.start, s);
      const inside = Math.min(end, e) - Math.max(c.start, s);
      clips.push({ ...c, start: r4(start), duration: r4(c.duration - inside),
        ...(c.keyframes?.length ? { keyframes: c.keyframes.filter((f) => f.t <= s - c.start || f.t >= e - c.start).map((f) => (f.t >= e - c.start ? { ...f, t: r4(f.t - inside) } : f)) } : {}) });
    } else {
      let head = null, rest = c;
      if (c.start < s - EPS) [head, rest] = splitClip(c, s - c.start);
      if (head) clips.push(head);
      if (end > e + EPS) {
        const tail = splitClip(rest, e - rest.start)[1];
        clips.push({ ...tail, id: head ? tail.id : c.id, start: r4(s) });
      }
    }
  }
  return { ...p, clips: clips.filter((c) => c.kind !== 'caption' || c.text?.trim() || !c.words) };
}

// Mehrere Bereiche auf einmal (Zeiten vor dem Schneiden), überlappende werden zusammengefasst.
export function cutRanges(p, ranges) {
  const merged = [];
  for (const [s, e] of [...ranges].sort((a, b) => a[0] - b[0])) {
    if (merged.length && s <= merged.at(-1)[1] + EPS) merged.at(-1)[1] = Math.max(merged.at(-1)[1], e);
    else merged.push([s, e]);
  }
  return merged.reverse().reduce((q, [s, e]) => cutRange(q, s, e), p);
}

// Platz schaffen: alles ab t rückt um len nach hinten.
export function insertGap(p, t, len) {
  if (len <= EPS) return p;
  return { ...p, clips: p.clips.map((c) => (!stays(p, c) && c.start >= t - EPS ? { ...c, start: r4(c.start + len) } : c)) };
}

// Löschen. ripple: Lücken auf der Hauptspur schließen sich.
export function removeClips(p, ids, ripple) {
  const gone = new Set(ids.filter((id) => !isLocked(p, p.clips.find((c) => c.id === id)?.track)));
  const main = mainClips(p).filter((c) => gone.has(c.id));
  let q = { ...p, clips: p.clips.filter((c) => !gone.has(c.id)) };
  if (!ripple || !main.length) return q;
  // Nur die Zeit entfernen, in der kein anderer Hauptclip läuft
  const others = mainClips(q);
  const ranges = main.flatMap((c) => others.reduce((rs, o) => rs.flatMap(([s, e]) => (o.start >= e || endOf(o) <= s ? [[s, e]]
    : [[s, Math.max(s, o.start)], [Math.min(e, endOf(o)), e]].filter(([x, y]) => y - x > EPS))), [[c.start, endOf(c)]]));
  return cutRanges(q, ranges);
}

// Nächste Schnittkante der Hauptspur (0, Clipgrenzen, Ende)
export function nearestCut(p, t) {
  const edges = [0, ...mainClips(p).flatMap((c) => [c.start, endOf(c)])];
  return edges.reduce((best, e) => (Math.abs(e - t) < Math.abs(best - t) ? e : best), 0);
}

// Neue Einblendungen enden spätestens mit dem Video, sonst liefe es dahinter schwarz weiter: kürzen, solange noch
// eine Sekunde bleibt, sonst nach vorn rücken. Hinter dem Videoende (Abspann) bleiben sie, wo sie sind.
export function fitEnd(p, clips) {
  const end = Math.max(0, ...mainClips(p).map(endOf));
  return clips.map((c) => {
    const left = end - c.start;
    if (c.track !== 'overlay' || !end || left < -0.05 || c.duration <= left + EPS) return c;
    return left >= 1 ? { ...c, duration: r4(left) } : { ...c, start: r4(Math.max(0, end - c.duration)), duration: r4(Math.min(c.duration, end)) };
  });
}
// Einblendungen, die über das Videoende hinausragen (dahinter ist das Bild schwarz): wie lange, und dort abschneiden
export function overhang(p) {
  const end = Math.max(0, ...mainClips(p).map(endOf));
  return end && !isLocked(p, 'overlay') ? Math.max(0, ...p.clips.filter((c) => c.track === 'overlay').map((c) => endOf(c) - end)) : 0;
}
export function cutOverhang(p) {
  const end = Math.max(0, ...mainClips(p).map(endOf));
  return { ...p, clips: p.clips.flatMap((c) => (c.track !== 'overlay' || endOf(c) <= end + EPS ? [c] : end - c.start < MIN_DUR ? [] : [{ ...c, duration: r4(end - c.start) }])) };
}
// Gleichzeitig klingende Clips einer Spur untereinander legen, damit keiner den anderen verdeckt (nur Anzeige).
// last: Clips, die gerade gezogen werden, kommen zuletzt dran, dann bleiben die anderen stehen.
export function packRows(clips, last = []) {
  const ends = [], row = new Map(), placed = [];
  const order = [...clips].sort((a, b) => last.includes(a.id) - last.includes(b.id) || a.start - b.start);
  for (const c of order) {
    let r = 0;
    while (placed.some((o) => row.get(o.id) === r && o.start < endOf(c) - EPS && c.start < endOf(o) - EPS)) r++;
    row.set(c.id, r); placed.push(c); ends[r] = 1;
  }
  return { row, n: Math.max(1, ends.length) };
}
// Schnittkante vor oder nach t (Pfeil hoch/runter). Ohne Hauptclips zählen alle Clips.
export function cutBeside(p, t, dir) {
  const main = mainClips(p);
  const edges = [0, ...(main.length ? main : p.clips).flatMap((c) => [c.start, endOf(c)])].sort((a, b) => a - b);
  return dir < 0 ? edges.findLast((e) => e < t - 0.02) ?? 0 : edges.find((e) => e > t + 0.02) ?? edges.at(-1);
}

// Clips an einer Schnittkante der Hauptspur einfügen, der Rest rückt nach hinten.
export function insertMain(p, clips, t) {
  let at = nearestCut(p, t);
  const len = clips.reduce((n, c) => n + c.duration, 0);
  const q = insertGap(p, at, len);
  const placed = clips.map((c) => { const x = { ...c, track: 'video', start: r4(at) }; at += c.duration; return x; });
  return { ...q, clips: [...q.clips, ...placed] };
}

// Hauptclip an eine andere Stelle ziehen: Reihenfolge ändern, alle Clips rücken zusammen. Was auf einem Clip liegt, wandert mit.
export function moveMain(p, id, t) {
  const order = mainClips(p);
  const clip = order.find((c) => c.id === id);
  if (!clip) return p;
  const rest = order.filter((c) => c !== clip);
  const idx = rest.filter((c) => c.start + c.duration / 2 < t).length;
  const next = [...rest.slice(0, idx), clip, ...rest.slice(idx)];
  if (next.every((c, i) => c === order[i])) return p;
  const start = new Map();
  let at = Math.min(...order.map((c) => c.start));
  for (const c of next) { start.set(c.id, r4(at)); at += c.duration; }
  const owner = (c) => order.find((m) => c.start >= m.start - EPS && c.start < endOf(m) - EPS);
  return { ...p, clips: p.clips.map((c) => {
    if (start.has(c.id)) return { ...c, start: start.get(c.id) };
    const m = !stays(p, c) && owner(c);
    return m ? { ...c, start: r4(Math.max(0, c.start + start.get(m.id) - m.start)) } : c;
  }) };
}

// Kante eines Clips ziehen. edge 'left'/'right', t = neue Zeit der Kante. ripple: die Hauptspur bleibt lückenlos.
export function trimClip(p, id, edge, t, ripple) {
  const c = p.clips.find((x) => x.id === id);
  if (!c) return p;
  const sp = speedOf(c), end = endOf(c), source = c.mediaDuration != null;
  const put = (q, patch) => ({ ...q, clips: q.clips.map((x) => (x.id === id ? { ...x, ...patch } : x)) });
  if (edge === 'right') {
    const to = Math.min(c.start + maxDuration(c), Math.max(c.start + MIN_DUR, t));
    const patch = { duration: r4(to - c.start) };
    if (!ripple) return put(p, patch);
    if (to < end) return put(cutRange(p, to, end), patch);
    return put(insertGap(p, end, to - end), patch);
  }
  const lo = source ? c.start - (c.trimStart ?? 0) / sp : ripple ? -Infinity : 0;
  const from = Math.min(end - MIN_DUR, Math.max(ripple ? lo : Math.max(0, lo), t));
  const d = from - c.start;
  const kfs = c.keyframes?.length ? { keyframes: d > 0 ? splitClip(c, d)[1].keyframes : c.keyframes.map((f) => ({ ...f, t: r4(f.t - d) })) } : {};
  const patch = { duration: r4(c.duration - d), trimStart: source ? r4(Math.max(0, (c.trimStart ?? 0) + d * sp)) : 0, ...kfs };
  if (!ripple) return put(p, { ...patch, start: r4(from) });
  if (d > 0) return put(cutRange(p, c.start, from), { ...patch, start: c.start });
  return put(insertGap(p, c.start, -d), { ...patch, start: c.start });
}

// Tempo ändern: derselbe Ausschnitt läuft schneller oder langsamer. Untertitel, Keyframes und alles dahinter ziehen mit.
export function setSpeed(p, id, speed) {
  const c = p.clips.find((x) => x.id === id);
  if (!c || c.kind === 'image') return p;
  const next = Math.min(8, Math.max(0.1, speed));
  const k = speedOf(c) / next, end = endOf(c), dur = c.duration * k;
  const scaleKf = (x) => (x.keyframes?.length ? { keyframes: x.keyframes.map((f) => ({ ...f, t: r4(f.t * k) })) } : {});
  const main = c.track === 'video';
  return { ...p, clips: p.clips.map((x) => {
    if (x.id === id) return { ...x, speed: next, duration: r4(dur), ...scaleKf(x) };
    if (!main || stays(p, x)) return x;
    if (x.start >= end - EPS) return { ...x, start: r4(x.start + dur - c.duration) };
    if (x.track === 'video' || x.start < c.start - EPS) return x;
    const start = r4(c.start + (x.start - c.start) * k);
    if (x.kind !== 'caption') return { ...x, start };
    return { ...x, start, duration: r4(x.duration * k), words: x.words?.map((w) => ({ ...w, s: r4(w.s * k), e: r4(w.e * k) })) };
  }) };
}

// Alle Lücken zwischen den Hauptclips schließen
export function closeGaps(p) {
  const ranges = [];
  let t = 0;
  for (const c of mainClips(p)) { if (c.start > t + EPS) ranges.push([t, c.start]); t = Math.max(t, endOf(c)); }
  return cutRanges(p, ranges);
}

// ---------- Sprechpausen ----------
// words: Wortzeiten der Quelldatei [{s, e}]. Liefert die Pausen im sichtbaren Teil des Clips als Timeline-Bereiche.
// peaks (50 Werte pro Sekunde, 0–1): schneidet nur dort, wo es wirklich leise ist, damit kein Wort angeschnitten wird.
export function pausesIn(clip, words, { min = 0.5, pad = 0.12, peaks = null } = {}) {
  const sp = speedOf(clip), from = clip.trimStart ?? 0, to = from + clip.duration * sp;
  const inside = words.filter((w) => w.e > from && w.s < to).sort((a, b) => a.s - b.s);
  if (!inside.length) return [];
  const quiet = peaks?.length ? quietLevel(peaks, from, to) : null;
  const gaps = [];
  let last = from;
  for (const w of inside) { gaps.push([last, w.s, last === from, false]); last = Math.max(last, w.e); }
  gaps.push([last, to, false, true]);
  return gaps.flatMap(([a, b, first, end]) => {
    let s = a + (first ? 0 : pad), e = b - (end ? 0 : pad);
    if (quiet != null) [s, e] = longestQuiet(peaks, s, e, quiet, first, end);
    if (e - s < Math.max(0.05, min - (first || end ? pad : 2 * pad))) return [];
    return [[r4(clip.start + (s - from) / sp), r4(clip.start + (e - from) / sp)]];
  });
}
const RATE = 50;
// Schwelle zwischen Grundrauschen und Sprache, aus der Aufnahme selbst bestimmt
function quietLevel(peaks, from, to) {
  const part = peaks.slice(Math.floor(from * RATE), Math.ceil(to * RATE)).sort((a, b) => a - b);
  if (!part.length) return null;
  const at = (q) => part[Math.min(part.length - 1, Math.floor(part.length * q))];
  return at(0.1) + (at(0.9) - at(0.1)) * 0.22;
}
function longestQuiet(peaks, s, e, level, first, end) {
  let best = [s, s], from = null;
  const a = Math.ceil(s * RATE), b = Math.floor(e * RATE);
  for (let i = a; i <= b; i++) {
    const calm = i < b && (peaks[i] ?? 0) <= level;
    if (calm && from === null) from = i;
    if (!calm && from !== null) { if ((i - from) / RATE > best[1] - best[0]) best = [from / RATE, i / RATE]; from = null; }
  }
  // bis zum Clipanfang bzw. -ende, wenn die Stille dort anstößt
  if (first && best[0] - s < 0.04) best[0] = s;
  if (end && e - best[1] < 0.04) best[1] = e;
  return best;
}

// Einblendung so, wie sie nach dem Erscheinen aussieht. Steht der Zeitzeiger genau auf ihrem ersten Bild, wäre sie
// sonst noch unsichtbar, und man sähe nach dem Einsetzen nur einen leeren Rahmen. Nur für die Vorschau.
export function settled(clip) {
  if (clip.kind === 'video') return { ...clip, animIn: 'none' };
  const d = Math.min(1, clip.duration / 2);
  return { ...clip, start: clip.start - d, duration: clip.duration + d, keyframes: clip.keyframes?.map((k) => ({ ...k, t: k.t + d })) };
}
