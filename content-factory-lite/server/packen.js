// Für Handy und iPad: Seite und Listen gepackt über das WLAN schicken (rund ein Drittel der Größe). Am Mac selbst lohnt sich das nicht.
import fs from 'node:fs';
import path from 'node:path';
import { promisify } from 'node:util';
import { brotliCompress, constants, gzip } from 'node:zlib';

const TYPE = { '.js': 'text/javascript', '.css': 'text/css', '.html': 'text/html', '.webmanifest': 'application/manifest+json' };
const br = promisify(brotliCompress), gz = promisify(gzip), done = new Map();
const small = (file) => { // einmal packen, dann merken
  if (!done.has(file)) done.set(file, fs.promises.readFile(file).then((b) => br(b, { params: { [constants.BROTLI_PARAM_QUALITY]: 6 } }).then((z) => ({ z, etag: `"${b.length}-${z.length}"` }))).catch((e) => { done.delete(file); throw e; }));
  return done.get(file);
};

export function setupPacking({ app, dist }) {
  app.use(async (req, res, next) => {
    if (!req.fern || req.method !== 'GET') return next();
    const accepts = String(req.headers['accept-encoding'] ?? '');
    if (/\bgzip\b/.test(accepts)) { // Listen
      const plain = res.json.bind(res);
      res.json = (data) => {
        const text = JSON.stringify(data);
        if (!text || text.length < 1500) return plain(data);
        gz(text).then((z) => { res.setHeader('Content-Type', 'application/json; charset=utf-8'); res.setHeader('Content-Encoding', 'gzip'); res.setHeader('Vary', 'Accept-Encoding'); res.end(z); }).catch(() => plain(data));
        return res;
      };
    }
    const file = path.join(dist, path.normalize(req.path === '/' ? '/index.html' : req.path)), type = TYPE[path.extname(file)];
    if (!type || !file.startsWith(dist + path.sep) || !/\bgzip\b/.test(accepts)) return next();
    try {
      // Safari und Chrome nehmen brotli über http nicht an und sagen es im Kopf: dann gzip
      const raw = /\bbr\b/.test(accepts) ? await small(file) : await zipped(file);
      res.setHeader('ETag', raw.etag); res.setHeader('Vary', 'Accept-Encoding');
      res.setHeader('Cache-Control', req.path.startsWith('/assets/') ? 'public, max-age=31536000, immutable' : 'no-cache');
      if (req.headers['if-none-match'] === raw.etag) return res.status(304).end();
      res.setHeader('Content-Type', `${type}; charset=utf-8`); res.setHeader('Content-Encoding', raw.gzip ? 'gzip' : 'br'); res.end(raw.z);
    } catch { next(); }
  });
}
const zips = new Map();
const zipped = (file) => {
  if (!zips.has(file)) zips.set(file, fs.promises.readFile(file).then((b) => gz(b, { level: 9 }).then((z) => ({ z, gzip: true, etag: `"g${b.length}-${z.length}"` }))).catch((e) => { zips.delete(file); throw e; }));
  return zips.get(file);
};
