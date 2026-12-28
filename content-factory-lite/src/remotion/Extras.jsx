// Overlays wie in der Slideshow, als Text-Darstellung und als Grafiken für Videos.
// Alles aus der Frame-Nummer berechnet (Vorschau = Export). u = 1/10 der Clip-Breite wie in Graphics.jsx.
import { Img, spring } from 'remotion';
import { cropStyle } from '../lib/crop.js';
import { INK, LIME, RAR, TIER_OPTIONS, richTokens, tierOf } from './extras.js';

// shortcut: "Lilita One" (Comic-Schrift der Slideshow) liegt nicht in der Library, Arial Rounded springt ein. Datei nach library/fonts legen und hier als fontUrl laden, wenn der genaue Look nötig ist.
export const PL = '"Lilita One", "Arial Rounded MT Bold", sans-serif';
const MONO = { font: 'CF SpaceMono-Bold', url: '/library/fonts/SpaceMono-Bold.ttf' };
const GROT = { font: 'CF SpaceGrotesk-Bold', url: '/library/fonts/SpaceGrotesk-Bold.woff2' };
const SOFT = { damping: 18, stiffness: 150, mass: 0.8 };
const at = (f, fps, delay = 0, config = SOFT) => (f < delay * fps ? 0 : spring({ frame: f - delay * fps, fps, config }));
const lines = (s) => String(s ?? '').split('\n').map((l) => l.trim()).filter(Boolean);
const grad = (r) => `linear-gradient(180deg, ${r.a}, ${r.b})`;
const gradText = (g) => ({ background: g, WebkitBackgroundClip: 'text', backgroundClip: 'text', color: 'transparent' });

// Stufen-Wort: Verlauf hell nach kräftig, dunkle Kontur, Leuchten in der Farbe (wie drawLines in der Slideshow)
function TierWord({ r, children, back }) {
  if (back) return <span style={{ fontFamily: PL, fontWeight: 400, color: 'transparent', WebkitTextStroke: 0, textShadow: 'none' }}>{children}</span>;
  return (
    <span style={{ position: 'relative', display: 'inline-block', fontFamily: PL, fontWeight: 400 }}>
      <span aria-hidden style={{ position: 'absolute', inset: 0, color: r.c, WebkitTextStroke: `0.14em ${r.c}`, textShadow: `0 0 0.45em ${r.b}, 0 0 0.2em ${r.b}`, paintOrder: 'stroke fill' }}>{children}</span>
      <span style={{ position: 'relative', ...gradText(grad(r)), WebkitTextStroke: 0, textShadow: 'none' }}>{children}</span>
    </span>
  );
}

// Text mit *Markierung* (Limette oder gewählte Stufe) und automatisch leuchtenden Stufen-Wörtern.
// back = unsichtbare Kopie für die Kontur-Ebene, gleiche Breiten, damit beide Ebenen deckungsgleich bleiben.
export function RichText({ text, hc, back }) {
  return richTokens(text, hc).map((o, i) => {
    if (o.space) return o.t;
    if (o.tier) return <TierWord key={i} r={o.tier} back={back}>{o.t}</TierWord>;
    if (o.mark) {
      const box = { padding: '0 0.12em', margin: '0 -0.02em', borderRadius: '0.16em', boxDecorationBreak: 'clone', WebkitBoxDecorationBreak: 'clone' };
      return back
        ? <span key={i} style={{ ...box, color: 'transparent', WebkitTextStroke: 0, textShadow: 'none' }}>{o.t}</span>
        : <span key={i} style={{ ...box, background: LIME, color: INK, textShadow: 'none', WebkitTextStroke: 0 }}>{o.t}</span>;
    }
    return o.t;
  });
}

// Vierzackiger Funke mit Rand in der dunklen Stufenfarbe
function Spark({ x, y, s, edge, f, fps, i }) {
  const tw = 0.8 + 0.2 * Math.sin(f / fps * 5 + i * 1.7);
  return (
    <svg viewBox="-1.2 -1.2 2.4 2.4" width={s * 2} height={s * 2} style={{ position: 'absolute', left: x - s, top: y - s, transform: `scale(${tw})`, filter: 'drop-shadow(0 0 4px rgba(255,255,255,.9))', overflow: 'visible' }}>
      <path d="M0-1Q.12-.12 1 0Q.12 .12 0 1Q-.12 .12-1 0Q-.12-.12 0-1Z" fill="#fff" stroke={edge} strokeWidth=".14" strokeLinejoin="round" />
    </svg>
  );
}
const SPARKS = [[1.02, -0.1, 0.26], [0.06, 1.08, 0.17], [1.08, 0.75, 0.15], [0.02, -0.08, 0.19], [0.55, -0.22, 0.13]]; // relativ zu Breite/Höhe

// Linien-Symbole für die Aufrufe, passend zum ersten Wort (wie ctaKind in der Slideshow)
const ctaKind = (t) => (/folg|abo/i.test(t) ? 'plus' : /lik|herz|gefällt/i.test(t) ? 'heart' : /speicher|merk|save/i.test(t) ? 'mark'
  : /komment|schreib|frag/i.test(t) ? 'bubble' : /teil|schick|share/i.test(t) ? 'share' : /link|bio|\.com/i.test(t) ? 'link' : 'arrow');
const CTA_PATHS = {
  plus: <path d="M-4 0H4M0-4V4" />,
  heart: <path d="M0 3.8C-7-.5-3.5-6.2 0-2.2 3.5-6.2 7-.5 0 3.8Z" fill="currentColor" />,
  mark: <path d="M-3-4.5H3V4.5L0 2-3 4.5Z" />,
  bubble: <path d="M-4.5-3.8H4.5V2.4H.5L-3 4.5-1.8 2.4H-4.5Z" />,
  share: <path d="M-4 3.5Q-3.5-1.5 2.5-1.5M.5-3.8 3-1.5.5.8" />,
  link: <><rect x="-4.5" y="-1.6" width="5" height="3.2" rx="1.6" /><rect x="-.5" y="-1.6" width="5" height="3.2" rx="1.6" /></>,
  arrow: <path d="M-3.5 0H3.5M1-2.5 3.5 0 1 2.5" />,
};

// Logo-Wort in Space Mono, Klammern in Farbe 2
function Mono({ word, size, ink, acc }) {
  return (
    <span style={{ fontFamily: `"${MONO.font}", "Space Mono", Menlo, monospace`, fontWeight: 700, fontSize: size, letterSpacing: '0.02em', color: ink, lineHeight: 1, whiteSpace: 'nowrap' }}>
      <span style={{ color: acc }}>[</span>{word || START_WORT}<span style={{ color: acc }}>]</span>
    </span>
  );
}

const START_WORT = 'logo';
const tierField = ['tier', 'Stufe', TIER_OPTIONS];
const pick = (clip, fallback = 'selten') => tierOf(clip.tier) ?? tierOf(fallback);

export const LF_GRAPHICS = {
  lfGlow: {
    label: 'Seltenheit · Leuchtschrift', group: 'lf', c1: '#ffffff', c2: '#ffffff', scale: 0.9, y: 22, noDark: true, noColors: true,
    tier: 'selten', text: '', fields: [tierField, ['text', 'Eigener Text (leer = Stufe)']],
    render: ({ clip, u, f, fps }) => {
      const r = pick(clip), t = clip.text?.trim() || `(${r.name.toUpperCase()})`, pulse = 1 + 0.12 * Math.sin(f / fps * 3);
      const fs = u * 1.15, w = t.length * fs * 0.52;
      return (
        <div style={{ position: 'relative', fontFamily: PL, fontSize: fs, lineHeight: 1.1, whiteSpace: 'nowrap', color: r.a,
          textShadow: `0 0 ${0.22 * fs * pulse}px ${r.b}, 0 0 ${0.55 * fs * pulse}px ${r.b}, 0 0 ${1.1 * fs * pulse}px ${r.b}` }}>
          <span style={{ position: 'relative' }}>{t}<span aria-hidden style={{ position: 'absolute', inset: 0, color: '#fff', opacity: 0.55, textShadow: 'none' }}>{t}</span></span>
          {SPARKS.slice(0, r.n).map(([sx, sy, ss], i) => <Spark key={i} x={sx * w} y={sy * fs * 1.1} s={ss * fs} edge={r.c} f={f} fps={fps} i={i} />)}
        </div>
      );
    },
  },

  lfBadge: {
    label: 'Seltenheit · Abzeichen', group: 'lf', c1: '#ffffff', c2: '#ffffff', scale: 0.8, y: 22, noDark: true, noColors: true,
    tier: 'episch', text: '', fields: [tierField, ['text', 'Eigener Text (leer = Stufe)']],
    render: ({ clip, u, f, fps }) => {
      const r = pick(clip, 'episch'), t = clip.text?.trim() || r.name.toUpperCase(), h = u * 1.3;
      return (
        <div style={{ position: 'relative', padding: `${h * 0.2}px ${h * 0.3}px` }}>
          <div style={{ position: 'relative', transform: 'skewX(-14deg)', height: h, padding: `0 ${h * 0.55}px`, display: 'grid', placeItems: 'center',
            background: `linear-gradient(180deg, ${r.a}, ${r.b} 55%, ${r.c})`, border: `${h * 0.08}px solid #fff`, borderRadius: h * 0.06,
            boxShadow: `${h * 0.05}px ${h * 0.1}px 0 rgba(0,0,0,.35), 0 0 ${h * 0.5}px ${r.b}aa`, overflow: 'hidden' }}>
            <div style={{ position: 'absolute', inset: 0, background: 'repeating-linear-gradient(100deg, rgba(255,255,255,.16) 0 6%, transparent 6% 17%), linear-gradient(180deg, rgba(255,255,255,.22) 0 36%, transparent 36%)' }} />
            <span style={{ position: 'relative', fontFamily: PL, fontSize: h * 0.62, color: '#fff', WebkitTextStroke: `${h * 0.13}px ${r.c}`, paintOrder: 'stroke fill', whiteSpace: 'nowrap', lineHeight: 1 }}>{t}</span>
          </div>
          {SPARKS.slice(0, r.n).map(([sx, sy, ss], i) => <Spark key={i} x={h * 0.3 + sx * t.length * h * 0.42} y={h * 0.2 + sy * h} s={ss * h} edge={r.c} f={f} fps={fps} i={i} />)}
        </div>
      );
    },
  },

  lfTiers: {
    label: 'Stufen-Leiste', group: 'lf', c1: '#ffffff', c2: '#ffffff', scale: 0.55, y: 14, noDark: true, noColors: true,
    tier: '', fields: [['tier', 'Hervorheben', [['', 'Keine'], ...TIER_OPTIONS]]],
    render: ({ clip, u, f, fps }) => (
      <div style={{ display: 'flex', gap: u * 0.2, alignItems: 'center' }}>
        {RAR.map((r, i) => {
          const p = at(f, fps, i * 0.08, { damping: 13, stiffness: 190, mass: 0.6 }), on = clip.tier === r.id, dim = clip.tier && !on;
          return (
            <div key={r.id} style={{ transform: `translateY(${(1 - p) * u}px) scale(${(on ? 1.18 : 1) * (0.6 + 0.4 * p)})`, opacity: Math.min(1, p * 1.5) * (dim ? 0.55 : 1),
              background: `linear-gradient(180deg, ${r.a}, ${r.b})`, color: '#fff', fontFamily: PL, fontSize: u * 0.42, padding: `${u * 0.16}px ${u * 0.26}px`,
              borderRadius: u * 0.18, border: `${u * 0.04}px solid rgba(255,255,255,.8)`, WebkitTextStroke: `${u * 0.07}px ${r.c}`, paintOrder: 'stroke fill',
              boxShadow: on ? `0 0 ${u * 0.6}px ${r.b}` : `0 ${u * 0.06}px ${u * 0.2}px rgba(0,0,0,.3)`, whiteSpace: 'nowrap' }}>{r.name}</div>
          );
        })}
      </div>
    ),
  },

  lfPrice: {
    label: 'Preis-Pille', group: 'lf', c1: '#ffffff', c2: '#ffffff', scale: 0.8, y: 70, noDark: true, noColors: true,
    tier: 'legendaer', yuan: '89', eur: '11', weight: '',
    fields: [['tier', 'Stufe', [['', 'Limette'], ...TIER_OPTIONS]], ['yuan', 'Preis in ¥'], ['eur', 'Euro, gerundet (leer = ohne)'], ['weight', 'Gewicht in g (leer = ohne)']],
    render: ({ clip, u }) => {
      const r = tierOf(clip.tier), bg = r ? `linear-gradient(180deg, ${r.a}, ${r.b})` : LIME;
      return (
        <div style={{ display: 'flex', alignItems: 'baseline', gap: u * 0.25, padding: `${u * 0.22}px ${u * 0.45}px`, borderRadius: 999, background: bg,
          boxShadow: r ? `0 0 ${u * 0.7}px ${r.b}99, 0 ${u * 0.08}px ${u * 0.25}px rgba(0,0,0,.3)` : `0 ${u * 0.08}px ${u * 0.25}px rgba(0,0,0,.3)`,
          border: `${u * 0.04}px solid rgba(255,255,255,.75)`, whiteSpace: 'nowrap' }}>
          <span style={{ fontFamily: PL, fontSize: u * 0.8, color: '#fff', WebkitTextStroke: `${u * 0.12}px ${r?.c ?? INK}`, paintOrder: 'stroke fill', lineHeight: 1 }}>¥{clip.yuan}</span>
          {clip.eur && <span style={{ fontWeight: 700, fontSize: u * 0.4, color: r?.c ?? INK }}>≈ {clip.eur} €</span>}
          {clip.weight && <span style={{ fontWeight: 600, fontSize: u * 0.32, color: r?.c ?? INK, opacity: 0.8 }}>· {clip.weight} g</span>}
        </div>
      );
    },
  },

  lfCard: {
    label: 'Beutekarte', group: 'lf', c1: '#ffffff', c2: '#ffffff', scale: 0.75, y: 45, noDark: true, noColors: true, image: true,
    tier: 'legendaer', title: 'Hoodie', yuan: '89', fields: [tierField, ['title', 'Name'], ['yuan', 'Preis in ¥ (leer = ohne)']],
    render: ({ clip, u, f, fps, mediaBase }) => {
      const r = pick(clip, 'legendaer'), glow = 0.85 + 0.15 * Math.sin(f / fps * 2.4);
      return (
        <div style={{ position: 'relative', width: u * 8, height: u * 10.4 }}>
          {/* Eigenes Bild auf der Farbe der Stufe (sichtbar bei durchsichtigen PNGs); „Ganz“ lässt unten Platz für den Namen */}
          {clip.img && (
            <div style={{ position: 'absolute', inset: u * 0.14, borderRadius: u * 0.46, overflow: 'hidden', background: `radial-gradient(circle at 50% 38%, ${r.a}, ${r.b} 45%, ${r.c})` }}>
              <Img src={mediaBase + clip.img} style={{ position: 'absolute', ...cropStyle(clip.imgCrop), ...(clip.imgFit === 'contain'
                ? { left: u * 0.35, top: u * 0.35, width: u * 7.02, height: u * 7.1, objectFit: 'contain', filter: `drop-shadow(0 ${u * 0.12}px ${u * 0.18}px rgba(0,0,0,.45))` }
                : { inset: 0, width: '100%', height: '100%', objectFit: 'cover' }) }} />
            </div>
          )}
          {/* Rahmen in der Stufenfarbe, ohne Bild innen frei: das Foto oder Video darunter scheint durch */}
          <div style={{ position: 'absolute', inset: 0, borderRadius: u * 0.6, padding: u * 0.16, background: `linear-gradient(160deg, ${r.a}, ${r.b} 50%, ${r.c})`,
            WebkitMask: 'linear-gradient(#000 0 0) content-box exclude, linear-gradient(#000 0 0)', mask: 'linear-gradient(#000 0 0) content-box exclude, linear-gradient(#000 0 0)',
            filter: `drop-shadow(0 0 ${u * 0.5 * glow}px ${r.b})` }} />
          <div style={{ position: 'absolute', left: u * 0.16, right: u * 0.16, bottom: u * 0.16, height: u * 3, borderRadius: `0 0 ${u * 0.45}px ${u * 0.45}px`,
            background: `linear-gradient(180deg, transparent, ${r.c}ee 55%)` }} />
          <div style={{ position: 'absolute', left: 0, right: 0, bottom: u * 0.55, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: u * 0.12 }}>
            <span style={{ fontFamily: PL, fontSize: u * 0.38, letterSpacing: '0.12em', color: r.a }}>{r.name.toUpperCase()}</span>
            <span style={{ fontFamily: PL, fontSize: u * 0.85, color: '#fff', WebkitTextStroke: `${u * 0.1}px ${r.c}`, paintOrder: 'stroke fill', lineHeight: 1, textAlign: 'center', maxWidth: u * 7.2 }}>{clip.title}</span>
            {clip.yuan && <span style={{ fontFamily: PL, fontSize: u * 0.55, color: INK, background: grad(r), borderRadius: 999, padding: `${u * 0.06}px ${u * 0.3}px`, border: `${u * 0.03}px solid #fff` }}>¥{clip.yuan}</span>}
          </div>
          {SPARKS.slice(0, r.n).map(([sx, sy, ss], i) => <Spark key={i} x={sx * u * 8} y={sy * u * 10.4} s={ss * u * 1.6} edge={r.c} f={f} fps={fps} i={i} />)}
        </div>
      );
    },
  },

  lfCta: {
    label: 'Folgen-Aufrufe', group: 'lf', c1: LIME, c2: INK, scale: 0.8, y: 55, dark: true, colorLabels: ['Kreis', 'Symbol'], darkLabel: 'Dunkle Felder',
    text: 'Folgen für Teil 2\nLiken, wenn was für dich dabei war\nSpeichern für später\nKommentier dein Lieblingsteil\nAlle Links im Profil',
    fields: [['text', 'Eine Zeile pro Aufruf']],
    render: ({ clip, u, f, fps, c1, c2, dark }) => (
      <div style={{ display: 'flex', flexDirection: 'column', gap: u * 0.22, width: u * 9.4 }}>
        {lines(clip.text).map((l, i) => {
          const p = at(f, fps, 0.12 + i * 0.12);
          return (
            <div key={i} style={{ display: 'flex', alignItems: 'center', gap: u * 0.3, padding: `${u * 0.2}px ${u * 0.3}px`, borderRadius: u * 0.5,
              background: dark ? 'rgba(18,18,18,.82)' : 'rgba(255,255,255,.92)', color: dark ? '#F5F5F5' : INK, border: `1px solid ${dark ? 'rgba(255,255,255,.12)' : 'rgba(0,0,0,.08)'}`,
              boxShadow: `0 ${u * 0.08}px ${u * 0.3}px rgba(0,0,0,.25)`, transform: `translateX(${(1 - p) * -u * 1.2}px)`, opacity: Math.min(1, p * 1.4) }}>
              <span style={{ width: u * 0.75, height: u * 0.75, flex: 'none', borderRadius: '50%', background: c1, color: c2, display: 'grid', placeItems: 'center' }}>
                <svg viewBox="-6 -6 12 12" width={u * 0.48} height={u * 0.48} fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">{CTA_PATHS[ctaKind(l)]}</svg>
              </span>
              <span style={{ fontWeight: 600, fontSize: u * 0.42, lineHeight: 1.2 }}>{l}</span>
            </div>
          );
        })}
      </div>
    ),
  },

  lfSwipe: {
    label: 'Wisch-Pfeil', group: 'lf', c1: '#ffffff', c2: INK, scale: 0.7, y: 86, noDark: true, colorLabels: ['Fläche', 'Schrift'],
    text: 'Wisch für mehr', fields: [['text', 'Text (leer = nur Pfeil)']],
    render: ({ clip, u, f, fps, c1, c2 }) => {
      const nudge = Math.max(0, Math.sin((f / fps) * Math.PI * 1.4)) * u * 0.22;
      return (
        <div style={{ display: 'flex', alignItems: 'center', gap: u * 0.3, padding: `${u * 0.24}px ${u * 0.5}px`, borderRadius: 999, background: c1, color: c2,
          boxShadow: `0 ${u * 0.08}px ${u * 0.3}px rgba(0,0,0,.25)`, fontWeight: 600, fontSize: u * 0.48, whiteSpace: 'nowrap' }}>
          {clip.text?.trim() && <span>{clip.text}</span>}
          <svg viewBox="0 0 24 24" width={u * 0.6} height={u * 0.6} fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" style={{ transform: `translateX(${nudge}px)` }}>
            <path d="M4 12h15M13 6l6 6-6 6" />
          </svg>
        </div>
      );
    },
  },

  lfNum: {
    label: 'Nummer', group: 'lf', c1: LIME, c2: INK, scale: 0.6, y: 10, x: 12, noDark: true, colorLabels: ['Kreis', 'Zahl'],
    text: '01', fields: [['text', 'Nummer']], fonts: [GROT],
    render: ({ clip, u, c1, c2 }) => (
      <div style={{ minWidth: u * 1.5, height: u * 1.5, padding: `0 ${u * 0.3}px`, borderRadius: 999, background: c1, color: c2, display: 'grid', placeItems: 'center',
        fontFamily: `"${GROT.font}", "Space Grotesk", sans-serif`, fontWeight: 700, fontSize: u * 0.75, letterSpacing: '0.02em', boxShadow: `0 ${u * 0.06}px ${u * 0.25}px rgba(0,0,0,.25)` }}>{clip.text}</div>
    ),
  },

  lfLogo: {
    label: 'Logo + Adresse', group: 'lf', c1: '#F5F5F5', c2: LIME, scale: 0.8, y: 88, noDark: true, colorLabels: ['Schrift', 'Klammern'],
    wort: START_WORT, top: '', url: 'deine-seite.de', sub: '', fields: [['wort', 'Dein Logo als Wort'], ['top', 'Text oben (leer = ohne)'], ['url', 'Adresse'], ['sub', 'Text unten (leer = ohne)']], fonts: [MONO],
    render: ({ clip, u, c1, c2 }) => (
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: u * 0.18, color: c1, textShadow: '0 2px 10px rgba(0,0,0,.25)' }}>
        {clip.top && <span style={{ fontWeight: 600, fontSize: u * 0.42, letterSpacing: '0.02em' }}>{clip.top}</span>}
        <Mono word={clip.wort} size={u * 1.1} ink={c1} acc={c2} />
        {clip.url && <span style={{ fontWeight: 600, fontSize: u * 0.46, letterSpacing: '0.03em' }}>{clip.url}</span>}
        {clip.sub && <span style={{ fontWeight: 600, fontSize: u * 0.34, opacity: 0.7, letterSpacing: '0.02em' }}>{clip.sub}</span>}
      </div>
    ),
  },

  // Logo-Animation: füllt ein ganzes Video oder liegt als Sticker darüber
  lfIntro: {
    label: 'Logo-Animation', group: 'lf', c1: '#F5F5F5', c2: LIME, scale: 1, y: 50, noDark: true, ownEnter: true, colorLabels: ['Schrift', 'Klammern'],
    wort: START_WORT, art: 'auf', url: 'deine-seite.de', fields: [['wort', 'Dein Logo als Wort'], ['art', 'Bewegung', [['auf', 'Aufklappen'], ['tipp', 'Tippen'], ['stempel', 'Stempel'], ['licht', 'Lichtkante']]], ['url', 'Zeile darunter (leer = ohne)']], fonts: [MONO],
    render: ({ clip, u, f, fps, c1, c2 }) => {
      const wort = clip.wort || START_WORT, s = u * 2.6 * Math.min(1, 5 / (wort.length + 2)), fam = { fontFamily: `"${MONO.font}", "Space Mono", Menlo, monospace`, fontWeight: 700, fontSize: s, lineHeight: 1, letterSpacing: '0.02em' };
      const go = (d, c) => at(f, fps, d, c), art = clip.art ?? 'auf';
      const typed = Math.max(0, Math.min(wort.length, Math.floor((f / fps - 0.25) / 0.16)));
      const open = art === 'auf' ? go(0.15, { damping: 15, stiffness: 120, mass: 0.9 }) : 1;
      const hit = art === 'stempel' ? go(0.05, { damping: 11, stiffness: 260, mass: 0.7 }) : 1;
      const width = s * 0.62 * wort.length * 1.02, late = art === 'tipp' ? 0.95 : art === 'stempel' ? 0.45 : 0.6, line = go(late);
      const word = art === 'tipp' ? wort.slice(0, typed) : wort, caret = art === 'tipp' && f / fps < 1.5 && Math.floor(f / fps * 4) % 2 === 0;
      const sweep = art === 'licht' ? ((f / fps - 0.2) / 0.9) * 140 - 20 : null;
      const shine = sweep === null ? {} : { WebkitMaskImage: `linear-gradient(100deg, #000 ${sweep - 14}%, rgba(0,0,0,${f / fps > 0.2 ? 0.16 : 0}) ${sweep}%)`, maskImage: `linear-gradient(100deg, #000 ${sweep - 14}%, rgba(0,0,0,${f / fps > 0.2 ? 0.16 : 0}) ${sweep}%)` };
      return (
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: u * 0.35 }}>
          <div style={{ ...fam, display: 'flex', alignItems: 'center', color: c1, transform: art === 'stempel' ? `scale(${2.4 - 1.4 * hit}) rotate(${(1 - hit) * -14}deg)` : undefined, opacity: art === 'stempel' ? Math.min(1, hit * 2) : 1, ...shine }}>
            <span style={{ color: c2 }}>[</span>
            <span style={{ width: width * open, overflow: 'hidden', display: 'grid', placeItems: 'center', height: s * 1.25 }}>
              <span style={{ width, textAlign: art === 'tipp' ? 'left' : 'center', whiteSpace: 'pre', transform: `translateY(${art === 'auf' ? (1 - go(0.32)) * s : 0}px)` }}>{word}{caret && <span style={{ color: c2 }}>_</span>}</span>
            </span>
            <span style={{ color: c2 }}>]</span>
          </div>
          {clip.url && <span style={{ fontWeight: 600, fontSize: u * 0.62, letterSpacing: '0.03em', color: c1, opacity: Math.min(1, line * 1.3), transform: `translateY(${(1 - line) * u * 0.6}px)` }}>{clip.url}</span>}
        </div>
      );
    },
  },

  // Rabattcode als Abreiß-Zettel; die Zahl zählt hoch, danach läuft einmal Licht darüber
  lfCode: {
    label: 'Rabattcode', group: 'lf', c1: LIME, c2: INK, scale: 0.8, y: 50, noDark: true, colorLabels: ['Zettel', 'Schrift'],
    zahl: '10', text: 'auf alles', code: 'DEINCODE', note: 'Werbung',
    fields: [['zahl', 'Prozent'], ['text', 'Worauf'], ['code', 'Code'], ['note', 'Kennzeichnung (leer = ohne)']], fonts: [MONO, GROT],
    render: ({ clip, u, f, fps, c1, c2 }) => {
      const w = u * 9.2, h = u * 4.7, cut = w * 0.6, r = u * 0.32, end = Number.parseInt(clip.zahl, 10);
      const count = at(f, fps, 0.12, { damping: 26, stiffness: 70, mass: 1 }), n = Number.isFinite(end) ? Math.min(end, Math.round(end * count * 1.02)) : clip.zahl;
      const show = at(f, fps, 0.55, { damping: 12, stiffness: 180, mass: 0.7 }), x = ((f / fps - 1.1) / 0.7) * 150 - 25, sway = Math.sin(f / fps * 2.2) * 1.1;
      const hole = (cy) => `radial-gradient(circle at ${cut}px ${cy}px, transparent ${r}px, #000 ${r + 0.8}px)`;
      const mask = { WebkitMaskImage: `${hole(0)}, ${hole(h)}`, maskImage: `${hole(0)}, ${hole(h)}`, WebkitMaskComposite: 'source-in', maskComposite: 'intersect' };
      return (
        <div style={{ transform: `rotate(${-3 + sway}deg)`, filter: `drop-shadow(0 ${u * 0.14}px ${u * 0.3}px rgba(0,0,0,.35))` }}>
          <div style={{ position: 'relative', width: w, height: h, borderRadius: u * 0.55, background: c1, color: c2, overflow: 'hidden', display: 'flex', ...mask }}>
            <div style={{ width: cut, padding: `0 ${u * 0.5}px`, display: 'flex', flexDirection: 'column', justifyContent: 'center' }}>
              <span style={{ fontFamily: `"${GROT.font}", "Space Grotesk", sans-serif`, fontWeight: 700, fontSize: u * 2.15, lineHeight: 0.95, letterSpacing: '-0.05em', whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums' }}>{n} %</span>
              <span style={{ fontWeight: 700, fontSize: u * 0.52, marginTop: u * 0.14, lineHeight: 1.15 }}>{clip.text}</span>
            </div>
            <div style={{ flex: 1, borderLeft: `${u * 0.05}px dashed ${c2}55`, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: u * 0.16, margin: `${r * 1.5}px 0` }}>
              <span style={{ fontWeight: 700, fontSize: u * 0.36, opacity: 0.7 }}>Code</span>
              <span style={{ fontFamily: `"${MONO.font}", "Space Mono", Menlo, monospace`, fontWeight: 700, fontSize: Math.min(u * 0.92, (w - cut) * 0.82 / Math.max(1, String(clip.code).length * 0.62)), background: c2, color: c1, borderRadius: u * 0.2, padding: `${u * 0.1}px ${u * 0.22}px`, transform: `scale(${0.4 + 0.6 * show})`, opacity: Math.min(1, show * 1.6), whiteSpace: 'nowrap' }}>{clip.code}</span>
            </div>
            <div style={{ position: 'absolute', inset: 0, background: `linear-gradient(105deg, transparent ${x - 12}%, rgba(255,255,255,.55) ${x}%, transparent ${x + 12}%)` }} />
          </div>
          {clip.note && <div style={{ marginTop: u * 0.2, textAlign: 'right', fontWeight: 600, fontSize: u * 0.34, color: '#fff', textShadow: '0 1px 6px rgba(0,0,0,.6)' }}>{clip.note}</div>}
        </div>
      );
    },
  },

  lfMark: {
    label: 'Wasserzeichen', group: 'lf', c1: '#ffffff', c2: '#ffffff', scale: 0.5, ownEnter: true, noFade: true, noDark: true, colorLabels: ['Farbe'],
    wort: START_WORT, strength: '0.06', fields: [['wort', 'Dein Logo als Wort'], ['strength', 'Stärke', [['0.04', 'Leise'], ['0.06', 'Mittel'], ['0.1', 'Deutlich']]]], fonts: [MONO],
    // Logo-Wort schräg und versetzt über das ganze Bild, damit niemand das Video als eigenes ausgibt
    render: ({ clip, u, W, H, c1 }) => {
      const sz = u * 0.9, dx = sz * (4.4 + 0.6 * Math.max(0, (clip.wort || START_WORT).length - 3)), dy = sz * 2.7, R = Math.hypot(W, H) / 2, rows = [];
      for (let y = -R, j = 0; y < R + dy; y += dy, j++) {
        const row = [];
        for (let x = -R - (j % 2) * dx / 2; x < R + dx; x += dx) row.push(<div key={`${j}-${x}`} style={{ position: 'absolute', left: x, top: y, transform: 'translate(-50%,-50%)' }}><Mono word={clip.wort} size={sz} ink={c1} acc={c1} /></div>);
        rows.push(...row);
      }
      return (
        <div style={{ position: 'relative', width: W, height: H, overflow: 'hidden', opacity: Number(clip.strength) || 0.06, pointerEvents: 'none' }}>
          <div style={{ position: 'absolute', left: W / 2, top: H / 2, transform: 'rotate(-24deg)' }}>{rows}</div>
        </div>
      );
    },
  },
};
