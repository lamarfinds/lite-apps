import test from 'node:test';
import assert from 'node:assert/strict';
import { helpFor } from './help.js';
// Kleinstes Element, das helpFor braucht
const el = (cls, name, title = '') => ({ title, textContent: name, matches: (s) => s.split(',').some((x) => x.trim() === cls), querySelector: () => null });
test('title gewinnt, bekannte Namen haben Text, unbekannte bekommen einen Ersatz', () => {
  assert.equal(helpFor(el('.effect-card', 'Blitz', 'Mein Text')).text, 'Mein Text');
  assert.match(helpFor(el('.effect-card', 'Geldregen')).text, /Geldscheine/);
  assert.match(helpFor(el('.effect-card', 'Ganz neuer Effekt')).text, /Zeitzeiger/);
  assert.equal(helpFor(el('.btn', 'constructor')), null);
  assert.equal(helpFor(el('.irgendwas', 'x')), null);
});
