// Lautstärke-Verlauf eines Clips: Ein-/Ausblenden, weiche Übergänge, Musik leiser unter Sprache.
const clamp01 = (x) => Math.min(1, Math.max(0, x));

// Zeiten, in denen gesprochen wird: aus den Untertiteln, sonst überall, wo ein Video mit Ton liegt.
export function speechRanges(p) {
  const caps = p.clips.filter((c) => c.kind === 'caption');
  const src = caps.length ? caps : p.tracks?.video?.muted ? [] : p.clips.filter((c) => (c.track === 'video' && c.kind === 'video' && (c.volume ?? 1) > 0) || c.linked);
  const out = [];
  for (const c of [...src].sort((a, b) => a.start - b.start)) {
    const e = c.start + c.duration, last = out.at(-1);
    if (last && c.start - last[1] < 0.6) last[1] = Math.max(last[1], e); // kurze Pausen: Musik nicht pumpen lassen
    else out.push([c.start, e]);
  }
  return out;
}

const RAMP = 0.3;
export const duckAt = (ranges, t, low) => ranges.reduce((v, [s, e]) => {
  const inside = Math.min(clamp01((t - (s - RAMP)) / RAMP), clamp01((e + RAMP - t) / RAMP));
  return Math.min(v, 1 - (1 - low) * inside);
}, 1);

// Zahl, solange sich nichts ändert, sonst Funktion(Frame ab Clipstart)
export function volumeOf(clip, { fps, out, inn, duck, low = 0.25 } = {}) {
  const base = clip.volume ?? 1;
  const fi = Math.min(clip.fadeIn ?? 0, clip.duration), fo = Math.min(clip.fadeOut ?? 0, clip.duration);
  if (!base || (!fi && !fo && !out && !inn && !duck?.length)) return base;
  return (frame) => {
    const t = frame / fps;
    let v = base;
    if (fi) v *= clamp01(t / fi);
    if (fo) v *= clamp01((clip.duration - t) / fo);
    if (inn) v *= clamp01(t / Math.min(0.25, inn.d));
    if (out && t > clip.duration) v *= clamp01(1 - (t - clip.duration) / out.d);
    if (duck?.length) v *= duckAt(duck, clip.start + t, low);
    return v;
  };
}
