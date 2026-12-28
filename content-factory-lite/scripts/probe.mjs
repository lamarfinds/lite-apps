// Probe an der laufenden App: Video einlesen, exportieren, GIF. Aufruf: node scripts/probe.mjs video.mp4
import fs from 'node:fs';
const B = 'http://127.0.0.1:3021', wait = (ms) => new Promise((r) => setTimeout(r, ms));
const call = async (p, method = 'GET', body) => {
  const form = body instanceof FormData;
  const r = await fetch(B + p, { method, headers: { 'sec-fetch-site': 'same-origin', ...(body && !form && { 'content-type': 'application/json' }) }, body: form ? body : body && JSON.stringify(body), signal: AbortSignal.timeout(120000) });
  const out = await r.json();
  if (!r.ok) throw new Error(`${p}: ${r.status} ${JSON.stringify(out)}`);
  return out;
};
const until = async (p, max) => { for (const end = Date.now() + max; Date.now() < end; await wait(500)) { const s = await call(p); if (['done', 'error'].includes(s.status)) return s; } throw new Error(`${p}: dauert zu lange`); };

for (let i = 0; ; i++) { try { await call('/api/media'); break; } catch (e) { if (i > 60) throw e; await wait(1000); } }
const file = new FormData(); file.append('files', new Blob([fs.readFileSync(process.argv[2])]), 'Probe Ä.mp4');
console.log('eingelesen', JSON.stringify(await call('/api/media', 'POST', file)).slice(0, 200));
const m = (await call('/api/media'))[0];
const base = { start: 0, duration: 2, trimStart: 0, volume: 1, x: 50, y: 50, scale: 1 };
const clips = [{ ...base, id: 'a', track: 'video', kind: 'video', src: m.url, name: 'P', mediaDuration: 3, fit: 'cover' }, { ...base, id: 'b', track: 'overlay', kind: 'graphic', variant: 'lfCode', color: '#D4DE7F', color2: '#0A0A0A', zahl: '10', text: 'auf alles', code: 'DEINCODE', note: 'Werbung', scale: 0.8, y: 30 }];
const { id } = await call('/api/export', 'POST', { quality: 'draft', project: { id: 'probe', title: 'Probe', format: '9:16', fps: 30, clips } });
const done = await until(`/api/export/${id}`, 300000);
console.log('Export', JSON.stringify(done));
if (done.status !== 'done') process.exit(1);
const [made] = await call('/api/exports');
if (!(made.size > 20000)) throw new Error(`Das Video ist leer: ${JSON.stringify(made)}`);
const gif = await call('/api/werkzeug/video', 'POST', { id: `medien/${m.url.split('/').at(-1)}`, name: 'x', art: 'gif', von: 0, dauer: 1 });
const g = await until(`/api/werkzeug/${gif.id}`, 60000);
console.log('GIF', JSON.stringify(g));
if (g.status === 'error' && !/FFmpeg/.test(g.error)) throw new Error('Beim GIF fehlt der Hinweis auf FFmpeg.'); // ohne ganzes FFmpeg ist ein Hinweis richtig
