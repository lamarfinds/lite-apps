// Untertitel-Tab: automatisch erstellen (Whisper lokal), Stil wählen und frei anpassen, eigene Stile speichern, Text korrigieren.
// Der zuletzt eingestellte Stil (useUi.captionStyle + captionCustom) gilt auch für neue Untertitel in anderen Projekten.
import { WIN } from '../lib/system.js';
import { memo, useEffect, useMemo } from 'react';
import { create } from 'zustand';
import { AbsoluteFill } from 'remotion';
import { Thumbnail } from '@remotion/player';
import { Save, Trash2, UserRound, X } from 'lucide-react';
import { uid, useEditor, usePlayback, useUi, textEditProps } from '../state/store.js';
import { captionsOf, changeCaptions, lookProps, plain, setCaptions } from '../state/captions.js';
import { fontFamilyFor, useLibrary } from '../state/library.js';
import { api, fmtTime } from '../lib/api.js';
import { currentTime, seekTime } from '../lib/player.js';
import { CAPTION_KEYS, CAPTION_STYLES, Caption } from '../remotion/Captions.jsx';
import { captionLook, lookOf, ownStyleProps, styleProps } from '../remotion/captionStyles.js';
import { chunkWords, flattenCaptions, retext, toSrt, wordsForClip } from '../lib/captions.js';
import { saveBlob } from '../lib/sammlung.js';
import { transcribe } from '../lib/transcribe.js';
import { FontList, ImportButton } from './LibraryBits.jsx';
import { askConfirm, askText } from './AskText.jsx';
import { Choice, ColorRow } from './Inspector.jsx';
import { Pick, Seg, toast } from './ui.jsx';
import { probeOn, tryCaption } from './Probe.jsx';

const useJob = create(() => ({ job: null })); // { phase, progress, error }
export const useCaptionJob = useJob;
const useOwn = create(() => ({ list: [] })); // eigene Stile aus library/caption-styles.json
const loadOwn = () => api.get('/api/caption-styles').then((list) => useOwn.setState({ list })).catch(() => {});
async function saveOwn(list) {
  useOwn.setState({ list });
  try { await api.put('/api/caption-styles', list); } catch (e) { toast(`Stil konnte nicht gespeichert werden: ${e.message}`); loadOwn(); }
}

const LANGS = [['auto', 'Sprache automatisch'], ['de', 'Deutsch'], ['en', 'Englisch'], ['tr', 'Türkisch'], ['ar', 'Arabisch'], ['fr', 'Französisch'], ['es', 'Spanisch']];
const LOOKS = [['color', 'Farbe'], ['box', 'Box'], ['gradient', 'Verlauf'], ['glow', 'Leuchten'], ['marker', 'Marker'], ['dim', 'Rest abdunkeln'], ['none', 'Keine']];

// Stil für neue Untertitel: gewählte Vorlage + eigene Anpassungen (inkl. Größe und Position)
function nextProps() {
  const { captionStyle = 'karaoke', captionCustom = {} } = useUi.getState();
  return { ...styleProps(captionStyle), scale: 1, y: 70, ...captionCustom };
}

export async function createCaptions() {
  const p = useEditor.getState().project;
  const videos = p.clips.filter((c) => c.track === 'video' && c.kind === 'video').sort((a, b) => a.start - b.start);
  if (!videos.length) return useJob.setState({ job: { error: 'In der Timeline liegt kein Video mit Ton.' } });
  const { captionWords = 3, captionLang = 'auto' } = useUi.getState();
  useJob.setState({ job: { phase: 'start', progress: 0 } });
  try {
    const transcripts = {};
    for (const src of new Set(videos.map((v) => v.src))) transcripts[src] = await transcribe(src, captionLang, (job) => useJob.setState({ job }));
    const words = videos.flatMap((v) => wordsForClip(transcripts[v.src], v));
    if (!words.length) throw new Error('Im Video wurde keine Sprache erkannt.');
    const old = captionsOf(p)[0]; // „Neu erstellen“ behält den Stil samt Anpassungen
    const look = old ? { ...lookProps(old), x: old.x, y: old.y, scale: old.scale, behind: old.behind } : nextProps();
    const base = { id: uid, track: 'subtitle', kind: 'caption', trimStart: 0, volume: 1, x: 50, y: 70, scale: 1, behind: false, ...look };
    const ed = useEditor.getState();
    ed.setProject({ clips: [...ed.project.clips.filter((c) => c.kind !== 'caption'), ...chunkWords(words, captionWords, base)] });
    useJob.setState({ job: null });
    useUi.setState({ captionTab: 'text' }); // als Nächstes prüft man den Text
    toast('Untertitel sind da. Unter „Untertitel“ kannst du den Text korrigieren.');
  } catch (e) {
    useJob.setState({ job: { error: e.message } });
  }
}

// Schnellwahl für die Höhe der Untertitel (Prozent von oben)
const CAPTION_SPOTS = { top: 20, middle: 50, bottom: 75 };

function pickPreset(key) {
  useUi.setState({ captionStyle: key, captionCustom: {}, captionOwn: null });
  setCaptions(styleProps(key));
}
function pickOwn(own) {
  const { style, ...custom } = ownStyleProps(own);
  useUi.setState({ captionStyle: style, captionCustom: plain(custom), captionOwn: own.id });
  setCaptions({ style, ...custom });
}
async function saveCurrent(current) {
  const label = (await askText('Name für deinen Stil', 'Mein Stil'))?.slice(0, 30);
  if (!label) return;
  const list = useOwn.getState().list;
  const same = list.find((s) => s.label.toLowerCase() === label.toLowerCase());
  if (same && !(await askConfirm('Stil ersetzen?', `„${label}“ gibt es schon.`, 'Ersetzen'))) return;
  const own = { id: same?.id ?? uid(), label, ...plain(lookOf(current)) };
  await saveOwn(same ? list.map((s) => (s === same ? own : s)) : [...list, own]);
  useUi.setState({ captionOwn: own.id });
}

function rechunk(maxWords) {
  useUi.setState({ captionWords: maxWords });
  const ed = useEditor.getState();
  const caps = captionsOf(ed.project);
  if (!caps.length) return;
  const { id, start, duration, text, name, words, ...keep } = caps[0];
  const fresh = chunkWords(flattenCaptions(caps), maxWords, { ...keep, id: uid });
  ed.setProject({ clips: [...ed.project.clips.filter((c) => c.kind !== 'caption'), ...fresh] });
}

const NUM_SAMPLE = [{ w: 'spar', s: 0, e: 0.3 }, { w: '40%', s: 0.3, e: 0.9 }];
const SAMPLE = [{ w: 'so', s: 0, e: 0.3 }, { w: 'geht', s: 0.3, e: 0.6 }, { w: 'das!', s: 0.6, e: 0.9 }];
function StylePreview({ props }) {
  const look = captionLook(props);
  const single = look.single;
  const words = look.numColor ? NUM_SAMPLE : SAMPLE; // Stile mit Zahlen-Farbe zeigen eine Zahl
  return (
    <AbsoluteFill style={{ background: 'linear-gradient(135deg, #59607a, #23262f)' }}>
      <Caption clip={{ ...props, id: 'pv', words, text: words.map((w) => w.w).join(' '), duration: 1, x: 50, y: 50, scale: single ? 1.1 : 1.35, opacity: 1, keyframes: null }} />
    </AbsoluteFill>
  );
}
// Feste Objekte, damit die Vorschaubilder nicht bei jedem Rendern neu gezeichnet werden
const PRESET_PROPS = Object.fromEntries(CAPTION_KEYS.map((k) => [k, { props: styleProps(k) }]));
const Thumb = ({ inputProps }) => (
  <Thumbnail component={StylePreview} inputProps={inputProps} compositionWidth={1080} compositionHeight={420} durationInFrames={30} fps={30}
    frameToDisplay={14} style={{ width: '100%', aspectRatio: '1080 / 420', borderRadius: 8 }} />
);

function Range({ label, value, min, max, step, format, onLive }) {
  const ed = useEditor.getState();
  return (
    <label className="field">
      <span>{label}<em>{format(value)}</em></span>
      <input type="range" min={min} max={max} step={step} value={value}
        onPointerDown={ed.snapshot} onPointerUp={() => useEditor.getState().dropSnapshotIfUnchanged()}
        onChange={(e) => onLive(Number(e.target.value))} />
    </label>
  );
}
const Toggle = ({ label, checked, onChange, probe }) => (
  <label className="field toggle" {...probeOn(probe && (() => probe(!checked)))}><input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} /><span>{label}</span></label>
);

const StyleGrid = memo(function StyleGrid({ activeStyle, ownId }) {
  const own = useOwn((s) => s.list);
  const ownProps = useMemo(() => Object.fromEntries(own.map((o) => [o.id, { props: ownStyleProps(o) }])), [own]);
  return (
    <div className="caption-styles">
      {CAPTION_KEYS.map((key) => (
        <button key={key} className={`caption-style ${!ownId && activeStyle === key ? 'active' : ''}`} onClick={() => pickPreset(key)} {...probeOn(() => tryCaption(styleProps(key)))}>
          <Thumb inputProps={PRESET_PROPS[key]} />
          <span>{CAPTION_STYLES[key].label}</span>
        </button>
      ))}
      {own.map((o) => (
        <div key={o.id} role="button" tabIndex={0} className={`caption-style own ${ownId === o.id ? 'active' : ''}`} onClick={() => pickOwn(o)} {...probeOn(() => tryCaption(ownStyleProps(o)))}>
          <Thumb inputProps={ownProps[o.id]} />
          <span className="ellipsis">{o.label}</span>
          <button className="own-del" title="Eigenen Stil löschen"
            onClick={(e) => { e.stopPropagation(); saveOwn(own.filter((x) => x.id !== o.id)); toast(`Stil „${o.label}“ gelöscht`, false, ['Rückgängig', () => saveOwn([...useOwn.getState().list, o])]); }}>
            <X size={12} />
          </button>
        </div>
      ))}
    </div>
  );
});

// Alle Einstellungen eines Stils. cur = erster Untertitel oder (ohne Untertitel) der Stil für neue.
function StyleEditor({ cur }) {
  const look = captionLook(cur);
  const lookKey = JSON.stringify(lookProps(cur));
  const preview = useMemo(() => ({ props: cur }), [lookKey]);
  const uploaded = (names) => {
    const f = useLibrary.getState().fonts.find((x) => names.some((n) => n.replace(/\.[^.]+$/, '') === x.name));
    if (f) changeCaptions({ font: fontFamilyFor(f), fontUrl: f.url });
  };
  const pill = look.pill === 'white' ? 'box' : look.pill ?? 'none';
  const stroke = look.stroke ?? 0;
  const weight = look.weight ?? 700;
  const probe = (patch) => tryCaption({ ...lookProps(cur), x: cur.x ?? 50, y: cur.y ?? 70, scale: cur.scale ?? 1, ...patch });
  return (
    <>
      {cur.id === 'next' && <div className="caption-preview"><Thumb inputProps={preview} /></div>}
      <div className="field"><span>Schrift</span>
        <FontList short value={look} onPick={(f) => changeCaptions(f)} probe={probe} />
      </div>
      <ImportButton target="fonts" accept=".ttf,.otf,.woff,.woff2" label="Eigene Schrift hochladen" hint="TTF, OTF, WOFF · wird sofort verwendet" onDone={uploaded} />
      <Choice label="Dicke (wenn die Schrift sie hat)" value={weight >= 850 ? 900 : weight >= 600 ? 700 : 400}
        options={[[400, 'Normal'], [700, 'Fett'], [900, 'Extra']]} onChange={(w) => changeCaptions({ weight: w })} probe={(w) => probe({ weight: w })} />
      <div className="toggle-row caption-toggles">
        <Toggle label="GROSS" checked={!!look.upper} onChange={(upper) => changeCaptions({ upper })} probe={(upper) => probe({ upper })} />
        <Toggle label="Satzzeichen" checked={!look.strip} onChange={(v) => changeCaptions({ strip: !v })} probe={(v) => probe({ strip: !v })} />
        <Toggle label="Nur ein Wort" checked={!!look.single} onChange={(single) => changeCaptions({ single })} probe={(single) => probe({ single })} />
        <Toggle label="Wörter nacheinander" checked={!!look.reveal} onChange={(reveal) => changeCaptions({ reveal })} probe={(reveal) => probe({ reveal })} />
        <Toggle label="Kursiv" checked={!!look.italic} onChange={(italic) => changeCaptions({ italic })} probe={(italic) => probe({ italic })} />
      </div>
      <Pick label="Gesprochenes Wort hervorheben" value={look.look ?? 'none'} options={LOOKS} onChange={(v) => changeCaptions({ look: v })} probe={(v) => probe({ look: v })} />
      <div className="color-row-group">
        <ColorRow label="Textfarbe" value={look.color} onChange={(color) => changeCaptions({ color })} />
        {!['none', 'dim'].includes(look.look) && <ColorRow label="Hervorhebung" value={look.accent} onChange={(accent) => changeCaptions({ accent })} />}
        {['box', 'gradient', 'marker'].includes(look.look) && <ColorRow label="Verlauf zu" value={look.accent2 ?? look.accent} onChange={(accent2) => changeCaptions({ accent2 })} />}
        <ColorRow label="Kontur" value={stroke > 0 ? look.strokeColor ?? '#000000' : null} optional="#000000"
          onChange={(c) => changeCaptions(c ? { stroke: stroke > 0 ? stroke : 0.12, strokeColor: c } : { stroke: 0 })} />
        {/* '' statt null: sonst greift wieder die Farbe der Vorlage */}
        <ColorRow label="Leuchten" value={look.glow || null} optional="#ffb800" onChange={(c) => changeCaptions({ glow: c ?? '' })} />
        <ColorRow label="Zahlen-Farbe (40%, 5KG)" value={look.numColor || null} optional="#6dff4f" onChange={(c) => changeCaptions({ numColor: c ?? '' })} />
        <ColorRow label="Warnwörter (Achtung, Zoll, Fehler …)" value={look.warnColor || null} optional="#ff3b4f" onChange={(c) => changeCaptions({ warnColor: c ?? '' })} />
      </div>
      {stroke > 0 && <Range label="Konturstärke" value={stroke} min={0.02} max={0.3} step={0.01} format={(v) => Math.round(v * 100)} onLive={(v) => changeCaptions({ stroke: v }, true)} />}
      <Toggle label="Schatten" checked={look.shadow ?? stroke > 0} onChange={(shadow) => changeCaptions({ shadow })} probe={(shadow) => probe({ shadow })} />
      <Choice label="Hintergrund" value={pill} options={[['none', 'Keiner'], ['glass', 'Glas'], ['box', 'Kasten'], ['pixel', 'Pixel']]} onChange={(p) => changeCaptions({ pill: p })} probe={(p) => probe({ pill: p })} />
      {(pill === 'box' || pill === 'pixel') && (
        <ColorRow label="Hintergrundfarbe" value={look.pillColor ?? (pill === 'pixel' ? look.accent : '#ffffff')} onChange={(pillColor) => changeCaptions({ pillColor })} />
      )}
      <Choice label="Einblenden" value={look.anim ?? 'pop'} options={[['pop', 'Pop'], ['fade', 'Fade'], ['slide', 'Von unten'], ['none', 'Ohne']]} onChange={(anim) => changeCaptions({ anim })} probe={(anim) => probe({ anim })} />
      <Range label="Buchstabenabstand" value={look.spacing ?? 0} min={-0.05} max={0.3} step={0.01} format={(v) => Math.round(v * 100)} onLive={(v) => changeCaptions({ spacing: v }, true)} />
      <Range label="Größe" value={cur.scale ?? 1} min={0.5} max={1.8} step={0.01} format={(v) => `${Math.round(v * 100)} %`} onLive={(scale) => changeCaptions({ scale }, true)} />
      <Choice label="Position" value={Object.keys(CAPTION_SPOTS).find((k) => CAPTION_SPOTS[k] === (cur.y ?? 70))}
        options={[['top', 'Oben'], ['middle', 'Mitte'], ['bottom', 'Unten']]} onChange={(k) => changeCaptions({ y: CAPTION_SPOTS[k], x: 50 })} probe={(k) => probe({ y: CAPTION_SPOTS[k], x: 50 })} />
      <Range label="Höhe" value={cur.y ?? 70} min={8} max={92} step={0.5} format={(v) => `${Math.round(v)} %`} onLive={(y) => changeCaptions({ y }, true)} />
      <Range label="Seitlich" value={cur.x ?? 50} min={15} max={85} step={0.5} format={(v) => (Math.abs(v - 50) < 0.5 ? 'Mitte' : `${Math.round(v)} %`)} onLive={(x) => changeCaptions({ x }, true)} />
      <button className="btn small full" onClick={() => saveCurrent(cur)}><Save size={14} /> Als eigenen Stil speichern</button>
    </>
  );
}

// Zeitzeiger auf einen Untertitel, kurz hinter den Anfang: ganz vorn blendet er noch ein
const show = (c) => { if (!usePlayback.getState().playing) seekTime(c.start + Math.min(0.35, c.duration / 2)); };
// Vor einer Änderung am Aussehen: steht gerade kein Untertitel im Bild, zum nächsten springen, sonst sieht man nichts
function showNearest(caps) {
  const t = currentTime(), here = (c) => t >= c.start && t < c.start + c.duration;
  if (caps.length && !caps.some(here)) show(caps.find((c) => c.start > t) ?? caps.at(-1));
}

// Eigene Komponente: nur sie folgt dem Abspielen (sonst würde der ganze Tab 30-mal pro Sekunde neu gezeichnet).
function CaptionList({ caps }) {
  const fps = useEditor((s) => s.project.fps);
  const activeId = usePlayback((s) => { const t = s.frame / fps; return caps.find((c) => t >= c.start && t < c.start + c.duration)?.id; });
  const edits = textEditProps();
  // Enter: nächste Zeile, mit ⇧ die davor
  const next = (e) => {
    if (e.key !== 'Enter' && e.key !== 'Escape') return;
    const to = e.key === 'Enter' && e.currentTarget.closest('.caption-row')[e.shiftKey ? 'previousElementSibling' : 'nextElementSibling']?.querySelector('input');
    e.currentTarget.blur();
    to?.select();
  };
  return (
    <div className="caption-list">
      {caps.map((c) => (
        <div key={c.id} className={`caption-row ${c.id === activeId ? 'active' : ''}`}>
          <button className="caption-time" title="Hinspringen und auswählen" onClick={() => { show(c); useEditor.getState().select(c.id); }}>{fmtTime(c.start)}</button>
          <input value={c.text} {...edits} onFocus={(e) => { edits.onFocus?.(e); show(c); }} onKeyDown={next} onChange={(e) => useEditor.getState().live(c.id, retext(c, e.target.value))} />
          <button className="icon-btn" onClick={() => useEditor.getState().deleteClip(c.id)} title="Einblendung löschen"><Trash2 size={13} /></button>
        </div>
      ))}
    </div>
  );
}

export default function CaptionsPanel() {
  const clips = useEditor((s) => s.project.clips);
  const caps = clips.filter((c) => c.kind === 'caption').sort((a, b) => a.start - b.start);
  const { captionStyle = 'karaoke', captionOwn, captionWords = 3, captionLang = 'auto', captionTab = 'style' } = useUi();
  const job = useJob((s) => s.job);
  useEffect(() => { loadOwn(); }, []);
  const first = caps[0];
  const busy = job && !job.error;
  const cur = first ?? { ...nextProps(), id: 'next' };
  const tab = !first && captionTab === 'text' ? 'style' : captionTab;
  const create = async () => {
    if (first && !(await askConfirm('Untertitel neu erstellen?', 'Deine Untertitel und alle Korrekturen darin werden ersetzt. Der Stil bleibt.', 'Neu erstellen', false))) return;
    createCaptions();
  };

  return (
    <div className="captions-panel">
      {!first && <p className="muted small hint-line">{WIN ? 'Automatische Untertitel gibt es nur in der Fassung für macOS. Texte setzt du im Reiter „Text“ von Hand.' : 'Erkennt, was in deinen Videos gesprochen wird. Läuft nur auf deinem Mac.'}</p>}
      {!WIN && <div className="caption-create">
        <select value={captionLang} onChange={(e) => useUi.setState({ captionLang: e.target.value })} disabled={busy} aria-label="Sprache im Video">
          {LANGS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
        </select>
        <button className={`btn ${first ? '' : 'primary'}`} onClick={create} disabled={busy}>{first ? 'Neu erstellen' : 'Untertitel erstellen'}</button>
      </div>}
      {busy && (
        <div className="cutout-progress">
          <span>{job.phase === 'download' ? 'Sprache wird einmalig geladen …' : job.phase === 'transcribe' ? 'Sprache erkennen …' : 'Starte …'}</span>
          <div className="bar"><i style={{ width: `${Math.round((job.progress ?? 0) * 100)}%` }} /></div>
        </div>
      )}
      {job?.error && <p className="error-text small">{job.error}</p>}
      <label className="field">
        <span>Wörter pro Einblendung<em>{captionWords}</em></span>
        <input type="range" min={1} max={6} step={1} value={captionWords} onChange={(e) => rechunk(Number(e.target.value))} />
      </label>
      <Seg label="Untertitel bearbeiten" value={tab} onChange={(v) => useUi.setState({ captionTab: v })}
        options={[...(first ? [['text', `Text ${caps.length}`, null, 'Wörter korrigieren und Einblendungen löschen']] : []), ['style', 'Stil', null, 'Fertige Looks und deine eigenen'], ['adjust', 'Anpassen', null, 'Schrift, Farben, Größe und Position']]} />
      <div className={`caption-pane pane-in ${tab}`} key={tab} onPointerDownCapture={tab === 'text' ? undefined : () => showNearest(caps)}>
        {tab === 'text' && <CaptionList caps={caps} />}
        {tab === 'style' && <StyleGrid activeStyle={first?.style ?? captionStyle} ownId={captionOwn} />}
        {tab === 'adjust' && (
          <>
            <StyleEditor cur={cur} />
            {first && (
              <label className="field toggle">
                <input type="checkbox" checked={!!first.behind} onChange={(e) => setCaptions({ behind: e.target.checked })} />
                <span><UserRound size={11} /> Hinter der Person (Video muss freigestellt sein)</span>
              </label>
            )}
          </>
        )}
        {tab === 'text' && first && <button className="btn small" onClick={() => saveBlob(new Blob([toSrt(clips)], { type: 'application/x-subrip' }), `${useEditor.getState().project.title || 'Untertitel'}.srt`)} title="Für YouTube oder andere Programme"><Save size={14} /> Als SRT-Datei sichern</button>}
        {tab !== 'text' && <p className="muted small hint-line">{first ? 'Gilt für alle Untertitel.' : 'Gilt für die nächsten Untertitel.'}</p>}
      </div>
    </div>
  );
}
