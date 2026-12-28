// node --test src/remotion/look.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { FILTERS, colorMatrix, gradeOf, toneCurve } from './grade.js';
import { TRANSITIONS, transitionPairs, transitionStyle } from './transitions.js';
import { duckAt, speechRanges, volumeOf } from './sound.js';

const apply = (m, [r, g, b]) => [0, 5, 10].map((i) => m[i] * r + m[i + 1] * g + m[i + 2] * b + m[i + 4]);

test('Farbe: ohne Einstellung kein Filter, S/W ergibt Grau, warm hebt Rot über Blau', () => {
  assert.equal(gradeOf({}), null);
  assert.equal(gradeOf({ filter: 'warm', filterAmount: 0 }), null);
  const [r, g, b] = apply(colorMatrix({ saturation: -1 }), [0.9, 0.2, 0.4]);
  assert.ok(Math.abs(r - g) < 0.002 && Math.abs(g - b) < 0.002);
  const w = apply(colorMatrix(gradeOf({ filter: 'warm' })), [0.5, 0.5, 0.5]);
  assert.ok(w[0] > w[2]);
  assert.ok(Math.abs(apply(colorMatrix({ contrast: 0.8 }), [0.5, 0.5, 0.5])[0] - 0.5) < 0.002, 'Mittelgrau bleibt');
  for (const f of Object.values(FILTERS)) for (const x of colorMatrix(f)) assert.ok(Number.isFinite(x));
});

test('Tonkurve steigt immer an und lässt Schwarz und Weiß stehen', () => {
  for (const s of [-1, 1]) for (const h of [-1, 1]) {
    const c = toneCurve({ shadows: s, highlights: h });
    assert.equal(c[0], 0); assert.equal(c.at(-1), 1);
    c.forEach((y, i) => i && assert.ok(y >= c[i - 1]));
  }
});

test('Übergänge: am Ende steht der neue Clip unverändert, nur bei Nachbarn aktiv', () => {
  for (const type of Object.keys(TRANSITIONS)) {
    const end = transitionStyle(type, 1, 'in');
    assert.equal(end.opacity ?? 1, 1, type);
    assert.ok(!(end.blur > 1e-6), type);
    assert.ok(!(end.flash > 1e-6), type);
    const start = transitionStyle(type, 0, 'out');
    assert.equal(start.opacity ?? 1, 1, type);
  }
  const a = { id: 'a', start: 0, duration: 2 }, b = { id: 'b', start: 2, duration: 2, trans: { type: 'fade', d: 0.5 } };
  assert.deepEqual(transitionPairs([a, b], 30).get('a').out, { type: 'fade', d: 0.5 });
  assert.equal(transitionPairs([a, { ...b, start: 2.5 }], 30).size, 0);
});

test('Ton: Fades, Musik unter Sprache leiser, danach wieder voll', () => {
  assert.equal(volumeOf({ volume: 0.8, duration: 4 }, { fps: 30 }), 0.8);
  const f = volumeOf({ volume: 1, duration: 4, start: 0, fadeIn: 1, fadeOut: 1 }, { fps: 30 });
  assert.equal(f(0), 0); assert.equal(f(15), 0.5); assert.equal(f(60), 1); assert.equal(f(105), 0.5);
  const r = speechRanges({ clips: [{ kind: 'caption', start: 2, duration: 1 }, { kind: 'caption', start: 3.2, duration: 1 }] });
  assert.deepEqual(r, [[2, 4.2]]);
  assert.equal(duckAt(r, 0, 0.25), 1); assert.equal(duckAt(r, 3, 0.25), 0.25); assert.equal(duckAt(r, 6, 0.25), 1);
});
