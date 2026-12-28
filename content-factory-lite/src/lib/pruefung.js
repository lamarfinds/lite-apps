// EU-Check für ein Videoprojekt: sammelt Texte, Dateinamen und Musik aus der Zeitleiste und gibt sie an die Regeln (recht.js).
import { GESETZE, pruefeVideo } from './recht.js';

const file = (src) => { const n = String(src ?? '').split(/[?#]/)[0].split('/').at(-1); try { return decodeURIComponent(n).normalize('NFC'); } catch { return n; } };
// Was auf einer Grafik zu lesen ist, so wie die Regeln es erwarten („Code ABC“, „statt 40 €“, „5 Sterne“)
const graphicText = (c) => [c.title, c.top, c.zahl && `${c.zahl} %`, c.variant === 'rating' ? c.text && `${c.text} Sterne` : c.text, c.old && `statt ${c.old}`, c.code && `Code ${c.code}`, c.url, c.sub, c.note].filter(Boolean).join(' · ');

export function projectInput(project, media = [], loaded = {}) {
  const texte = [], dateien = [], fremd = new Set();
  let musik = false;
  for (const c of project?.clips ?? []) {
    const track = project.tracks?.[c.track] ?? {}; // ausgeblendete und stumme Spuren sind im Export nicht dabei
    if (track.hidden || (c.kind === 'audio' && track.muted)) continue;
    if (c.kind === 'text') texte.push({ t: String(c.name ?? '').replace(/\*/g, ''), von: c.start });
    else if (c.kind === 'caption') texte.push({ t: c.text || c.words?.map((w) => w.w).join(' ') || '', von: c.start });
    else if (c.kind === 'graphic') texte.push({ t: graphicText(c), von: c.start });
    else if (['video', 'image', 'audio'].includes(c.kind)) {
      const m = media.find((x) => x.url === c.src), n = loaded[file(c.src)];
      if (c.name) dateien.push(c.name);
      if (m?.herkunft || (n && !n.eigen)) fremd.add(String(c.name ?? 'Datei').replace(/\.[^.]+$/, ''));
      if (c.kind === 'audio' && (/\/library\/music\//.test(c.src) || (n && !n.eigen))) musik = true;
    }
  }
  return { texte, dateien, musik, fremd: [...fremd] };
}

export function pruefeProjekt(project, media, loaded) {
  const p = projectInput(project, media, loaded), l = pruefeVideo(p);
  if (p.fremd.length) l.push({ id: 'fremd', stufe: 'gelb', titel: 'Aus dem Internet geladen', gesetz: GESETZE.foto, fund: p.fremd.slice(0, 3).map((x) => `„${x}“`).join(', '), key: `fremd.${p.fremd.join('|').slice(0, 200)}`,
    warum: 'Fremde Videos und Töne darfst du nur mit Erlaubnis veröffentlichen. Auch kurze Ausschnitte können geschützt sein.', tun: 'Frag den Urheber und heb die Antwort auf. Ist es deins, setz beim Laden den Haken „Mein Video“.' });
  return l;
}
