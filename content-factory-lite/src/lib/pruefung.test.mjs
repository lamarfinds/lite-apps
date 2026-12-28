import test from 'node:test';
import assert from 'node:assert/strict';
import { pruefeProjekt } from './pruefung.js';
import { pruefeVideo } from './recht.js';

const code = (more) => ({ kind: 'graphic', variant: 'lfCode', track: 'overlay', start: 0, zahl: '40', text: 'auf den Versand', code: 'DEINCODE', note: 'Werbung', ...more });
const ids = (l) => l.map((f) => f.id);
test('Rabattcode braucht „Werbung“, und zwar am Anfang', () => {
  assert.deepEqual(ids(pruefeProjekt({ clips: [code()] })), []);
  const ohne = pruefeProjekt({ clips: [code({ note: '' })] });
  assert.deepEqual([ohne[0].id, ohne[0].stufe], ['werbung', 'rot']);
  const spaet = pruefeProjekt({ clips: [code({ start: 9 })] });
  assert.deepEqual([spaet[0].id, spaet[0].stufe], ['werbung', 'gelb']);
  assert.deepEqual(ids(pruefeProjekt({ clips: [code({ note: '' })], tracks: { overlay: { hidden: true } } })), []); // ausgeblendet
});
test('Texte, Untertitel und Preise', () => {
  assert.ok(ids(pruefeProjekt({ clips: [{ kind: 'text', name: '*1:1* Reps', start: 0 }] })).includes('nachbau'));
  assert.ok(ids(pruefeProjekt({ clips: [{ kind: 'caption', text: 'komplett zollfrei', start: 0 }] })).includes('zollfrei'));
  assert.ok(ids(pruefeProjekt({ clips: [{ kind: 'graphic', variant: 'price', text: '20 €', old: '40 €', start: 0 }] })).includes('preis'));
  assert.ok(ids(pruefeProjekt({ clips: [{ kind: 'graphic', variant: 'rating', text: '4.8', title: '', start: 0 }] })).includes('stimmen'));
});
test('Fremdes aus dem Internet', () => {
  const clip = { kind: 'video', src: '/media/ab12.mp4', name: 'Clip.mp4', start: 0 }, ton = { kind: 'audio', track: 'music', src: '/library/sounds/Eigene/Lied%20%C3%9Cbung.m4a', name: 'Lied Übung', start: 0 };
  assert.deepEqual(ids(pruefeProjekt({ clips: [clip] }, [{ url: '/media/ab12.mp4' }])), []);
  assert.deepEqual(ids(pruefeProjekt({ clips: [clip] }, [{ url: '/media/ab12.mp4', herkunft: { url: 'x' } }])), ['fremd']);
  assert.deepEqual(ids(pruefeProjekt({ clips: [ton] }, [], { 'Lied Übung.m4a': { eigen: false } })), ['fremd']);
  assert.deepEqual(ids(pruefeProjekt({ clips: [ton] }, [], { 'Lied Übung.m4a': { eigen: true } })), []);
});
test('Beitragstext', () => {
  assert.ok(ids(pruefeVideo({ texte: [{ t: 'Code DEINCODE im Profil', von: 0 }] })).includes('werbung'));
  assert.deepEqual(pruefeVideo({ texte: [{ t: 'Werbung · Code DEINCODE im Profil', von: 0 }] }), []);
});
