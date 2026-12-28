// Library: alles an einem Ort, nach Datum. Zeigt eigene Dateien und die Ordner,
// die man dazunimmt. In fremden Ordnern wird nur gelesen; benutzt man etwas davon, entsteht hier eine Kopie.
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import { createHash } from 'node:crypto';
import { MAC, RECHNER, heic as fromHeic, openPath, reveal } from './system.js';

const PICTURE = /\.(jpe?g|png|webp|heic|heif)$/i;
const MOVING = /\.gif$/i;
const DRAWN = /\.svg$/i;
const FILM = /\.(mp4|mov|m4v|webm)$/i;
const SOUND = /\.(mp3|wav|m4a|aac|ogg|flac)$/i;
const FRESH = 15e3; // so lange gilt eine Liste, danach wird im Hintergrund neu geschaut
const MOST = 80000; // Dateien je Quelle

// Dokumente, für die macOS ein Vorschaubild zeichnen kann, und solche, die man gefahrlos öffnen darf (keine Programme)
const PAPER = /\.(pdf|docx?|xlsx?|pptx?|pages|numbers|key|rtf|txt|md|csv|epub|psd|ai|eps|tiff?|bmp|avif|ttf|otf)$/i;
const OPENS = /\.(pdf|docx?|xlsx?|pptx?|pages|numbers|key|rtf|txt|md|csv|epub|psd|ai|eps|tiff?|bmp|avif|jpe?g|png|webp|heic|heif|gif|mp4|mov|m4v|webm|mp3|wav|m4a|aac|flac)$/i;
export const BEREICHE = ['CTAs', 'Fertige Videos', 'Aufnahmen', 'Produkte', 'Produkt-Sticker', 'Sticker', 'Logos', 'Memes', 'Töne', 'Dokumente', 'Sonstiges'];
const BY_SOURCE = { erstellt: 'Fertige Videos', medien: 'Aufnahmen', sticker: 'Sticker', memes: 'Memes', sounds: 'Töne', musik: 'Töne' };
const cleanName = (n, max = 120) => String(n ?? '').normalize('NFC').replace(/[/\\:*?"<>|\x00-\x1f]/g, ' ').replace(/^[.\s]+/, '').trim().slice(0, max);
// Von selbst einsortiert: was CTA heißt, ist eine CTA. Von Hand Zugeordnetes geht immer vor.
export function bereichOf(i, source, tag) {
  if (tag) return tag;
  if (source.any) return i.ordner ?? 'Sonstiges';
  if (/^cta\b/i.test(i.name)) return 'CTAs';
  if (/(^|[^\p{L}])logos?([^\p{L}]|$)/iu.test(`${i.name} ${source.sticker ? i.ordner ?? '' : ''}`)) return 'Logos';
  if (source.sticker && i.ordner && i.ordner === 'Produkt-Sticker') return i.ordner;
  return source.extra ? source.name : BY_SOURCE[source.id];
}

export function kindOf(file, sticker, any) {
  return knownKind(file, sticker) ?? (any ? 'datei' : null);
}
function knownKind(file, sticker) {
  if (SOUND.test(file)) return 'ton';
  if (sticker) return FILM.test(file) || MOVING.test(file) ? 'animation' : PICTURE.test(file) || DRAWN.test(file) ? 'sticker' : null;
  if (MOVING.test(file)) return 'animation';
  if (DRAWN.test(file)) return 'sticker';
  return FILM.test(file) ? 'video' : PICTURE.test(file) ? 'bild' : null;
}

// „2026-12-27_mein-video_shorts.mp4“ → „mein-video“; „a1b2c3d4e5f6.jpg“ → nichts Lesbares, dann der Ordner
export function niceName(rel) {
  const base = path.basename(rel, path.extname(rel)).replace(/^\d{4}-\d\d-\d\d_/, '').replace(/_(shorts|youtube|instagram|quadrat)(_\w+)?$/, '');
  const dir = path.dirname(rel) === '.' ? '' : path.dirname(rel).split(path.sep).at(-1);
  return /^[0-9a-f-]{8,}$/i.test(base) || /^\d+$/.test(base) ? (dir && !/^[0-9a-f-]{8,}$/i.test(dir) && !/^\d+$/.test(dir) ? `${dir} ${base.slice(0, 8)}` : 'Ohne Namen') : base.replace(/_/g, ' ');
}

async function walk(root, sticker, any) {
  const out = [], todo = [''];
  while (todo.length && out.length < MOST) {
    const dir = todo.pop();
    const list = await fsp.readdir(path.join(root, dir), { withFileTypes: true }).catch(() => []);
    const files = [];
    for (const e of list) {
      if (e.name.startsWith('.') || /\.part(\.|$)|\.(tmp|teil)$/.test(e.name)) continue;
      const rel = dir ? path.join(dir, e.name) : e.name;
      if (e.isDirectory()) todo.push(rel);
      else if (e.isFile() && kindOf(e.name, sticker, any)) files.push(rel);
    }
    for (let i = 0; i < files.length; i += 64) {
      const some = await Promise.all(files.slice(i, i + 64).map(async (rel) => { const st = await fsp.stat(path.join(root, rel)).catch(() => null); return st && { rel, size: st.size, at: Math.round(st.mtimeMs) }; }));
      out.push(...some.filter(Boolean));
    }
  }
  return out;
}

export function setupLibrary({ app, dirs, mediaIndex, config, saveConfig, readJson, writeJson, notify, run, cacheDir, addMedia, freeFile, trash, pickFolder, upload, vision, herkunft }) {
  const HOME = os.homedir();
  const sources = () => [
    { id: 'erstellt', name: 'Fertige Videos', root: dirs.exports, own: true },
    { id: 'medien', name: 'Meine Aufnahmen', root: dirs.media, own: true, index: true },
    { id: 'sticker', name: 'Meine Sticker', root: path.join(dirs.library, 'stickers'), own: true, sticker: true },
    { id: 'memes', name: 'Memes', root: path.join(dirs.library, 'memes'), own: true, sticker: true },
    { id: 'sounds', name: 'Meine Sounds', root: path.join(dirs.library, 'sounds'), own: true },
    { id: 'musik', name: 'Meine Musik', root: path.join(dirs.library, 'music'), own: true },
    { id: 'dateien', name: 'Hochgeladen', root: path.join(dirs.library, 'dateien'), own: true, any: true },
    ...(config().ordner ?? []).map((o) => ({ id: `o-${o.id}`, name: o.name, root: o.path, extra: o.id })),
  ];
  const favFile = () => path.join(dirs.library, 'favoriten.json');
  // { eigene: [Bereiche], tags: { Kennung: { b: Bereich } } }. Die Library ist für alle Profile dieselbe.
  const tagFile = () => path.join(dirs.library, 'bereiche.json');
  const tagData = () => ({ eigene: [], tags: {}, ...readJson(tagFile(), {}) });
  let tagChain = Promise.resolve();
  const saveTags = (fn) => (tagChain = tagChain.catch(() => {}).then(async () => { const d = tagData(); fn(d); await writeJson(tagFile(), d); }));
  const cache = new Map(); // Quelle -> { root, at, items, busy }

  async function read(s) {
    if (s.index) return readJson(mediaIndex(), []).map((m) => ({ id: `${s.id}/${path.basename(decodeURIComponent(m.url))}`, name: niceName(m.name) === 'Ohne Namen' ? m.name : m.name.replace(/\.[^.]+$/, ''),
      art: m.type === 'video' ? 'video' : 'bild', at: Date.parse(m.addedAt) || 0, media: m }));
    const files = await walk(s.root, s.sticker, s.any);
    const pack = s.sticker ? new Set(readJson(path.join(s.root, '.paket.json'), [])) : null; // mitgelieferte Sticker haben kein eigenes Datum, sie kommen zuletzt
    return files.map((f) => {
      const name = niceName(f.rel);
      return { id: `${s.id}/${f.rel.split(path.sep).join('/')}`, name, art: kindOf(f.rel, s.sticker, s.any), at: pack?.has(f.rel.split(path.sep).join('/').normalize('NFC')) ? 0 : f.at, size: f.size,
        ordner: path.dirname(f.rel) === '.' ? null : path.dirname(f.rel).split(path.sep)[0] };
    }).filter(Boolean);
  }
  async function itemsOf(s) {
    let c = cache.get(s.id);
    if (!c || c.root !== s.root) cache.set(s.id, c = { root: s.root, at: 0, items: null, busy: null });
    if (Date.now() - c.at > FRESH && !c.busy) c.busy = read(s).then((items) => { c.items = items; }).catch(() => { c.items ??= []; }).finally(() => { c.at = Date.now(); c.busy = null; });
    if (!c.items) await c.busy;
    return c.items;
  }
  const forget = (...ids) => (ids.length ? ids : [...cache.keys()]).forEach((id) => { const c = cache.get(id); if (c) c.at = 0, c.items = null; });

  // Datei zu einer Kennung. realpath verhindert, dass eine Verknüpfung oder ../ aus der Quelle herausführt.
  function fileOf(id) {
    const cut = String(id ?? '').indexOf('/'), s = sources().find((x) => x.id === String(id).slice(0, cut));
    const missing = Object.assign(new Error('Diese Datei gibt es nicht mehr.'), { status: 404 });
    if (cut < 1 || !s) throw missing;
    try {
      const root = fs.realpathSync(s.root), abs = fs.realpathSync(path.join(s.root, String(id).slice(cut + 1)));
      if (!abs.startsWith(root + path.sep) || !kindOf(abs, s.sticker, s.any) || !fs.statSync(abs).isFile()) throw missing;
      return { s, abs, rel: path.relative(root, abs), art: kindOf(abs, s.sticker, s.any) };
    } catch { throw missing; }
  }
  const fail = (res, e) => res.status(e.status ?? 400).json({ error: e.stderr?.trim().split('\n').pop() || e.message });

  app.get('/api/sammlung', async (req, res) => {
    try {
      const { quelle = '', art = '', q = '', reihe = 'neu', fav, bereich = '' } = req.query, { eigene, tags } = tagData(), arts = String(art).split(',').filter(Boolean), kind = (i) => !arts.length || arts.includes(i.art);
      const all = sources(), lists = await Promise.all(all.map(itemsOf));
      const favs = new Set(readJson(favFile(), []));
      const words = String(q).toLowerCase().split(/\s+/).filter(Boolean);
      const has = (i, s) => { const text = `${i.name} ${i.ordner ?? ''} ${s.name} ${i.bereich}`.toLowerCase(); return words.every((w) => text.includes(w)); };
      const counts = {}, kinds = {}, albums = new Map();
      let list = [];
      all.forEach((s, n) => {
        const mine = lists[n].map((i) => ({ ...i, bereich: bereichOf(i, s, tags[i.id]?.b) }));
        for (const i of mine) {
          const a = albums.get(i.bereich) ?? albums.set(i.bereich, { name: i.bereich, count: 0, at: -1, bild: null }).get(i.bereich);
          a.count++;
          if (i.art !== 'ton' && i.art !== 'datei' && i.at > a.at) { a.at = i.at; a.bild = i; }
        }
        const fit = mine.filter((i) => (!fav || favs.has(i.id)) && (!bereich || i.bereich === bereich) && has(i, s));
        counts[s.id] = fit.filter(kind).length;
        if (quelle && quelle !== s.id) return;
        for (const i of fit) kinds[i.art] = (kinds[i.art] ?? 0) + 1;
        for (const i of fit) if (kind(i)) list.push({ ...i, quelle: s.id });
      });
      list.sort(reihe === 'name' ? (a, b) => a.name.localeCompare(b.name, 'de', { numeric: true }) : reihe === 'alt' ? (a, b) => (a.at || Infinity) - (b.at || Infinity) || 0 : (a, b) => b.at - a.at);
      const from = Math.max(0, Number(req.query.ab) || 0), n = Math.min(1000, Math.max(1, Number(req.query.n) || 60));
      const link = (i, way) => `/api/sammlung/${way}?id=${encodeURIComponent(i.id)}&v=${i.at}`;
      res.json({
        total: list.length, kinds,
        bereiche: [...new Set([...BEREICHE, ...eigene, ...albums.keys()])].map((name) => { const a = albums.get(name); return { name, count: a?.count ?? 0, bild: a?.bild ? a.bild.media?.thumb ?? link(a.bild, 'klein') : null, eigen: eigene.includes(name) }; }),
        quellen: all.map(({ id, name, own, extra, root }, k) => ({ id, name, own: !!own, extra, count: counts[id], all: lists[k].length, ...(extra && { weg: !fs.existsSync(root) }) })),
        items: list.slice(from, from + n).map(({ media, ...i }) => ({ ...i, fav: favs.has(i.id), url: media?.url ?? link(i, 'datei'), klein: i.art === 'ton' || (i.art === 'datei' && !PAPER.test(i.id)) ? null : media?.thumb ?? link(i, 'klein'), ...(media && { duration: media.duration, width: media.width, height: media.height }) })),
      });
    } catch (e) { fail(res, e); }
  });

  const DAY = 'private, max-age=86400';
  app.get('/api/sammlung/datei', (req, res) => {
    try {
      const { abs, art } = fileOf(req.query.id);
      const save = req.query.laden || (art === 'datei' && !/\.pdf$/i.test(abs)); // Seiten und Skripte nie im Fenster der App zeigen
      if (DRAWN.test(abs)) res.setHeader('Content-Security-Policy', "default-src 'none'; style-src 'unsafe-inline'; sandbox"); // fremde SVG nie als Seite ausführen
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Cache-Control', DAY);
      if (save) res.attachment(path.basename(abs));
      res.sendFile(abs, { dotfiles: 'allow' }, (e) => { if (e && !res.headersSent) fail(res, { status: 404, message: 'Diese Datei gibt es nicht mehr.' }); });
    } catch (e) { fail(res, e); }
  });

  // Kleine Vorschaubilder, höchstens drei gleichzeitig; sie liegen neben den Programm-Interna, nie in fremden Ordnern.
  let active = 0;
  const queue = [], making = new Map();
  const slot = async (fn) => { if (active >= 3) await new Promise((r) => queue.push(r)); active++; try { return await fn(); } finally { active--; queue.shift()?.(); } };
  async function small(abs, art) {
    const st = await fsp.stat(abs);
    if (art === 'datei') return paper(abs, st);
    if (DRAWN.test(abs) || (st.size < 60e3 && !FILM.test(abs) && !/\.hei[cf]$/i.test(abs))) return abs;
    const clear = /\.(png|webp|gif)$/i.test(abs);
    const out = path.join(cacheDir, `${createHash('sha1').update(`${abs}|${st.mtimeMs}|${st.size}|480`).digest('hex')}.${clear ? 'png' : 'jpg'}`);
    if (fs.existsSync(out)) return out;
    if (!making.has(out)) making.set(out, slot(async () => {
      await fsp.mkdir(cacheDir, { recursive: true });
      const tmp = out.replace(/\.(\w+)$/, '.tmp.$1');
      if (/\.hei[cf]$/i.test(abs)) await fromHeic(abs, tmp, 'jpeg', 480);
      else await run('ffmpeg', ['-y', '-v', 'error', ...(FILM.test(abs) ? ['-ss', '0.4'] : []), '-i', abs, '-frames:v', '1', '-vf', "scale='min(480,iw)':-2", ...(clear ? [] : ['-q:v', '4']), tmp]);
      if (!fs.existsSync(tmp)) await run('ffmpeg', ['-y', '-v', 'error', '-i', abs, '-frames:v', '1', '-vf', "scale='min(480,iw)':-2", tmp]); // Clip kürzer als 0,4 s
      await fsp.rename(tmp, out);
      return out;
    }).finally(() => making.delete(out)));
    return making.get(out);
  }
  // Erste Seite eines Dokuments, gezeichnet von der Übersicht des Macs (Quick Look)
  async function paper(abs, st, px = 480) {
    const out = path.join(cacheDir, `${createHash('sha1').update(`${abs}|${st.mtimeMs}|${st.size}`).digest('hex')}${px === 480 ? '' : `-${px}`}.png`);
    if (fs.existsSync(out)) return out;
    if (!MAC) throw new Error('Eine Vorschau von Dokumenten gibt es nur auf dem Mac.');
    if (!making.has(out)) making.set(out, slot(async () => {
      const dir = `${out}.d`;
      try {
        await fsp.mkdir(dir, { recursive: true });
        await run('/usr/bin/qlmanage', ['-t', '-s', String(px), '-o', dir, abs], { timeout: 12e3 });
        const [f] = await fsp.readdir(dir);
        if (!f) throw new Error('keine Vorschau');
        await fsp.rename(path.join(dir, f), out);
        return out;
      } finally { await fsp.rm(dir, { recursive: true, force: true }); }
    }).finally(() => making.delete(out)));
    return making.get(out);
  }
  app.get('/api/sammlung/klein', async (req, res) => {
    try {
      const { abs, art } = fileOf(req.query.id), file = await small(abs, art);
      if (DRAWN.test(file)) res.setHeader('Content-Security-Policy', "default-src 'none'; style-src 'unsafe-inline'; sandbox");
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Cache-Control', DAY);
      res.sendFile(file, { dotfiles: 'allow' });
    } catch (e) { fail(res, { status: 404, message: e.message }); }
  });

  // Etwas benutzen: kommt als Kopie in die Mediathek, zu den Stickern oder zu den Sounds
  const names = () => new Map([...cache.values()].flatMap((c) => c.items ?? []).map((i) => [i.id, i.name]));
  app.post('/api/sammlung/nehmen', async (req, res) => {
    const { ids, ziel } = req.body ?? {};
    if (!Array.isArray(ids) || !ids.length || ids.length > 100 || !['medien', 'sticker', 'ton'].includes(ziel)) return res.status(400).json({ error: 'Nichts ausgewählt' });
    const known = names(), out = [];
    for (const id of ids) {
      try {
        const { s, abs, art } = fileOf(id), ext = path.extname(abs), name = known.get(id) ?? niceName(path.basename(abs));
        if (ziel === 'medien') {
          const have = s.index && readJson(mediaIndex(), []).find((m) => path.basename(decodeURIComponent(m.url)) === path.basename(abs));
          if (have) { out.push(have); continue; }
          const pdf = /\.pdf$/i.test(abs);
          if (art === 'ton' || (art === 'datei' && !pdf) || DRAWN.test(abs)) throw new Error('kann nicht auf die Video-Spur');
          const tmp = path.join(dirs.media, 'incoming', `${createHash('sha1').update(id + Date.now()).digest('hex')}${pdf ? '.png' : ext}`);
          await fsp.mkdir(path.dirname(tmp), { recursive: true });
          await fsp.copyFile(pdf ? await paper(abs, await fsp.stat(abs), 2000) : abs, tmp, fs.constants.COPYFILE_FICLONE); // PDF: erste Seite als Bild
          const woher = herkunft?.(abs); // aus dem Internet geladen: der EU-Check soll es wissen
          out.push(await addMedia(tmp, `${name}${pdf ? '.png' : ext}`, woher && !woher.eigen ? { herkunft: { url: woher.url, von: woher.von } } : undefined));
        } else {
          const base = ziel === 'ton' ? path.join(dirs.library, 'sounds') : path.join(dirs.library, 'stickers');
          if (abs.startsWith(fs.realpathSync(base) + path.sep)) { out.push({ ok: path.relative(fs.realpathSync(dirs.library), abs).split(path.sep).join('/') }); continue; }
          if ((ziel === 'ton') !== (art === 'ton') || art === 'datei') throw new Error(ziel === 'ton' ? 'ist kein Ton' : 'ist kein Bild');
          const dir = path.join(base, s.own ? 'Eigene' : s.name.replace(/[/\\:*?"<>|]/g, '').slice(0, 40) || 'Eigene');
          await fsp.mkdir(dir, { recursive: true });
          const heic = /\.hei[cf]$/i.test(ext), dest = freeFile(dir, name.replace(/[/\\:*?"<>|\x00-\x1f]/g, ' ').trim().slice(0, 60) || 'Bild', heic ? '.png' : ext);
          if (heic) await fromHeic(abs, dest, 'png'); else await fsp.copyFile(abs, dest, fs.constants.COPYFILE_FICLONE);
          out.push({ ok: path.relative(dirs.library, dest).split(path.sep).join('/') });
        }
      } catch (e) { out.push({ error: `${known.get(id) ?? 'Datei'}: ${e.stderr?.trim().split('\n').pop() || e.message}` }); }
    }
    forget('medien', 'sticker', 'sounds');
    notify('media', 'library');
    res.json(out);
  });

  app.put('/api/sammlung/fav', async (req, res) => {
    try {
      const { id, on } = req.body ?? {};
      if (on) fileOf(id);
      const list = readJson(favFile(), []).filter((x) => x !== id);
      await writeJson(favFile(), on ? [id, ...list] : list);
      res.json({ ok: true });
    } catch (e) { fail(res, e); }
  });

  // Fertige Videos wegwerfen (Papierkorb). Aufnahmen und Sticker löscht der Editor selbst, er räumt dabei die Projekte auf.
  app.delete('/api/sammlung', async (req, res) => {
    try {
      const { s, abs } = fileOf(req.query.id);
      if (!['erstellt', 'dateien'].includes(s.id)) throw Object.assign(new Error('Hier wird nur gelesen. Lösche es in der App, aus der es kommt.'), { status: 403 });
      await trash([abs]);
      forget(s.id);
      res.json({ ok: true });
    } catch (e) { fail(res, e); }
  });

  // Hochladen: jede Art von Datei, in den gewählten Bereich. Was der Editor braucht, liegt gleich dort, wo er es sucht.
  const isBereich = (name) => typeof name === 'string' && name.length > 0 && name.length <= 40 && cleanName(name, 40) === name;
  async function store(tmp, name, bereich, cut) {
    const ext = path.extname(name).toLowerCase(), base = cleanName(path.basename(name, path.extname(name)), 100) || 'Datei', visual = PICTURE.test(name) || MOVING.test(name) || DRAWN.test(name), idIn = (s, root, file) => `${s}/${path.relative(root, file).split(path.sep).join('/')}`;
    const looks = `${tmp}${ext}`; // Vision und sips erkennen das Format an der Endung
    await fsp.rename(tmp, looks);
    try {
      if (bereich === 'Aufnahmen' && (FILM.test(name) || PICTURE.test(name) || MOVING.test(name)) && !cut) { const m = await addMedia(looks, `${base}${ext}`); return `medien/${path.basename(decodeURIComponent(m.url))}`; }
      const stickers = path.join(dirs.library, 'stickers'), sticker = cut || (['Sticker', 'Produkt-Sticker', 'Logos'].includes(bereich) && (visual || /^\.webm$/.test(ext)));
      const [source, root, dir] = sticker ? ['sticker', stickers, path.join(stickers, bereich === 'Sticker' ? 'Eigene' : bereich)]
        : bereich === 'Memes' && (visual || FILM.test(name)) ? ['memes', path.join(dirs.library, 'memes'), path.join(dirs.library, 'memes')]
          : bereich === 'Töne' && SOUND.test(name) ? ['sounds', path.join(dirs.library, 'sounds'), path.join(dirs.library, 'sounds', 'Eigene')]
            : bereich === 'Fertige Videos' && FILM.test(name) ? ['erstellt', dirs.exports, dirs.exports]
              : ['dateien', path.join(dirs.library, 'dateien'), path.join(dirs.library, 'dateien', bereich)];
      await fsp.mkdir(dir, { recursive: true });
      const heic = sticker && /\.hei[cf]$/.test(ext), free = cut && PICTURE.test(name), dest = freeFile(dir, base, free || heic ? '.png' : ext);
      if (free) await run(await vision(), ['photo', looks, dest]); else if (heic) await fromHeic(looks, dest, 'png'); else await fsp.rename(looks, dest);
      return idIn(source, root, dest);
    } finally { await fsp.rm(looks, { force: true }); }
  }
  // Ablage nach Art, wenn kein Bereich gewählt ist
  const natural = (name) => (SOUND.test(name) ? 'Töne' : FILM.test(name) || PICTURE.test(name) ? 'Aufnahmen' : MOVING.test(name) || DRAWN.test(name) ? 'Sticker' : PAPER.test(name) ? 'Dokumente' : 'Sonstiges');
  async function add(files, { bereich, cut } = {}) { // files: [{ path, name }]
    const out = [];
    for (const f of files) {
      try {
        const b = bereich || (/^cta\b/i.test(f.name) ? 'CTAs' : natural(f.name)), id = await store(f.path, f.name, b, cut && PICTURE.test(f.name));
        out.push({ id, bereich: b });
      } catch (e) { out.push({ error: `${f.name}: ${e.stderr?.trim().split('\n').pop() || e.message}` }); } finally { await fsp.rm(f.path, { force: true }); }
    }
    const fresh = out.filter((o) => o.id);
    // Merken, wenn der Ort allein den Bereich nicht verrät (z. B. ein CTA-Video bei den Aufnahmen)
    if (fresh.length) await saveTags((d) => { for (const o of fresh) d.tags[o.id] = { ...(o.bereich !== 'Sticker' && !o.id.startsWith('dateien/') && { b: o.bereich }) }; if (bereich && !BEREICHE.includes(bereich) && !d.eigene.includes(bereich)) d.eigene.push(bereich); });
    forget(); notify('media', 'library');
    return out;
  }
  app.post('/api/sammlung/hoch', upload.array('files'), async (req, res) => {
    const files = (req.files ?? []).map((f) => ({ path: f.path, name: path.basename(Buffer.from(f.originalname, 'latin1').toString('utf8')) })), { bereich = '', frei } = req.query;
    if (bereich && !isBereich(bereich)) { await Promise.all(files.map((f) => fsp.rm(f.path, { force: true }))); return res.status(400).json({ error: 'Diesen Bereich gibt es nicht.' }); }
    try { res.json(await add(files, { bereich, cut: frei === '1' })); } catch (e) { fail(res, e); }
  });

  app.post('/api/sammlung/bereich', async (req, res) => {
    const name = cleanName(req.body?.name, 40);
    if (!name) return res.status(400).json({ error: 'Der Bereich braucht einen Namen.' });
    await saveTags((d) => { if (!BEREICHE.includes(name) && !d.eigene.includes(name)) d.eigene.push(name); });
    res.json({ name });
  });
  app.delete('/api/sammlung/bereich', async (req, res) => { // nur der Name verschwindet, die Dateien bleiben
    await saveTags((d) => { d.eigene = d.eigene.filter((x) => x !== req.query.name); for (const t of Object.values(d.tags)) if (t.b === req.query.name) delete t.b; });
    const dir = path.join(dirs.library, 'dateien', cleanName(req.query.name, 40) || '-');
    if (!BEREICHE.includes(req.query.name) && fs.existsSync(dir)) for (const f of await fsp.readdir(dir)) { const to = path.join(dirs.library, 'dateien', 'Sonstiges'); await fsp.mkdir(to, { recursive: true }); await fsp.rename(path.join(dir, f), freeFile(to, path.basename(f, path.extname(f)), path.extname(f))); }
    await fsp.rmdir(dir).catch(() => {});
    forget('dateien'); notify('library');
    res.json({ ok: true });
  });
  app.put('/api/sammlung/bereich', async (req, res) => {
    const { ids, bereich } = req.body ?? {};
    if (!Array.isArray(ids) || !ids.length || ids.length > 500 || !isBereich(bereich)) return res.status(400).json({ error: 'Nichts ausgewählt' });
    try {
      const moved = new Map();
      for (const id of ids) {
        const { s, abs, rel } = fileOf(id);
        if (!s.any) { moved.set(id, id); continue; }
        const dir = path.join(s.root, bereich);
        if (rel.split(path.sep)[0] === bereich) { moved.set(id, id); continue; }
        await fsp.mkdir(dir, { recursive: true });
        const dest = freeFile(dir, path.basename(abs, path.extname(abs)), path.extname(abs));
        await fsp.rename(abs, dest);
        moved.set(id, `${s.id}/${bereich}/${path.basename(dest)}`);
      }
      await saveTags((d) => { for (const [old, id] of moved) { const { b, ...rest } = d.tags[old] ?? {}; delete d.tags[old]; d.tags[id] = id.startsWith('dateien/') ? rest : { ...rest, b: bereich }; } });
      const favs = readJson(favFile(), []);
      if (favs.some((f) => moved.has(f))) await writeJson(favFile(), favs.map((f) => moved.get(f) ?? f));
      forget('dateien'); notify('library');
      res.json({ ok: moved.size });
    } catch (e) { fail(res, e); }
  });
  // Am Mac im passenden Programm öffnen. Alles, was selbst ein Programm sein könnte, wird nur im Finder gezeigt.
  app.post('/api/sammlung/oeffnen', async (req, res) => {
    try { const { abs } = fileOf(req.body?.id); await (OPENS.test(abs) && !req.body?.finder ? openPath : reveal)(abs); res.json({ ok: true }); } catch (e) { fail(res, e); }
  });
  // Dateien, die am Mac auf das Symbol im Dock gezogen oder über einen Kurzbefehl geöffnet werden: als Kopie in die Library
  globalThis.__cfAdd = async (paths) => {
    const list = [];
    for (const p of paths) { const tmp = path.join(dirs.media, 'incoming', createHash('sha1').update(p + Date.now()).digest('hex')); await fsp.mkdir(path.dirname(tmp), { recursive: true }); await fsp.copyFile(p, tmp, fs.constants.COPYFILE_FICLONE); list.push({ path: tmp, name: path.basename(p) }); }
    return add(list);
  };

  // Weitere Ordner dazunehmen: Auswahl im Fenster des Macs, die App liest dort nur.
  app.post('/api/sammlung/ordner', async (_req, res) => {
    try {
      const dir = await pickFolder();
      if (!dir) return res.json({ ok: false });
      const list = config().ordner ?? [];
      if ([...sources().filter((s) => !s.extra).map((s) => s.root), ...list.map((o) => o.path)].some((r) => r === dir)) throw new Error('Dieser Ordner ist schon dabei.');
      if (dir === HOME || dir === path.parse(dir).root || HOME.startsWith(dir + path.sep)) throw new Error('Bitte einen kleineren Ordner wählen, nicht den ganzen ' + RECHNER + '.');
      await saveConfig({ ordner: [...list, { id: createHash('sha1').update(dir).digest('hex').slice(0, 8), name: path.basename(dir).slice(0, 40), path: dir }] });
      res.json({ ok: true });
    } catch (e) { fail(res, e); }
  });
  app.delete('/api/sammlung/ordner/:id', async (req, res) => { await saveConfig({ ordner: (config().ordner ?? []).filter((o) => o.id !== req.params.id) }); cache.delete(`o-${req.params.id}`); res.json({ ok: true }); });

  // Alles Eigene mit Bereich und Pfad, für „Library überall“. Mitgeliefertes hat dort jeder schon, die Bilder der anderen Apps bleiben hier
  async function eigene() {
    const { tags } = tagData(), favs = new Set(readJson(favFile(), [])), out = [];
    for (const s of sources().filter((x) => x.own)) for (const i of (await itemsOf(s), await cache.get(s.id)?.busy, await itemsOf(s))) {
      if (!i.at) continue;
      try { out.push({ id: i.id, name: i.name, art: i.art, at: i.at, bereich: bereichOf(i, s, tags[i.id]?.b), fav: favs.has(i.id), abs: fileOf(i.id).abs }); } catch { /* gerade gelöscht */ }
    }
    return out.sort((a, b) => (b.bereich === 'CTAs') - (a.bereich === 'CTAs') || b.at - a.at); // CTAs zuerst, dann das Neueste
  }

  return { fileOf, forget, add, eigene, klein: small };
}
