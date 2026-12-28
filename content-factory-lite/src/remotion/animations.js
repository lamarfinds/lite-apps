// Sticker-Animationen. Rein aus Frame-Nummer berechnet (keine Zufallswerte),
// damit Vorschau und Export Bild für Bild identisch sind.
import { interpolate, spring } from 'remotion';

export const ANIM_IN = [
  ['pop', 'Pop'], ['slam', 'Reinknallen'], ['zoom', 'Aufziehen'], ['shrink', 'Heranfallen'], ['bounce', 'Hüpfen'], ['drop', 'Fallen lassen'], ['elastic', 'Gummi'],
  ['spin', 'Drehen'], ['roll', 'Reinrollen'], ['swing', 'Pendeln'], ['flip', 'Umklappen'], ['flip-x', 'Hochklappen'], ['unfold', 'Aufklappen'], ['stamp', 'Stempel'],
  ['fly-left', 'Von links'], ['fly-right', 'Von rechts'], ['fly-top', 'Von oben'], ['fly-bottom', 'Von unten'], ['rise', 'Sanft hoch'],
  ['blur', 'Scharf werden'], ['wipe', 'Aufdecken'], ['wipe-up', 'Hochdecken'], ['iris', 'Kreis auf'], ['glitch', 'Störung'], ['flicker', 'Flackern'], ['flash', 'Aufblitzen'], ['fade', 'Fade'], ['none', 'Keine']];
export const ANIM_LOOP = [
  ['none', 'Keine'], ['wiggle', 'Wackeln'], ['float', 'Schweben'], ['pulse', 'Pulsieren'], ['heartbeat', 'Herzschlag'], ['bounce', 'Hüpfen'], ['jelly', 'Wackelpudding'],
  ['swing', 'Pendeln'], ['sway', 'Wiegen'], ['tada', 'Tada'], ['nod', 'Nicken'], ['poke', 'Zeigen'], ['shake', 'Zittern'], ['rotate', 'Kreisen'], ['coin', 'Münze'], ['orbit', 'Umkreisen'],
  ['blink', 'Blinken'], ['glow', 'Aufleuchten'], ['rainbow', 'Regenbogen'], ['glitch', 'Störung']];
export const ANIM_OUT = [
  ['fade', 'Fade'], ['pop', 'Pop'], ['zoom', 'Wegzoomen'], ['spin', 'Wegdrehen'], ['drop', 'Runterfallen'], ['fly-left', 'Nach links'], ['fly-right', 'Nach rechts'],
  ['fly-top', 'Nach oben'], ['fly-bottom', 'Nach unten'], ['flip', 'Umklappen'], ['fold', 'Zuklappen'], ['blur', 'Verschwimmen'], ['wipe', 'Zudecken'], ['iris', 'Kreis zu'], ['glitch', 'Störung'], ['none', 'Keine']];
// Kamerafahrten für ganze Clips der Hauptspur
export const CAMERA = [
  ['none', 'Keine'], ['in', 'Reinzoomen'], ['out', 'Rauszoomen'], ['punch', 'Ranspringen'], ['left', 'Nach links'], ['right', 'Nach rechts'], ['up', 'Nach oben'], ['down', 'Nach unten'],
  ['hand', 'Handkamera'], ['sway', 'Schaukeln'], ['beat', 'Im Takt'], ['shake', 'Beben']];

const clamp = { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' };

// Ein- und Ausblenden je max. 0,2 s; bei sehr kurzen Clips kürzer (Stützstellen müssen streng steigen).
export function fade(frame, total, fps) {
  const len = Math.min(Math.round(0.2 * fps), Math.floor((total - 1) / 2));
  if (len < 1) return 1;
  return interpolate(frame, [0, len, total - len, total], [0, 1, 1, 0], clamp);
}

const PI2 = Math.PI * 2;
// Unregelmäßig wirkend, aber fest: gleicher Frame = gleicher Wert
const jump = (n, k) => { const x = Math.sin(n * 127.1 + k * 311.7) * 43758.5453; return x - Math.floor(x); };
const outBounce = (p) => {
  const n = 7.5625, d = 2.75;
  if (p < 1 / d) return n * p * p;
  if (p < 2 / d) return n * (p -= 1.5 / d) * p + 0.75;
  if (p < 2.5 / d) return n * (p -= 2.25 / d) * p + 0.9375;
  return n * (p -= 2.625 / d) * p + 0.984375;
};
const outCubic = (p) => 1 - (1 - p) ** 3;

// speedIn / speedLoop: Tempo-Regler (1 = normal), loopAmount: Stärke der Dauerbewegung
export function overlayAnim(clip, realFrame, fps, width, height) {
  const total = Math.max(1, Math.round(clip.duration * fps));
  const a = { scale: 1, sx: 1, sy: 1, tx: 0, ty: 0, rotate: 0, rx: 0, ry: 0, skew: 0, opacity: 1, blur: 0, bright: 1, hue: 0, clip: null };
  const animIn = clip.animIn ?? 'pop';
  const frame = realFrame * (clip.speedIn ?? 1);
  const ramp = (sec) => interpolate(frame, [0, sec * fps], [0, 1], clamp);
  const sp = (damping, stiffness, mass = 1) => spring({ frame, fps, config: { damping, stiffness, mass } });

  if (animIn.startsWith('fly')) {
    const p = sp(16, 120);
    if (animIn === 'fly-top') a.ty -= height * 0.9 * (1 - p);
    else if (animIn === 'fly-bottom') a.ty += height * 0.9 * (1 - p);
    else a.tx += (animIn === 'fly-left' ? -1 : 1) * width * (1 - p);
    if (clip.motionBlur !== false) a.blur = Math.max(0, 1 - p) * width * 0.02;
  } else switch (animIn) {
    // federnder Scale-Bounce: schießt über 1 hinaus und schwingt zurück
    case 'pop': a.scale *= sp(9, 190, 0.6); break;
    case 'slam': {
      // von groß auf Normalgröße knallen, dann kurzer Wackler beim Aufschlag
      const p = ramp(0.16);
      a.scale *= 1 + (1 - p) * (1 - p) * 1.6;
      a.opacity *= ramp(0.05);
      const hit = frame - 0.16 * fps;
      if (hit > 0) a.rotate += Math.sin(hit * 1.7) * 6 * Math.exp(-hit / (0.08 * fps));
      break;
    }
    case 'spin': { const p = sp(13, 140); a.scale *= p; a.rotate += (1 - p) * -200; break; }
    case 'zoom': { const p = outCubic(ramp(0.45)); a.scale *= 0.4 + 0.6 * p; a.opacity *= ramp(0.25); break; }
    case 'shrink': { const p = outCubic(ramp(0.45)); a.scale *= 2.2 - 1.2 * p; a.opacity *= ramp(0.25); a.blur = (1 - p) * width * 0.012; break; }
    case 'bounce': { const p = ramp(0.8); a.ty -= height * 0.16 * (1 - outBounce(p)); a.opacity *= ramp(0.12); break; }
    case 'drop': {
      const p = outBounce(ramp(0.85));
      a.ty -= height * 0.85 * (1 - p);
      const land = Math.max(0, 1 - Math.abs(ramp(0.85) - 0.37) / 0.09); // beim ersten Aufprall kurz plattgedrückt
      a.sx *= 1 + 0.16 * land; a.sy *= 1 - 0.2 * land;
      break;
    }
    case 'elastic': { const t = frame / fps, k = Math.exp(-t * 5) * Math.cos(t * 22); a.sx *= Math.max(0.01, 1 - k); a.sy *= Math.max(0.01, 1 - Math.exp(-t * 5) * Math.cos(t * 22 + 0.9)); a.opacity *= ramp(0.08); break; }
    case 'roll': { const p = sp(18, 90); a.tx -= width * 0.9 * (1 - p); a.rotate -= 420 * (1 - p); break; }
    case 'swing': { const t = frame / fps; a.rotate += 38 * Math.exp(-t * 3.2) * Math.cos(t * 9); a.opacity *= ramp(0.12); break; }
    case 'flip': { const p = sp(13, 110); a.ry += 90 * (1 - p); a.opacity *= ramp(0.08); break; }
    case 'flip-x': { const p = sp(13, 110); a.rx -= 90 * (1 - p); a.opacity *= ramp(0.08); break; }
    case 'unfold': a.sy *= Math.max(0.01, sp(12, 150, 0.7)); break;
    case 'stamp': { const p = ramp(0.14); a.scale *= 2.6 - 1.6 * p * p; a.rotate += -14 * (1 - p); a.opacity *= ramp(0.1); if (p === 1) a.scale *= 1 - 0.07 * Math.exp(-(frame / fps - 0.14) * 16); break; }
    case 'rise': { const p = outCubic(ramp(0.55)); a.ty += height * 0.05 * (1 - p); a.opacity *= p; break; }
    case 'blur': { const p = outCubic(ramp(0.5)); a.blur = (1 - p) * width * 0.035; a.opacity *= ramp(0.35); a.scale *= 1.08 - 0.08 * p; break; }
    case 'wipe': { const p = outCubic(ramp(0.45)); if (p < 1) a.clip = `inset(-20% ${((1 - p) * 120 - 20).toFixed(2)}% -20% -20%)`; break; }
    case 'wipe-up': { const p = outCubic(ramp(0.45)); if (p < 1) a.clip = `inset(${((1 - p) * 120 - 20).toFixed(2)}% -20% -20% -20%)`; break; }
    case 'iris': { const p = outCubic(ramp(0.5)); if (p < 1) a.clip = `circle(${(p * 90).toFixed(2)}% at 50% 50%)`; break; }
    case 'glitch': {
      const left = 1 - ramp(0.45), n = Math.floor(frame / 2);
      if (left > 0) { a.tx += (jump(n, 1) - 0.5) * width * 0.12 * left; a.skew += (jump(n, 2) - 0.5) * 40 * left; a.hue += (jump(n, 3) - 0.5) * 240 * left; a.opacity *= jump(n, 4) < 0.25 * left ? 0.15 : 1; }
      break;
    }
    case 'flicker': { const p = ramp(0.6), n = Math.floor(frame / 2); if (p < 1) { a.opacity *= jump(n, 5) < p + 0.15 ? 1 : 0.12; a.bright *= 1 + (1 - p) * 0.6; } break; }
    case 'flash': { const p = ramp(0.35); a.bright *= 1 + 5 * (1 - p) ** 2; a.opacity *= ramp(0.05); a.scale *= 1 + 0.12 * (1 - p); break; }
    case 'fade': a.opacity *= ramp(0.3); break;
  }

  const s = (realFrame / fps) * (clip.speedLoop ?? 1);
  const k = clip.loopAmount ?? 1;
  const wave = (hz) => Math.sin(s * PI2 * hz);
  switch (clip.animLoop) {
    case 'wiggle': a.rotate += wave(1.3) * 7 * k; break;
    case 'float': a.ty += wave(0.5) * height * 0.012 * k; break;
    case 'shake': a.tx += Math.sin(s * 95) * width * 0.008 * k; a.ty += Math.cos(s * 71) * height * 0.004 * k; break;
    case 'pulse': a.scale *= 1 + wave(1.5) * 0.06 * k; break;
    case 'rotate': a.rotate += s * 60 * k; break;
    case 'heartbeat': { const t = (s * 1.1) % 1; a.scale *= 1 + k * (0.16 * Math.exp(-(((t - 0.12) / 0.06) ** 2)) + 0.1 * Math.exp(-(((t - 0.34) / 0.07) ** 2))); break; }
    case 'bounce': { const h = Math.abs(wave(0.8)); a.ty -= h * height * 0.028 * k; const flat = Math.max(0, 1 - h * 5); a.sx *= 1 + 0.08 * flat * k; a.sy *= 1 - 0.1 * flat * k; break; }
    case 'jelly': { const w = wave(1.6) * 0.07 * k; a.sx *= 1 + w; a.sy *= 1 - w; break; }
    case 'swing': a.rotate += wave(0.7) * 14 * k; a.tx += wave(0.7) * width * 0.008 * k; break;
    case 'sway': a.skew += wave(0.6) * 7 * k; break;
    case 'tada': { const t = s % 1.6; if (t < 0.7) { const e = Math.sin((t / 0.7) * Math.PI); a.scale *= 1 + 0.12 * e * k; a.rotate += Math.sin(t * 42) * 6 * e * k; } break; }
    case 'nod': a.ty += wave(1.1) * height * 0.008 * k; a.rx += wave(1.1) * 18 * k; break;
    case 'poke': { const t = (1 - Math.cos(s * PI2 * 1.4)) / 2, r = ((clip.rotation ?? 0) * Math.PI) / 180; a.tx += Math.cos(r) * t * width * 0.03 * k * (clip.flip ? -1 : 1); a.ty += Math.sin(r) * t * width * 0.03 * k * (clip.flip ? -1 : 1); break; }
    case 'coin': a.ry += s * 200 * k; break;
    case 'orbit': a.tx += Math.cos(s * PI2 * 0.5) * width * 0.03 * k; a.ty += Math.sin(s * PI2 * 0.5) * width * 0.03 * k; break;
    case 'blink': a.opacity *= wave(1.2) > -0.3 ? 1 : Math.max(0, 1 - 0.85 * k); break;
    case 'glow': a.bright *= 1 + (0.5 + wave(0.9) * 0.5) * 0.45 * k; break;
    case 'rainbow': a.hue += s * 140 * k; break;
    case 'glitch': { const n = Math.floor(s * 12); if (jump(n, 7) < 0.28) { a.tx += (jump(n, 8) - 0.5) * width * 0.05 * k; a.skew += (jump(n, 9) - 0.5) * 24 * k; a.hue += (jump(n, 10) - 0.5) * 200 * k; } break; }
  }

  const animOut = clip.animOut ?? 'fade';
  const outLen = Math.min(Math.round((['fade', 'pop'].includes(animOut) ? 0.25 : 0.4) * fps), Math.floor(total / 2));
  const q = outLen > 0 ? interpolate(realFrame, [total - outLen, total], [0, 1], clamp) : 0;
  if (q > 0) {
    const e = q * q; // zieht an
    if (animOut.startsWith('fly')) {
      if (animOut === 'fly-top') a.ty -= height * e; else if (animOut === 'fly-bottom') a.ty += height * e;
      else a.tx += (animOut === 'fly-left' ? -1 : 1) * width * 1.1 * e;
      if (clip.motionBlur !== false) a.blur = Math.max(a.blur, e * width * 0.02);
    } else switch (animOut) {
      case 'fade': a.opacity *= 1 - q; break;
      case 'pop': a.scale *= 1 - q; break;
      case 'zoom': a.scale *= 1 + 1.4 * e; a.opacity *= 1 - q; break;
      case 'spin': a.scale *= 1 - e; a.rotate += 240 * e; break;
      case 'drop': a.ty += height * 1.1 * e; a.rotate += 35 * e; break;
      case 'flip': a.ry += 90 * e; break;
      case 'fold': a.sy *= Math.max(0.01, 1 - e); break;
      case 'blur': a.blur = Math.max(a.blur, q * width * 0.035); a.opacity *= 1 - q; break;
      case 'wipe': a.clip = `inset(-20% -20% -20% ${(e * 140 - 20).toFixed(2)}%)`; break;
      case 'iris': a.clip = `circle(${((1 - q) * 90).toFixed(2)}% at 50% 50%)`; break;
      case 'glitch': { const n = Math.floor(realFrame / 2); a.tx += (jump(n, 1) - 0.5) * width * 0.14 * q; a.skew += (jump(n, 2) - 0.5) * 40 * q; a.hue += (jump(n, 3) - 0.5) * 240 * q; a.opacity *= jump(n, 4) < q * 0.8 ? 0.1 : 1; break; }
    }
  }
  return a;
}

// Fertige CSS-Werte aus overlayAnim; turn = feste Drehung des Clips
export const animTransform = (a, turn = 0) => [
  `translate(-50%, -50%) translate(${a.tx}px, ${a.ty}px)`, a.rx || a.ry ? 'perspective(1400px)' : '', `rotate(${turn + a.rotate}deg)`,
  a.rx ? `rotateX(${a.rx}deg)` : '', a.ry ? `rotateY(${a.ry}deg)` : '', a.skew ? `skewX(${a.skew}deg)` : '',
  a.sx !== 1 || a.sy !== 1 ? `scale(${a.scale * a.sx}, ${a.scale * a.sy})` : `scale(${a.scale})`,
].filter(Boolean).join(' ');
export const animFilters = (a) => [a.blur > 0.3 && `blur(${a.blur}px)`, a.bright !== 1 && `brightness(${a.bright.toFixed(3)})`, a.hue && `hue-rotate(${a.hue.toFixed(1)}deg)`].filter(Boolean);

// Kamerafahrt: immer so weit vergrößert, dass am Rand nie Schwarz erscheint
export function cameraMove(clip, frame, fps) {
  const type = clip.camera, k = clip.cameraAmount ?? 1;
  if (!type || type === 'none') return null;
  const t = frame / fps, p = Math.min(1, Math.max(0, t / Math.max(0.1, clip.duration)));
  const e = p * p * (3 - 2 * p);
  const wave = (hz, o = 0) => Math.sin(t * PI2 * hz + o);
  // z = Vergrößerung, x/y = Verschiebung in % des Bildes (höchstens (z-1)*50), r = Drehung
  let z = 1, x = 0, y = 0, r = 0;
  switch (type) {
    case 'in': z = 1 + 0.18 * k * p; break;
    case 'out': z = 1 + 0.18 * k * (1 - p); break;
    case 'punch': z = 1 + 0.2 * k * Math.min(1, outCubic(Math.min(1, t / 0.18))); break;
    case 'left': case 'right': case 'up': case 'down': {
      z = 1 + 0.16 * k;
      const d = (z - 1) * 50 * (1 - 2 * e);
      if (type === 'left' || type === 'right') x = type === 'left' ? -d : d; else y = type === 'up' ? -d : d;
      break;
    }
    case 'hand': z = 1 + 0.06 * k; x = (wave(0.31) + 0.5 * wave(0.83, 1)) * 1.3 * k; y = (wave(0.37, 2) + 0.5 * wave(0.71, 3)) * 1.3 * k; r = wave(0.23, 1) * 0.5 * k; break;
    case 'sway': z = 1 + 0.09 * k; r = wave(0.35) * 1.8 * k; x = wave(0.35) * 1.2 * k; break;
    case 'beat': z = 1 + 0.09 * k * Math.exp(-((t * 2) % 1) * 5); break; // 120 Schläge pro Minute
    case 'shake': z = 1 + 0.07 * k; x = Math.sin(t * 83) * 1.4 * k; y = Math.cos(t * 67) * 1.4 * k; r = Math.sin(t * 59) * 0.5 * k; break;
  }
  return `translate(${x.toFixed(4)}%, ${y.toFixed(4)}%) scale(${z.toFixed(5)}) rotate(${r.toFixed(4)}deg)`;
}

// Platzierungen für neue Sticker. "Über dem Kopf" geht von einer Person in der Bildmitte aus.
export const PLACEMENTS = {
  head: { label: 'Über dem Kopf', x: 50, y: 17, scale: 0.3 },
  center: { label: 'Mitte', x: 50, y: 45, scale: 0.5 },
  bottom: { label: 'Unten', x: 50, y: 70, scale: 0.42 },
};

export const placementFor = (key, format) => {
  const p = PLACEMENTS[key] ?? PLACEMENTS.head;
  return { x: p.x, y: p.y, scale: format === '16:9' ? p.scale * 0.5 : format === '1:1' ? p.scale * 0.8 : p.scale };
};

// Keyframes: Werte an Zeitpunkten (t in s ab Clip-Start), dazwischen weich interpoliert.
// Ohne Keyframes bleiben die festen Werte des Clips.
export const KEYED = ['x', 'y', 'scale', 'rotation', 'opacity', 'zoom', 'panX', 'panY'];
export const KEY_DEFAULTS = { x: 50, y: 50, scale: 0.5, rotation: 0, opacity: 1, zoom: 1, panX: 0, panY: 0 };
const ease = (p) => (p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2);

export function applyKeyframes(clip, t) {
  const kfs = clip.keyframes;
  if (!kfs?.length) return clip;
  const out = { ...clip };
  for (const k of KEYED) {
    const pts = kfs.filter((f) => f[k] !== undefined);
    if (!pts.length) continue;
    const next = pts.findIndex((f) => f.t > t);
    if (next === 0) out[k] = pts[0][k];
    else if (next === -1) out[k] = pts[pts.length - 1][k];
    else {
      const a = pts[next - 1], b = pts[next];
      const p = (t - a.t) / (b.t - a.t);
      out[k] = a[k] + (b[k] - a[k]) * (b.lin ? p : ease(p)); // lin: aufgenommene Bewegung
    }
  }
  return out;
}
