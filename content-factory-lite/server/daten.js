// Ideen und Profile: liegen als Datei im Arbeitsordner, damit Mac, Handy und iPad dasselbe sehen und die Sicherung sie mitnimmt.
// Die Oberfläche schickt nur, was sich geändert hat. So überschreibt ein Gerät nie die Einträge des anderen.
import path from 'node:path';

const LISTS = { ideen: ['projects', 'ideas', 'regeln'], profile: ['profile'] };
const START = {};
const ID = /^[\w-]{1,40}$/;

// Änderungen einarbeiten: vorhandene Einträge ersetzen, neue anhängen, gelöschte weg
export function merge(old, { put = {}, del = {} }, keys) {
  return Object.fromEntries(keys.map((k) => {
    const gone = new Set(del[k] ?? []), next = new Map((old[k] ?? []).filter((x) => !gone.has(x.id)).map((x) => [x.id, x]));
    // at = Zeitpunkt der Änderung: ein Handy, das länger ohne Verbindung war, überschreibt nichts Neueres
    for (const x of put[k] ?? []) if (x && ID.test(x.id ?? '') && !(next.get(x.id)?.at > (x.at ?? Infinity))) next.set(x.id, x);
    return [k, [...next.values()]];
  }));
}

export function setupData({ app, dirs, readJson, writeJson, notify }) {
  const file = (name) => path.join(dirs.library, `${name}.json`);
  const load = (name) => readJson(file(name), null) ?? START[name] ?? Object.fromEntries(LISTS[name].map((k) => [k, []]));
  let chain = Promise.resolve();
  app.param('daten', (req, res, next, name) => (LISTS[name] ? next() : res.status(404).json({ error: 'Unbekannte Liste' })));
  app.get('/api/daten/:daten', (req, res) => res.json(load(req.params.daten)));
  app.post('/api/daten/:daten', (req, res) => {
    const name = req.params.daten;
    chain = chain.catch(() => {}).then(async () => {
      const next = merge(load(name), req.body ?? {}, LISTS[name]);
      await writeJson(file(name), next);
      res.json(next);
      notify(name);
    }).catch((e) => { if (!res.headersSent) res.status(500).json({ error: e.message }); });
  });
}
