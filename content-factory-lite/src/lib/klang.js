// Kleine Töne und ein kurzes Tippen im Finger, damit man merkt, dass etwas passiert ist. Alles im Gerät berechnet, keine Dateien.
// Am iPhone und iPad bleibt es still, wenn das Gerät auf stumm steht: solche Töne folgen dort dem Schalter.
// Während ein Video läuft, gibt es keine, sonst mischen sie sich mit dem Ton des Videos.
import { useUi, usePlayback } from '../state/store.js';

let ctx = null, box = null, last = 0;
const NOTES = { // [Hertz, Beginn, Dauer, Lautstärke, Ziel-Hertz]
  tipp: [[1500, 0, 0.018, 0.022, 900]],
  rast: [[2100, 0, 0.012, 0.03, 1500]],
  schnitt: [[3200, 0, 0.022, 0.03, 700], [2600, 0.035, 0.02, 0.022, 600]],
  da: [[587, 0, 0.09, 0.035], [880, 0.07, 0.16, 0.035]],
  fertig: [[587, 0, 0.12, 0.05], [784, 0.1, 0.14, 0.05], [1175, 0.21, 0.42, 0.05]],
  weg: [[520, 0, 0.14, 0.035, 240]],
  nein: [[233, 0, 0.09, 0.05], [196, 0.11, 0.14, 0.05]],
};
const FEEL = { tipp: 5, rast: 8, schnitt: 12, da: 12, fertig: [14, 60, 22], weg: 14, nein: [18, 50, 18] };

function feel(name) {
  if (useUi.getState().tippen === false) return;
  const app = globalThis.webkit?.messageHandlers?.fuehlen; // iPhone-App: echtes Tippen
  if (app) return app.postMessage(name);
  if (navigator.vibrate && matchMedia('(pointer: coarse)').matches) return navigator.vibrate(FEEL[name]);
  if (!/iPhone/.test(navigator.userAgent)) return;
  if (!box) { // Safari: ein unsichtbarer Schalter tippt beim Umlegen
    box = Object.assign(document.createElement('label'), { hidden: true, ariaHidden: 'true' });
    box.innerHTML = '<input type="checkbox" switch>'; document.body.append(box);
  }
  box.click();
}

export function klang(name) {
  if (!globalThis.document || !NOTES[name]) return;
  const now = performance.now();
  if (now - last < 35) return; // nie ein Gewitter
  last = now;
  feel(name);
  if (useUi.getState().toene === false || usePlayback.getState().playing || !ctx) return;
  if (ctx.state === 'suspended') ctx.resume().catch(() => {});
  for (const [hz, at, len, loud, to] of NOTES[name]) {
    const t = ctx.currentTime + at + 0.004, o = ctx.createOscillator(), g = ctx.createGain();
    o.frequency.setValueAtTime(hz, t); if (to) o.frequency.exponentialRampToValueAtTime(to, t + len);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(loud, t + 0.004); g.gain.exponentialRampToValueAtTime(0.0001, t + len);
    o.connect(g).connect(ctx.destination); o.start(t); o.stop(t + len + 0.02);
  }
}

// Umschalter, Reiter und Haken ticken leise. Der Ton darf erst nach dem ersten Tippen starten, das verlangen die Browser.
const TICKS = '[role="radio"], .toggle input, .seg button, .bottom-nav button, .left-tabs button, .chips button';
export function listenTicks(doc = document) {
  doc.addEventListener('pointerdown', () => { try { ctx ??= new AudioContext({ latencyHint: 'interactive' }); } catch { /* ohne Ton */ } }, { capture: true, passive: true });
  doc.addEventListener('click', (e) => { if (e.target !== box && !box?.contains(e.target) && e.target.closest?.(TICKS)) klang('tipp'); }, true);
}
