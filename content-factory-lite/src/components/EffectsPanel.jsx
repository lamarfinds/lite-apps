// Fertige Effekte: ein Klick legt am Playhead die passenden Ebenen an (ohne Sounds, die kommen aus dem SFX-Tab).
import { WIN } from '../lib/system.js';
import { useState } from 'react';
import { UserRound } from 'lucide-react';
import { clipFromText, uid, useEditor } from '../state/store.js';
import { fitEnd } from '../state/edit.js';
import { currentTime } from '../lib/player.js';
import { cutoutVideo, useCutout } from '../lib/cutout.js';
import { SearchField } from './LibraryBits.jsx';
import { toast } from './ui.jsx';
import { overVideo, probeOn, videoAt } from './Probe.jsx';
import { GRAPHICS, graphicDefaults } from '../remotion/Graphics.jsx';

const ANTON = { font: 'CF Anton-Regular', fontUrl: '/library/fonts/Anton-Regular.ttf', weight: 400 };

const text = (p, t, d, props) => ({ ...clipFromText('clean', t, p), duration: d, shadow: false, stroke: 0, animOut: 'fade', ...props, name: props.text });
const layer = (t, d, props) => ({
  id: uid(), track: 'overlay', kind: 'color', name: props.name ?? 'Hintergrund', start: t, duration: d, trimStart: 0, volume: 1,
  x: 50, y: 50, scale: 1, rotation: 0, opacity: 1, behind: true, ...props,
});
export const graphic = (variant, t, d, extra) => ({
  id: uid(), track: 'overlay', kind: 'graphic', name: GRAPHICS[variant].label, start: t, duration: d, trimStart: 0, volume: 1, opacity: 1,
  ...graphicDefaults(variant), ...extra,
});
// Großes Wort hinter der Person
const bigWord = (p, t, d, word, color) => text(p, t, d, { ...ANTON, text: word, upper: true, color, scale: 0.95, y: 21, maxWidth: 100, behind: true, animIn: 'slam', shadow: true });


// Zoom-Keyframes am Video setzen, bestehende im selben Zeitraum ersetzen.
function zoomKeys(p, t, keys) {
  const v = videoAt(p, t);
  if (!v) return { error: 'Am Playhead liegt kein Video.' };
  const r = t - v.start;
  const end = r + keys.at(-1)[0];
  const kfs = [...(v.keyframes ?? []).filter((f) => f.t < r - 0.01 || f.t > end + 0.01), ...keys.map(([dt, zoom]) => ({ t: r + dt, zoom }))]
    .sort((a, b) => a.t - b.t);
  return { update: [v.id, { keyframes: kfs }] };
}

export const GRAPHIC_DUR = { lfIntro: 3, lfCode: 4, lfGlow: 2.5, lfBadge: 2.5, lfTiers: 3, lfPrice: 3, lfCard: 3, lfCta: 4, lfSwipe: 3, lfNum: 3, lfLogo: 3,  comment: 3.5, chat: 3.5, checklist: 3, badge: 1.8, marker: 2.5, countdown: 3, lowerthird: 3.5, notification: 3, follow: 2.5, price: 3, rating: 3, arrow: 2, circle: 2, question: 3.5, progress: 3, poll: 3.5, hearts: 3 };

export const EFFECT_GROUPS = [
  {
    title: 'Hinter dir', hint: 'stellt dich automatisch frei',
    items: [
      { key: 'word-behind', label: 'Wort hinter dir', swatch: ['#1f2937', '#f8fafc'], person: true, make: (p, t) => [bigWord(p, t, 2.5, 'KRASS', '#ffffff')] },
      { key: 'color-room', label: 'Farbraum', swatch: ['#7c3aed', '#ec4899'], person: true, make: (p, t) => [layer(t, 3, { color: '#7c3aed', color2: '#ec4899' }), bigWord(p, t + 0.1, 2.9, 'WARUM', '#ffffff')] },
      { key: 'sunset', label: 'Sonnenuntergang', swatch: ['#ff8a3d', '#7c3aed'], person: true, make: (p, t) => [layer(t, 3, { color: '#ffb057', color2: '#6d28d9' }), bigWord(p, t + 0.1, 2.9, 'DREAM', '#ffffff')] },
      { key: 'red-wall', label: 'Rote Wand', swatch: ['#ef4444', '#7f1d1d'], person: true, make: (p, t) => [layer(t, 3, { color: '#f43f5e', color2: '#7f1d1d' }), bigWord(p, t + 0.1, 2.9, 'NEIN', '#111111')] },
      { key: 'ocean', label: 'Eisblau', swatch: ['#22d3ee', '#1e3a8a'], person: true, make: (p, t) => [layer(t, 3, { color: '#67e8f9', color2: '#1e3a8a' }), bigWord(p, t + 0.1, 2.9, 'COOL', '#ffffff')] },
      { key: 'spotlight', label: 'Spotlight', swatch: ['#000000', '#fef3c7'], person: true, make: (p, t) => [layer(t, 2.5, { mode: 'spotlight', color: '#05050a', opacity: 0.92, name: 'Spotlight' })] },
      { key: 'portrait', label: 'Porträt-Unschärfe', swatch: ['#94a3b8', '#e2e8f0'], person: true, make: (p, t) => [layer(t, 3, { mode: 'blur', name: 'Unschärfe' })] },
      { key: 'mono', label: 'Nur du in Farbe', swatch: ['#525252', '#f43f5e'], person: true, make: (p, t) => [layer(t, 3, { mode: 'mono', name: 'Schwarz-Weiß' })] },
      {
        key: 'led-sign', label: 'Leuchtschrift', swatch: ['#0f0f1a', '#ff4fd8'], person: true,
        make: (p, t) => [layer(t, 3, { color: '#0b0b14', color2: '#1e1b4b', opacity: 0.8 }), text(p, t + 0.2, 2.8, { text: 'OPEN 24/7', font: 'Avenir Next Condensed', weight: 800, upper: true, color: '#ff4fd8', glow: true, glowColor: '#ff4fd8', scale: 0.5, y: 25, behind: true, animIn: 'type' })],
      },
    ],
  },
  {
    title: 'Wie in den Reels',
    items: [
      { key: 'money-rain', label: 'Geldregen', swatch: ['#8fc98a', '#2e6e34'], person: true,
        make: (p, t) => [{ id: uid(), track: 'overlay', kind: 'confetti', variant: 'money', name: 'Geldregen', start: t, duration: 2.5, trimStart: 0, volume: 1, x: 50, y: 0, scale: 1, rotation: 0, behind: true }] },
      { key: 'emoji-rain', label: 'Emoji-Regen', swatch: ['#ffd23f', '#ff9a62'], make: (p, t) => [{ id: uid(), track: 'overlay', kind: 'confetti', variant: 'emoji', emoji: '😂🔥💯', name: 'Emoji-Regen', start: t, duration: 3, trimStart: 0, volume: 1, x: 50, y: 0, scale: 1, rotation: 0 }] },
      { key: 'heart-rain', label: 'Herz-Regen', swatch: ['#ff5d8f', '#e01e37'], make: (p, t) => [{ id: uid(), track: 'overlay', kind: 'confetti', variant: 'emoji', emoji: '❤️💖💕', name: 'Emoji-Regen', start: t, duration: 3, trimStart: 0, volume: 1, x: 50, y: 0, scale: 1, rotation: 0 }] },
      { key: 'focus', label: 'Fokus', swatch: ['#111111', '#6b7280'], make: (p, t) => [layer(t, 1.5, { mode: 'focus', behind: false, name: 'Fokus' })] },
      { key: 'focus-me', label: 'Fokus auf dich', swatch: ['#111111', '#fde68a'], person: true, make: (p, t) => [layer(t, 2, { mode: 'focus', name: 'Fokus' })] },
    ],
  },
  {
    title: 'Kamera',
    items: [
      { key: 'punch-in', label: 'Punch-in', swatch: ['#0ea5e9', '#6366f1'], make: (p, t) => zoomKeys(p, t, [[0, 1], [0.14, 1.25], [1.15, 1.25], [1.4, 1]]) },
      { key: 'slow-zoom', label: 'Langsam ranzoomen', swatch: ['#14b8a6', '#0ea5e9'], make: (p, t) => zoomKeys(p, t, [[0, 1], [3, 1.15]]) },
      { key: 'flash', label: 'Blitz', swatch: ['#ffffff', '#fde68a'], make: (p, t) => [layer(t, 0.4, { mode: 'flash', color: '#ffffff', behind: false, name: 'Blitz' })] },
    ],
  },
  {
    title: 'Grafiken',
    items: [
      ...Object.entries(GRAPHICS).filter(([, g]) => g.group !== 'lf').map(([key, g]) => ({ key, label: g.label, swatch: [g.c1, g.c2], make: (p, t) => [graphic(key, t, GRAPHIC_DUR[key] ?? 3)] })),
      {
        key: 'confetti', label: 'Konfetti', swatch: ['#ffd23f', '#ff5d8f'],
        make: (p, t) => [
          { id: uid(), track: 'overlay', kind: 'confetti', name: 'Konfetti', start: t, duration: 2.5, trimStart: 0, volume: 1, x: 50, y: 30, scale: 1, rotation: 0 },
          text(p, t, 2.5, { ...ANTON, text: "LET'S GO", upper: true, color: '#ffd23f', stroke: 0.06, strokeColor: '#1a1a1a', shadow: true, scale: 0.6, y: 28, animIn: 'pop' }),
        ],
      },
    ],
  },
];
// Dieselben Overlays wie in der Slideshow, für Videos und Fotos
const projectEnd = (p) => Math.max(5, ...p.clips.map((c) => c.start + c.duration));
EFFECT_GROUPS.push({
  title: 'Finds', hint: 'wie in der Slideshow',
  items: [
    { key: 'lf-head', label: 'Titel mit *Wort*', swatch: ['#0a0a0a', '#D4DE7F'], make: (p, t) => [clipFromText('lfHead', t, p)] },
    { key: 'lf-body', label: 'Text mit Stufen', swatch: ['#2a98e8', '#f08f2a'], make: (p, t) => [clipFromText('lfBody', t, p)] },
    ...Object.entries(GRAPHICS).filter(([, g]) => g.group === 'lf').map(([key, g]) => ({
      key, label: g.label, swatch: ['lfMark', 'lfLogo', 'lfIntro', 'lfCode'].includes(key) ? ['#0a0a0a', '#D4DE7F'] : ['#2a98e8', '#f08f2a'],
      // Wasserzeichen liegt über dem ganzen Video, die anderen am Playhead
      make: (p, t) => [key === 'lfMark' ? graphic(key, 0, projectEnd(p)) : graphic(key, t, GRAPHIC_DUR[key] ?? 3)],
    })),
  ],
});
export const EFFECTS = EFFECT_GROUPS.flatMap((g) => g.items);

export function applyEffect(fx) {
  const ed = useEditor.getState();
  const p = ed.project;
  const t = currentTime();
  const r = fx.make(p, t);
  if (r.error) return toast(r.error);
  const clips = fitEnd(p, Array.isArray(r) ? r : r.clips ?? []);
  ed.setProject({ clips: [...p.clips.map((c) => (r.update && c.id === r.update[0] ? { ...c, ...r.update[1] } : c)), ...clips] });
  const first = clips.find((c) => c.kind === 'text' || c.kind === 'graphic') ?? clips[0];
  if (first) ed.select(first.id);
  if (fx.person && !WIN) {
    const v = videoAt(p, t);
    if (v?.kind === 'video' && !v.personSrc) cutoutVideo(v.src); // Person automatisch freistellen
  }
}

function probe(fx) {
  const p = useEditor.getState().project, t = currentTime(), made = fx.make(p, t), v = videoAt(p, t);
  if (made.error) return { note: made.error };
  return overVideo(Array.isArray(made) ? made : made.clips ?? [], made.update, !WIN && fx.person && v?.kind === 'video' && !v.personSrc ? 'Beim Einsetzen wirst du freigestellt und stehst davor.' : '');
}

export default function EffectsPanel() {
  const jobs = useCutout((s) => s.jobs);
  const running = Object.values(jobs).find((j) => j.progress < 1 && !j.error);
  const failed = Object.values(jobs).find((j) => j.error);
  const [query, setQuery] = useState('');
  const q = query.trim().toLowerCase();
  const groups = EFFECT_GROUPS.map((g) => ({ ...g, items: q ? g.items.filter((fx) => `${fx.label} ${g.title}`.toLowerCase().includes(q)) : g.items })).filter((g) => g.items.length);
  return (
    <div className="effects-panel">
      <SearchField value={query} onChange={setQuery} placeholder="Effekte durchsuchen" />
      {running && <div className="cutout-progress"><span>Person wird freigestellt …</span><div className="bar"><i style={{ width: `${Math.round(running.progress * 100)}%` }} /></div></div>}
      {failed && <p className="error-text small">{failed.error}</p>}
      {groups.map((g) => (
        <div key={g.title}>
          <h4 className="section-title">{g.title}{g.hint && <span className="muted small effect-hint"><UserRound size={11} /> {g.hint}</span>}</h4>
          <div className="effect-grid">
            {g.items.map((fx) => (
              <button key={fx.key} className="effect-card" {...probeOn(() => probe(fx))} onClick={() => applyEffect(fx)}>
                <span className="effect-swatch" style={{ background: `linear-gradient(135deg, ${fx.swatch[0]}, ${fx.swatch[1]})` }} />
                <strong>{fx.label}</strong>
              </button>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}
