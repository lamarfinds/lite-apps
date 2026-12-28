// Die eine Render-Logik: Diese Komposition zeigt der Player in der Vorschau
// und Remotion rendert sie beim Export. Änderungen hier wirken auf beides.
import { useMemo } from 'react';
import { AbsoluteFill, Audio, Img, Sequence, interpolate, useCurrentFrame, useVideoConfig } from 'remotion';
import { Gif } from '@remotion/gif';
import { Video } from '@remotion/media';
import { animFilters, animTransform, applyKeyframes, cameraMove, overlayAnim } from './animations.js';
import { BLUR_MODES, ColorLayer, Confetti, blurFilter } from './Effects.jsx';
import { GRAPHICS, Graphic } from './Graphics.jsx';
import { Caption } from './Captions.jsx';
import { TextOverlay, useClipFonts } from './TextOverlay.jsx';
import { colorKey } from '@remotion/effects/color-key';
import { Graded, Transitioned, maskStyle } from './Look.jsx';
import { transitionPairs } from './transitions.js';
import { cropStyle } from '../lib/crop.js';
import { speechRanges, volumeOf } from './sound.js';

// Ebenen von unten nach oben: Video, Einblendungen „hinter Person“, freigestellte Person, restliche Einblendungen.

// Videos über @remotion/media: jedes Bild wird genau zum Zeitleisten-Frame dekodiert.
// Dadurch laufen Original und freigestellte Person in der Vorschau exakt deckungsgleich,
// und die Lautstärke geht über Web Audio auch über 100 %.
function Media({ clip, src, style, muted, volume = clip.volume }) {
  const { fps } = useVideoConfig();
  // Greenscreen: Farbe aus dem Video stanzen. Feste Liste, solange sich die Werte nicht ändern (sonst baut der Player neu auf).
  const { keyColor, keyAmount = 0.35 } = clip;
  const effects = useMemo(() => (keyColor ? [colorKey({ keyColor, similarity: keyAmount, smoothness: 0.08, spillSuppression: 0.4 })] : []), [keyColor, keyAmount]);
  if (clip.kind === 'video') {
    const { objectFit, ...rest } = style ?? {};
    const alpha = /\.webm$/i.test(src);
    return (
      <Video
        src={src}
        trimBefore={Math.round(clip.trimStart * fps)}
        volume={muted ? 0 : volume}
        playbackRate={clip.speed ?? 1}
        preservePitch
        effects={effects}
        muted={muted}
        objectFit={objectFit ?? 'cover'}
        style={rest}
        fallbackOffthreadVideoProps={{ transparent: alpha, useWebAudioApi: true, preservePitch: true }}
      />
    );
  }
  if (/\.gif$/i.test(src)) return <Gif src={src} fit="contain" style={style} />; // bildgenau synchron, auch im Export
  return <Img src={src} style={{ ...style, ...cropStyle(clip.crop) }} />;
}

function KenBurns({ clip, children }) {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const scale = clip.kenBurns
    ? interpolate(frame, [0, Math.max(1, clip.duration * fps)], [1, 1.12], { extrapolateRight: 'clamp' })
    : 1;
  return <AbsoluteFill style={{ transform: cameraMove(clip, frame, fps) ?? `scale(${scale})` }}>{children}</AbsoluteFill>;
}

const fill = { width: '100%', height: '100%' };

// cutout = nur die freigestellte Person (transparentes WebM), deckungsgleich über dem Original.
function FullFrame({ clip: raw, src, muted, cutout, volume, mediaBase = '' }) {
  const frame = useCurrentFrame();
  const { fps, width, height } = useVideoConfig();
  const clip = applyKeyframes(raw, frame / fps);
  const fit = clip.fit ?? 'cover';
  if (fit === 'card') {
    return (
      <AbsoluteFill style={{ backgroundColor: cutout ? undefined : clip.bgColor ?? '#a3e635' }}>
        {clip.bgImage && !cutout && <Img src={mediaBase + clip.bgImage} style={{ ...fill, objectFit: 'cover' }} />}
        <Overlay clip={raw} src={src} muted={muted} volume={volume} />
      </AbsoluteFill>
    );
  }
  // Ausschnitt: Drehung in 90°-Schritten, Spiegeln, dann Zoom und Verschieben
  const quarter = ((clip.turn ?? 0) % 4 + 4) % 4;
  const inner = quarter || clip.flip ? {
    ...(quarter % 2 ? { width: height, height: width, left: (width - height) / 2, top: (height - width) / 2, right: 'auto', bottom: 'auto' } : {}),
    transform: `rotate(${quarter * 90}deg)${clip.flip ? ' scaleX(-1)' : ''}`,
  } : undefined;
  const moved = clip.panX || clip.panY || (clip.tilt ?? 0);
  return (
    <AbsoluteFill style={{ overflow: 'hidden', transformOrigin: '50% 35%',
      transform: moved || (clip.zoom && clip.zoom !== 1) ? `translate(${clip.panX ?? 0}%, ${clip.panY ?? 0}%) scale(${clip.zoom ?? 1}) rotate(${clip.tilt ?? 0}deg)` : undefined }}>
      <Graded clip={clip} suffix={cutout ? '-p' : ''} vignette={!cutout}><AbsoluteFill style={inner}>
      {fit === 'blur' && !cutout && (
        <AbsoluteFill>
          <Media clip={clip} src={src} muted
            style={{ ...fill, objectFit: 'cover', filter: 'blur(40px) brightness(0.7)', transform: 'scale(1.2)' }} />
        </AbsoluteFill>
      )}
      <KenBurns clip={clip}>
        <Media clip={clip} src={src} muted={muted} volume={volume}
          style={{ ...fill, objectFit: fit === 'cover' ? 'cover' : 'contain' }} />
      </KenBurns>
      </AbsoluteFill></Graded>
    </AbsoluteFill>
  );
}

function Overlay({ clip: raw, src, muted, volume }) {
  const frame = useCurrentFrame();
  const { fps, width, height } = useVideoConfig();
  const clip = applyKeyframes(raw, frame / fps);
  const a = overlayAnim(clip, frame, fps, width, height);
  const phone = clip.frame === 'phone';
  const filters = [];
  if (clip.glow) filters.push(`drop-shadow(0 0 ${width * 0.012}px ${clip.glowColor ?? '#ffffff'}) drop-shadow(0 0 ${width * 0.03}px ${clip.glowColor ?? '#ffffff'})`);
  if (clip.outline) {
    // Rand wie bei ausgeschnittenen Stickern; die vier Schatten nacheinander ergeben einen geschlossenen Rand
    const o = width * 0.005 * (clip.outlineWidth ?? 1);
    const c = clip.outlineColor ?? '#fff';
    filters.push(`drop-shadow(${o}px 0 0 ${c}) drop-shadow(-${o}px 0 0 ${c}) drop-shadow(0 ${o}px 0 ${c}) drop-shadow(0 -${o}px 0 ${c})`);
  }
  // Weicher Schatten in zwei Ebenen: nah und dunkler, weit und sehr weich
  if (clip.shadow !== false) filters.push(`drop-shadow(0 ${width * 0.003}px ${width * 0.004}px rgba(0,0,0,0.25)) drop-shadow(0 ${width * 0.014}px ${width * 0.028}px rgba(0,0,0,0.28))`);
  filters.push(...animFilters(a));
  // x/y = Mittelpunkt in % des Bildes, scale = Breite relativ zur Bildbreite
  return (
    <div data-clip-id={clip.id} style={{
      position: 'absolute', left: `${clip.x}%`, top: `${clip.y}%`, width: `${clip.scale * 100}%`,
      aspectRatio: clip.aspect ?? 1,
      borderRadius: phone ? width * 0.045 : clip.radius ? (clip.radius / 100) * width : undefined,
      overflow: phone || clip.radius ? 'hidden' : undefined,
      ...(phone ? { border: `${width * 0.011}px solid #0d0d0d`, background: '#0d0d0d', boxSizing: 'content-box' } : {}),
      transform: animTransform(a, clip.rotation ?? 0), clipPath: a.clip ?? undefined,
      opacity: a.opacity * (clip.opacity ?? 1),
      filter: filters.join(' ') || undefined,
      mixBlendMode: clip.blend && clip.blend !== 'normal' ? clip.blend : undefined,
    }}>
      <div style={{ width: '100%', height: '100%', position: 'relative', ...maskStyle(clip.mask) }}>
      <Graded clip={clip} vignette={false}>
      <Media clip={clip} src={src} muted={muted} volume={volume} style={{ width: '100%', height: '100%', objectFit: clip.fit === 'card' ? 'cover' : 'contain', display: 'block', transform: clip.flip ? 'scaleX(-1)' : undefined }} />
      </Graded></div>
    </div>
  );
}

// Eigene Komponente: nur sie folgt jedem Frame; die Video-Elemente darin bleiben dieselben (kein Neuaufbau).
function Blurred({ layers, children }) {
  const frame = useCurrentFrame();
  const { fps, width } = useVideoConfig();
  if (!layers.length) return children;
  return <AbsoluteFill style={blurFilter(layers, frame / fps, fps, width)}>{children}</AbsoluteFill>;
}

export function Main({ project, mediaBase = '', mutedIds = [] }) {
  const { fps } = useVideoConfig();
  const f = (s) => Math.round(s * fps);
  const tracks = project.tracks ?? {}; // Spuren: muted (kein Ton), hidden (nicht im Bild)
  const muted = new Set([...mutedIds, ...project.clips.filter((c) => tracks[c.track]?.muted).map((c) => c.id)]);
  const graphicFonts = project.clips.filter((c) => c.kind === 'graphic').flatMap((c) => GRAPHICS[c.variant]?.fonts ?? []).map((x) => ({ font: x.font, fontUrl: x.url }));
  useClipFonts([...project.clips, ...graphicFonts], mediaBase);
  const byStart = (a, b) => a.start - b.start;
  const videos = tracks.video?.hidden ? [] : project.clips.filter((c) => c.track === 'video').sort(byStart);
  const pairs = transitionPairs(videos, fps);
  // Untertitel liegen über den Einblendungen (oder hinter der Person, wenn so eingestellt)
  // Ebenen: höhere Ebene liegt vorn, innerhalb einer Ebene der später beginnende Clip
  const byLayer = (a, b) => (a.layer ?? 0) - (b.layer ?? 0) || a.start - b.start;
  const shown = (track) => (tracks[track]?.hidden ? [] : project.clips.filter((c) => c.track === track));
  const overlays = [...shown('overlay').sort(byLayer), ...shown('subtitle').sort(byStart)];
  const behind = overlays.filter((c) => c.behind);
  const blurs = overlays.filter((c) => c.kind === 'color' && BLUR_MODES.includes(c.mode));
  const front = overlays.filter((c) => !c.behind);
  // Die Person wird nur gebraucht, solange etwas hinter ihr liegt (spart Rechenzeit).
  const people = videos.filter((c) => c.personSrc && c.person !== false && behind.some((b) => b.start < c.start + c.duration && b.start + b.duration > c.start));
  const audio = project.clips.filter((c) => c.track === 'sfx' || c.track === 'music');
  const duck = project.duck ? speechRanges(project) : null; // Musik unter Sprache leiser

  // Hauptclip samt Übergängen; ein ausgehender Übergang verlängert ihn unter den nächsten Clip
  const main = (c, key, child, person) => {
    const { in: inn, out: next } = pairs.get(c.id) ?? {};
    const out = person ? undefined : next; // die Person endet am Schnitt, sonst läge sie im Übergang über dem neuen Clip
    const len = Math.max(1, f(c.start + c.duration) - f(c.start)) + (out ? Math.round(out.d * fps) : 0);
    return <Sequence key={key} from={f(c.start)} durationInFrames={len}><Transitioned clip={c} inn={inn} out={out} person={person}>{child}</Transitioned></Sequence>;
  };
  const videoVolume = (c) => { const { in: inn, out } = pairs.get(c.id) ?? {}; return volumeOf(c, { fps, inn, out }); };
  const seq = (c, key, child) => (
    // Ende aus Start+Dauer runden: aneinandergrenzende Clips überlappen nie um einen Frame
    <Sequence key={key} from={f(c.start)} durationInFrames={Math.max(1, f(c.start + c.duration) - f(c.start))}>{child}</Sequence>
  );
  const overlay = (c) => seq(c, c.id,
    c.kind === 'text' ? <TextOverlay clip={c} />
      : c.kind === 'color' ? <ColorLayer clip={c} mediaBase={mediaBase} />
      : c.kind === 'confetti' ? <Confetti clip={c} />
      : c.kind === 'graphic' ? <Graphic clip={c} mediaBase={mediaBase} />
      : c.kind === 'caption' ? <Caption clip={c} />
      : <Overlay clip={c} src={mediaBase + c.src} muted={muted.has(c.id)} volume={volumeOf(c, { fps })} />);

  return (
    <AbsoluteFill style={{ backgroundColor: project.background ?? '#000' }}>
      <Blurred layers={blurs}>{videos.map((c) => main(c, c.id, <FullFrame clip={c} src={mediaBase + c.src} muted={muted.has(c.id)} volume={videoVolume(c)} mediaBase={mediaBase} />))}</Blurred>
      {behind.map(overlay)}
      {/* „Fokus auf dich“ (hinter der Person) lässt dich scharf, „Fokus“ macht auch dich weich */}
      <Blurred layers={blurs.filter((c) => !c.behind)}>{people.map((c) => main(c, c.id + '-person', <FullFrame clip={c} src={mediaBase + c.personSrc} muted cutout />, true))}</Blurred>
      {front.map(overlay)}
      {audio.map((c) => seq(c, c.id, <Audio src={mediaBase + c.src} trimBefore={f(c.trimStart)} playbackRate={c.speed ?? 1}
        volume={muted.has(c.id) ? 0 : volumeOf(c, { fps, duck: c.track === 'music' ? duck : null, low: project.duck })} useWebAudioApi />))}
    </AbsoluteFill>
  );
}
