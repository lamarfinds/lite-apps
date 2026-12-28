// Vorschau beim Drüberfahren, für alles, was man einsetzen oder umstellen kann: eine schwebende Karte mit deinem Video.
// Das Projekt selbst bleibt dabei unberührt.
import { useEffect } from 'react';
import { create } from 'zustand';
import { Player } from '@remotion/player';
import { uid, useEditor } from '../state/store.js';
import { useLibrary } from '../state/library.js';
import { currentTime } from '../lib/player.js';
import { Main } from '../remotion/Main.jsx';
import { FORMATS } from '../remotion/meta.js';

const useProbe = create(() => ({ shown: null }));
let turn = 0, timer;
export function hideProbe() {
  turn++;
  clearTimeout(timer);
  if (useProbe.getState().shown) useProbe.setState({ shown: null });
}
// make() → { project, from, to (Frames), note } oder { note }, auch als Promise. Ergebnis kommt als Eigenschaften ans Element.
export const probeOn = (make) => make && {
  onPointerEnter: (e) => {
    if (e.buttons || e.pointerType === 'touch') return;
    const el = e.currentTarget;
    hideProbe();
    const mine = turn;
    // kurze Verzögerung, damit beim schnellen Drüberwischen nicht jede Karte ein Video startet
    timer = setTimeout(async () => {
      const made = await Promise.resolve(make()).catch(() => null);
      if (made && mine === turn && el.isConnected) useProbe.setState({ shown: { ...made, el, turn } });
    }, 180);
  },
  onPointerLeave: hideProbe,
  onPointerDown: hideProbe,
};

export const videoAt = (p, t) => p.clips.find((c) => c.track === 'video' && t >= c.start && t < c.start + c.duration);
// Leichte Fassung des Videos, falls es eine gibt
const light = (c) => ({ ...c, src: useLibrary.getState().media.find((m) => m.url === c.src)?.proxy ?? c.src });
const scene = (p, clips, from, to, note) => {
  const a = Math.max(0, Math.round(from * p.fps));
  return { project: { ...p, clips: clips.map(light) }, from: a, to: Math.max(a + 2, Math.round(to * p.fps)), note };
};

// Neue Clips über dem Video an der aktuellen Stelle. update = [Clip-id, Änderung] am Video selbst.
export function overVideo(clips, update, note) {
  const p = useEditor.getState().project, t = currentTime();
  const v = videoAt(p, t), patch = update && update[0] === v?.id ? update[1] : null;
  const ends = [...(clips.length ? clips.map((c) => c.start + c.duration) : [t + 2.5]), ...(patch?.keyframes ?? []).map((k) => v.start + k.t + 0.4)];
  const end = Math.min(t + 4, Math.max(t + 1, ...ends));
  return scene(p, [...(v ? [{ ...v, ...patch }] : []), ...clips], t, clips.length || !v ? end : Math.min(end, v.start + v.duration), note);
}
// Ein vorhandener Clip mit einer Änderung, so wie er nach dem Klick aussähe
export function tryOn(clip, patch) {
  const p = useEditor.getState().project, end = clip.start + clip.duration;
  let t = currentTime();
  if (t < clip.start || t > end - 0.5) t = clip.start;
  const v = clip.track === 'video' ? null : videoAt(p, t);
  return scene(p, [...(v ? [v] : []), { ...clip, ...patch }], t, Math.min(end, t + 3));
}
// Übergang in den Clip hinein, mit dem Clip davor
export function tryTransition(clip, trans, d) {
  const p = useEditor.getState().project;
  const before = p.clips.filter((c) => c.track === 'video' && c.start < clip.start).sort((a, b) => b.start - a.start)[0];
  return scene(p, [...(before ? [before] : []), { ...clip, trans }], clip.start - 0.6, Math.min(clip.start + clip.duration, clip.start + d + 0.6));
}
const SAMPLE = [{ w: 'so', s: 0, e: 0.4 }, { w: 'geht', s: 0.4, e: 0.8 }, { w: '40%', s: 0.8, e: 1.3 }];
// Untertitel mit einem anderen Aussehen; ohne Untertitel im Projekt ein Beispielsatz
export function tryCaption(look) {
  const p = useEditor.getState().project, t = currentTime();
  const caps = p.clips.filter((c) => c.kind === 'caption').sort((a, b) => a.start - b.start);
  const first = Math.max(0, caps.findIndex((c) => c.start + c.duration > t));
  const some = caps.length ? caps.slice(first, first + 4) : [{ id: uid(), track: 'subtitle', kind: 'caption', start: t, duration: 1.6, trimStart: 0, volume: 1, x: 50, y: 70, scale: 1, words: SAMPLE, text: 'so geht 40%', name: '' }];
  const from = some[0].start, last = some.at(-1), v = videoAt(p, from);
  return scene(p, [...(v ? [v] : []), ...some.map((c) => ({ ...c, ...look }))], from, last.start + last.duration);
}
// Ganzes Projekt ab einer Stelle (gespeicherte Projekte, Vorlagen, Medien)
export const wholeProject = (p, from = 0, len = 6) => scene(p, p.clips, from, Math.min(from + len, Math.max(from + 0.5, ...p.clips.map((c) => c.start + c.duration))));

export function Probe() {
  const s = useProbe((x) => x.shown);
  // Verschwindet das Element unter der Maus (Reiterwechsel per Taste), kommt kein „Leave“
  useEffect(() => {
    if (!s) return;
    const check = () => { if (!s.el.isConnected) hideProbe(); };
    window.addEventListener('pointermove', check);
    window.addEventListener('keyup', check);
    window.addEventListener('wheel', hideProbe, { passive: true });
    return () => { window.removeEventListener('pointermove', check); window.removeEventListener('keyup', check); window.removeEventListener('wheel', hideProbe); };
  }, [s]);
  if (!s) return null;
  const { width, height } = FORMATS[s.project?.format] ?? FORMATS['9:16'];
  const w = width > height ? 300 : 190, h = s.project ? (w * height) / width : 0;
  const r = s.el.getBoundingClientRect(), panel = (s.el.closest('.panel, .menu-pop, .pop') ?? s.el).getBoundingClientRect();
  const left = panel.right + w + 24 < innerWidth ? panel.right + 12 : Math.max(8, panel.left - w - 12);
  const top = Math.max(12, Math.min(innerHeight - h - (s.note ? 60 : 12) - 12, r.top + r.height / 2 - h / 2));
  return (
    <div className="fx-probe" key={s.turn} style={{ left, top, width: w }}>
      {s.project && <Player component={Main} inputProps={{ project: s.project, mediaBase: '' }} fps={s.project.fps} durationInFrames={s.to + 1} initialFrame={s.from} inFrame={s.from} outFrame={s.to}
        compositionWidth={width} compositionHeight={height} loop autoPlay controls={false} initiallyMuted numberOfSharedAudioTags={0} style={{ width: '100%', height: h }} acknowledgeRemotionLicense />}
      {s.note && <p className="small">{s.note}</p>}
    </div>
  );
}
