// Untertitel gemeinsam ändern: aus dem Untertitel-Reiter und durch Ziehen in der Vorschau.
import { LOOK_KEYS } from '../remotion/captionStyles.js';
import { useEditor, useUi } from './store.js';

export const captionsOf = (p) => p.clips.filter((c) => c.kind === 'caption').sort((a, b) => a.start - b.start);
export const lookProps = (c) => ({ style: c.style, ...Object.fromEntries(LOOK_KEYS.map((k) => [k, c[k]])) });
export const plain = (o) => JSON.parse(JSON.stringify(o)); // ohne undefined, so wie es gespeichert wird

// Änderung an allen Untertiteln. live = beim Ziehen eines Reglers (ein Undo-Schritt pro Zug).
export function setCaptions(patch, live) {
  const ed = useEditor.getState();
  if (!ed.project.clips.some((c) => c.kind === 'caption')) return;
  const clips = ed.project.clips.map((c) => (c.kind === 'caption' ? { ...c, ...patch } : c));
  if (live) useEditor.setState({ project: { ...ed.project, clips } });
  else ed.setProject({ clips });
}
const remember = (clip, patch) => {
  const { style, ...custom } = { ...lookProps(clip), scale: clip.scale, x: clip.x, y: clip.y, ...patch };
  useUi.setState({ captionStyle: style, captionCustom: plain(custom), captionOwn: null });
};
// In der Vorschau gezogen: mit wandern alle, die an derselben Stelle stehen. Einzeln versetzte bleiben, wo sie sind.
export function captionMover(clip) {
  const base = useEditor.getState().project;
  const same = new Set(base.clips.filter((c) => c.kind === 'caption' && c.x === clip.x && c.y === clip.y).map((c) => c.id));
  return (pos) => {
    remember(clip, pos);
    useEditor.setState({ project: { ...base, clips: base.clips.map((c) => (same.has(c.id) ? { ...c, ...pos } : c)) } });
  };
}
// Eigene Anpassung: gilt für alle Untertitel und wird für neue gemerkt (genau so, wie er gerade aussieht).
export function changeCaptions(patch, live) {
  const first = captionsOf(useEditor.getState().project)[0];
  if (first) remember(first, patch);
  else useUi.setState((u) => ({ captionCustom: plain({ ...u.captionCustom, ...patch }), captionOwn: null }));
  setCaptions(patch, live);
}
