// Die App antwortet nur ihrer eigenen Oberfläche und gekoppelten Geräten, keinem anderen Programm auf diesem Mac.
const NAMED = /^\/(handy|storage|events)$/; // damit prüft der Programmstart, ob die App läuft
export function setupConnect({ app }) {
  // Browser und die App selbst schicken bei jeder Anfrage mit, von welcher Seite sie kommt
  const own = (req) => req.fern || !!req.headers['sec-fetch-site'] || !!req.headers.origin;
  app.use('/api', (req, res, next) => (own(req) || NAMED.test(req.path) ? next() : res.status(403).json({ error: 'Nur für die App selbst.' })));
}
