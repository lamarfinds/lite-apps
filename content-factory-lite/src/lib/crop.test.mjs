import test from 'node:test';
import assert from 'node:assert/strict';
import { FULL, cropPatch, cropStyle, fitRatio, moveCrop, resizeCrop } from './crop.js';
import { withoutFile } from '../../server/fileRefs.js';
const inside = (c) => c.x >= -1e-9 && c.y >= -1e-9 && c.x + c.w <= 1 + 1e-9 && c.y + c.h <= 1 + 1e-9 && c.w > 0 && c.h > 0;

test('Rahmen bleibt mit jedem Griff im Bild und hält das Verhältnis', () => {
  for (const k of [null, 0.4, 1, 2.5]) for (const g of ['n', 's', 'e', 'w', 'ne', 'nw', 'se', 'sw']) for (const px of [-1, 0.1, 0.5, 0.9, 2]) for (const py of [-1, 0.2, 0.7, 2]) {
    const c = resizeCrop(k ? fitRatio({ x: 0.2, y: 0.3, w: 0.4, h: 0.4 }, k) : { x: 0.2, y: 0.3, w: 0.4, h: 0.4 }, g, px, py, k);
    assert.ok(inside(c), JSON.stringify([k, g, px, py, c]));
    if (k) assert.ok(Math.abs(c.w / c.h - k) < 1e-9);
  }
  assert.ok(inside(moveCrop({ x: 0.5, y: 0.5, w: 0.4, h: 0.4 }, 5, -5)));
});
test('Zuschneiden und Zurücksetzen landet wieder beim Anfang', () => {
  const clip = { scale: 0.5, aspect: 1.5 }, cut = { ...clip, ...cropPatch(clip, { x: 0.25, y: 0, w: 0.5, h: 1, a: 1.5 }) };
  assert.equal(cut.scale, 0.25); assert.equal(cut.aspect, 0.75);
  const back = cropPatch(cut, { ...FULL, a: 1.5 });
  assert.deepEqual([back.crop, back.aspect, back.scale], [undefined, 1.5, 0.5]);
  assert.equal(cropStyle(undefined), undefined);
  assert.equal(cropStyle({ x: 0.1, y: 0.2, w: 0.5, h: 0.5 }).objectViewBox, 'inset(20.0000% 40.0000% 30.0000% 10.0000%)');
});
test('Gelöschte Datei: Clip weg, aber Karte und Fläche bleiben ohne Bild', () => {
  const p = { clips: [{ id: 1, src: '/media/a.jpg' }, { id: 2, img: '/media/a.jpg', imgCrop: {} }, { id: 3, bgImage: '/media/a.jpg?1' }, { id: 4, src: '/media/b.jpg' }] };
  assert.deepEqual(withoutFile(p, '/media/a').clips, [{ id: 2 }, { id: 3 }, { id: 4, src: '/media/b.jpg' }]);
  assert.equal(withoutFile(p, '/media/x'), p);
});
