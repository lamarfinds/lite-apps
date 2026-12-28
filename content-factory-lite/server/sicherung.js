// Sicherung: wächst mit, statt jedes Mal alles neu zu kopieren. Im Ziel liegen gewöhnliche Dateien, lesbar auch ohne diese App:
//   Aktuell/<App>/…           neuester Stand jeder Datei
//   Vorher/<Datum>/<App>/…    was an diesem Tag ersetzt oder gelöscht wurde
//   Verlauf/<Datum>.json.gz   welche Dateien damals dazugehörten
// Auf derselben Festplatte legt der Mac Klone an (APFS): sie brauchen erst Platz, wenn sich das Original ändert.
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import { gunzipSync, gzipSync } from 'node:zlib';

const OWN = 'Content Factory Lite';
const CACHE = /(_proxy\.mp4|_strip\.jpg|_peaks\.json|\.part(\..+)?|\.tmp|\.teil)$|^\.DS_Store$/; // entsteht von selbst neu
const SECRET = /schluessel|\.key$|\.pem$|^id_|^handy\.json$|^\.env/i; // Schlüssel und Zugänge gehören in keine Sicherung
const PACKED = '.mp4:.mov:.m4v:.webm:.jpg:.jpeg:.png:.webp:.heic:.gif:.mp3:.m4a:.gz:.woff2'; // schon komprimiert, nochmal packen bringt nichts
const same = (a, b) => a && b && a.size === b.size && Math.abs(a.mtimeMs - b.mtimeMs) < 2001; // manche Laufwerke runden auf 2 Sekunden
const slash = (p) => p.split(path.sep).join('/');
const stampOf = (d) => { const p = (n) => String(n).padStart(2, '0'); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}.${p(d.getMinutes())}.${p(d.getSeconds())}`; };
const STAMP = /^\d{4}-\d\d-\d\d \d\d\.\d\d\.\d\d$/;

export async function listTree(root, skip = () => false) {
  const out = [], todo = [''];
  while (todo.length) {
    const dir = todo.pop(), files = [];
    for (const e of await fsp.readdir(path.join(root, dir), { withFileTypes: true })) {
      const rel = dir ? path.join(dir, e.name) : e.name;
      if (CACHE.test(e.name) || SECRET.test(e.name) || skip(slash(rel))) continue;
      if (e.isDirectory()) todo.push(rel); else if (e.isFile()) files.push(rel);
    }
    for (let i = 0; i < files.length; i += 64) out.push(...(await Promise.all(files.slice(i, i + 64).map(async (rel) => { const st = await fsp.stat(path.join(root, rel)).catch(() => null); return st && { rel: slash(rel), size: st.size, mtimeMs: st.mtimeMs }; }))).filter(Boolean));
  }
  return out;
}

export function setupBackup({ app, data, config, saveConfig, readJson, writeJson, notify, run, pickBackup, busy, forget, home = os.homedir() }) {
  const HOME = home;
  const set = () => ({ auto: true, andere: true, ...config().sicherung });
  const save = (patch) => saveConfig({ sicherung: { ...config().sicherung, ...patch } });
  const target = () => set().ziel ?? path.join(HOME, 'Movies', 'Content Factory Lite Sicherung');
  const status = { laeuft: null, teil: 0, fehler: null }; // laeuft: 'sichern' | 'packen' | 'zurueck' | null

  // Klon, wenn es geht. Eine halbe Kopie bekommt nie den richtigen Namen.
  async function copy(from, to, mtimeMs) {
    await fsp.mkdir(path.dirname(to), { recursive: true });
    const tmp = `${to}.teil`;
    try {
      await fsp.copyFile(from, tmp, fs.constants.COPYFILE_FICLONE);
      await fsp.utimes(tmp, new Date(), new Date(mtimeMs));
      await fsp.rename(tmp, to);
    } catch (e) { await fsp.rm(tmp, { force: true }); throw e; }
  }
  const move = async (from, to) => { await fsp.mkdir(path.dirname(to), { recursive: true }); await fsp.rename(from, to); };

  // Was gesichert wird
  async function roots() {
    const list = [{ app: OWN, root: data(), skip: (rel) => !/^(media|library|exports|projects)(\/|$)/.test(rel) || rel === 'media/incoming' }];
    return list.filter((r) => fs.existsSync(r.root));
  }
  // Die Datenbank ist vielleicht gerade offen: SQLite schreibt selbst eine saubere Kopie
  async function database(r, tmpDir) {
    const file = path.join(r.root, r.db), st = await fsp.stat(file).catch(() => null);
    if (!st) return null;
    const wal = await fsp.stat(`${file}-wal`).catch(() => null), mtimeMs = Math.floor(Math.max(st.mtimeMs, wal?.size ? wal.mtimeMs : 0));
    const have = await fsp.stat(path.join(target(), 'Aktuell', r.app, r.db)).catch(() => null);
    if (have && Math.abs(have.mtimeMs - mtimeMs) < 2001) return { rel: r.db, size: have.size, mtimeMs: have.mtimeMs };
    const { DatabaseSync } = await import('node:sqlite'), out = path.join(tmpDir, 'kopie.db');
    await fsp.mkdir(tmpDir, { recursive: true }); await fsp.rm(out, { force: true });
    const con = new DatabaseSync(file, { readOnly: true });
    try { con.exec(`VACUUM INTO '${out.replace(/'/g, "''")}'`); } finally { con.close(); }
    return { rel: r.db, size: (await fsp.stat(out)).size, mtimeMs, from: out };
  }

  const clash = (dir) => { const d = path.resolve(data()), t = path.resolve(dir); return t === d || t.startsWith(d + path.sep) || d.startsWith(t + path.sep); };
  async function space(dir, need) {
    const near = (d) => (fs.existsSync(d) ? d : near(path.dirname(d))), at = near(dir);
    if (fs.statSync(at).dev === fs.statSync(data()).dev && process.platform === 'darwin') return; // Klone
    const s = await fsp.statfs(at);
    if (s.bavail * s.bsize < need + 1e9) throw new Error(`Auf dem Ziel ist zu wenig Platz. Es fehlen etwa ${Math.ceil((need + 1e9 - s.bavail * s.bsize) / 1e9)} GB.`);
  }

  async function backup() {
    const dir = target(), stamp = stampOf(new Date()), tmp = path.join(dir, '.arbeit');
    if (clash(dir)) throw new Error('Der Ordner für die Sicherung darf nicht im Arbeitsordner liegen.');
    if (set().ziel && !fs.existsSync(path.dirname(dir))) throw new Error('Das Laufwerk mit deiner Sicherung ist gerade nicht angeschlossen.');
    const now = path.join(dir, 'Aktuell'), files = {}, todo = [], gone = [];
    try {
      for (const r of await roots()) {
        const list = (await listTree(r.root, r.skip)).filter((f) => !r.db || !f.rel.startsWith(r.db));
        const db = r.db && await database(r, tmp);
        if (db) list.push(db);
        files[r.app] = list.map((f) => [f.rel, f.size, Math.floor(f.mtimeMs)]);
        const have = new Map((fs.existsSync(path.join(now, r.app)) ? await listTree(path.join(now, r.app)) : []).map((f) => [f.rel, f]));
        for (const f of list) { if (!same(f, have.get(f.rel))) todo.push({ ...f, app: r.app, from: f.from ?? path.join(r.root, f.rel), old: have.has(f.rel) }); have.delete(f.rel); }
        for (const rel of have.keys()) gone.push({ app: r.app, rel });
      }
      if (!todo.length && !gone.length && fs.existsSync(now)) return { neu: 0, weg: 0 };
      const total = todo.reduce((n, f) => n + f.size, 0);
      await space(dir, total);
      let done = 0;
      for (const f of todo) {
        const to = path.join(now, f.app, f.rel);
        if (f.old) await move(to, path.join(dir, 'Vorher', stamp, f.app, f.rel));
        await copy(f.from, to, f.mtimeMs).catch((e) => { if (e.code !== 'ENOENT') throw e; }); // inzwischen gelöscht
        done += f.size; status.teil = total ? done / total : 1;
      }
      for (const g of gone) await move(path.join(now, g.app, g.rel), path.join(dir, 'Vorher', stamp, g.app, g.rel));
      await fsp.mkdir(path.join(dir, 'Verlauf'), { recursive: true });
      await fsp.writeFile(path.join(dir, 'Verlauf', `${stamp}.json.gz`), gzipSync(JSON.stringify({ at: Date.now(), files })));
      await fsp.writeFile(path.join(dir, 'Lies mich.txt'), 'Sicherung der Content Factory Lite\n\nAktuell: der neueste Stand aller Dateien. Du kannst sie einfach öffnen oder herauskopieren.\nVorher: was an dem jeweiligen Tag ersetzt oder gelöscht wurde.\nVerlauf: merkt sich, welche Dateien an welchem Tag dazugehörten.\n\nZurückholen: Content Factory Lite öffnen, Werkzeuge, Sicherung, „Aus einer Sicherung holen“, dann diesen Ordner wählen.\n');
      return { neu: todo.length, weg: gone.length };
    } finally { await fsp.rm(tmp, { recursive: true, force: true }); }
  }

  const states = async (dir = target()) => (await fsp.readdir(path.join(dir, 'Verlauf')).catch(() => [])).map((f) => f.replace(/\.json\.gz$/, '')).filter((f) => STAMP.test(f)).sort().reverse();

  // Zurückholen: legt fehlende und geänderte Dateien wieder hin. Was seitdem neu dazukam, bleibt.
  const LISTS = new Set(['media/index.json', 'library/ideen.json', 'library/profile.json']);
  const union = (old, now) => (Array.isArray(old) ? [...old, ...(now ?? []).filter((x) => !old.some((y) => y.id === x.id))] : Object.fromEntries(Object.keys({ ...now, ...old }).map((k) => [k, Array.isArray(old[k] ?? now?.[k]) ? union(old[k] ?? [], now?.[k]) : old[k] ?? now?.[k]])));
  async function restore(dir, stamp) {
    let list, find;
    if (stamp) {
      if (!STAMP.test(stamp)) throw new Error('Diesen Stand gibt es nicht.');
      const { files } = JSON.parse(gunzipSync(await fsp.readFile(path.join(dir, 'Verlauf', `${stamp}.json.gz`))).toString());
      const before = (await fsp.readdir(path.join(dir, 'Vorher')).catch(() => [])).filter((d) => STAMP.test(d) && d > stamp).sort();
      list = files[OWN].map(([rel, size, mtimeMs]) => ({ rel, size, mtimeMs }));
      find = async (f) => { for (const base of [path.join('Aktuell'), ...before.map((d) => path.join('Vorher', d))]) { const p = path.join(dir, base, OWN, f.rel); if (same(await fsp.stat(p).catch(() => null), f)) return p; } return null; };
    } else {
      const base = [path.join(dir, 'Aktuell', OWN), path.join(dir, OWN), dir].find((d) => ['projects', 'media', 'library'].some((x) => fs.existsSync(path.join(d, x))));
      if (!base) throw new Error('In diesem Ordner liegt keine Sicherung der Content Factory Lite.');
      list = (await listTree(base)).filter((f) => /^(media|library|exports|projects)\//.test(f.rel));
      find = async (f) => path.join(base, f.rel);
    }
    const count = { zurueck: 0, gleich: 0, fehlt: 0 };
    for (const [n, f] of list.entries()) {
      status.teil = n / list.length;
      const to = path.join(data(), f.rel);
      if (path.relative(data(), to).startsWith('..')) continue;
      if (same(await fsp.stat(to).catch(() => null), f)) { count.gleich++; continue; }
      const from = await find(f);
      if (!from) { count.fehlt++; continue; }
      if (LISTS.has(f.rel)) await writeJson(to, union(readJson(from, []), readJson(to, null))); else await copy(from, to, f.mtimeMs);
      count.zurueck++;
    }
    return count;
  }

  // Alles in eine Datei: zum Weglegen auf einen Stick oder zum Verschicken
  async function pack() {
    const dir = target(), out = path.join(dir, `Content Factory Lite ${stampOf(new Date()).slice(0, 16)}.zip`), size = (await listTree(path.join(dir, 'Aktuell'))).reduce((n, f) => n + f.size, 0), tmp = out.replace(/\.zip$/, '.packen.zip');
    const s = await fsp.statfs(dir);
    if (s.bavail * s.bsize < size + 5e8) throw new Error('Für die große Datei ist zu wenig Platz auf dem Laufwerk.');
    const watch = setInterval(() => { for (const f of fs.readdirSync(dir)) if (/^zi\w{6}$|\.packen\.zip$/.test(f)) status.teil = Math.min(0.98, (fs.statSync(path.join(dir, f), { throwIfNoEntry: false })?.size ?? 0) / Math.max(1, size)); }, 500);
    try { await run('zip', ['-r', '-q', '-X', '-n', PACKED, path.basename(tmp), 'Aktuell'], { cwd: dir, maxBuffer: 1 << 26 }); await fsp.rename(tmp, out); }
    finally { clearInterval(watch); await fsp.rm(tmp, { force: true }); }
    return { datei: path.basename(out), size: (await fsp.stat(out)).size };
  }

  async function doing(what, fn) {
    if (status.laeuft) throw Object.assign(new Error('Es läuft gerade schon eine Sicherung.'), { status: 409 });
    Object.assign(status, { laeuft: what, teil: 0, fehler: null }); notify('sicherung');
    try { return await fn(); } catch (e) { status.fehler = e.message; throw e; } finally { status.laeuft = null; notify('sicherung'); }
  }
  const sichern = () => doing('sichern', async () => { const r = await backup(); await save({ letzte: Date.now() }); return r; });
  const answer = (fn) => async (req, res) => { try { res.json(await fn(req)); } catch (e) { res.status(e.status ?? 400).json({ error: e.stderr?.trim() || e.message }); } };

  app.get('/api/sicherung', answer(async (req) => {
    const s = set(), dir = target(), list = await states(), zips = (await fsp.readdir(dir).catch(() => [])).filter((f) => f.endsWith('.zip') && !f.endsWith('.packen.zip'));
    return { ...status, auto: s.auto, andere: s.andere, letzte: s.letzte ?? null, ziel: req.fern ? null : dir, eigen: !!s.ziel, erreichbar: !s.ziel || fs.existsSync(path.dirname(dir)), staende: list.slice(0, 60), dateien: zips.map((f) => ({ name: f, size: fs.statSync(path.join(dir, f)).size })) };
  }));
  app.post('/api/sicherung', answer(sichern));
  app.put('/api/sicherung', answer(async (req) => { const { auto, andere } = req.body ?? {}; await save({ ...(typeof auto === 'boolean' && { auto }), ...(typeof andere === 'boolean' && { andere }) }); return { ok: true }; }));
  app.post('/api/sicherung/packen', answer(async () => { await sichern(); return doing('packen', pack); }));
  app.post('/api/sicherung/ziel', answer(async (req) => {
    if (req.body?.standard) { await save({ ziel: null }); return { ok: true }; }
    const dir = await pickBackup(false);
    if (!dir) return { ok: false };
    const ziel = /sicherung/i.test(path.basename(dir)) ? dir : path.join(dir, 'Content Factory Lite Sicherung');
    if (clash(ziel)) throw new Error('Bitte einen Ordner außerhalb des Arbeitsordners wählen.');
    await fsp.mkdir(ziel, { recursive: true });
    await save({ ziel });
    return { ok: true };
  }));
  // Vor dem Zurückholen wird der jetzige Stand gesichert, damit auch dieser Schritt umkehrbar ist
  app.post('/api/sicherung/wieder', answer(async (req) => {
    for (let i = 0; i < 30 && busy(); i++) await new Promise((r) => setTimeout(r, 200)); // kurze Hintergrundarbeit abwarten
    if (busy()) throw new Error('Gerade läuft noch ein Export oder eine Umwandlung. Bitte danach nochmal.');
    let dir = target(), open = null;
    if (!req.body?.stand) { dir = await pickBackup(true); if (!dir) return { ok: false }; }
    await sichern();
    return doing('zurueck', async () => {
      try {
        if (/\.zip$/i.test(dir)) { open = path.join(target(), '.entpackt'); await fsp.rm(open, { recursive: true, force: true }); await fsp.mkdir(open, { recursive: true }); await (process.platform === 'darwin' ? run('ditto', ['-x', '-k', dir, open]) : run('unzip', ['-q', dir, '-d', open])); dir = open; }
        const r = await restore(dir, req.body?.stand);
        forget(); notify('media', 'library', 'projects', 'ideen', 'profile');
        return { ok: true, ...r };
      } finally { if (open) await fsp.rm(open, { recursive: true, force: true }); }
    });
  }));
  app.post('/api/sicherung/zeigen', answer(async () => { await fsp.mkdir(target(), { recursive: true }); await run('open', [target()]); return { ok: true }; }));

  // Von selbst: kurz nach dem Start und danach stündlich nachsehen, ob der letzte Stand älter als 20 Stunden ist
  const look = () => { const s = set(); if (s.auto && !status.laeuft && !busy() && Date.now() - (s.letzte ?? 0) > 20 * 36e5) sichern().catch((e) => console.error('Sicherung:', e.message)); };
  const first = setTimeout(look, Number(process.env.CF_SICHERN_NACH) || 9e4), hourly = setInterval(look, 36e5);
  first.unref?.(); hourly.unref?.();
  return { busy: () => !!status.laeuft };
}
