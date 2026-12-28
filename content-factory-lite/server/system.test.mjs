import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { unzip, zip } from './system.js';

test('ZIP packen und entpacken, auch mit Umlauten', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cf-zip-')), to = path.join(dir, 'zurück');
  try {
    fs.mkdirSync(path.join(dir, 'Aktuell', 'Töne'), { recursive: true }); fs.mkdirSync(to);
    fs.writeFileSync(path.join(dir, 'Aktuell', 'Töne', 'Größe Ä.txt'), 'hallo');
    await zip(dir, 'a.zip', 'Aktuell');
    await unzip(path.join(dir, 'a.zip'), to);
    assert.equal(fs.readFileSync(path.join(to, 'Aktuell', 'Töne', 'Größe Ä.txt'), 'utf8'), 'hallo');
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});
