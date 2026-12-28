// Gemeinsame Projekt-Berechnungen für Vorschau (Browser) und Export (Server).
export const FORMATS = {
  '9:16': { width: 1080, height: 1920 },
  '16:9': { width: 1920, height: 1080 },
  '4:5': { width: 1080, height: 1350 },
  '1:1': { width: 1080, height: 1080 },
};
export const FORMAT_HINT = { '9:16': 'TikTok, Reels, Shorts', '16:9': 'YouTube', '4:5': 'Instagram-Feed', '1:1': 'Quadrat' };

export const clipsEnd = (p) => Math.max(0, ...p.clips.map((c) => c.start + c.duration));
// Das Video endet mit dem letzten Bild. Länger klingende Sounds und Musik verlängern es nicht, sonst wäre der Schluss schwarz.
export const projectDuration = (p) => {
  const picture = p.clips.filter((c) => c.track === 'video' || c.track === 'overlay');
  return clipsEnd(picture.length ? { clips: picture } : p);
};

export const projectMeta = (p) => ({
  ...(FORMATS[p.format] ?? FORMATS['9:16']),
  fps: p.fps,
  durationInFrames: Math.max(1, Math.round(projectDuration(p) * p.fps)),
});
