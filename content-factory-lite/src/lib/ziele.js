// Alles, wohin man springen kann: Bereiche, Werkzeuge und Alben der Library. Daraus bestehen die Leiste, die Links für Widgets
// und Kurzbefehle (contentfactory://bibliothek) und die Startseite der Einstellungen.
import { WIN } from './system.js';
import { Captions, Clapperboard, Clock, Eraser, FileText, FileVideo, Film, FolderHeart, GalleryHorizontal, Images, Lightbulb, Megaphone, Plus, QrCode, Scale, Settings, ShieldCheck, Shirt, Sticker, Wrench } from 'lucide-react';
import { useUi } from '../state/store.js';

const area = (tab, more) => () => useUi.setState({ tab, ...more });
const tool = (id) => area('tools', { tool: id });
const album = (bereich, more) => area('library', { stock: { bereich, ...more } });
export const ZIELE = [
  { id: 'projekte', name: 'Projekte', icon: Film, tab: 'projects', go: area('projects', { projectsView: 'projects' }) },
  { id: 'editor', name: 'Editor', icon: Clapperboard, tab: 'editor', go: area('editor') },
  { id: 'bibliothek', name: 'Library', icon: Images, tab: 'library', go: album('') },
  { id: 'werkzeuge', name: 'Werkzeuge', icon: Wrench, tab: 'tools', go: tool(null) },
  { id: 'slideshow', name: 'Slideshow', icon: GalleryHorizontal, tab: 'slides', go: area('slides') },
  { id: 'ideen', name: 'Ideen', icon: Lightbulb, tab: 'ideas', go: area('ideas') },
  { id: 'einstellungen', name: 'Einstellungen', icon: Settings, tab: 'settings', go: area('settings') },
  { id: 'fertig', name: 'Fertige Videos', icon: Clock, group: 'Library', go: album('Fertige Videos') },
  { id: 'ctas', name: 'CTAs', icon: Megaphone, group: 'Library', go: album('CTAs') },
  { id: 'produkte', name: 'Produkte', icon: Shirt, group: 'Library', go: album('Produkte') },
  { id: 'dokumente', name: 'Dokumente', icon: FileText, group: 'Library', go: album('Dokumente') },
  { id: 'favoriten', name: 'Favoriten', icon: FolderHeart, group: 'Library', go: album('', { fav: true }) },
  { id: 'sticker', name: 'Sticker-Ersteller', kurz: 'Sticker', icon: Sticker, group: 'Werkzeuge', go: tool('sticker') },
  { id: 'freistellen', name: 'Hintergrund entfernen', kurz: 'Freistellen', icon: Eraser, group: 'Werkzeuge', go: tool('frei') },
  { id: 'untertitel', name: 'Untertitel', icon: Captions, group: 'Werkzeuge', go: tool('untertitel') },
  { id: 'umwandeln', name: 'Video umwandeln', kurz: 'Umwandeln', icon: FileVideo, group: 'Werkzeuge', go: tool('video') },
  { id: 'qr', name: 'QR-Code', icon: QrCode, group: 'Werkzeuge', go: tool('qr') },
  { id: 'recht', name: 'EU-Check', icon: Scale, group: 'Werkzeuge', go: tool('recht') },
  { id: 'sicherung', name: 'Sicherung', icon: ShieldCheck, group: 'Einstellungen', go: area('settings', { settings: 'sicherung' }) },
].filter((z) => !WIN || !['freistellen', 'untertitel'].includes(z.id));
export const zielOf = (id) => ZIELE.find((z) => z.id === id);
export const START_BAR = ['projekte', 'editor', 'bibliothek', 'ideen'];
export const START_TOP = ['projekte', 'editor', 'bibliothek', 'werkzeuge', 'slideshow', 'ideen'];
export const barOf = (list, start) => { const ok = (list ?? start).filter(zielOf); return ok.length ? ok : start; };
// Ist man gerade dort? Alben und Werkzeuge nur, wenn genau dieses offen ist.
export function isAt(z, s) {
  if (z.tab === 'library') return s.tab === 'library' && !s.stock?.bereich && !s.stock?.fav;
  if (z.tab === 'tools') return s.tab === 'tools' && !s.tool;
  if (z.tab) return s.tab === z.tab;
  if (z.id === 'favoriten') return s.tab === 'library' && !!s.stock?.fav;
  if (z.group === 'Library') return s.tab === 'library' && s.stock?.bereich === z.name;
  if (z.group === 'Werkzeuge') return s.tab === 'tools' && s.tool === ({ freistellen: 'frei', umwandeln: 'video' }[z.id] ?? z.id);
  return false;
}
export { Plus };

// contentfactory://bibliothek · contentfactory://album?name=CTAs · contentfactory://idee?text=… · contentfactory://neu?titel=…
export function parseLink(link) {
  const m = /^(?:contentfactorylite:\/*|\?ziel=)?([\w-]+)\/?(?:[?&](.*))?$/.exec(String(link ?? '').trim());
  return m && { what: m[1].toLowerCase().replace(/^library$/, 'bibliothek'), args: Object.fromEntries(new URLSearchParams(m[2] ?? '')) };
}
