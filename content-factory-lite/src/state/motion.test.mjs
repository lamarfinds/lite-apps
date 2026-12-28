import test from 'node:test';
import assert from 'node:assert/strict';
import { applyKeyframes } from '../remotion/animations.js';
import { motionKeyframes, withMotion, withoutMotion } from './motion.js';
import { splitClip } from './edit.js';

const circle = Array.from({ length: 91 }, (_, i) => ({ t: i / 30, x: 50 + 30 * Math.cos(i / 15), y: 50 + 20 * Math.sin(i / 15), scale: 0.3 }));

test('Aufnahme folgt der gezogenen Linie mit wenigen Keyframes', () => {
  const kfs = motionKeyframes(circle);
  assert.ok(kfs.length < 40, `${kfs.length} Keyframes`);
  assert.ok(!('scale' in kfs[0]), 'Größe nur, wenn sie sich geändert hat');
  const clip = withMotion({ start: 0, duration: 3, x: 0, y: 0, scale: 0.3 }, kfs);
  for (const s of circle) { const c = applyKeyframes(clip, s.t); assert.ok(Math.hypot(c.x - s.x, c.y - s.y) < 1.2, `bei ${s.t}`); }
});

test('Stillhalten ergibt zwei Punkte, Größe wird mitgenommen', () => {
  assert.equal(motionKeyframes(circle.map((s) => ({ ...s, x: 40, y: 40 }))).length, 2);
  const grow = motionKeyframes(circle.map((s, i) => ({ ...s, x: 40, y: 40, scale: 0.2 + i / 300 })));
  assert.ok(Math.abs(grow.at(-1).scale - 0.5) < 0.01);
});

test('Aufnahme ersetzt nur ihre Werte im Zeitraum, lässt sich entfernen und teilen', () => {
  const clip = withMotion({ start: 0, duration: 3, x: 1, y: 1, rotation: 0, keyframes: [{ t: 1, x: 9, y: 9, rotation: 20 }, { t: 4, x: 8, y: 8 }] }, motionKeyframes(circle));
  assert.deepEqual(clip.keyframes.find((f) => f.rotation === 20), { t: 1, rotation: 20 });
  assert.ok(clip.keyframes.some((f) => f.t === 4 && f.x === 8));
  assert.equal(applyKeyframes(clip, 0.5).rotation, 20);
  const plain = withoutMotion(clip);
  assert.ok(!plain.keyframes.some((f) => f.lin) && Math.abs(plain.x - 80) < 0.01);
  const [a, b] = splitClip(clip, 1.5);
  const want = applyKeyframes(clip, 2.2);
  assert.ok(Math.abs(applyKeyframes(b, 0.7).x - want.x) < 0.3 && Math.abs(applyKeyframes(a, 1.4).x - applyKeyframes(clip, 1.4).x) < 0.3);
});
