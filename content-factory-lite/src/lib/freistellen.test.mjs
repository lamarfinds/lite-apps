import test from 'node:test';
import assert from 'node:assert/strict';
import '../../public/freistellen.js';
const { seeds, segment, tidy, KEEP, OFF } = globalThis.Frei;

// Figur aus Flächen: Kopf (Haut), Jacke (hell), Hose (fast gleiche Farbe, dunkler Saum dazwischen)
const w = 120, h = 200, d = new Uint8ClampedArray(w * h * 4).fill(255), fg = new Uint8Array(w * h), part = new Uint8Array(w * h);
const rect = (x0, y0, x1, y1, c, p) => { for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) { const i = y * w + x; d.set([...c, 255], i * 4); fg[i] = 1; part[i] = p; } };
rect(48, 8, 72, 44, [150, 100, 80], 1);
rect(28, 44, 92, 130, [205, 205, 205], 2);
rect(28, 130, 92, 133, [25, 25, 25], 2);
rect(34, 133, 86, 200, [196, 196, 198], 3);
const box = { box: [0.42, 0.08, 0.16, 0.12], contour: [] };
const body = { neck_1_joint: [0.5, 0.22], left_shoulder_1_joint: [0.72, 0.26], right_shoulder_1_joint: [0.28, 0.26], left_upLeg_joint: [0.6, 0.66], right_upLeg_joint: [0.4, 0.66], root: [0.5, 0.66] };
const run = (t, strokes) => { const { s, off, id } = seeds(d, w, h, fg, t, strokes); return off ? tidy(segment(d, w, h, fg, s, id), fg, w, h) : fg; };
const share = (keep, p) => { let a = 0, b = 0; for (let i = 0; i < w * h; i++) if (part[i] === p) { b++; a += keep[i]; } return a / b; };

test('nur die Jacke bleibt, auch wenn Vision nur eine Hüfte findet', () => {
  const { left_upLeg_joint, ...one } = body, { root, ...single } = one;
  for (const b of [body, one, single]) {
    const k = run({ faces: [box], hands: [], bodies: [b] });
    assert.ok(share(k, 2) > 0.97, `Jacke ${share(k, 2)}`);
    assert.ok(share(k, 1) < 0.05, `Kopf ${share(k, 1)}`);
    assert.ok(share(k, 3) < 0.05, `Hose ${share(k, 3)}`);
  }
});
test('ohne erkannte Person bleibt alles, Striche schneiden weg und holen zurück', () => {
  const none = { faces: [], hands: [], bodies: [] };
  assert.ok(share(run({ ...none, faces: [box], bodies: [body] }, [{ v: KEEP, r: 0.03, p: [[0.4, 0.9], [0.6, 0.9]] }]), 3) > 0.9);
  const k = run({ ...none, bodies: [{ neck_1_joint: [0.5, 0.22] }] }, [{ v: OFF, r: 0.05, p: [[0.42, 0.1], [0.58, 0.1]] }]);
  assert.ok(share(k, 1) < 0.1 && share(k, 2) > 0.95, `${share(k, 1)} ${share(k, 2)}`);
});
