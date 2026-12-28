import test from 'node:test';
import assert from 'node:assert/strict';
import { formatChat, parseChat, visibleChat } from './chat.js';

test('Nachrichten: Antworten bleiben beim Speichern erhalten, alte Texte bleiben Nachrichten', () => {
  const t = 'bist du wach?\n↩ ja \n\n↩ ';
  assert.deepEqual(parseChat(t).map((m) => m.reply), [false, true, false, true]);
  assert.equal(formatChat(parseChat(t)), t); // auch halb getippte und leere Zeilen
  assert.deepEqual(visibleChat(t), [{ reply: false, text: 'bist du wach?' }, { reply: true, text: 'ja' }]);
  assert.ok(visibleChat('a\nb').every((m) => !m.reply));
});
