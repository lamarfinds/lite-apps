// Zugriff vom Handy: ein zweiter Anschluss im WLAN, nur solange er in der App eingeschaltet ist,
// und nur für Geräte, die einmal mit QR-Code oder Zahlencode gekoppelt wurden. Der normale Anschluss bleibt auf 127.0.0.1.
import http from 'node:http';
import os from 'node:os';
import { createHash, randomBytes, randomInt, timingSafeEqual } from 'node:crypto';
import { execFile, spawn } from 'node:child_process';
import express from 'express';
import { RECHNER } from './system.js';

export const HANDY_PORT = Number(process.env.CF_HANDY_PORT) || 3022;
const VALID = 10 * 60e3; // so lange gilt ein Code
const COOKIE = 'cf_handy';
const MAC_ONLY = /^\/api\/(share|reveal|handy|storage\/|sammlung\/(ordner|oeffnen)|sicherung\/)/i; // Finder, Teilen-Menü, Umzug und Freigaben bleiben am Mac
const OPEN = /^\/(manifest\.webmanifest|apple-touch-icon\.png|favicon\.ico)$/;
const hash = (s) => createHash('sha256').update(String(s)).digest('hex');
const same = (a, b) => { const x = Buffer.from(hash(a)), y = Buffer.from(hash(b)); return timingSafeEqual(x, y); };

export function deviceName(ua = '') {
  const what = /iPhone/.test(ua) ? 'iPhone' : /iPad/.test(ua) ? 'iPad' : /Android/.test(ua) ? 'Android-Handy' : /Macintosh/.test(ua) ? 'Mac' : /Windows/.test(ua) ? 'Windows-PC' : 'Gerät';
  return what;
}

const page = (msg = '') => `<!DOCTYPE html><html lang="de"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover,maximum-scale=1,user-scalable=no">
<title>Content Factory Lite koppeln</title><link rel="apple-touch-icon" href="/apple-touch-icon.png"><style>
:root{color-scheme:light dark;font:17px/1.5 -apple-system,system-ui,sans-serif}body{margin:0;min-height:100dvh;display:flex;flex-direction:column;justify-content:flex-end;gap:14px;padding:24px max(20px,calc(50% - 210px)) calc(24px + env(safe-area-inset-bottom));box-sizing:border-box;background:light-dark(#f2f2f3,#0b0b0c);color:light-dark(#0b0b0c,#f4f4f5)}
h1{font-size:28px;line-height:1.15;margin:0}p{margin:0;color:light-dark(#5b5b60,#a1a1a8)}form{display:grid;gap:12px}input{font:600 32px ui-monospace,monospace;letter-spacing:.24em;text-align:center;height:68px;border:0;border-radius:20px;background:light-dark(#fff,#1c1c20);color:inherit;width:100%;box-sizing:border-box}
button{font:inherit;font-weight:650;height:58px;border:0;border-radius:99px;background:light-dark(#0b0b0c,#f4f4f5);color:light-dark(#fff,#0b0b0c)}.e{color:light-dark(#c81e3a,#ff6b7d)}@media(min-width:700px) and (min-height:600px){body{justify-content:center}}</style></head><body>
<h1>Dieses Gerät koppeln</h1><p>Öffne am ${RECHNER} die Content Factory Lite, oben rechts auf das Handy-Symbol. Dort steht ein Code mit 6 Zahlen.</p>${msg ? `<p class="e" role="alert">${msg}</p>` : ''}
<form method="post" action="/koppeln"><input name="code" inputmode="numeric" autocomplete="one-time-code" maxlength="7" aria-label="Code" placeholder="000000" autofocus required><button>Koppeln</button></form></body></html>`;

export function setupHandy({ app, config, saveConfig, notify, localGuard }) {
  let server = null, awake = null, pair = null, error = null, localName = '';
  const state = () => ({ on: false, devices: [], ...config().handy });
  const save = (patch) => saveConfig({ handy: { ...state(), ...patch } });
  if (process.platform === 'darwin') execFile('/usr/sbin/scutil', ['--get', 'LocalHostName'], (e, out) => { if (!e) localName = out.trim(); });

  const ip = () => {
    const all = Object.entries(os.networkInterfaces()).flatMap(([name, list]) => list.filter((a) => a.family === 'IPv4' && !a.internal).map((a) => ({ name, address: a.address })));
    return (all.find((a) => a.name === 'en0') ?? all.find((a) => a.name.startsWith('en')) ?? all.find((a) => /wi-?fi|wlan/i.test(a.name)) ?? all.find((a) => !/vEthernet|virtual|vmware|wsl/i.test(a.name)) ?? all[0])?.address ?? null;
  };
  const info = () => ({
    on: !!server, error, port: HANDY_PORT, ip: ip(), name: localName ? `${localName}.local` : null,
    devices: state().devices.map(({ hash: _, ...d }) => d), pair: pair && pair.until > Date.now() ? { code: pair.code, key: pair.key, until: pair.until } : null,
  });

  function start() {
    if (server) return Promise.resolve();
    return new Promise((ok, no) => {
      const s = http.createServer(app);
      s.once('error', (e) => { error = e.code === 'EADDRINUSE' ? 'Der Anschluss 3022 ist schon belegt.' : e.message; no(new Error(error)); });
      s.listen(HANDY_PORT, '0.0.0.0', () => {
        server = s; error = null; ok();
        if (process.platform !== 'darwin') return;
        awake = spawn('/usr/bin/caffeinate', ['-s', '-w', String(process.pid)], { stdio: 'ignore' }).on('error', () => {}); // am Netzteil nicht einschlafen
      });
    });
  }
  function stop() {
    pair = null;
    awake?.kill(); awake = null;
    server?.close(); server?.closeAllConnections(); server = null;
  }
  process.once('exit', () => awake?.kill());

  const known = (req) => {
    const token = (req.headers.cookie ?? '').split(/;\s*/).find((c) => c.startsWith(`${COOKIE}=`))?.slice(COOKIE.length + 1);
    return token ? state().devices.find((d) => d.hash === hash(token)) : null;
  };
  async function join(req, res) {
    const token = randomBytes(32).toString('base64url');
    pair = null; // jeder Code gilt für genau ein Gerät
    const old = known(req); // dasselbe Gerät noch einmal: kein doppelter Eintrag
    await save({ devices: [...state().devices.filter((d) => d.id !== old?.id), { id: randomBytes(4).toString('hex'), name: deviceName(req.headers['user-agent']), at: new Date().toISOString(), hash: hash(token) }].slice(-20) });
    notify('handy');
    res.setHeader('Set-Cookie', `${COOKIE}=${token}; Path=/; Max-Age=31536000; HttpOnly; SameSite=Strict`);
    res.redirect(303, '/');
  }
  const wrong = (res, msg) => setTimeout(() => res.status(403).type('html').send(page(msg)), 500); // bremst Ausprobieren

  // Vor allem anderen: entscheidet, wer hereindarf. Der Anschluss sagt, ob die Anfrage vom Mac selbst kommt.
  const form = express.urlencoded({ extended: false, limit: '1kb' });
  app.use((req, res, next) => {
    if (req.socket.localPort !== HANDY_PORT) return localGuard(req, res, next);
    res.setHeader('Content-Security-Policy', "frame-ancestors 'self'");
    res.setHeader('Referrer-Policy', 'same-origin');
    const ownOrigin = !req.headers.origin || req.headers.origin === `http://${req.headers.host}`;
    if (!ownOrigin && req.method !== 'GET') return res.status(403).json({ error: 'Nicht erlaubt' });
    if (req.path === '/koppeln' && req.method === 'GET') {
      if (!req.query.k) return known(req) ? res.redirect('/') : res.type('html').send(page());
      if (known(req)) return res.redirect('/');
      return pair && pair.until > Date.now() && same(req.query.k, pair.key) ? join(req, res).catch(next) : wrong(res, `Dieser QR-Code ist abgelaufen. Lass dir am ${RECHNER} einen neuen zeigen.`);
    }
    if (req.path === '/koppeln' && req.method === 'POST') return form(req, res, () => {
      if (!pair || pair.until < Date.now()) return wrong(res, `Der Code ist abgelaufen. Lass dir am ${RECHNER} einen neuen zeigen.`);
      if (same(String(req.body?.code ?? '').replace(/\D/g, ''), pair.code)) return join(req, res).catch(next);
      if (++pair.tries >= 5) { pair = null; notify('handy'); return wrong(res, `Zu oft falsch. Lass dir am ${RECHNER} einen neuen Code zeigen.`); }
      wrong(res, 'Der Code stimmt nicht.');
    });
    if (OPEN.test(req.path) && req.method === 'GET') return next();
    if (!known(req)) return req.method === 'GET' && (req.headers.accept ?? '').includes('text/html') ? res.redirect('/koppeln') : res.status(401).json({ error: 'Dieses Gerät ist nicht gekoppelt.' });
    if (MAC_ONLY.test(req.path)) return res.status(403).json({ error: `Das geht nur am ${RECHNER}.` });
    req.fern = true;
    next();
  });

  app.get('/api/handy', (_req, res) => res.json(info()));
  app.post('/api/handy', express.json(), async (req, res) => {
    try {
      const on = !!req.body?.on;
      if (on) await start(); else stop();
      await save({ on });
      res.json(info());
    } catch (e) { res.status(500).json({ error: e.message }); }
  });
  app.post('/api/handy/code', (_req, res) => {
    if (!server) return res.status(409).json({ error: 'Der Handy-Zugang ist aus.' });
    pair = { key: randomBytes(18).toString('base64url'), code: String(randomInt(1e6)).padStart(6, '0'), until: Date.now() + VALID, tries: 0 };
    res.json(info());
  });
  app.delete('/api/handy/:id', async (req, res) => { await save({ devices: state().devices.filter((d) => d.id !== req.params.id) }); res.json(info()); });

  return { resume: () => { if (state().on) start().catch(() => {}); }, stop };
}
