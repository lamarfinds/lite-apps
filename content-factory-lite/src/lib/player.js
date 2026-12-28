// Zentrale Steuerung des Remotion-Players, damit Timeline, Tastatur und Soundboard ihn ansprechen können.
import { useEditor, usePlayback } from '../state/store.js';

let player = null;
export const setPlayer = (p) => { player = p; };

const fps = () => useEditor.getState().project.fps;

export const currentFrame = () => player?.getCurrentFrame() ?? usePlayback.getState().frame;
export const currentTime = () => currentFrame() / fps();

export function seekTime(t) {
  const frame = Math.max(0, Math.round(t * fps()));
  player?.seekTo(frame);
  usePlayback.setState({ frame, mutedIds: [] });
}

export function togglePlay() {
  if (!player) return;
  player.isPlaying() ? player.pause() : player.play();
}

export const stepFrames = (n) => seekTime((currentFrame() + n) / fps());

export const play = () => player?.play();
export const pause = () => player?.pause();

// Kurz zeigen, was sich geändert hat (z. B. ein Übergang), dann stehen bleiben.
let stopAt = null;
export function playRange(from, to) {
  stopAt?.();
  seekTime(from);
  player?.play();
  const off = usePlayback.subscribe((s) => { if (!s.playing || s.frame >= to * fps() || s.frame < from * fps() - 1) end(); });
  const end = () => { off(); clearTimeout(timer); stopAt = null; if (usePlayback.getState().frame >= to * fps()) player?.pause(); };
  const timer = setTimeout(end, (to - from) * 1000 + 3000);
  stopAt = end;
}

export function trimHere(side) {
  const at = useEditor.getState().cutToPlayhead(side);
  if (at != null) seekTime(at);
}
