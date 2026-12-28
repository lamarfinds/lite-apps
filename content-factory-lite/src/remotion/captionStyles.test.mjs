// node --test src/remotion/captionStyles.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { CAPTION_STYLES, LOOK_KEYS, captionLook, lookOf, ownStyleProps, styleProps } from './captionStyles.js';

const pick = (l) => Object.fromEntries(LOOK_KEYS.map((k) => [k, l[k]]));
const plain = (o) => JSON.parse(JSON.stringify(o));

test('Eigene Werte am Clip gewinnen, leere Werte nicht', () => {
  const l = captionLook({ style: 'karaoke', stroke: 0.2, strokeColor: '#ff0000', pill: 'box', accent: null, color: undefined });
  assert.equal(l.stroke, 0.2);
  assert.equal(l.strokeColor, '#ff0000');
  assert.equal(l.pill, 'box');
  assert.equal(l.accent, CAPTION_STYLES.karaoke.accent);
  assert.equal(l.color, CAPTION_STYLES.karaoke.color);
});

test('Vorlage wählen setzt alle eigenen Änderungen zurück', () => {
  const custom = { style: 'karaoke', stroke: 0.3, pill: 'glass', anim: 'none', spacing: 0.2, font: 'Impact', fontUrl: null };
  const l = captionLook({ ...custom, ...styleProps('neon') });
  const neon = CAPTION_STYLES.neon;
  assert.deepEqual(pick(l), pick({ ...neon, accent2: neon.accent2 ?? neon.accent })); // Verlauf ohne zweite Farbe = Hervorhebung
});

test('Eigener Stil: speichern und anwenden ergibt genau denselben Look, samt Größe und Position', () => {
  const clip = { style: 'box', font: 'Impact', fontUrl: null, stroke: 0.05, strokeColor: '#00ff00', pill: 'none', anim: 'slide', spacing: 0.1, upper: false, scale: 1.3, y: 40 };
  const own = { id: 'x1', label: 'Mein Stil', ...plain(lookOf(clip)) };
  const applied = { ...clip, ...ownStyleProps(plain(own)) };
  assert.deepEqual(plain(pick(captionLook(applied))), plain(pick(captionLook(clip))));
  assert.equal(applied.scale, 1.3);
  assert.equal(applied.y, 40);
  assert.equal(applied.style, 'box');
});

test('Wortfarbe: Zahlen vor Warnwörtern vor Textfarbe, Satzzeichen egal', async () => {
  const { wordColorOf, isWarnWord } = await import('./captionStyles.js');
  const st = { color: '#fff', numColor: '#0f0', warnColor: '#f00' };
  assert.equal(wordColorOf('40%', st), '#0f0');
  assert.equal(wordColorOf('ACHTUNG!', st), '#f00');
  assert.equal(wordColorOf('Zoll,', st), '#f00');
  assert.equal(wordColorOf('jacke', st), '#fff');
  assert.equal(wordColorOf('achtung', { color: '#fff' }), '#fff'); // ohne Warnfarbe keine Sonderfarbe
  assert.ok(!isWarnWord('nichts'));
});
