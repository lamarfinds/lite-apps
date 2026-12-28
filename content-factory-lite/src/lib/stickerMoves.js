// Mitgelieferte Sticker bringen gleich eine passende Bewegung mit (rechts unter „Animation“ änderbar).
const LOOP = {
  Herz: 'heartbeat', 'Schwarzes Herz': 'heartbeat', Herzchen: 'float', Herzaugen: 'heartbeat', 'Herz gebrochen': 'swing',
  Lachen: 'bounce', 'Tränen lachen': 'wiggle', Cool: 'nod', Schock: 'shake', Wütend: 'shake', Weinen: 'sway', Party: 'tada', 'Kopf explodiert': 'pulse', Geist: 'float', Kuss: 'pulse', Geldaugen: 'tada', Schläfrig: 'sway',
  Funkeln: 'blink', 'Funkeln weiß': 'blink', Flamme: 'jelly', Blitz: 'glow', Krone: 'float', Diamant: 'glow', Pokal: 'tada', 'Platz 1': 'swing', Hundert: 'tada', Explosion: 'pulse', Wecker: 'shake', Glühbirne: 'glow', Rakete: 'float', Stern: 'wiggle',
  Zeigefinger: 'poke', Strahlen: 'pulse', 'Fokus-Ecken': 'pulse', Ausrufezeichen: 'bounce', Fragezeichen: 'wiggle',
  Münze: 'coin', Preisschild: 'swing', Tüte: 'swing', Flugzeug: 'float', Lieferwagen: 'jelly', Paket: 'bounce', Lupe: 'orbit',
  Glocke: 'swing', 'Daumen hoch': 'bounce', Musiknote: 'sway', LIVE: 'blink', REC: 'blink', Folgen: 'pulse', 'Mach das Plus weg': 'pulse', 'Plus weg': 'bounce', 'Link in meiner Bio': 'pulse', 'Link im Profil': 'float', 'LINK IN BIO': 'pulse', SALE: 'tada', NEU: 'pulse', WOW: 'tada', KRASS: 'tada', ACHTUNG: 'pulse',
  Sonne: 'rotate', Schneeflocke: 'rotate', Ballon: 'float', Wolke: 'float', Geschenk: 'tada',
};
const IN = { 'Pfeile & Marker': 'zoom', Wörter: 'slam', 'Blasen & Zettel': 'pop' };
const DRAWN = /gemalt|Kringel|Unterstrich|Marker-Strich|Bogen|Schleife/; // sieht aus wie gerade hingemalt

export function stickerMove(m) {
  const [root, cat, file] = String(m.id ?? '').split('/');
  if (root !== 'stickers' || !file?.endsWith('.svg')) return {};
  const name = file.slice(0, -4);
  return { animIn: DRAWN.test(name) ? 'wipe' : IN[cat] ?? 'pop', animLoop: LOOP[name] ?? (/^Pfeil /.test(name) && !DRAWN.test(name) ? (name === 'Pfeil runter' ? 'bounce' : 'poke') : 'none') };
}
