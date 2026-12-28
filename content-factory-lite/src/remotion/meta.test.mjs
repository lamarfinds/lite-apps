// node --test src/remotion/meta.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { clipsEnd, projectDuration } from './meta.js';

test('Sounds und Musik verlängern das Video nicht (sonst schwarzer Schluss)', () => {
  const clips = [{ track: 'video', start: 0, duration: 10 }, { track: 'overlay', start: 9, duration: 1.5 }, { track: 'sfx', start: 9.5, duration: 3 }, { track: 'music', start: 0, duration: 60 }];
  assert.equal(projectDuration({ clips }), 10.5);
  assert.equal(clipsEnd({ clips }), 60);
  assert.equal(projectDuration({ clips: clips.slice(2) }), 60); // nur Ton: dann zählt er
  assert.equal(projectDuration({ clips: [] }), 0);
});
