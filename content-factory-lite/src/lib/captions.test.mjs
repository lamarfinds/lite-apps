// node --test src/lib/captions.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { chunkWords, flattenCaptions, retext, toSrt, wordsForClip } from './captions.js';

const base = { id: (() => { let n = 0; return () => `c${n++}`; })(), track: 'subtitle', kind: 'caption' };
// 40 Wörter, teils dicht hintereinander, mit Satzzeichen und Pausen
const words = Array.from({ length: 40 }, (_, i) => {
  const t = i * 0.22 + (i > 20 ? 1 : 0);
  return { w: i % 7 === 6 ? `wort${i},` : `wort${i}`, t, e: t + 0.18 };
});

test('Einblendungen überlappen nie und kein Wort geht verloren', () => {
  for (const max of [1, 2, 3, 4, 6]) {
    const caps = chunkWords(words, max, base);
    assert.equal(caps.flatMap((c) => c.words).length, words.length);
    for (let i = 1; i < caps.length; i++) assert.ok(caps[i - 1].start + caps[i - 1].duration <= caps[i].start + 1e-9, `max ${max}, Clip ${i}`);
    for (const c of caps) { assert.ok(c.words.length <= max); assert.ok(c.duration > 0); }
  }
});

test('Satzzeichen beenden eine Einblendung, Pause > 0,45 s auch', () => {
  const caps = chunkWords(words, 6, base);
  assert.ok(caps.every((c) => !c.text.slice(0, -1).includes(',')));
  assert.ok(caps.some((c) => c.words[0].w === 'wort21'));
});

test('Korrekturen überleben das Neu-Aufteilen', () => {
  const caps = chunkWords(words, 3, base);
  caps[0] = { ...caps[0], ...retext(caps[0], 'Hallo Welt jetzt') };
  const again = chunkWords(flattenCaptions(caps), 5, base);
  assert.equal(again[0].words[0].w, 'Hallo');
  assert.equal(again.flatMap((c) => c.words).length, words.length);
});

test('Getrimmter Video-Clip: nur sichtbare Wörter, auf die Timeline verschoben', () => {
  const tr = [{ w: 'a', s: 1, e: 1.2 }, { w: 'b', s: 5, e: 5.3 }, { w: 'c', s: 9, e: 9.2 }];
  const r = wordsForClip(tr, { start: 10, trimStart: 4, duration: 3 });
  assert.deepEqual(r.map((w) => w.w), ['b']);
  assert.equal(r[0].t, 11);
});

test('Letzter Untertitel endet mit dem Video, nicht 0,4 s danach (sonst schwarze Bilder im Export)', () => {
  const transcript = [{ w: 'so', s: 5.0, e: 5.4 }, { w: 'geht', s: 6.5, e: 7.3 }];
  const clip = { start: 0, trimStart: 0, duration: 7 };
  const caps = chunkWords(wordsForClip(transcript, clip), 3, base);
  const last = caps.at(-1);
  assert.ok(last.start + last.duration <= 7 + 1e-9, `endet bei ${last.start + last.duration}`);
  const again = chunkWords(flattenCaptions(caps), 1, base); // Neu-Aufteilen darf es nicht wieder verlängern
  assert.ok(again.at(-1).start + again.at(-1).duration <= 7 + 1e-9);
});

test('SRT-Datei: Zeiten mit Komma, nach Beginn sortiert, nur Untertitel', () => {
  const srt = toSrt([{ kind: 'caption', start: 3661.5, duration: 1, text: 'Zweiter' }, { kind: 'text', start: 0, duration: 1, text: 'Nein' }, { kind: 'caption', start: 0.04, duration: 1.2, text: 'Hallo du' }]);
  assert.equal(srt, '1\n00:00:00,040 --> 00:00:01,240\nHallo du\n\n2\n01:01:01,500 --> 01:01:02,500\nZweiter\n');
});
