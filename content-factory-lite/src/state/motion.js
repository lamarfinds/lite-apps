// Bewegung aufnehmen: aus vielen Mauspunkten werden wenige Keyframes, die der gezogenen Linie folgen.
// lin: true heißt „gleichmäßig bis zu diesem Punkt“; ohne lin wird zwischen zwei Keyframes weich beschleunigt.
const r3 = (n) => +n.toFixed(3);

// samples: [{ t, x, y, scale }] in Zeit ab Clipstart. tol = erlaubte Abweichung in % des Bildes.
export function motionKeyframes(samples, tol = 0.35) {
  const pts = samples.filter((s, i) => !i || s.t > samples[i - 1].t);
  if (!pts.length) return [];
  const sized = pts.some((s) => Math.abs(s.scale - pts[0].scale) > 0.004);
  const keys = sized ? ['x', 'y', 'scale'] : ['x', 'y'];
  // Handzittern glätten: Mittel über 5 Bilder, Anfang und Ende bleiben genau stehen
  const soft = pts.map((s, i) => {
    const r = Math.min(2, i, pts.length - 1 - i);
    const near = pts.slice(i - r, i + r + 1);
    return { t: s.t, ...Object.fromEntries(keys.map((k) => [k, near.reduce((n, p) => n + p[k], 0) / near.length])) };
  });
  const keep = new Set([0, soft.length - 1]);
  const todo = [[0, soft.length - 1]];
  while (todo.length) { // größte Abweichung von der Geraden suchen und dort teilen (Ramer-Douglas-Peucker)
    const [a, b] = todo.pop();
    let worst = tol, at = -1;
    for (let i = a + 1; i < b; i++) {
      const p = (soft[i].t - soft[a].t) / (soft[b].t - soft[a].t);
      const off = Math.max(...keys.map((k) => Math.abs(soft[a][k] + (soft[b][k] - soft[a][k]) * p - soft[i][k]) * (k === 'scale' ? 60 : 1)));
      if (off > worst) { worst = off; at = i; }
    }
    if (at > 0) { keep.add(at); todo.push([a, at], [at, b]); }
  }
  return [...keep].sort((a, b) => a - b).map((i) => ({ t: r3(soft[i].t), lin: true, ...Object.fromEntries(keys.map((k) => [k, r3(soft[i][k])])) }));
}

// Aufnahme in einen Clip übernehmen: ersetzt im aufgenommenen Zeitraum nur die aufgenommenen Werte, Drehung usw. bleibt.
export function withMotion(clip, kfs) {
  if (!kfs.length) return clip;
  const keys = Object.keys(kfs[0]).filter((k) => k !== 't' && k !== 'lin');
  const [from, to] = [kfs[0].t, kfs.at(-1).t];
  const old = (clip.keyframes ?? []).flatMap((f) => {
    if (f.t < from - 1e-3 || f.t > to + 1e-3) return [f];
    const rest = Object.fromEntries(Object.entries(f).filter(([k]) => !keys.includes(k)));
    return Object.keys(rest).some((k) => k !== 't' && k !== 'lin') ? [rest] : [];
  });
  return { ...clip, keyframes: [...old, ...kfs].sort((a, b) => a.t - b.t) };
}

// Aufgenommene Bewegung wieder entfernen; der Clip bleibt dort stehen, wo sie begann.
export function withoutMotion(clip) {
  const first = clip.keyframes?.find((f) => f.lin);
  if (!first) return clip;
  const { t, lin, ...at } = first;
  return { ...clip, ...at, keyframes: clip.keyframes.filter((f) => !f.lin) };
}
