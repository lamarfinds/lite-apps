// Welche Clips zeigen auf eine Datei? Gilt für Server (gespeicherte Projekte) und Oberfläche (offenes Projekt).
const IMAGE_FIELDS = ['img', 'bgImage']; // Bild in der Beutekarte, Hintergrundbild
export const usesFile = (c, ref) => ['src', ...IMAGE_FIELDS].some((k) => c[k]?.startsWith(ref));
// Projekt ohne die gelöschte Datei: Der Clip selbst fällt weg, eine Karte oder Fläche verliert nur ihr Bild.
export function withoutFile(p, ref) {
  if (!p?.clips?.some((c) => usesFile(c, ref))) return p;
  return { ...p, clips: p.clips.filter((c) => !c.src?.startsWith(ref)).map((c) => {
    if (!usesFile(c, ref)) return c;
    const next = { ...c };
    for (const k of IMAGE_FIELDS) if (next[k]?.startsWith(ref)) { delete next[k]; if (k === 'img') delete next.imgCrop; }
    return next;
  }) };
}
