// Werkzeuge, die auf dem Mac rechnen: Hintergrund entfernen, Video kleiner machen, Ton herausholen, bewegter Sticker, bewegte Vorlagen.
import express from 'express';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { spawn } from 'node:child_process';

const PICTURE = /\.(jpe?g|png|webp|heic|heif)$/i;
const FILM = /\.(mp4|mov|m4v|webm)$/i;

// Bildrate, Größe und Bitrate, damit ein Video sicher unter mb Megabyte bleibt
export function plan(meta, mb) {
  const audio = meta.hasAudio ? (mb < 12 ? 64 : 128) : 0; // kbit/s
  const video = Math.floor((mb * 8000 * 0.93) / Math.max(0.5, meta.duration) - audio);
  if (video < 120) throw new Error(`Das Video ist zu lang für ${mb} MB. Kürze es oder wähle eine größere Datei.`);
  const long = video > 3500 ? 1920 : video > 1500 ? 1280 : video > 600 ? 960 : 640;
  const k = Math.min(1, long / Math.max(meta.width, meta.height));
  return { audio, video: Math.min(video, 12000), width: Math.round((meta.width * k) / 2) * 2, height: Math.round((meta.height * k) / 2) * 2 };
}

export function setupTools({ app, dirs, vision, run, probe, library, freeFile, notify, urlFor }) {
  const jobs = new Map();
  const fail = (res, e) => res.status(e.status ?? 400).json({ error: e.stderr?.trim().split('\n').pop() || e.message });

  // Hintergrund entfernen: Bild als Datei im Body oder id aus der Bibliothek, zurück kommt ein PNG mit Transparenz.
  app.post('/api/werkzeug/frei', express.raw({ type: () => true, limit: '60mb' }), async (req, res) => {
    const dir = await fsp.mkdtemp(path.join(os.tmpdir(), 'cf-frei-'));
    try {
      let src;
      if (req.query.id) src = library.fileOf(req.query.id).abs;
      else {
        const ext = path.extname(String(req.query.name ?? '')).toLowerCase();
        if (!Buffer.isBuffer(req.body) || !req.body.length || !PICTURE.test(ext)) throw new Error('Bitte ein Foto wählen (JPG, PNG, WebP oder HEIC).');
        src = path.join(dir, `bild${ext}`);
        await fsp.writeFile(src, req.body);
      }
      if (!PICTURE.test(src)) throw new Error('Das geht nur mit Fotos.');
      const out = path.join(dir, 'frei.png');
      await run(await vision(), ['photo', src, out]);
      res.type('png').send(await fsp.readFile(out));
    } catch (e) { fail(res, e); } finally { await fsp.rm(dir, { recursive: true, force: true }); }
  });

  function ffmpeg(job, seconds, args) {
    return new Promise((ok, no) => {
      const p = spawn('ffmpeg', ['-y', '-v', 'error', '-progress', 'pipe:1', ...args]);
      job.stop = () => p.kill();
      let err = '';
      p.stdout.on('data', (d) => { const m = String(d).match(/out_time_us=(\d+)/g); if (m) job.progress = Math.min(0.99, Number(m.at(-1).slice(12)) / 1e6 / Math.max(0.1, seconds)); });
      p.stderr.on('data', (d) => { err += d; });
      p.on('error', (e) => no(e.code === 'ENOENT' ? new Error('FFmpeg fehlt auf dem Mac (Terminal: brew install ffmpeg).') : e));
      p.on('close', (code) => (code === 0 ? ok() : no(new Error(job.status === 'cancelled' ? 'Abgebrochen' : err.trim().split('\n').pop() || 'Hat nicht geklappt'))));
    });
  }
  const H264 = process.platform === 'darwin' ? ['-c:v', 'h264_videotoolbox', '-allow_sw', '1'] : ['-c:v', 'libx264', '-preset', 'veryfast'];

  app.post('/api/werkzeug/video', async (req, res) => {
    try {
      const { id, art } = req.body ?? {}, { abs } = library.fileOf(id);
      if (!FILM.test(abs)) throw new Error('Bitte ein Video wählen.');
      const meta = await probe(abs), name = String(req.body.name ?? 'Video').replace(/[/\\:*?"<>|\x00-\x1f]/g, ' ').trim().slice(0, 60) || 'Video';
      const from = Math.min(Math.max(0, Number(req.body.von) || 0), Math.max(0, meta.duration - 0.3));
      const job = { status: 'running', progress: 0 }, key = randomUUID().slice(0, 8);
      let out, work;
      if (art === 'klein') {
        const p = plan(meta, Math.min(500, Math.max(3, Number(req.body.mb) || 25)));
        out = freeFile(dirs.exports, `${new Date().toISOString().slice(0, 10)}_${name} klein`, '.mp4');
        work = (tmp) => ffmpeg(job, meta.duration, ['-i', abs, '-map', '0:v:0', '-map', '0:a:0?', '-vf', `scale=${p.width}:${p.height}`, ...H264, '-b:v', `${p.video}k`, '-maxrate', `${Math.round(p.video * 1.2)}k`, '-bufsize', `${p.video * 2}k`,
          '-pix_fmt', 'yuv420p', ...(p.audio ? ['-c:a', 'aac', '-b:a', `${p.audio}k`] : []), '-movflags', '+faststart', tmp]);
      } else if (art === 'ton') {
        if (!meta.hasAudio) throw new Error('Dieses Video hat keinen Ton.');
        await fsp.mkdir(path.join(dirs.library, 'sounds', 'Eigene'), { recursive: true });
        out = freeFile(path.join(dirs.library, 'sounds', 'Eigene'), name, '.m4a');
        work = (tmp) => ffmpeg(job, meta.duration, ['-i', abs, '-vn', '-map', '0:a:0', '-c:a', 'aac', '-b:a', '192k', tmp]);
      } else if (art === 'gif') {
        const long = Math.min(8, Math.max(0.5, Number(req.body.dauer) || 3), meta.duration - from);
        await fsp.mkdir(path.join(dirs.library, 'stickers', 'Animationen'), { recursive: true });
        out = freeFile(path.join(dirs.library, 'stickers', 'Animationen'), name, '.gif');
        work = (tmp) => ffmpeg(job, long, ['-ss', String(from), '-t', String(long), '-i', abs, '-an', '-vf', "fps=14,scale='min(480,iw)':-2:flags=lanczos,split[a][b];[a]palettegen=stats_mode=diff[p];[b][p]paletteuse=dither=bayer:bayer_scale=4", '-loop', '0', tmp]);
      } else throw new Error('Unbekanntes Werkzeug');
      jobs.set(key, job);
      res.json({ id: key });
      const tmp = out.replace(/(\.\w+)$/, '.part$1');
      try {
        await work(tmp);
        await fsp.rename(tmp, out);
        const { size } = await fsp.stat(out);
        library.forget('erstellt', 'sounds', 'sticker');
        notify('library', 'exports');
        Object.assign(job, { status: 'done', progress: 1, size, file: path.basename(out), sammlung: `${{ klein: 'erstellt', ton: 'sounds', gif: 'sticker' }[art]}/${path.relative({ klein: dirs.exports, ton: path.join(dirs.library, 'sounds'), gif: path.join(dirs.library, 'stickers') }[art], out).split(path.sep).join('/')}`, url: urlFor(out) });
      } catch (e) {
        await fsp.rm(tmp, { force: true });
        if (job.status !== 'cancelled') Object.assign(job, { status: 'error', error: e.message });
      }
    } catch (e) { if (!res.headersSent) fail(res, e); }
  });
  app.get('/api/werkzeug/:id', (req, res) => { const job = jobs.get(req.params.id); if (!job) return res.status(404).json({ error: 'Unbekannter Auftrag' }); const { stop, ...info } = job; res.json(info); });
  app.post('/api/werkzeug/:id/stop', (req, res) => { const job = jobs.get(req.params.id); if (job?.status === 'running') { job.status = 'cancelled'; job.stop?.(); } res.json({ ok: true }); });
  return { busy: () => [...jobs.values()].some((j) => j.status === 'running') };
}
export const freeFile = (dir, base, ext) => { let file = path.join(dir, base + ext); for (let i = 2; fs.existsSync(file); i++) file = path.join(dir, `${base} ${i}${ext}`); return file; };
