// EU-Check: warnt vor Verstößen gegen EU-Recht und seine deutsche Umsetzung. Sperrt nichts und ändert nichts, entscheiden tut Gene.
// Dieselbe Datei steckt im Manager (public/manager/recht.js), in der Content Factory (src/lib/recht.js) und im Studio (Studio/Resources/recht.js).
// Neue Regel: unten in REGELN eine Zeile ergänzen, STAND ändern, dann die Datei an alle drei Orte kopieren.
// Stufen: rot = verstößt sehr wahrscheinlich, gelb = kommt darauf an, bitte prüfen. Ein Programm erkennt nur Muster und ersetzt keinen Rechtsrat.
export const STAND = '2026-12-27';

const G = 'https://www.gesetze-im-internet.de/', E = 'https://eur-lex.europa.eu/eli/';
export const GESETZE = {
  impressum: ['§ 5 DDG (EU: E-Commerce-Richtlinie, Art. 5)', G + 'ddg/__5.html'],
  werbung: ['§ 5a Abs. 4 UWG und § 6 DDG (EU: Richtlinie 2005/29)', G + 'uwg_2004/__5a.html'],
  aktion: ['§ 6 Abs. 1 Nr. 3 DDG (EU: E-Commerce-Richtlinie, Art. 6)', G + 'ddg/__6.html'],
  dsgvo: ['DSGVO, Art. 13', E + 'reg/2016/679/oj/deu'],
  geraet: ['§ 25 TDDDG und DSGVO, Art. 13', G + 'ttdsg/__25.html'],
  marke: ['Unionsmarkenverordnung 2017/1001, Art. 9 und 15', E + 'reg/2017/1001/oj/deu'],
  foto: ['§§ 19a und 72 UrhG (EU: Richtlinie 2001/29)', G + 'urhg/__72.html'],
  preis: ['§ 11 PAngV (EU: Richtlinie 98/6, Art. 6a)', G + 'pangv_2022/__11.html'],
  zoll: ['Verordnung (EU) 2026/382, erklärt vom Finanzministerium', 'https://www.bundesfinanzministerium.de/Content/DE/Standardartikel/Themen/Zoll/wegfall-der-150-euro-zollfreigrenze.html'],
  umwelt: ['Anhang UWG Nr. 4a bis 4c (EU: Richtlinie 2024/825)', G + 'uwg_2004/anhang.html'],
  liste: ['Anhang UWG, verbotene Werbung (EU: Richtlinie 2005/29)', G + 'uwg_2004/anhang.html'],
  irre: ['§ 5 UWG (EU: Richtlinie 2005/29, Art. 6)', G + 'uwg_2004/__5.html'],
  vergleich: ['§ 6 Abs. 2 Nr. 6 UWG (EU: Richtlinie 2006/114)', G + 'uwg_2004/__6.html'],
  kosmetik: ['EU-Kosmetikverordnung 1223/2009, Art. 20', E + 'reg/2009/1223/oj/deu'],
  streit: ['Verordnung (EU) 2024/3228', E + 'reg/2024/3228/oj/deu'],
  ki: ['KI-Verordnung 2024/1689, Art. 50', E + 'reg/2024/1689/oj/deu'],
};

// Ganze Wörter, auch mit Umlauten. \b kennt in JavaScript keine Umlaute
const w = s => new RegExp(`(?<![\\p{L}\\p{N}])(?:${s})(?![\\p{L}\\p{N}])`, 'giu');
// „keine Fakes“ ist keine Werbung für Fakes
const VERNEINT = /(?:kein(?:e|en|er)?|nicht|nie|gegen|no|not|never|don't)\s+(?:[\p{L}-]+\s+){0,2}$/iu;

export const MARKEN = w(('acne studios|adidas|alexander mcqueen|alyx|ami paris|amiri|arc[\'’]?teryx|armani|asics|audemars piguet|balenciaga|balmain|bape|birkenstock|bottega(?: veneta)?|breitling|broken planet|burberry|bvlgari|bulgari|canada goose|carhartt|cartier|'
  + 'casablanca|celine|céline|chanel|chrome hearts|comme des gar[cç]ons|converse|corteiz|crocs|denim tears|diesel|dior|dolce (?:& )?gabbana|ed hardy|eric emanuel|evisu|fear of god|essentials|fendi|ferragamo|fred perry|gallery dept|givenchy|goyard|gucci|hellstar|herm[eè]s|hoka|hublot|hugo boss|'
  + 'jacquemus|jordan|kenzo|lacoste|lanvin|loewe|loro piana|louis vuitton|lululemon|maison margiela|margiela|marni|michael kors|miu ?miu|moncler|montblanc|new balance|new era|nike|(?:the )?north face|off[- ]?white|omega|oakley|palm angels|panerai|patagonia|patek(?: philippe)?|'
  + 'ralph lauren|prada|puma|purple brand|raf simons|ray-?ban|rhude|richard mille|rick owens|rolex|saint laurent|ysl|salomon|sp5der|stone island|st[uü]ssy|supreme|syna world|tag heuer|thom browne|tiffany|timberland|tissot|tommy hilfiger|trapstar|travis scott|tudor|ugg|under armour|'
  + 'vacheron constantin|valentino|van cleef|vans|versace|vetements|vivienne westwood|yeezy|zegna|disney|pok[eé]mon|lego|labubu|airpods|dyson').replace(/ /g, '\\s+'));

// Agenten und Partnerprogramme: Links dorthin bringen eine Provision
const AGENTEN = '(?:boon|lit|hipo|kako|mule|super|oop|ac|css|itao|gt|ootd|hoo|allchina)buy|usfans|sugargoo|orientdig|basetao|cnfans';
export const istPartnerlink = u => new RegExp(`(?:${AGENTEN})\\.|amzn\\.to|awin1?\\.com|digistore24|[?&](?:invite\\w*|ref\\w*|aff\\w*|partner\\w*|promo\\w*|code|tag)=`, 'i').test(String(u || ''));
const LOCKT = w(`(?:rabatt|gutschein|empfehlungs)?code\\s+[A-Z0-9]{3,}|(?:rabatt|gutschein)codes?|\\d{1,2}\\s?%\\s*(?:rabatt|off|auf)|link in (?:der |my |meiner )?bio|affiliate|provision|${AGENTEN}`);
const GENANNT = w('werbung|anzeige|werbevideo'), ENGLISCH = w('ad|ads|advert|sponsored|paid partnership|promotion|pr sample');

// ort: teil = Name eines Teils, text = Text auf der Seite, post = Beitrag oder Video
export const REGELN = [
  { id: 'nachbau', stufe: 'rot', m: w('reps?|replicas?|replika|repliken|1\\s?[:：]\\s?1|aaa\\+*|super ?clones?|mirror quality|fakes?|nachbildung(?:en)?|fälschung(?:en)?|(?:top|best) batch|high copy|1比1').source + '|复刻|高仿', nicht: /margiela/i, titel: 'Klingt nach einer Nachbildung', gesetz: 'marke',
    warum: 'Wer Nachbildungen einer Marke bewirbt, verletzt das Markenrecht. Das kann auch den treffen, der nur verlinkt.', tun: 'Nimm die Ware heraus. Nur das Wort zu streichen hilft nicht, es kommt auf die Ware an.' },
  { id: 'duft', stufe: 'rot', m: 'duftzwillinge?|dupes?|imitate?|nachahmung(?:en)?|kopie von', titel: 'Wirbt mit einer Nachahmung', gesetz: 'vergleich',
    warum: 'Ware als Nachahmung eines Markenprodukts anzupreisen ist verboten. „Duftzwilling“ und „Dupe“ werden oft abgemahnt.', tun: 'Beschreib Duft oder Schnitt mit eigenen Worten, ohne das Original als Vorbild zu nennen.' },
  { id: 'wie', stufe: 'gelb', m: 'riecht (?:genau )?wie|inspiriert von|alternative zu|inspired by|smells like', titel: 'Vergleich mit einem Original', gesetz: 'vergleich',
    warum: 'Wird dabei eine Marke genannt, um eigene oder verlinkte Ware zu verkaufen, gilt das schnell als Werbung mit einer Nachahmung.', tun: 'In einer reinen Meinung ohne Kauflink ist es meist in Ordnung. In Werbung lieber die Duftnoten nennen.' },
  { id: 'zollfrei', stufe: 'rot', orte: 'text post', m: 'zollfrei|kein(?:e|en)? zoll(?:gebühren)?|(?:ganz|versand|lieferung) ohne zoll|no customs(?: fees| duty)?|duty[- ]free', titel: 'Verspricht Einkauf ohne Zoll', gesetz: 'zoll',
    warum: 'Seit dem 1. Juli 2026 kostet auch ein Paket unter 150 € Zoll: pauschal 3 € je Warenart, dazu die Einfuhrumsatzsteuer.', tun: 'Schreib: „Dazu kommen Zoll und Einfuhrumsatzsteuer.“' },
  { id: 'zollalt', stufe: 'gelb', orte: 'text post', m: '(?:unter|bis)\\s*150\\s*(?:€|euro)|zollfreigrenze|je nach wert (?:auch )?zoll', nicht: /pauschal|3 (?:€|euro)/i, titel: 'Alte Zollregel', gesetz: 'zoll',
    warum: 'Die Freigrenze von 150 € gibt es seit dem 1. Juli 2026 nicht mehr.', tun: 'Schreib: „Pakete bis 150 € kosten pauschal 3 € Zoll je Warenart, dazu Einfuhrumsatzsteuer.“' },
  { id: 'umwelt', stufe: 'rot', m: 'nachhaltig(?:e[rsnm]?|keit)?|umweltfreundlich(?:e[rsnm]?)?|umweltschonend(?:e[rsnm]?)?|klima(?:neutral|freundlich)(?:e[rsnm]?)?|co2[- ]?neutral|ökologisch(?:e[rsnm]?)?|eco[- ]?friendly|sustainable|climate neutral', titel: 'Umweltversprechen ohne Beleg', gesetz: 'umwelt',
    warum: 'Seit dem 27. September 2026 sind allgemeine Umweltaussagen ohne anerkannten Nachweis verboten.', tun: 'Streich es oder schreib genau, was belegt ist, zum Beispiel „Stoff aus 60 % recyceltem Polyester“.' },
  { id: 'preis', stufe: 'gelb', m: 'statt\\s*[€¥]?\\s*\\d+[\\d.,]*|streichpreis|(?:stark )?reduziert|runtergesetzt|sale|preissturz', titel: 'Wirbt mit einem alten Preis', gesetz: 'preis',
    warum: 'Ein Rabatt muss sich auf den niedrigsten Preis der letzten 30 Tage beziehen.', tun: 'Nenn nur den heutigen Preis, wenn du den niedrigsten Preis der letzten 30 Tage nicht belegen kannst.' },
  { id: 'knapp', stufe: 'gelb', m: 'nur (?:noch )?heute|nur noch (?:wenige|\\d+)|letzte chance|last chance|fast ausverkauft|only today|gleich weg', titel: 'Baut Zeitdruck auf', gesetz: 'liste',
    warum: 'Falscher Zeitdruck oder erfundene Knappheit sind immer verboten.', tun: 'Nur stehen lassen, wenn es wirklich stimmt.' },
  { id: 'gratis', stufe: 'gelb', m: 'gratis|geschenkt|umsonst|for free|kostenlose[rsn]? (?:versand|lieferung|produkte?|artikel|teile?)|free shipping', titel: 'Verspricht etwas gratis', gesetz: 'liste',
    warum: '„Gratis“ ist verboten, wenn am Ende doch etwas zu zahlen ist, mehr als die unvermeidbaren Kosten für Abholung oder Versand.', tun: 'Schreib dazu, was es kostet oder welche Bedingung gilt.' },
  { id: 'echt', stufe: 'gelb', m: '100\\s?%\\s*(?:original|echt|authentisch|authentic|legit)|garantiert (?:echt|original)|originalware|echtheitsgarantie|authentic', titel: 'Verspricht Echtheit', gesetz: 'irre',
    warum: 'Das darfst du nur sagen, wenn du es belegen kannst. Du siehst die Ware nicht selbst.', tun: 'Ohne Beleg weglassen.' },
  { id: 'spitze', stufe: 'gelb', m: '(?:der|die|das) (?:beste|billigste|günstigste)[rsn]?|(?:nr\\.?|nummer) ?1|günstiger geht(?: es|\'s|’s)? nicht|best(?:er|en) preis|cheapest', titel: 'Behauptet einen Spitzenplatz', gesetz: 'irre',
    warum: '„Der Beste“ oder „der Günstigste“ muss nachweisbar stimmen.', tun: 'Schreib lieber, was dir daran gefällt.' },
  { id: 'stimmen', stufe: 'gelb', m: 'kundenbewertung(?:en)?|verifizierte (?:kunden|käufer|bewertung(?:en)?)|\\d+[\\d.,]* sterne|zufriedene[rn]? kunden|kundenstimmen', titel: 'Wirbt mit Bewertungen', gesetz: 'liste',
    warum: 'Du musst sagen können, wie geprüft wird, dass die Bewertungen von echten Käufern stammen. Erfundene sind verboten.', tun: 'Schreib dazu, woher sie kommen, oder lass sie weg.' },
  { id: 'wirkung', stufe: 'gelb', m: 'hypoallergen|klinisch (?:getestet|bewiesen|geprüft)|dermatologisch (?:getestet|geprüft)|pheromone?n?|hilft gegen|heilt', titel: 'Verspricht eine Wirkung', gesetz: 'kosmetik',
    warum: 'Bei Parfüm und Pflege sind nur belegte Wirkungen erlaubt.', tun: 'Streichen, wenn es dafür keine Untersuchung gibt.' },
  { id: 'streit', stufe: 'gelb', orte: 'text', m: 'ec\\.europa\\.eu/(?:consumers/)?odr|os-plattform|online-streitbeilegung', titel: 'Hinweis auf eine Seite, die es nicht mehr gibt', gesetz: 'streit',
    warum: 'Die EU-Plattform zur Online-Streitbeilegung ist seit dem 20. Juli 2025 abgeschaltet. Der alte Link wird abgemahnt.', tun: 'Den Satz mit dem Link löschen.' },
].map(r => ({ ...r, m: r.id === 'nachbau' ? new RegExp(r.m, 'giu') : w(r.m) }));

const kurz = s => { let h = 5381; for (const c of String(s)) h = (h * 33 ^ c.codePointAt(0)) >>> 0; return h.toString(36); };
const fund = (r, treffer, mehr) => ({ id: r.id, stufe: r.stufe, titel: r.titel, warum: r.warum, tun: r.tun, gesetz: GESETZE[r.gesetz], fund: treffer, ...mehr });

/** Ein Text gegen alle Regeln. Je Regel höchstens ein Treffer, mit den Wörtern, die ihn ausgelöst haben */
export function pruefeText(text, ort = 'text') {
  const t = String(text || '');
  return !t.trim() ? [] : REGELN.filter(r => (r.orte || 'teil text post').includes(ort) && !r.nicht?.test(t)).flatMap(r => {
    const l = [...t.matchAll(r.m)].filter(x => r.id.startsWith('zoll') || !VERNEINT.test(t.slice(0, x.index))).map(x => x[0]);
    return l.length ? [fund(r, [...new Set(l)].slice(0, 5).map(x => `„${x}“`).join(', '), { key: `${r.id}.${kurz(t)}` })] : [];
  });
}

const WERBUNG = { id: 'werbung', stufe: 'rot', titel: 'Werbung ist nicht gekennzeichnet', gesetz: 'werbung', warum: 'Bringt dir ein Code oder Link Geld, muss man das sofort sehen. Das gilt auch für Rabattcodes und den Link in der Bio.', tun: 'Schreib „Werbung“ oder „Anzeige“ gut lesbar an den Anfang.' };
const KI = { id: 'ki', stufe: 'gelb', titel: 'Vielleicht mit KI gemacht', gesetz: 'ki', warum: 'Seit dem 2. August 2026 muss man Bilder, Videos und Stimmen aus der KI kennzeichnen, wenn sie echt wirken.', tun: 'Sieht es echt aus, blend „Mit KI erstellt“ ein.' };
const KINAME = /(?:^|[\s_.-])(?:ki|ai|sora|midjourney|mj|dall-?e|veo\d*|runway|kling|flux|luma|pika|gemini_generated\w*|chatgpt[ _]image|stable[ _-]?diffusion)(?=$|[\s_.-]|\d)/i;

/** Ein Beitrag oder Video. texte: [{ t, von }], von = Sekunde. dateien: Namen der Bilder und Clips. musik: läuft fremder Ton mit? */
export function pruefeVideo({ texte = [], dateien = [], musik = false }) {
  const da = texte.filter(x => String(x.t || '').trim()), alles = da.map(x => x.t).join(' \n '), l = [];
  const lockt = [...alles.matchAll(LOCKT)].map(x => x[0]), sagt = da.filter(x => [...String(x.t).matchAll(GENANNT)].length).map(x => x.von || 0);
  const beleg = [...new Set(lockt)].slice(0, 4).map(x => `„${x}“`).join(', ');
  if (lockt.length && !sagt.length) l.push(fund([...alles.matchAll(ENGLISCH)].length ? { ...WERBUNG, titel: 'Werbung ist nur auf Englisch gekennzeichnet', warum: '„Ad“ oder „Sponsored“ reicht den Medienanstalten auf deutschen Kanälen nicht.' } : WERBUNG, beleg, { key: 'werbung.' + kurz(alles) }));
  else if (lockt.length && Math.min(...sagt) > 1) l.push(fund({ ...WERBUNG, stufe: 'gelb', titel: '„Werbung“ kommt zu spät', warum: 'Der Hinweis gehört an den Anfang des Videos.', tun: 'Zieh den Hinweis auf Sekunde 0.' }, `ab Sekunde ${Math.round(Math.min(...sagt))}`, { key: 'werbung.' + kurz(alles) }));
  l.push(...pruefeText(alles, 'post'));
  const ki = [...new Set(dateien.filter(d => KINAME.test(d)))];
  if (ki.length && !/(?<!\p{L})(?:KI|AI)(?!\p{L})/u.test(alles)) l.push(fund(KI, ki.slice(0, 3).join(', '), { key: 'ki.' + kurz(ki.join()) }));
  if (musik && lockt.length) l.push(fund({ id: 'musik', stufe: 'gelb', titel: 'Musik in einem Werbevideo', gesetz: 'foto', warum: 'Für Werbung brauchst du die Rechte an der Musik. Die normalen Lieder bei TikTok und Instagram sind dafür meist nicht frei.', tun: 'Nimm Musik aus der „Commercial Music Library“ von TikTok oder welche mit Lizenz für Werbung.' }, '', { key: 'musik.' + kurz(alles) }));
  return ordne(l);
}

const ordne = l => [...l].sort((a, b) => (a.stufe === 'gelb') - (b.stufe === 'gelb'));

/** Die ganze Webseite. C = Einstellungen, seller = Liste mit Bild-Erlaubnis, live = { platz: Lücken im Datenschutz, fremd: fremde Skripte } */
export function pruefeSeite(C, { seller, live = {}, post = [] } = {}) {
  const l = [], add = (r, treffer, ziel, mehr) => l.push(fund(r, treffer, { ziel, key: `${r.id}.${kurz(treffer)}`, ...mehr }));
  const i = C.imp || {}, fehlt = [['name', 'Name'], ['str', 'Straße'], ['ort', 'Ort'], ['mail', 'E-Mail']].filter(([k]) => !i[k]).map(x => x[1]);
  const IMP = { id: 'impressum', stufe: 'rot', gesetz: 'impressum', warum: 'Eine Seite, die Geld verdient, braucht ein Impressum, das jeder lesen kann.' };
  if (fehlt.length) add({ ...IMP, titel: 'Das Impressum fehlt', tun: 'Füll es unter „Einstellungen“ aus und schalte es ein. Ein Kontaktfeld ersetzt es nicht, auch eine E-Mail-Adresse muss dort stehen. Dafür reicht eine eigene wie kontakt@deine-seite.de.' }, 'Es fehlt: ' + fehlt.join(', '), 'mehr');
  else if (!i.on) add({ ...IMP, titel: 'Das Impressum ist verborgen', tun: 'Schalte „Impressum für alle zeigen“ ein.' }, 'Besucher sehen nur unscharfe Balken.', 'mehr');
  else if (!i.tel && !C.kontakt?.on) add({ ...IMP, id: 'kontakt', stufe: 'gelb', titel: 'Nur eine Kontaktmöglichkeit', warum: 'Neben der E-Mail-Adresse wird ein zweiter schneller Weg erwartet.', tun: 'Trag eine Telefonnummer ein oder schalte das Kontaktfeld ein.' }, 'Im Impressum steht keine Telefonnummer.', 'mehr');
  const platz = (live.platz || []).filter(x => !fehlt.length && i.on ? !/^(?:Vor- und|Straße|PLZ|deine E-Mail)/.test(x) : true);
  if (platz.length) add({ id: 'datenschutz', stufe: 'rot', titel: 'Der Datenschutz hat Lücken', gesetz: 'dsgvo', warum: 'Besucher müssen lesen können, wer ihre Daten verarbeitet und bei wem sie sich beschweren können.', tun: 'Name, Adresse und Angaben zum Partner trägst du unter „Einstellungen“ ein. Danach „Live stellen“.' }, 'Noch offen: ' + platz.join(', '), 'mehr');
  if (live.fremd?.length) add({ id: 'statistik', stufe: 'rot', titel: 'Eine Besucher-Statistik läuft mit', gesetz: 'geraet', warum: 'Deine Datenschutzseite sagt „keine Analyse“. Cloudflare baut aber von selbst eine Statistik ein.', tun: 'Schalte sie bei Cloudflare aus: „Web Analytics“ (Webanalyse), dann deine Seite, dann die automatische Einrichtung abschalten.' }, 'Lädt von: ' + live.fremd.join(', '), 'https://dash.cloudflare.com/?to=/:account/web-analytics');
  const alt = post.filter(x => Date.now() - x.at > 180 * 864e5).length;
  if (alt) add({ id: 'altepost', stufe: 'gelb', titel: 'Alte Nachrichten löschen', gesetz: 'dsgvo', warum: 'Deine Datenschutzseite verspricht, dass Nachrichten nach spätestens sechs Monaten gelöscht sind.', tun: 'Lösch sie unter „Kontakt“ und auch in deinem E-Mail-Postfach.' }, `${alt} ${alt === 1 ? 'Nachricht ist' : 'Nachrichten sind'} älter als sechs Monate.`, 'kontakt');
  // Links, die Geld bringen, aber nicht als Werbung markiert sind
  for (const [k, wo] of [['links', 'links'], ['news', 'links'], ['blocks', 'aussehen']]) for (const x of C[k] || []) if (x.on && x.u && !x.ad && istPartnerlink(x.u)) add({ ...WERBUNG, warum: 'Der Link führt zu einem Agenten oder Partner und trägt deinen Code.', tun: 'Tippe auf den Stift und schalte „Werbung“ ein.' }, x.t || x.k || x.u, wo, { key: 'werbung.' + x.id });
  const wort = C.text?.Werbung;
  if (wort?.[0] && ![...wort[0].matchAll(GENANNT)].length) add({ ...WERBUNG, titel: 'Der Hinweis „Werbung“ ist überschrieben', warum: 'Über deinen Kauflinks muss „Werbung“ oder „Anzeige“ stehen.', tun: 'Setz den Text unter „Texte“ zurück.' }, `Dort steht jetzt „${wort[0]}“`, 'texte');
  if (C.mod?.deal !== false && !/bedingung|gilt|bis zum|einmal|ab \d|pro konto|neukunden/i.test(`${C.deal?.t || ''} ${C.deal?.s || ''}`)) add({ id: 'aktion', stufe: 'gelb', titel: 'Beim Rabatt fehlen die Bedingungen', gesetz: 'aktion', warum: 'Bei Rabatten muss leicht zu finden sein, für wen sie gelten und wie lange.', tun: 'Ergänz es unter „Links“ in der Zeile unter dem Rabatt, zum Beispiel „Gilt für neue Konten, bis …“. Schau die Bedingungen vorher beim Agenten nach.' }, C.deal?.t || 'Rabatt bei Boonbuy', 'links');
  // Alle Texte von Gene
  const T = [];
  for (const [k, wo, felder] of [['links', 'links', 'ts'], ['news', 'links', 't'], ['blocks', 'aussehen', 'txk'], ['faq', 'texte', 'fa'], ['outs', 'outfits', 't']]) for (const x of C[k] || []) if (x.on) T.push([[...[...felder].map(f => x[f]), x.no].filter(Boolean).join(' \n '), wo, x.t || x.f]);
  for (const [k, v] of Object.entries(C.text || {})) T.push([v.join(' \n '), 'texte', v[0] || k]);
  if (C.note?.on) T.push([C.note.t, 'seite', 'Hinweis-Zeile']);
  T.push([`${C.deal?.t || ''} ${C.deal?.s || ''}`, 'links', 'Rabatt'], [`${C.such?.t || ''} ${C.such?.b || ''}`, 'aussehen', 'Google und Teilen']);
  for (const [t, ziel, wo] of T) for (const f of pruefeText(t)) l.push({ ...f, ziel, wo: String(wo || '').slice(0, 60) });
  // Teile: gleiche Treffer zusammenfassen, abhaken geht trotzdem je Teil
  const an = (C.items || []).filter(x => x.on && x.n && x.p > 0 && !x.u), gruppen = new Map();
  const dazu = (r, x, wort) => { const g = gruppen.get(r.id) || gruppen.set(r.id, { r, teile: [], worte: new Set() }).get(r.id); g.teile.push([x.id, `${r.id}.${x.id}.${kurz(x.n + (x.m || '') + (r.id === 'foto' ? x.shop : ''))}`, x.n]); if (wort) g.worte.add(wort); };
  const darf = seller && new Map(seller.map(s => [s.name.trim().toLowerCase(), s.ok]));
  for (const x of an) {
    for (const f of pruefeText(x.n, 'teil')) dazu({ ...REGELN.find(r => r.id === f.id) }, x, f.fund);
    const marke = `${x.n} ${x.m || ''}`.match(MARKEN)?.[0] || x.m;
    if (marke) dazu({ id: 'marke', stufe: 'gelb', titel: 'Teile mit Markennamen', gesetz: 'marke', warum: 'Eine Marke darfst du nur bewerben, wenn die Ware echt ist und vom Hersteller für den Verkauf in der EU gedacht war. Aus China ist das selten so.', tun: 'Schalte sie aus, wenn du es nicht sicher weißt. Nur den Namen wegzulassen ändert nichts an der Ware.' }, x, `„${marke}“`);
    if (darf && x.img) { const ok = darf.get(String(x.shop || '').trim().toLowerCase()); if (ok !== 'ja') dazu({ id: ok === 'nein' ? 'fotonein' : 'foto', stufe: ok === 'nein' ? 'rot' : 'gelb', titel: ok === 'nein' ? 'Fotos trotz Absage' : 'Fotos ohne eingetragene Erlaubnis', gesetz: 'foto', warum: 'Fotos gehören dem, der sie gemacht hat. Zeigen darfst du sie nur mit Erlaubnis.', tun: ok === 'nein' ? 'Schalte die Teile aus oder nimm die Fotos heraus.' : 'Frag den Shop und trag die Antwort unter „Seller“ ein, mit demselben Namen wie beim Teil.' }, x, x.shop); }
  }
  const zu = new Set(C.recht || []);
  for (const { r, teile, worte } of gruppen.values()) { const offen = teile.filter(t => !zu.has(t[1])); if (offen.length) l.push(fund(r, [...worte].slice(0, 6).join(', '), { ziel: r.id === 'foto' ? 'seller' : 'teile', key: offen[0][1], keys: offen.map(t => t[1]), teile: offen.map(t => t[0]), wo: offen.slice(0, 3).map(t => t[2]).join(', ') + (offen.length > 3 ? ` und ${offen.length - 3} weitere` : '') })); }
  return ordne(l.filter(f => f.keys || !zu.has(f.key)));
}

/** Was kein Programm sehen kann */
export const SELBST = [
  'Ob ein Teil echt ist. Der Name allein sagt das nicht.',
  'Ob Menschen auf deinen Fotos und Videos zugestimmt haben.',
  'Ob du die Rechte an Musik, Schriften und Bildern hast.',
  'Ob der Agent seine Zusagen einhält, zum Beispiel beim Rabatt.',
];
export const veraltet = (heute = Date.now()) => heute - Date.parse(STAND) > 182 * 864e5;
