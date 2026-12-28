// node --test src/state/edit.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { closeGaps, cutBeside, cutOverhang, cutRange, fitEnd, insertMain, moveMain, overhang, packRows, pausesIn, removeClips, setSpeed, splitClip, trimClip, settled } from './edit.js';

const v = (id, start, duration, x = {}) => ({ id, track: 'video', kind: 'video', start, duration, trimStart: 0, mediaDuration: 60, ...x });
const o = (id, start, duration, x = {}) => ({ id, track: 'overlay', kind: 'text', start, duration, trimStart: 0, ...x });
const cap = (id, start, words) => ({ id, track: 'subtitle', kind: 'caption', start, duration: 2, trimStart: 0, text: words.map((w) => w.w).join(' '), words });
const get = (p, id) => p.clips.find((c) => c.id === id);
const near = (a, b, m) => assert.ok(Math.abs(a - b) < 1e-3, `${m ?? ''} ${a} ≠ ${b}`);

test('Bereich herausschneiden: Video geteilt, Rest rückt nach, Musik bleibt, Quelle springt richtig', () => {
  const p = { clips: [v('a', 0, 10, { trimStart: 5 }), o('t', 8, 1), { ...v('m', 0, 20), track: 'music' }, { ...v('s', 4.5, 1), track: 'sfx' }] };
  const q = cutRange(p, 4, 6);
  const vids = q.clips.filter((c) => c.track === 'video');
  assert.equal(vids.length, 2);
  near(vids[0].duration, 4); near(vids[1].start, 4); near(vids[1].trimStart, 11); near(vids[1].duration, 4);
  near(get(q, 't').start, 6);
  near(get(q, 'm').duration, 20);
  near(get(q, 's').start, 4, 'Sound im entfernten Stück bleibt am Schnitt'); near(get(q, 's').duration, 1);
});

test('Text über dem Schnitt wird nur kürzer, ein Untertitel verliert die entfernten Wörter', () => {
  const q = cutRange({ clips: [o('t', 0, 10), cap('c', 4, [{ w: 'eins', s: 0, e: 0.4 }, { w: 'zwei', s: 1.2, e: 1.6 }])] }, 4.5, 5.1);
  near(get(q, 't').duration, 9.4);
  assert.deepEqual(q.clips.filter((c) => c.kind === 'caption').map((c) => c.text), ['eins', 'zwei']);
});

test('Hauptclip löschen: Lücke schließt sich, gesperrte Spur bleibt stehen', () => {
  const p = { tracks: { overlay: { locked: true } }, clips: [v('a', 0, 3), v('b', 3, 2), v('c', 5, 4), o('t', 6, 1)] };
  const q = removeClips(p, ['b'], true);
  near(get(q, 'c').start, 3); near(get(q, 't').start, 6);
  near(get(removeClips(p, ['b'], false), 'c').start, 5, 'ohne Magnet');
  assert.ok(get(removeClips(p, ['t'], true), 't'), 'gesperrt: nicht löschbar');
});

test('Trimmen mit Magnet: links und rechts bleiben Nachbarn dran, zurückziehen stellt alles wieder her', () => {
  const p = { clips: [v('a', 0, 4, { trimStart: 2 }), v('b', 4, 4), o('t', 5, 1)] };
  let q = trimClip(p, 'a', 'right', 3, true);
  near(get(q, 'a').duration, 3); near(get(q, 'b').start, 3); near(get(q, 't').start, 4);
  q = trimClip(p, 'a', 'left', 1, true);
  near(get(q, 'a').start, 0); near(get(q, 'a').trimStart, 3); near(get(q, 'b').start, 3);
  q = trimClip(p, 'a', 'left', -5, true);
  near(get(q, 'a').trimStart, 0, 'nicht vor den Anfang der Datei'); near(get(q, 'a').duration, 6); near(get(q, 'b').start, 6);
  near(trimClip({ clips: [v('x', 0, 5, { mediaDuration: 6, speed: 2, duration: 2 })] }, 'x', 'right', 99, false).clips[0].duration, 3, 'Tempo 2: 6 s Quelle = 3 s');
});

test('Tempo: Ausschnitt bleibt gleich, Untertitel und Folgendes ziehen mit', () => {
  const p = { clips: [v('a', 0, 4), v('b', 4, 2), cap('c', 2, [{ w: 'x', s: 0.4, e: 0.8 }]), o('t', 5, 1)] };
  const q = setSpeed(p, 'a', 2);
  near(get(q, 'a').duration, 2); near(get(q, 'b').start, 2); near(get(q, 'c').start, 1); near(get(q, 'c').words[0].s, 0.2); near(get(q, 't').start, 3);
  const back = setSpeed(q, 'a', 1);
  near(get(back, 'b').start, 4); near(get(back, 'c').words[0].s, 0.4);
  const [, b] = splitClip(get(q, 'a'), 0.5);
  near(b.trimStart, 1, 'halbe Sekunde bei Tempo 2 = 1 s Quelle');
});

test('Reihenfolge ändern nimmt mit, was auf dem Clip liegt', () => {
  const q = moveMain({ clips: [v('a', 0, 3), v('b', 3, 2), v('c', 5, 4), o('t', 5.5, 1)] }, 'c', 0.5);
  near(get(q, 'c').start, 0); near(get(q, 'a').start, 4); near(get(q, 'b').start, 7); near(get(q, 't').start, 0.5);
});

test('Einfügen an der nächsten Schnittkante und Lücken schließen', () => {
  const q = insertMain({ clips: [v('a', 0, 3), v('b', 3, 2)] }, [v('n', 0, 1.5)], 2.6);
  near(get(q, 'n').start, 3); near(get(q, 'b').start, 4.5);
  const g = closeGaps({ clips: [v('a', 1, 2), v('b', 5, 2), o('t', 5.5, 1)] });
  near(get(g, 'a').start, 0); near(get(g, 'b').start, 2); near(get(g, 't').start, 2.5);
});

test('Pausen: Abstand zu Wörtern, nur wo es leise ist, mit Tempo umgerechnet', () => {
  const words = [{ s: 0.1, e: 1 }, { s: 3, e: 4 }];
  assert.deepEqual(pausesIn(v('a', 10, 4), words, { min: 0.5, pad: 0.1 }), [[11.1, 12.9]]);
  assert.deepEqual(pausesIn(v('a', 10, 2, { speed: 2 }), words, { min: 0.5, pad: 0.1 }), [[10.55, 11.45]]);
  // Bei 2,5–3 s spricht noch jemand, den die Erkennung verpasst hat: dort wird nicht geschnitten
  const peaks = Array.from({ length: 200 }, (_, i) => { const t = i / 50; return (t > 0.1 && t < 1) || t > 2.5 ? 0.6 : 0.01; });
  const [[s, e]] = pausesIn(v('a', 0, 4), words, { min: 0.5, pad: 0.1, peaks });
  assert.ok(s >= 1.1 && e <= 2.54, `${s}–${e}`);
});

test('Neue Einblendungen verlängern das Video nicht: kürzen, am Ende nach vorn rücken, Abspann bleibt', () => {
  const p = { clips: [v('a', 0, 10)] };
  const at = (start) => fitEnd(p, [o('t', start, 2.5)])[0];
  near(at(3).duration, 2.5);
  near(at(8.5).start, 8.5); near(at(8.5).duration, 1.5);
  near(at(9.97).start, 7.5); near(at(9.97).duration, 2.5);
  near(at(12).start, 12, 'liegt schon hinter dem Video');
  near(fitEnd({ clips: [] }, [o('t', 0, 2.5)])[0].duration, 2.5, 'ohne Video');
  near(fitEnd(p, [{ ...v('s', 9.5, 3), track: 'sfx' }])[0].duration, 3, 'Sounds bleiben ganz');
});

test('Pfeil hoch/runter springt von Schnitt zu Schnitt', () => {
  const p = { clips: [v('a', 0, 3), v('b', 3, 2), o('t', 1, 1)] };
  near(cutBeside(p, 0, 1), 3); near(cutBeside(p, 3, 1), 5); near(cutBeside(p, 5, 1), 5);
  near(cutBeside(p, 4, -1), 3); near(cutBeside(p, 3, -1), 0); near(cutBeside(p, 0, -1), 0);
});

test('Gleichzeitige Sounds liegen untereinander, gezogene weichen aus', () => {
  const c = [o('a', 0, 2), o('b', 1, 2), o('c', 2.5, 1)];
  const { row, n } = packRows(c);
  assert.deepEqual([row.get('a'), row.get('b'), row.get('c'), n], [0, 1, 0, 2]);
  assert.equal(packRows(c, ['a']).row.get('b'), 0);
  assert.equal(packRows([]).n, 1);
});
test('Angehaltene Vorschau zeigt eine neue Einblendung fertig statt unsichtbar, Bewegung bleibt an ihrer Stelle', () => {
  const s = settled({ kind: 'text', start: 2, duration: 3, animIn: 'pop', keyframes: [{ t: 0.5, x: 20 }] });
  assert.deepEqual([s.start, s.start + s.duration, s.start + s.keyframes[0].t], [1, 5, 2.5]);
  assert.equal(settled({ kind: 'video', start: 2, duration: 3, animIn: 'pop' }).start, 2); // sonst liefe der Film weiter
});
test('Einblendungen hinter dem Videoende: gemeldet und dort abgeschnitten, Sounds und Gesperrtes bleiben', () => {
  const p = { clips: [{ id: 'v', track: 'video', start: 0, duration: 4 }, { id: 'a', track: 'overlay', start: 1, duration: 8 }, { id: 'b', track: 'overlay', start: 6, duration: 1 }, { id: 's', track: 'sfx', start: 5, duration: 1 }] };
  assert.equal(overhang(p), 5);
  const q = cutOverhang(p);
  assert.deepEqual(q.clips.map((c) => [c.id, c.duration]), [['v', 4], ['a', 3], ['s', 1]]);
  assert.equal(overhang(q), 0);
  assert.equal(overhang({ ...p, tracks: { overlay: { locked: true } } }), 0);
  assert.equal(overhang({ clips: p.clips.slice(1) }), 0); // ohne Aufnahme gibt es kein Videoende
});
