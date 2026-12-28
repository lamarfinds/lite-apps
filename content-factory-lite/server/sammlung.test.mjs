// Bibliothek, Handy-Zugang und Werkzeuge mit einem echten Server in einem Wegwerf-Ordner.
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import { execFileSync, spawn } from 'node:child_process';
import { plan } from './werkzeuge.js';
import { deviceName } from './handy.js';
import { kindOf, niceName } from './sammlung.js';

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cf-test-')), PORT = 3190 + (process.pid % 400) * 2, FERN = PORT + 1;
const HOME = path.join(dir, 'home'), DATA = path.join(dir, 'daten'), base = `http://localhost:${PORT}`;
let server;

before(async () => {
  fs.mkdirSync(path.join(DATA, 'exports'), { recursive: true });
  execFileSync('ffmpeg', ['-y', '-v', 'error', '-f', 'lavfi', '-i', 'testsrc=s=640x360:r=25:d=2', '-f', 'lavfi', '-i', 'sine=d=2', '-shortest', '-pix_fmt', 'yuv420p', path.join(DATA, 'exports', '2026-12-27_mein-video_shorts.mp4')]);
  server = spawn(process.execPath, [path.join(import.meta.dirname, 'index.js')], { env: { ...process.env, HOME, USERPROFILE: HOME, CF_DATA_DIR: DATA, CF_CONFIG: path.join(dir, 'config', 'config.json'), CF_PORT: PORT, CF_HANDY_PORT: FERN }, stdio: ['ignore', 'pipe', 'inherit'] });
  for (let i = 0; i < 100; i++) { try { await fetch(`${base}/api/handy`); return; } catch { await new Promise((r) => setTimeout(r, 100)); } }
  throw new Error('Server startet nicht');
});
after(() => { server?.kill(); fs.rmSync(dir, { recursive: true, force: true }); });

const UI = { 'Sec-Fetch-Site': 'same-origin' }; // so wie die Oberfläche
const fetch = (url, o = {}) => globalThis.fetch(url, { ...o, headers: { ...UI, ...o.headers } });
const get = async (p) => (await fetch(base + p)).json();
const send = async (method, p, body) => { const r = await fetch(base + p, { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }); return { status: r.status, body: await r.json() }; };
// Anfrage wie vom Handy: eigener Anschluss, eigene Kopfzeilen
const fern = (p, { method = 'GET', headers = {}, body } = {}) => new Promise((ok, no) => {
  const r = http.request({ host: '127.0.0.1', port: FERN, path: p, method, headers: { Host: '192.168.0.5:3012', ...headers } }, (res) => { let t = ''; res.on('data', (d) => { t += d; }).on('end', () => ok({ status: res.statusCode, headers: res.headers, text: t })); });
  r.on('error', no); r.end(body);
});

test('Namen und Arten', () => {
  assert.equal(niceName('2026-12-27_mein-video_shorts.mp4'), 'mein-video');
  assert.equal(niceName('laden/aa11bb22cc33.jpg'), 'laden aa11bb22');
  assert.equal(niceName('123456.jpg'), 'Ohne Namen');
  assert.equal(kindOf('a.webm', true), 'animation');
  assert.equal(kindOf('a.webm'), 'video');
  assert.equal(kindOf('a.txt'), null);
});

test('Werkzeuge: Video kleiner, Ton heraus, bewegter Sticker', async () => {
  const [v] = (await get('/api/sammlung?quelle=erstellt')).items;
  const run = async (body) => {
    const { body: { id } } = await send('POST', '/api/werkzeug/video', { id: v.id, name: v.name, ...body });
    for (;;) { const job = await get(`/api/werkzeug/${id}`); if (job.status !== 'running') return job; await new Promise((r) => setTimeout(r, 80)); }
  };
  const [klein, ton, gif] = await Promise.all([run({ art: 'klein', mb: 3 }), run({ art: 'ton' }), run({ art: 'gif', von: 0.5, dauer: 1 })]);
  assert.deepEqual([klein.status, ton.status, gif.status], ['done', 'done', 'done'], JSON.stringify([klein, ton, gif]));
  assert.ok(klein.size < 3e6);
  assert.equal(ton.file, 'mein-video.m4a');
  assert.equal(gif.file, 'mein-video.gif');
  const p = plan({ duration: 60, width: 1080, height: 1920, hasAudio: true }, 8);
  assert.ok((p.video + p.audio) * 60 / 8000 < 8 && p.height <= 1920 && p.width % 2 === 0);
  assert.throws(() => plan({ duration: 4000, width: 1080, height: 1920, hasAudio: true }, 8), /zu lang/);
});

test('Handy: ohne Kopplung kein Zugang, danach alles außer dem, was nur am Mac geht', async () => {
  assert.equal((await send('POST', '/api/handy/code')).status, 409);
  assert.equal((await send('POST', '/api/handy', { on: true })).body.on, true);
  assert.equal((await fern('/api/projects')).status, 401);
  assert.equal((await fern('/', { headers: { Accept: 'text/html' } })).headers.location, '/koppeln');
  assert.match((await fern('/koppeln')).text, /Code mit 6 Zahlen/);
  assert.equal((await fern('/api/handy')).status, 401);
  assert.equal((await fern('/api/handy', { headers: { Host: 'localhost:3011' } })).status, 401); // ein gefälschter Host hilft nicht
  const { pair } = (await send('POST', '/api/handy/code')).body, form = { 'Content-Type': 'application/x-www-form-urlencoded', Origin: 'http://192.168.0.5:3012' };
  assert.equal((await fern('/koppeln', { method: 'POST', headers: form, body: `code=${pair.code === '000000' ? '000001' : '000000'}` })).status, 403);
  assert.equal((await fern('/koppeln', { method: 'POST', headers: { ...form, Origin: 'http://boese.example' }, body: `code=${pair.code}` })).status, 403);
  const ok = await fern('/koppeln', { method: 'POST', headers: { ...form, 'User-Agent': 'Mozilla/5.0 (iPhone; CPU iPhone OS 26)' }, body: `code=${pair.code}` });
  assert.equal(ok.status, 303);
  assert.match(ok.headers['set-cookie'][0], /HttpOnly; SameSite=Strict/);
  const Cookie = ok.headers['set-cookie'][0].split(';')[0];
  assert.equal((await fern('/api/projects', { headers: { Cookie } })).status, 200);
  assert.equal((await fern('/api/projects/x1', { method: 'DELETE', headers: { Cookie, Origin: 'http://boese.example' } })).status, 403);
  for (const p of ['/api/reveal', '/api/share', '/api/handy', '/api/handy/code', '/api/storage/move', '/api/sammlung/ordner']) assert.equal((await fern(p, { method: 'POST', headers: { Cookie } })).status, 403, p);
  assert.equal(JSON.parse((await fern('/api/storage', { headers: { Cookie } })).text).fern, true);
  assert.equal((await fern(`/koppeln?k=${pair.key}`)).status, 403); // der Code gilt nur einmal
  const { devices } = await get('/api/handy');
  assert.equal(devices.length, 1);
  assert.equal(devices[0].name, 'iPhone');
  assert.ok(!JSON.stringify(devices).includes('hash'));
  await send('DELETE', `/api/handy/${devices[0].id}`);
  assert.equal((await fern('/api/projects', { headers: { Cookie } })).status, 401);
  const qr = (await send('POST', '/api/handy/code')).body.pair;
  assert.equal((await fern(`/koppeln?k=${qr.key}`)).status, 303);
  const five = (await send('POST', '/api/handy/code')).body.pair, no = five.code === '111111' ? '222222' : '111111';
  for (let i = 0; i < 5; i++) await fern('/koppeln', { method: 'POST', headers: form, body: `code=${no}` });
  assert.equal((await get('/api/handy')).pair, null); // nach fünf falschen Versuchen ist der Code weg
  await send('POST', '/api/handy', { on: false });
  await assert.rejects(fern('/koppeln'));
  assert.equal(deviceName('x iPhone'), 'iPhone');
});
