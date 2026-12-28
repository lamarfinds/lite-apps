// Uploads, Bereiche, gemeinsame Listen, Claude-Schalter und Sicherung mit einem echten Server in einem Wegwerf-Ordner.
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync, spawn } from 'node:child_process';
import { merge } from './daten.js';
import { bereichOf, kindOf } from './sammlung.js';

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cf-sich-')), PORT = 4190 + (process.pid % 400) * 2;
const HOME = path.join(dir, 'home'), DATA = path.join(dir, 'daten'), GOAL = path.join(HOME, process.platform === 'win32' ? 'Videos' : 'Movies', 'Content Factory Lite Sicherung'), CONFIG = path.join(dir, 'config', 'config.json'), base = `http://localhost:${PORT}`;
const UI = { 'Sec-Fetch-Site': 'same-origin' };
let server;
const call = async (p, method = 'GET', body, headers = UI) => { const form = body instanceof FormData; const r = await fetch(base + p, { method, headers: { ...headers, ...(body && !form && { 'Content-Type': 'application/json' }) }, body: form ? body : body && JSON.stringify(body) }); const t = await r.text(); return { status: r.status, head: r.headers, body: /json/.test(r.headers.get('content-type')) ? JSON.parse(t) : t }; };
const form = (...files) => { const f = new FormData(); for (const [name, data] of files) f.append('files', new Blob([data]), name); return f; };
const list = async (q = '') => (await call(`/api/sammlung?n=200&${q}`)).body;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
let film, photo;

before(async () => {
  fs.mkdirSync(path.dirname(CONFIG), { recursive: true }); fs.writeFileSync(CONFIG, JSON.stringify({ sicherung: { auto: false } }));
  film = path.join(dir, 'f.mp4'); photo = path.join(dir, 'p.png');
  execFileSync('ffmpeg', ['-y', '-v', 'error', '-f', 'lavfi', '-i', 'testsrc=s=180x320:r=25:d=1', '-pix_fmt', 'yuv420p', film]); execFileSync('ffmpeg', ['-y', '-v', 'error', '-f', 'lavfi', '-i', 'color=red:s=64x48', '-frames:v', '1', photo]);
  server = spawn(process.execPath, [path.join(import.meta.dirname, 'index.js')], { env: { ...process.env, HOME, USERPROFILE: HOME, CF_DATA_DIR: DATA, CF_CONFIG: CONFIG, CF_PORT: PORT, CF_HANDY_PORT: PORT + 1 }, stdio: 'inherit' });
  for (let i = 0; i < 100; i++) { try { await fetch(`${base}/api/handy`); return; } catch { await wait(100); } }
  throw new Error('Server startet nicht');
});
after(() => { server?.kill(); fs.rmSync(dir, { recursive: true, force: true }); });

test('Bereiche: von selbst und von Hand', () => {
  assert.equal(bereichOf({ name: 'CTA 2 Erster Link B Facecam' }, { id: 'medien' }), 'CTAs');
  assert.equal(bereichOf({ name: 'cta-2-erster-link' }, { id: 'erstellt' }), 'CTAs');
  assert.equal(bereichOf({ name: 'Urlaub' }, { id: 'erstellt' }), 'Fertige Videos');
  assert.equal(bereichOf({ name: 'CTA 1' }, { id: 'medien' }, 'Produkte'), 'Produkte');
  assert.equal(bereichOf({ name: 'Logologie' }, { id: 'medien' }), 'Aufnahmen');
  assert.equal(bereichOf({ name: 'Marke', ordner: 'Logos' }, { id: 'sticker', sticker: true }), 'Logos');
  assert.equal(kindOf('x.pdf'), null); assert.equal(kindOf('x.pdf', false, true), 'datei');
});
test('Listen: jedes Gerät ändert nur seine Einträge', () => {
  const old = { ideas: [{ id: 'a', text: '1', at: 5 }, { id: 'b', text: '2' }] };
  assert.deepEqual(merge(old, { put: { ideas: [{ id: 'c', text: '3' }, { id: 'a', text: 'alt', at: 3 }, { id: '../x' }] }, del: { ideas: ['b'] } }, ['ideas']).ideas.map((x) => x.text), ['1', '3']);
});
test('Hochladen: jede Art, richtig einsortiert, ohne Risiko', async () => {
  const mp4 = fs.readFileSync(film), png = fs.readFileSync(photo);
  let r = await call('/api/sammlung/hoch', 'POST', form(['CTA 9 Test.mp4', mp4], ['Größentabelle Ä.pdf', '%PDF-1.4'], ['../../böse.html', '<script>1</script>'], ['daten.xyz', 'q']));
  assert.deepEqual(r.body.map((x) => x.bereich), ['CTAs', 'Dokumente', 'Sonstiges', 'Sonstiges']);
  assert.ok(!fs.existsSync(path.join(DATA, 'böse.html')));
  const html = r.body[2].id, res = await call(`/api/sammlung/datei?id=${encodeURIComponent(html)}`);
  assert.match(res.head.get('content-disposition'), /attachment/);
  assert.match((await call(`/library/${html.split('/').map(encodeURIComponent).join('/')}`)).head.get('content-security-policy') ?? '', /sandbox/);
  assert.match((await call(`/library/d%61teien/Sonstiges/${encodeURIComponent('böse.html')}`)).head.get('content-security-policy') ?? '', /sandbox/);
  r = await call('/api/sammlung/hoch?bereich=Produkt-Sticker', 'POST', form(['Mütze.png', png])); assert.match(r.body[0].id, /^sticker\/Produkt-Sticker\//);
  r = await call('/api/sammlung/hoch?bereich=Parf%C3%BCms', 'POST', form(['Rose.png', png])); assert.equal(r.body[0].id, 'dateien/Parfüms/Rose.png');
  r = await call('/api/sammlung/hoch?bereich=Aufnahmen', 'POST', form(['Clip.mp4', mp4])); assert.match(r.body[0].id, /^medien\//);
  assert.equal((await call('/api/sammlung/hoch?bereich=..%2Fx', 'POST', form(['a.png', png]))).status, 400);
  const all = await list(), at = Object.fromEntries(all.bereiche.map((b) => [b.name, b.count]));
  assert.equal(at.CTAs, 1); assert.equal(at.Parfüms, 1); assert.equal(at.Dokumente, 1); assert.equal(at.Sonstiges, 2);
  assert.equal((await list('bereich=CTAs')).items[0].name, 'CTA 9 Test');
  assert.equal((await list('profil=egal&bereich=Parf%C3%BCms')).total, 1); // eine Bibliothek für alle Profile
});
test('Verschieben behält den Stern, eigene Bereiche', async () => {
  const id = 'dateien/Parfüms/Rose.png';
  await call('/api/sammlung/fav', 'PUT', { id, on: true });
  await call('/api/sammlung/bereich', 'POST', { name: 'Haul Januar' });
  assert.equal((await call('/api/sammlung/bereich', 'PUT', { ids: [id], bereich: 'Haul Januar' })).body.ok, 1);
  const [i] = (await list('bereich=Haul%20Januar')).items; assert.equal(i.fav, true); assert.equal(i.id, 'dateien/Haul Januar/Rose.png');
  await call('/api/sammlung/bereich?name=Haul%20Januar', 'DELETE');
  assert.equal((await list('bereich=Sonstiges')).items.filter((x) => x.name === 'Rose').length, 1);
});
test('Fremde Programme bekommen nichts', async () => {
  assert.equal((await call('/api/sammlung', 'GET', null, {})).status, 403);
  assert.equal((await call('/api/online')).body?.verbunden, undefined);
});
test('Sicherung: nur Neues, alte Stände, zurückholen', async () => {
  await call('/api/projects/p1', 'PUT', { title: 'Eins', clips: [] });
  await call('/api/daten/ideen', 'POST', { put: { ideas: [{ id: 'i1', text: 'erste', at: 1 }] } });
  let r = await call('/api/sicherung', 'POST'); assert.equal(r.status, 200, JSON.stringify(r.body)); assert.ok(r.body.neu > 5);
  const everything = execFileSync('find', [GOAL]).toString(); assert.ok(!/schluessel|handy\.json/.test(everything));
  for (let i = 0; i < 20 && (r = await call('/api/sicherung', 'POST')).body.neu; i++) await wait(300); // der erste Start legt noch Sticker und Schriften ab
  assert.deepEqual(r.body, { neu: 0, weg: 0 });
  const before = (await call('/api/sicherung')).body.staende.length;
  await wait(2100); // Uhrzeit der Dateien wird auf 2 Sekunden genau verglichen
  await call('/api/projects/p1', 'PUT', { title: 'Zwei', clips: [] }); fs.rmSync(path.join(DATA, 'library', 'dateien', 'Dokumente'), { recursive: true });
  await call('/api/daten/ideen', 'POST', { put: { ideas: [{ id: 'i2', text: 'zweite', at: 2 }] } });
  r = await call('/api/sicherung', 'POST'); assert.equal(r.body.weg, 1);
  const { staende } = (await call('/api/sicherung')).body; assert.equal(staende.length, before + 1);
  await call('/api/projects/p2', 'PUT', { title: 'Neu danach', clips: [] });
  r = await call('/api/sicherung/wieder', 'POST', { stand: staende[1] }); assert.equal(r.status, 200, JSON.stringify(r.body)); assert.equal(r.body.fehlt, 0);
  const projects = (await call('/api/projects')).body.map((p) => p.title).sort(); assert.deepEqual(projects, ['Eins', 'Neu danach']);
  assert.ok(fs.existsSync(path.join(DATA, 'library', 'dateien', 'Dokumente')));
  assert.deepEqual((await call('/api/daten/ideen')).body.ideas.map((x) => x.id).sort(), ['i1', 'i2']);
  // Regeln der Ideen gelten auf allen Geräten, die jüngere zählt
  await call('/api/daten/ideen', 'POST', { put: { regeln: [{ id: 'pflicht', an: true, at: 5 }] } }); await call('/api/daten/ideen', 'POST', { put: { regeln: [{ id: 'pflicht', an: false, at: 4 }] } });
  assert.equal((await call('/api/daten/ideen')).body.regeln[0].an, true);
  r = await call('/api/sicherung/packen', 'POST'); assert.ok(r.body.size > 1000, JSON.stringify(r.body));
  assert.equal((await call('/api/sicherung')).body.dateien.length, 1);
});
