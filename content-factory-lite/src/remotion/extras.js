// Bausteine aus der Slideshow, gleiche Farben und Regeln.
// Reine Logik ohne React, damit sie testbar ist.

export const LIME = '#D4DE7F';
export const INK = '#0A0A0A';
// a = hell, b = kräftig (Leuchten), c = dunkel (Kontur), n = Anzahl Funken
export const RAR = [
  { id: 'gewoehnlich', name: 'Gewöhnlich', a: '#d3d6da', b: '#8d939b', c: '#3f444b', n: 0 },
  { id: 'ungewoehnlich', name: 'Ungewöhnlich', a: '#b5f46a', b: '#5cb11c', c: '#1b560a', n: 1 },
  { id: 'selten', name: 'Selten', a: '#8fe6ff', b: '#2a98e8', c: '#0a3a88', n: 2 },
  { id: 'episch', name: 'Episch', a: '#eeb3ff', b: '#b14cf0', c: '#46107f', n: 3 },
  { id: 'legendaer', name: 'Legendär', a: '#ffd987', b: '#f08f2a', c: '#86350b', n: 5 },
];
export const tierOf = (id) => RAR.find((r) => r.id === id) ?? null;
export const TIER_OPTIONS = RAR.map((r) => [r.id, r.name]);

// Stufen-Wörter in jeder Schreibweise (auch gebeugt, ae statt ä, Englisch)
const RARW = [
  ['ungewoehnlich', /^un-?gew(ö|oe|o)hnlich(e|er|es|en|em)?$|^uncommon$/],
  ['gewoehnlich', /^gew(ö|oe|o)hnlich(e|er|es|en|em)?$|^common$/],
  ['selten', /^selten(e|er|es|en|em|ste|sten|ster)?$|^rare$/],
  ['episch', /^episch(e|er|es|en|em)?$|^epic$/],
  ['legendaer', /^legend(ä|ae|a)r(e|er|es|en|em)?$|^legendary$/],
];
export function rarWord(t) {
  const w = String(t).toLowerCase().replace(/^[^\p{L}]+|[^\p{L}]+$/gu, '');
  const f = w && RARW.find((x) => x[1].test(w));
  return f ? tierOf(f[0]) : null;
}

// *Wort* oder *zwei Wörter* = markiert. Schlüssel für die Farbwahl ist die Phrase in Kleinbuchstaben.
export const phrases = (t) => [...String(t ?? '').matchAll(/\*([^*]+)\*/g)].map((m) => m[1].trim().toLowerCase());
export const hasRich = (t) => /\*/.test(t ?? '') || String(t ?? '').split(/\s+/).some((w) => rarWord(w));

// Text in Stücke: Leerraum bleibt erhalten, jedes Wort weiß, ob es markiert ist (und welche Stufe) oder selbst ein Stufen-Wort ist.
// hc = { phrase: stufenId } aus dem Inspector. Markiert ohne Stufe = Limette.
export function richTokens(text, hc = {}) {
  const ph = phrases(text);
  let hl = false, pi = -1;
  return String(text ?? '').split(/(\s+)/).filter((s) => s !== '').map((raw) => {
    if (/^\s+$/.test(raw)) return { t: raw, space: true };
    let h = hl, w = raw;
    if (w.startsWith('*')) { h = true; w = w.slice(1); pi++; }
    let end = false;
    if (w.endsWith('*')) { end = true; w = w.slice(0, -1); }
    hl = h && !end;
    if (h) return { t: w, mark: true, tier: tierOf(hc[ph[pi]]) };
    return { t: w, tier: rarWord(w) };
  });
}

// Innenfläche der Beutekarte (Breite : Höhe), damit der Zuschnitt genau passt
export const CARD_RATIO = 7.72 / 10.12;
