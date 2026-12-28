// node --test src/state/store.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { splitClip, withLayers, layerCount } from './store.js';
import { applyKeyframes } from '../remotion/animations.js';

test('Schneiden teilt Keyframes: beide Hälften zeigen am Schnitt dasselbe, danach wie vorher', () => {
  const c = { id: 'a', start: 10, duration: 4, trimStart: 1, keyframes: [{ t: 0, x: 0, y: 50, scale: 0.5, rotation: 0, opacity: 1, zoom: 1 }, { t: 4, x: 100, y: 50, scale: 0.5, rotation: 0, opacity: 1, zoom: 1 }] };
  const [a, b] = splitClip(c, 1.5);
  assert.equal(a.duration, 1.5);
  assert.equal(b.start, 11.5);
  assert.equal(b.trimStart, 2.5);
  // Weiche Kurven lassen sich nicht exakt teilen; wichtig ist: kein Sprung am Schnitt, Anfang und Ende wie vorher
  for (const t of [0, 1.5]) assert.ok(Math.abs(applyKeyframes(a, t).x - applyKeyframes(c, t).x) < 1e-6, `links t=${t}`);
  for (const t of [0, 2.5]) assert.ok(Math.abs(applyKeyframes(b, t).x - applyKeyframes(c, t + 1.5).x) < 1e-6, `rechts t=${t}`);
});

test('Schneiden teilt Untertitel-Wörter und Text', () => {
  const c = { id: 'c', start: 2, duration: 2, text: 'eins zwei drei', words: [{ w: 'eins', s: 0, e: 0.4 }, { w: 'zwei', s: 0.6, e: 1 }, { w: 'drei', s: 1.2, e: 1.7 }] };
  const [a, b] = splitClip(c, 1.1);
  assert.equal(a.text, 'eins zwei');
  assert.equal(b.text, 'drei');
  assert.deepEqual(b.words[0], { w: 'drei', s: 0.1, e: 0.6 });
});

test('Clip ohne Keyframes und Wörter bleibt einfach', () => {
  const [a, b] = splitClip({ id: 'v', start: 0, duration: 5, trimStart: 0 }, 2);
  assert.equal(a.keyframes, undefined);
  assert.equal(b.words, undefined);
  assert.notEqual(a.id, b.id);
});

test('Ebenen: überlappende Einblendungen bekommen eigene Ebenen, freie Ebenen werden wiederverwendet', () => {
  const o = (id, start, duration, extra = {}) => ({ id, track: 'overlay', start, duration, ...extra });
  const p = withLayers({ clips: [{ id: 'v', track: 'video', start: 0, duration: 9 }, o('b', 1, 3), o('a', 0, 2), o('c', 5, 1), o('d', 1.5, 1, { layer: 0 })] });
  const L = Object.fromEntries(p.clips.map((c) => [c.id, c.layer]));
  assert.equal(L.v, undefined); // Video bekommt keine Ebene
  assert.equal(L.d, 0); // feste Ebene bleibt
  assert.equal(L.a, 1); // überschneidet d (0) → 1
  assert.equal(L.b, 2); // beginnt später, überschneidet a (1) und d (0) → 2, liegt also vorn
  assert.equal(L.c, 0); // frei → unterste
  assert.equal(layerCount(p), 3);
  assert.equal(layerCount({ clips: [], overlayLayers: 4 }), 4);
  const same = { clips: [o('x', 0, 1, { layer: 0 })] };
  assert.equal(withLayers(same), same); // nichts zu tun: gleiches Objekt (kein unnötiges Neuzeichnen)
});
