// Gestaltete Grafiken (Kommentar, Nachrichten, Checkliste, Badge …): Glas-Look mit Transparenz,
// Verläufen, runden Formen und weichen Feder-Animationen. Alles aus der Frame-Nummer berechnet,
// damit Vorschau und Export Bild für Bild gleich sind.
// Maßeinheit u = 1/10 der Clip-Breite (scale × Videobreite), so skaliert alles zusammen.
import { interpolate, spring, useCurrentFrame, useVideoConfig } from 'remotion';
import { applyKeyframes } from './animations.js';
import { fontStack } from './text.js';
import { LF_GRAPHICS } from './Extras.jsx';
import { CHAT_GAP, CHAT_START, visibleChat } from './chat.js';

export const GRAPHIC_FONT = { font: 'CF Inter', fontUrl: '/library/fonts/Inter.ttf' };
const clamp = { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' };
const SOFT = { damping: 18, stiffness: 150, mass: 0.8 }; // rund, kaum Überschwingen
const BOUNCY = { damping: 12, stiffness: 200, mass: 0.6 };

const springAt = (f, fps, delay = 0, config = SOFT) => (f < delay * fps ? 0 : spring({ frame: f - delay * fps, fps, config }));
const lines = (s) => String(s ?? '').split('\n').map((l) => l.trim()).filter(Boolean);
const rand = (i, k) => { const x = Math.sin(i * 127.1 + k * 311.7) * 43758.5453; return x - Math.floor(x); };

// Milchglas: halbtransparent, verwischt das Video dahinter, feine helle Kante oben.
function glass(u, dark) {
  return {
    background: dark
      ? 'linear-gradient(160deg, rgba(48,48,62,0.62), rgba(18,18,26,0.5))'
      : 'linear-gradient(160deg, rgba(255,255,255,0.86), rgba(255,255,255,0.62))',
    backdropFilter: `blur(${u * 0.45}px) saturate(170%)`,
    WebkitBackdropFilter: `blur(${u * 0.45}px) saturate(170%)`,
    border: `${Math.max(1, u * 0.025)}px solid ${dark ? 'rgba(255,255,255,0.16)' : 'rgba(255,255,255,0.75)'}`,
    boxShadow: `0 ${u * 0.3}px ${u * 1.1}px rgba(0,0,0,0.28), inset 0 ${u * 0.03}px 0 rgba(255,255,255,${dark ? 0.14 : 0.9})`,
    borderRadius: u * 0.7,
    color: dark ? '#fff' : '#14141c',
  };
}
const gradText = (grad) => ({ background: grad, WebkitBackgroundClip: 'text', backgroundClip: 'text', color: 'transparent' });

// Text, der sich selbst tippt, ohne dass die Box dabei springt (voller Text unsichtbar als Platzhalter).
function Typed({ text, f, fps, start = 0, cps = 24 }) {
  const n = Math.max(0, Math.floor((f / fps - start) * cps));
  const caret = n < text.length && Math.floor(f / (fps * 0.25)) % 2 === 0;
  return (
    <span style={{ display: 'grid' }}>
      <span style={{ gridArea: '1/1', visibility: 'hidden' }}>{text}</span>
      <span style={{ gridArea: '1/1' }}>{text.slice(0, n)}{caret && <span style={{ opacity: 0.5 }}>|</span>}</span>
    </span>
  );
}

function Check({ p, size }) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} style={{ display: 'block' }}>
      <path d="M6.5 12.5l3.6 3.6 7.4-8.2" fill="none" stroke="#fff" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"
        pathLength="1" strokeDasharray="1" strokeDashoffset={1 - p} />
    </svg>
  );
}

const STAR = 'M12 2.4l2.95 6 6.6.95-4.78 4.65 1.13 6.57L12 17.47l-5.9 3.1 1.13-6.57L2.45 9.35l6.6-.95z';
const HEART = 'M12 21s-7.5-4.6-9.6-9.1C.9 8.6 2.9 4.8 6.6 4.8c2.2 0 3.7 1.2 5.4 3.1 1.7-1.9 3.2-3.1 5.4-3.1 3.7 0 5.7 3.8 4.2 7.1C19.5 16.4 12 21 12 21z';

// Jede Grafik: Standardwerte (Text, Farben, Größe) und eine Zeichenfunktion.
// fields = welche Texte der Inspector zum Bearbeiten anbietet.
export const GRAPHICS = {
  comment: {
    label: 'Kommentar', c1: '#ff7a59', c2: '#ff3d8b', scale: 0.85, y: 72,
    title: 'lisa.creates', text: 'wie hast du das gemacht?? 😭', fields: [['title', 'Name'], ['text', 'Kommentar']],
    render: ({ clip, u, f, fps, grad, dark }) => (
      <div style={{ ...glass(u, dark), display: 'flex', gap: u * 0.42, padding: `${u * 0.45}px ${u * 0.55}px`, width: u * 10, alignItems: 'flex-start' }}>
        <div style={{ width: u * 1.15, height: u * 1.15, borderRadius: '50%', background: grad, flex: 'none', display: 'grid', placeItems: 'center', color: '#fff', fontWeight: 800, fontSize: u * 0.5, boxShadow: `0 ${u * 0.08}px ${u * 0.3}px rgba(0,0,0,0.2)` }}>
          {(clip.title ?? '?').trim().charAt(0).toUpperCase()}
        </div>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ fontWeight: 700, fontSize: u * 0.4, opacity: 0.55, marginBottom: u * 0.06 }}>{clip.title}</div>
          <div style={{ fontWeight: 600, fontSize: u * 0.56, lineHeight: 1.25 }}><Typed text={clip.text ?? ''} f={f} fps={fps} start={0.3} /></div>
        </div>
        <svg viewBox="0 0 24 24" width={u * 0.62} height={u * 0.62} style={{ flex: 'none', marginTop: u * 0.3, transform: `scale(${1 + 0.35 * Math.sin(Math.min(1, Math.max(0, f / fps - 1.4) / 0.3) * Math.PI)})` }}>
          <path d={HEART} fill={f / fps > 1.4 ? '#ff3d6e' : 'none'} stroke={f / fps > 1.4 ? '#ff3d6e' : 'currentColor'} strokeOpacity={0.5} strokeWidth="2" />
        </svg>
      </div>
    ),
  },

  chat: {
    label: 'Nachrichten', c1: '#3b82f6', c2: '#8b5cf6', scale: 0.85, y: 22,
    text: 'bist du wach?\n↩ ja, was ist los?\nhast du das gesehen 😳', fields: [], chat: true, darkLabel: 'Antworten dunkel', ownEnter: true,
    render: ({ clip, u, f, fps, grad, dark }) => {
      const msgs = visibleChat(clip.text);
      return (
        <div style={{ display: 'flex', flexDirection: 'column', gap: u * 0.22, width: u * 10 }}>
          {msgs.map(({ reply, text }, i) => {
            const at = CHAT_START + i * CHAT_GAP;
            const p = springAt(f, fps, at, BOUNCY);
            const typing = f / fps > at - 0.35 && f / fps < at + 0.02;
            return (
              <div key={i} style={{ position: 'relative', alignSelf: reply ? 'flex-start' : 'flex-end' }}>
                {typing && (
                  <div style={{ position: 'absolute', [reply ? 'left' : 'right']: 0, top: '50%', transform: 'translateY(-50%)', ...glass(u, true), borderRadius: u * 0.6, padding: `${u * 0.28}px ${u * 0.4}px`, display: 'flex', gap: u * 0.12 }}>
                    {[0, 1, 2].map((d) => (
                      <span key={d} style={{ width: u * 0.16, height: u * 0.16, borderRadius: '50%', background: '#fff', opacity: 0.4 + 0.6 * Math.max(0, Math.sin(f / fps * 9 - d * 0.9)) }} />
                    ))}
                  </div>
                )}
                <div style={{
                  ...(reply ? { background: dark ? '#2c2c34' : '#f1f1f4', color: dark ? '#fff' : '#14141c' } : { background: grad, color: '#fff' }),
                  fontWeight: 600, fontSize: u * 0.56, lineHeight: 1.25, padding: `${u * 0.26}px ${u * 0.42}px`, overflowWrap: 'anywhere',
                  borderRadius: `${u * 0.62}px ${u * 0.62}px ${u * (reply ? 0.62 : 0.16)}px ${u * (reply ? 0.16 : 0.62)}px`, maxWidth: u * 8,
                  boxShadow: `0 ${u * 0.14}px ${u * 0.5}px rgba(0,0,0,0.22), inset 0 ${u * 0.03}px 0 rgba(255,255,255,0.3)`,
                  transform: `scale(${0.6 + 0.4 * p}) translateY(${(1 - p) * u * 0.3}px)`, transformOrigin: reply ? '0% 100%' : '100% 100%', opacity: Math.min(1, p * 1.6),
                }}>{text}</div>
              </div>
            );
          })}
        </div>
      );
    },
  },

  checklist: {
    label: 'Checkliste', c1: '#22c55e', c2: '#14b8a6', scale: 0.8, y: 64,
    title: 'Mein Plan', text: 'Idee\nDrehen\nPosten', fields: [['title', 'Überschrift'], ['text', 'Punkte (einer pro Zeile)']],
    render: ({ clip, u, f, fps, grad, dark }) => (
      <div style={{ ...glass(u, dark), padding: `${u * 0.5}px ${u * 0.6}px`, width: u * 8.5 }}>
        {clip.title && <div style={{ fontWeight: 800, fontSize: u * 0.62, marginBottom: u * 0.3 }}>{clip.title}</div>}
        {lines(clip.text).map((item, i) => {
          const row = springAt(f, fps, 0.15 + i * 0.5);
          const tick = springAt(f, fps, 0.45 + i * 0.5, BOUNCY);
          return (
            <div key={i} style={{ display: 'flex', alignItems: 'center', gap: u * 0.32, padding: `${u * 0.14}px 0`, opacity: row, transform: `translateX(${(1 - row) * u * 0.6}px)` }}>
              <div style={{ position: 'relative', width: u * 0.72, height: u * 0.72, flex: 'none', borderRadius: '50%', border: `${u * 0.05}px solid ${dark ? 'rgba(255,255,255,0.35)' : 'rgba(0,0,0,0.18)'}` }}>
                <div style={{ position: 'absolute', inset: -u * 0.05, borderRadius: '50%', background: grad, transform: `scale(${tick})`, display: 'grid', placeItems: 'center' }}>
                  <Check p={interpolate(tick, [0.4, 1], [0, 1], clamp)} size={u * 0.56} />
                </div>
              </div>
              <span style={{ fontWeight: 650, fontSize: u * 0.56, opacity: 1 - 0.35 * tick }}>{item}</span>
            </div>
          );
        })}
      </div>
    ),
  },

  badge: {
    label: 'Badge', c1: '#ff3b5c', c2: '#ff8a3d', scale: 0.6, y: 62, rotation: -6,
    text: 'FAKE', fields: [['text', 'Text']], ownEnter: true,
    render: ({ clip, u, f, fps, grad, c1 }) => {
      const p = springAt(f, fps, 0, BOUNCY);
      const ring = interpolate(f / fps, [0.08, 0.6], [0, 1], clamp);
      return (
        <div style={{ position: 'relative', transform: `scale(${2.2 - 1.2 * p})`, opacity: Math.min(1, p * 2.5) }}>
          <div style={{ position: 'absolute', inset: 0, borderRadius: 999, border: `${u * 0.08}px solid ${c1}`, transform: `scale(${1 + ring * 0.5})`, opacity: ring > 0 && ring < 1 ? 1 - ring : 0 }} />
          <div style={{
            position: 'relative', overflow: 'hidden', background: grad, color: '#fff', fontWeight: 900, fontSize: u * 1.25, letterSpacing: '0.02em',
            padding: `${u * 0.22}px ${u * 0.75}px`, borderRadius: 999, whiteSpace: 'nowrap', textTransform: 'uppercase',
            boxShadow: `0 ${u * 0.25}px ${u * 0.9}px ${c1}77, inset 0 ${u * 0.05}px 0 rgba(255,255,255,0.5), inset 0 -${u * 0.08}px ${u * 0.2}px rgba(0,0,0,0.15)`,
          }}>
            <div style={{ position: 'absolute', left: 0, right: 0, top: 0, height: '50%', background: 'linear-gradient(180deg, rgba(255,255,255,0.35), rgba(255,255,255,0))' }} />
            <span style={{ position: 'relative', textShadow: `0 ${u * 0.04}px ${u * 0.12}px rgba(0,0,0,0.2)` }}>{clip.text}</span>
          </div>
        </div>
      );
    },
  },

  marker: {
    label: 'Marker', c1: '#ffe14d', c2: '#ffb020', scale: 0.7, y: 70, rotation: -2,
    text: 'merk dir das', fields: [['text', 'Text']],
    render: ({ clip, u, f, fps, grad }) => {
      const p = interpolate(f / fps, [0.15, 0.6], [0, 1], { ...clamp, easing: (x) => 1 - (1 - x) ** 3 });
      return (
        <div style={{ position: 'relative', padding: `0 ${u * 0.25}px`, fontWeight: 850, fontSize: u * 0.95, color: '#15151c', whiteSpace: 'nowrap' }}>
          <div style={{ position: 'absolute', left: 0, top: '12%', bottom: '6%', width: `${p * 100}%`, background: grad, opacity: 0.92, borderRadius: u * 0.22, transform: 'skewX(-6deg)', boxShadow: `0 ${u * 0.12}px ${u * 0.4}px rgba(0,0,0,0.25)` }} />
          <span style={{ position: 'relative' }}>{clip.text}</span>
        </div>
      );
    },
  },

  countdown: {
    label: 'Countdown', c1: '#a78bfa', c2: '#22d3ee', scale: 0.5, y: 64, dark: true,
    text: '3', fields: [['text', 'Start-Zahl']], ownEnter: true,
    render: ({ clip, u, f, fps, grad, dark, id }) => {
      const n = Math.max(1, Math.min(10, parseInt(clip.text, 10) || 3));
      const per = clip.duration / n;
      const t = f / fps;
      const i = Math.min(n - 1, Math.floor(t / per));
      const local = t - i * per;
      const pop = springAt(f - Math.round(i * per * fps), fps, 0, BOUNCY);
      const appear = springAt(f, fps);
      const R = 44, C = 2 * Math.PI * R;
      return (
        <div style={{ ...glass(u, dark), width: u * 5, height: u * 5, borderRadius: '50%', position: 'relative', display: 'grid', placeItems: 'center', transform: `scale(${0.7 + 0.3 * appear})`, opacity: appear }}>
          <svg viewBox="0 0 100 100" style={{ position: 'absolute', inset: 0, transform: 'rotate(-90deg)' }}>
            <defs><linearGradient id={`g${id}`} x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor={clip.color ?? '#a78bfa'} /><stop offset="1" stopColor={clip.color2 ?? '#22d3ee'} /></linearGradient></defs>
            <circle cx="50" cy="50" r={R} fill="none" stroke="rgba(255,255,255,0.15)" strokeWidth="5" />
            <circle cx="50" cy="50" r={R} fill="none" stroke={`url(#g${id})`} strokeWidth="5" strokeLinecap="round" strokeDasharray={C} strokeDashoffset={C * Math.min(1, local / per)} />
          </svg>
          <span style={{ fontWeight: 900, fontSize: u * 2.4, lineHeight: 1, ...gradText(grad), transform: `scale(${1.5 - 0.5 * pop})`, opacity: Math.min(1, pop * 2), filter: `blur(${(1 - pop) * u * 0.1}px)` }}>{n - i}</span>
        </div>
      );
    },
  },

  lowerthird: {
    label: 'Bauchbinde', c1: '#f97316', c2: '#ec4899', scale: 0.8, y: 80, x: 40,
    title: 'Dein Name', text: 'Content Creator', fields: [['title', 'Name'], ['text', 'Untertitel']], ownEnter: true,
    render: ({ clip, u, f, fps, grad, dark }) => {
      const bar = springAt(f, fps);
      const reveal = springAt(f, fps, 0.12);
      return (
        <div style={{ display: 'flex', alignItems: 'stretch', gap: u * 0.22 }}>
          <div style={{ width: u * 0.2, borderRadius: 999, background: grad, transform: `scaleY(${bar})`, boxShadow: `0 0 ${u * 0.4}px ${clip.color ?? '#f97316'}88` }} />
          <div style={{ ...glass(u, dark), padding: `${u * 0.3}px ${u * 0.6}px`, clipPath: `inset(0 ${(1 - reveal) * 100}% 0 0 round ${u * 0.7}px)` }}>
            <div style={{ fontWeight: 800, fontSize: u * 0.72, whiteSpace: 'nowrap', transform: `translateX(${(1 - reveal) * -u}px)` }}>{clip.title}</div>
            {clip.text && <div style={{ fontWeight: 600, fontSize: u * 0.44, opacity: 0.65, whiteSpace: 'nowrap', transform: `translateX(${(1 - springAt(f, fps, 0.25)) * -u}px)` }}>{clip.text}</div>}
          </div>
        </div>
      );
    },
  },

  notification: {
    label: 'Mitteilung', c1: '#34d399', c2: '#3b82f6', scale: 0.88, y: 11, dark: true,
    title: 'Neue Nachricht', text: 'Du hast 1.000 neue Follower 🎉', fields: [['title', 'Titel'], ['text', 'Text']], ownEnter: true,
    render: ({ clip, u, f, fps, grad, dark }) => {
      const p = springAt(f, fps);
      return (
        <div style={{ ...glass(u, dark), borderRadius: u * 0.75, width: u * 10, padding: `${u * 0.38}px ${u * 0.42}px`, display: 'flex', gap: u * 0.35, alignItems: 'center', transform: `translateY(${(1 - p) * -u * 2.5}px)`, opacity: Math.min(1, p * 1.5) }}>
          <div style={{ width: u * 1.1, height: u * 1.1, borderRadius: u * 0.3, background: grad, flex: 'none', display: 'grid', placeItems: 'center', boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.4)' }}>
            <svg viewBox="0 0 24 24" width={u * 0.6} height={u * 0.6}><path d="M12 3a6 6 0 0 0-6 6v3.6L4.4 15.4A1 1 0 0 0 5.3 17h13.4a1 1 0 0 0 .9-1.6L18 12.6V9a6 6 0 0 0-6-6zm-2.2 15.5a2.3 2.3 0 0 0 4.4 0z" fill="#fff" /></svg>
          </div>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: u * 0.42, fontWeight: 700 }}>
              <span>{clip.title}</span><span style={{ opacity: 0.5, fontWeight: 500 }}>jetzt</span>
            </div>
            <div style={{ fontSize: u * 0.48, fontWeight: 500, opacity: 0.85, lineHeight: 1.3 }}>{clip.text}</div>
          </div>
        </div>
      );
    },
  },

  follow: {
    label: 'Folgen-Button', c1: '#ff3d8b', c2: '#ff7a59', scale: 0.6, y: 82,
    text: 'Folgen', fields: [['text', 'Button-Text']],
    render: ({ clip, u, f, fps, grad }) => {
      const t = f / fps;
      const move = interpolate(t, [0.3, 0.85], [0, 1], { ...clamp, easing: (x) => 1 - (1 - x) ** 3 });
      const press = t > 0.9 && t < 1.05;
      const done = t >= 1.0;
      const swap = springAt(f, fps, 1.0, BOUNCY);
      return (
        <div style={{ position: 'relative' }}>
          <div style={{
            ...(done ? glass(u, true) : { background: grad, color: '#fff', boxShadow: `0 ${u * 0.2}px ${u * 0.7}px ${clip.color ?? '#ff3d8b'}66, inset 0 ${u * 0.05}px 0 rgba(255,255,255,0.45)` }),
            borderRadius: 999, padding: `${u * 0.32}px ${u * 0.9}px`, fontWeight: 800, fontSize: u * 0.8, whiteSpace: 'nowrap',
            display: 'flex', alignItems: 'center', gap: u * 0.25, transform: `scale(${press ? 0.92 : done ? 0.94 + 0.06 * swap : 1})`,
          }}>
            <span style={{ fontWeight: 900 }}>{done ? '✓' : '+'}</span>{done ? 'Gefolgt' : clip.text}
          </div>
          <svg viewBox="0 0 24 24" width={u * 1.1} height={u * 1.1} style={{
            position: 'absolute', left: `${interpolate(move, [0, 1], [140, 80])}%`, top: `${interpolate(move, [0, 1], [190, 55])}%`,
            opacity: interpolate(t, [0.2, 0.35, 1.2, 1.45], [0, 1, 1, 0], clamp), transform: `scale(${press ? 0.85 : 1})`, filter: 'drop-shadow(0 2px 4px rgba(0,0,0,0.4))',
          }}>
            <path d="M5 2.5v16.2l4.1-3.9 2.7 6.3 2.6-1.1-2.7-6.2 5.8-.2z" fill="#fff" stroke="#111" strokeWidth="1.3" strokeLinejoin="round" />
          </svg>
        </div>
      );
    },
  },

  price: {
    label: 'Preis', c1: '#4ade80', c2: '#22d3ee', scale: 0.65, y: 68, dark: true,
    title: 'nur', text: '11 €', old: '49 €', fields: [['title', 'Kleiner Text'], ['text', 'Preis'], ['old', 'Alter Preis (optional)']],
    render: ({ clip, u, f, fps, grad, dark }) => {
      const raw = clip.text ?? '';
      const m = raw.match(/\d+(?:[.,]\d+)?/);
      const target = m ? parseFloat(m[0].replace(',', '.')) : 0;
      const k = interpolate(f / fps, [0.15, 0.75], [0, 1], { ...clamp, easing: (x) => 1 - (1 - x) ** 3 });
      const decimals = m && /[.,]/.test(m[0]) ? m[0].split(/[.,]/)[1].length : 0;
      const shown = m ? raw.replace(m[0], (target * k).toFixed(decimals).replace('.', m[0].includes(',') ? ',' : '.')) : raw;
      const strike = interpolate(f / fps, [0.7, 1.0], [0, 1], clamp);
      return (
        <div style={{ ...glass(u, dark), padding: `${u * 0.35}px ${u * 0.75}px`, textAlign: 'center' }}>
          {clip.title && <div style={{ fontSize: u * 0.48, fontWeight: 700, opacity: 0.65 }}>{clip.title}</div>}
          <div style={{ fontSize: u * 1.7, fontWeight: 900, lineHeight: 1.05, ...gradText(grad), whiteSpace: 'nowrap' }}>{shown}</div>
          {clip.old && (
            <div style={{ position: 'relative', display: 'inline-block', fontSize: u * 0.55, fontWeight: 700, opacity: 0.55 }}>
              {clip.old}
              <div style={{ position: 'absolute', left: -u * 0.08, top: '52%', height: u * 0.07, width: `calc(${strike * 100}% + ${u * 0.16}px)`, background: '#ff4d6d', borderRadius: 9, transform: 'rotate(-8deg)' }} />
            </div>
          )}
        </div>
      );
    },
  },

  rating: {
    label: 'Bewertung', c1: '#fde047', c2: '#f97316', scale: 0.72, y: 70, dark: true,
    text: '4.5', title: 'mein Urteil', fields: [['text', 'Sterne (0–5)'], ['title', 'Text darunter']],
    render: ({ clip, u, f, fps, dark, id }) => {
      const value = Math.max(0, Math.min(5, parseFloat(String(clip.text).replace(',', '.')) || 0));
      return (
        <div style={{ ...glass(u, dark), padding: `${u * 0.35}px ${u * 0.5}px`, textAlign: 'center' }}>
          <svg width={u * 7} height={u * 1.3} viewBox="0 0 120 24" style={{ display: 'block', overflow: 'visible' }}>
            <defs>
              <linearGradient id={`s${id}`} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor={clip.color ?? '#fde047'} /><stop offset="1" stopColor={clip.color2 ?? '#f97316'} /></linearGradient>
            </defs>
            {[0, 1, 2, 3, 4].map((i) => {
              const fill = Math.max(0, Math.min(1, value - i));
              const p = springAt(f, fps, 0.2 + i * 0.16, BOUNCY);
              return (
                <g key={i} transform={`translate(${i * 24} 0) translate(12 12) scale(${0.4 + 0.6 * p}) translate(-12 -12)`}>
                  <clipPath id={`c${id}${i}`}><rect x="0" y="0" width={24 * fill} height="24" /></clipPath>
                  <path d={STAR} fill="rgba(255,255,255,0.18)" stroke="rgba(255,255,255,0.4)" strokeWidth="1" />
                  <path d={STAR} fill={`url(#s${id})`} clipPath={`url(#c${id}${i})`} opacity={p} />
                </g>
              );
            })}
          </svg>
          {clip.title && <div style={{ fontWeight: 700, fontSize: u * 0.5, marginTop: u * 0.15, opacity: 0.8 }}>{clip.title}</div>}
        </div>
      );
    },
  },

  arrow: {
    label: 'Pfeil', c1: '#ffffff', c2: '#ffe14d', scale: 0.45, y: 55, x: 60, rotation: 0,
    fields: [], ownEnter: true,
    render: ({ u, f, fps, id, clip }) => {
      const p = interpolate(f / fps, [0, 0.45], [0, 1], { ...clamp, easing: (x) => 1 - (1 - x) ** 2 });
      const head = interpolate(f / fps, [0.4, 0.6], [0, 1], clamp);
      return (
        <svg width={u * 10} height={u * 6} viewBox="0 0 100 60" style={{ display: 'block', overflow: 'visible', filter: `drop-shadow(0 ${u * 0.1}px ${u * 0.25}px rgba(0,0,0,0.45))` }}>
          <defs><linearGradient id={`a${id}`} x1="0" y1="1" x2="1" y2="0"><stop offset="0" stopColor={clip.color ?? '#fff'} /><stop offset="1" stopColor={clip.color2 ?? '#ffe14d'} /></linearGradient></defs>
          <path d="M6 52 C 22 18, 58 6, 88 22" fill="none" stroke={`url(#a${id})`} strokeWidth="5.5" strokeLinecap="round" pathLength="1" strokeDasharray="1" strokeDashoffset={1 - p} />
          <path d="M76 12 L 89 22 L 76 32" fill="none" stroke={clip.color2 ?? '#ffe14d'} strokeWidth="5.5" strokeLinecap="round" strokeLinejoin="round" pathLength="1" strokeDasharray="1" strokeDashoffset={1 - head} />
        </svg>
      );
    },
  },

  circle: {
    label: 'Kreis', c1: '#ff3b5c', c2: '#ff8a3d', scale: 0.5, y: 50,
    fields: [], ownEnter: true,
    render: ({ u, f, fps, id, clip }) => {
      const p = interpolate(f / fps, [0, 0.55], [0, 1], { ...clamp, easing: (x) => 1 - (1 - x) ** 2 });
      return (
        <svg width={u * 10} height={u * 7} viewBox="0 0 100 70" style={{ display: 'block', overflow: 'visible', filter: `drop-shadow(0 ${u * 0.08}px ${u * 0.2}px rgba(0,0,0,0.4))` }}>
          <defs><linearGradient id={`k${id}`} x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor={clip.color ?? '#ff3b5c'} /><stop offset="1" stopColor={clip.color2 ?? '#ff8a3d'} /></linearGradient></defs>
          <path d="M58 6 C 84 6, 97 22, 95 38 C 93 57, 66 67, 44 65 C 18 63, 3 48, 6 31 C 9 14, 32 5, 60 9" fill="none" stroke={`url(#k${id})`}
            strokeWidth="4" strokeLinecap="round" pathLength="1" strokeDasharray="1" strokeDashoffset={1 - p} />
        </svg>
      );
    },
  },

  question: {
    label: 'Frage-Box', c1: '#8b5cf6', c2: '#ec4899', scale: 0.82, y: 70,
    title: 'Stell mir eine Frage', text: 'wie viel verdienst du damit?', fields: [['title', 'Überschrift'], ['text', 'Frage']],
    render: ({ clip, u, f, fps, grad }) => (
      <div style={{ width: u * 9, borderRadius: u * 0.75, overflow: 'hidden', boxShadow: `0 ${u * 0.3}px ${u * 1.1}px rgba(0,0,0,0.3)` }}>
        <div style={{ background: grad, color: '#fff', fontWeight: 800, fontSize: u * 0.55, textAlign: 'center', padding: `${u * 0.4}px ${u * 0.5}px` }}>{clip.title}</div>
        <div style={{ ...glass(u, false), borderRadius: 0, border: 'none', boxShadow: 'none', fontWeight: 650, fontSize: u * 0.62, textAlign: 'center', padding: `${u * 0.5}px ${u * 0.55}px`, lineHeight: 1.25 }}>
          <Typed text={clip.text ?? ''} f={f} fps={fps} start={0.35} />
        </div>
      </div>
    ),
  },

  progress: {
    label: 'Fortschritt', c1: '#22d3ee', c2: '#a78bfa', scale: 0.85, y: 16, dark: true,
    title: 'Ziel: 10.000 Follower', text: '73', fields: [['title', 'Text'], ['text', 'Prozent']],
    render: ({ clip, u, f, fps, grad, dark, c1 }) => {
      const target = Math.max(0, Math.min(100, parseFloat(clip.text) || 0));
      const k = interpolate(f / fps, [0.2, 1.2], [0, 1], { ...clamp, easing: (x) => 1 - (1 - x) ** 3 });
      return (
        <div style={{ ...glass(u, dark), width: u * 9.5, padding: `${u * 0.4}px ${u * 0.5}px` }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 700, fontSize: u * 0.5, marginBottom: u * 0.25 }}>
            <span>{clip.title}</span><span style={{ fontVariantNumeric: 'tabular-nums' }}>{Math.round(target * k)} %</span>
          </div>
          <div style={{ height: u * 0.38, borderRadius: 999, background: dark ? 'rgba(255,255,255,0.14)' : 'rgba(0,0,0,0.08)' }}>
            <div style={{ height: '100%', width: `${target * k}%`, borderRadius: 999, background: grad, boxShadow: `0 0 ${u * 0.4}px ${c1}99` }} />
          </div>
        </div>
      );
    },
  },

  poll: {
    label: 'Umfrage', c1: '#3b82f6', c2: '#22d3ee', scale: 0.82, y: 70,
    title: 'Würdest du das kaufen?', text: 'Ja 68\nNein 32', fields: [['title', 'Frage'], ['text', 'Antworten mit Prozent (eine pro Zeile)']],
    render: ({ clip, u, f, fps, grad, dark }) => {
      const opts = lines(clip.text).map((l) => { const m = l.match(/^(.*?)\s*(\d+)\s*%?$/); return m ? [m[1], +m[2]] : [l, 0]; });
      const best = Math.max(...opts.map((o) => o[1]));
      return (
        <div style={{ ...glass(u, dark), width: u * 9, padding: `${u * 0.45}px ${u * 0.5}px` }}>
          <div style={{ fontWeight: 800, fontSize: u * 0.6, textAlign: 'center', marginBottom: u * 0.3 }}>{clip.title}</div>
          {opts.map(([label, pct], i) => {
            const k = interpolate(f / fps, [0.4 + i * 0.12, 1.3 + i * 0.12], [0, 1], { ...clamp, easing: (x) => 1 - (1 - x) ** 3 });
            return (
              <div key={i} style={{ position: 'relative', height: u * 0.95, borderRadius: u * 0.3, overflow: 'hidden', marginTop: u * 0.18, background: dark ? 'rgba(255,255,255,0.1)' : 'rgba(0,0,0,0.06)' }}>
                <div style={{ position: 'absolute', inset: 0, width: `${pct * k}%`, background: pct === best ? grad : 'rgba(127,127,140,0.35)' }} />
                <div style={{ position: 'relative', display: 'flex', justifyContent: 'space-between', alignItems: 'center', height: '100%', padding: `0 ${u * 0.3}px`, fontWeight: 700, fontSize: u * 0.5, color: pct === best && k > 0.5 ? '#fff' : undefined }}>
                  <span>{label}</span><span>{Math.round(pct * k)} %</span>
                </div>
              </div>
            );
          })}
        </div>
      );
    },
  },

  hearts: {
    label: 'Herzen', c1: '#ff3d6e', c2: '#ff9a62', scale: 0.8, y: 68, x: 78,
    fields: [], ownEnter: true, noFade: true,
    render: ({ u, f, fps, clip, id }) => {
      const t = f / fps;
      const total = clip.duration;
      return (
        <div style={{ position: 'relative', width: u * 4, height: u * 10 }}>
          <svg width="0" height="0" style={{ position: 'absolute' }}><defs><linearGradient id={`h${id}`} x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor={clip.color ?? '#ff3d6e'} /><stop offset="1" stopColor={clip.color2 ?? '#ff9a62'} /></linearGradient></defs></svg>
          {Array.from({ length: 16 }, (_, i) => {
            const born = rand(i, 1) * Math.max(0.2, total - 1.4);
            const age = t - born;
            if (age < 0 || age > 1.6) return null;
            const k = age / 1.6;
            const size = u * (0.7 + rand(i, 2) * 0.7);
            const x = u * 2 + Math.sin(age * 4 + i) * u * 0.7 + (rand(i, 3) - 0.5) * u * 1.6;
            const y = u * 10 - k * u * 9.5;
            const s = Math.min(1, age / 0.18);
            return (
              <svg key={i} viewBox="0 0 24 24" width={size} height={size} style={{ position: 'absolute', left: x - size / 2, top: y - size / 2, opacity: (1 - k) * 0.95, transform: `scale(${s}) rotate(${(rand(i, 4) - 0.5) * 30}deg)`, filter: 'drop-shadow(0 2px 4px rgba(0,0,0,0.25))' }}>
                <path d={HEART} fill={`url(#h${id})`} />
              </svg>
            );
          })}
        </div>
      );
    },
  },
};

Object.assign(GRAPHICS, LF_GRAPHICS); // Overlays aus der Slideshow, eigene Gruppe im Effekte-Tab
export const GRAPHIC_KEYS = Object.keys(GRAPHICS);

// Neuer Grafik-Clip mit den Standardwerten der Vorlage.
export function graphicDefaults(variant) {
  const g = GRAPHICS[variant];
  const out = { variant, color: g.c1, color2: g.c2, scale: g.scale, x: g.x ?? 50, y: g.y ?? 50, rotation: g.rotation ?? 0, dark: !!g.dark, ...GRAPHIC_FONT };
  for (const [k] of g.fields) out[k] = g[k];
  if (g.chat) out.text = g.text; // eigener Editor statt Textfeld
  return out;
}

export function Graphic({ clip: raw, mediaBase = '' }) {
  const frame = useCurrentFrame();
  const { fps, width, height } = useVideoConfig();
  const clip = applyKeyframes(raw, frame / fps);
  const g = GRAPHICS[clip.variant] ?? GRAPHICS.badge;
  const u = (clip.scale ?? g.scale) * width * 0.1;
  const c1 = clip.color ?? g.c1, c2 = clip.color2 ?? g.c2;
  const grad = `linear-gradient(135deg, ${c1}, ${c2})`;
  const total = Math.max(1, Math.round(clip.duration * fps));
  // Rein: weich hochfedern. Raus: leicht kleiner werden und ausblenden.
  const p = g.ownEnter ? 1 : springAt(frame, fps);
  const outLen = Math.min(Math.round(0.3 * fps), Math.floor(total / 3));
  const q = g.noFade || outLen < 1 ? 0 : interpolate(frame, [total - outLen, total], [0, 1], clamp);
  const scale = (0.82 + 0.18 * p) * (1 - 0.08 * q);
  const opacity = Math.min(1, p * 1.4) * (1 - q) * (clip.opacity ?? 1);
  return (
    <div data-clip-id={clip.id} style={{
      position: 'absolute', left: `${clip.x}%`, top: `${clip.y}%`, width: 'max-content',
      transform: `translate(-50%, -50%) rotate(${clip.rotation ?? 0}deg) translateY(${(1 - p) * u * 0.5}px) scale(${scale})`,
      opacity, fontFamily: fontStack(clip.font ?? GRAPHIC_FONT.font), color: clip.dark ? '#fff' : '#14141c', lineHeight: 1.2,
    }}>
      {g.render({ clip, u, f: frame, fps, grad, c1, c2, dark: !!clip.dark, id: clip.id, W: width, H: height, mediaBase })}
    </div>
  );
}
