import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
// parseLink ohne die Oberfläche laden (die Datei bringt Symbole und Browser-Speicher mit)
const src = fs.readFileSync(new URL('./ziele.js', import.meta.url), 'utf8');
const { parseLink } = await import(`data:text/javascript,${encodeURIComponent(src.slice(src.indexOf('export function parseLink')))}`);
test('Links für Widgets und Kurzbefehle', () => {
  assert.deepEqual(parseLink('contentfactorylite://bibliothek'), { what: 'bibliothek', args: {} });
  assert.deepEqual(parseLink('contentfactorylite://Bibliothek/'), { what: 'bibliothek', args: {} });
  assert.deepEqual(parseLink('contentfactorylite://idee?text=Haul%20Januar&hook=Warte'), { what: 'idee', args: { text: 'Haul Januar', hook: 'Warte' } });
  assert.deepEqual(parseLink('?ziel=ctas'), { what: 'ctas', args: {} });
  assert.deepEqual(parseLink('?ziel=idee&text=Hallo'), { what: 'idee', args: { text: 'Hallo' } });
  assert.equal(parseLink('https://boese.example/x'), null);
});
