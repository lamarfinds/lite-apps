// node --test src/remotion/animations.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { ANIM_IN, ANIM_LOOP, ANIM_OUT, CAMERA, cameraMove, fade, applyKeyframes, overlayAnim } from './animations.js';

test('Keyframes: vorher, dazwischen, danach', () => {
  const clip = { x: 10, y: 20, scale: 0.5, keyframes: [{ t: 1, x: 0, y: 0 }, { t: 3, x: 100, y: 50 }] };
  assert.equal(applyKeyframes(clip, 0).x, 0);
  assert.equal(applyKeyframes(clip, 2).x, 50); // Mitte der Ease-Kurve
  assert.equal(applyKeyframes(clip, 5).y, 50);
  assert.equal(applyKeyframes(clip, 2).scale, 0.5); // nicht animiert -> fester Wert
  assert.equal(applyKeyframes({ x: 7 }, 1).x, 7);
});

test('fade: auch sehr kurze Clips (Blitz, 1–12 Frames) werfen nicht', () => {
  for (let total = 1; total <= 40; total++) for (let f = 0; f < total; f++) {
    const v = fade(f, total, 30);
    assert.ok(v >= 0 && v <= 1, `total ${total} frame ${f}`);
  }
  assert.equal(fade(0, 60, 30), 0);
  assert.equal(fade(30, 60, 30), 1);
});

test('Alle Animationen: endliche Werte in jedem Frame, nach dem Einblenden steht der Clip still, am Ende ist er weg', () => {
  const calm = { scale: 1, sx: 1, sy: 1, tx: 0, ty: 0, rotate: 0, rx: 0, ry: 0, skew: 0, opacity: 1, bright: 1, hue: 0 };
  const run = (c, f) => overlayAnim({ duration: 5, animIn: 'none', animOut: 'none', ...c }, f, 30, 1080, 1920);
  for (const [k] of ANIM_IN) {
    for (let f = 0; f < 150; f++) for (const v of Object.values(run({ animIn: k }, f))) assert.ok(v === null || typeof v === 'string' || Number.isFinite(v), `${k} ${f}`);
    const a = run({ animIn: k }, 100);
    for (const [n, v] of Object.entries(calm)) assert.ok(Math.abs(a[n] - v) < 0.02 * (n === 'tx' || n === 'ty' ? 100 : 1), `${k}: ${n} = ${a[n]}`);
    assert.equal(a.clip, null, k);
  }
  for (const [k] of ANIM_LOOP) for (let f = 0; f < 150; f++) for (const v of Object.values(run({ animLoop: k }, f))) assert.ok(v === null || Number.isFinite(v), k);
  for (const [k] of ANIM_OUT) assert.equal(run({ animOut: k }, 60).opacity, 1, k);
});

test('Kamerafahrt zeigt nie den Rand', () => {
  for (const [k] of CAMERA.slice(1)) for (const cameraAmount of [0.3, 1, 2]) for (let f = 0; f <= 90; f++) {
    const [x, y, z, r] = cameraMove({ camera: k, cameraAmount, duration: 3 }, f, 30).match(/-?[\d.]+(?=[%)d])/g).map(Number);
    // gedrehtes 9:16-Bild: Breite braucht am meisten Reserve
    const rad = Math.abs(r) * Math.PI / 180, need = Math.sin(rad) * (16 / 9) * 50 + Math.cos(rad) * 50;
    assert.ok(z * 50 - Math.max(Math.abs(x), Math.abs(y)) >= need - 0.02, `${k} ${cameraAmount} Frame ${f}: ${x} ${y} ${z} ${r}`);
  }
});
