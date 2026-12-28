// Animationen auswählen: Kacheln, die beim Drüberfahren genau das zeigen, was im Video passiert (gleiche Komposition).
import { useMemo, useState } from 'react';
import { Player } from '@remotion/player';
import { Main } from '../remotion/Main.jsx';
import { TEXT_ANIM_IN, fontStack } from '../remotion/text.js';
import { ANIM_IN, ANIM_LOOP, ANIM_OUT, CAMERA } from '../remotion/animations.js';
import { Seg } from './ui.jsx';

const SIZE = 240;
const WORDS = ['single', 'words', 'type'];

// Kleines Probe-Projekt mit nur diesem Clip in der Mitte
function sample(clip, key, value) {
  const c = { ...clip, id: `probe-${key}-${value}`, start: 0, trimStart: 0, duration: key === 'camera' ? 2.6 : key === 'animOut' ? 1.3 : 1.8, keyframes: undefined, layer: 0, behind: false, mask: undefined, trans: undefined,
    x: 50, y: 50, rotation: 0, opacity: 1, animIn: 'none', animLoop: 'none', animOut: 'none', [key]: value };
  if (key === 'camera') Object.assign(c, { kind: 'image', src: clip.thumb, personSrc: undefined, kenBurns: false, fit: 'cover', zoom: 1, panX: 0, panY: 0 });
  else if (clip.kind === 'text') Object.assign(c, { text: value === 'count' ? '100' : WORDS.includes(value) ? 'So geht das' : 'Text', scale: value === 'count' || !WORDS.includes(value) ? 1.05 : 0.6, maxWidth: 96 });
  else Object.assign(c, { kind: 'image', src: clip.thumb ?? clip.src, scale: 0.62 * Math.min(1, clip.aspect ?? 1), frame: undefined });
  return { project: { format: '1:1', fps: 30, clips: [c] }, mediaBase: '' };
}

function Tile({ clip, field, value, label, active, onPick }) {
  const [over, setOver] = useState(false);
  const inputProps = useMemo(() => (over ? sample(clip, field, value) : null), [over, clip, field, value]);
  const text = clip.kind === 'text';
  return (
    <button className={`tile ${active ? 'active' : ''}`} aria-pressed={active} onClick={onPick} onPointerEnter={() => setOver(true)} onPointerLeave={() => setOver(false)}>
      <span className="tile-face">
        {over && value !== 'none' ? (
          <Player component={Main} inputProps={inputProps} durationInFrames={Math.round(inputProps.project.clips[0].duration * 30)} fps={30} compositionWidth={SIZE} compositionHeight={SIZE}
            loop autoPlay controls={false} initiallyMuted numberOfSharedAudioTags={0} style={{ width: '100%', height: '100%' }} acknowledgeRemotionLicense />
        ) : text ? <b style={{ fontFamily: fontStack(clip.font), color: clip.color }}>Aa</b>
          : <img src={clip.thumb ?? clip.src} alt="" className={field === 'camera' ? 'cover' : ''} />}
      </span>
      <span className="ellipsis">{label}</span>
    </button>
  );
}

function Tiles({ clip, field, options, value, onPick }) {
  return <div className="tiles" data-help={field}>{options.map(([v, l]) => <Tile key={v} clip={clip} field={field} value={v} label={l} active={v === value} onPick={() => onPick(v)} />)}</div>;
}

// „Keine“ steht immer vorn
const noneFirst = (list) => [...list.filter(([v]) => v === 'none'), ...list.filter(([v]) => v !== 'none')];

export function AnimPicker({ clip, set, Slider }) {
  const [part, setPart] = useState('animIn');
  const text = clip.kind === 'text';
  const lists = { animIn: text ? TEXT_ANIM_IN : ANIM_IN, animLoop: ANIM_LOOP, animOut: ANIM_OUT };
  const value = clip[part] ?? { animIn: 'pop', animLoop: 'none', animOut: 'fade' }[part];
  const speed = (v) => `${(v ?? 1).toFixed(1).replace('.', ',')}×`;
  return (
    <>
      <Seg value={part} onChange={setPart} options={[['animIn', 'Rein'], ['animLoop', 'Dauerhaft'], ['animOut', 'Raus']]} label="Animation" />
      {part === 'animIn' && value !== 'none' && <Slider clip={clip} field={{ key: 'speedIn', label: 'Tempo', fallback: 1 }} min={0.3} max={3} step={0.1} format={speed} />}
      {part === 'animLoop' && value !== 'none' && (
        <>
          <Slider clip={clip} field={{ key: 'speedLoop', label: 'Tempo', fallback: 1 }} min={0.2} max={3} step={0.1} format={speed} />
          <Slider clip={clip} field={{ key: 'loopAmount', label: 'Stärke', fallback: 1 }} min={0.2} max={3} step={0.1} format={(v) => `${Math.round((v ?? 1) * 100)} %`} />
        </>
      )}
      <Tiles key={part} clip={clip} field={part} options={noneFirst(lists[part])} value={value} onPick={(v) => set({ [part]: v })} />
    </>
  );
}

export function CameraPicker({ clip, set, Slider }) {
  const value = clip.camera ?? (clip.kenBurns ? 'in' : 'none');
  return (
    <>
      {value !== 'none' && <Slider clip={clip} field={{ key: 'cameraAmount', label: 'Stärke', fallback: 1 }} min={0.2} max={2.5} step={0.1} format={(v) => `${Math.round((v ?? 1) * 100)} %`} />}
      <Tiles clip={clip} field="camera" options={CAMERA} value={value} onPick={(camera) => set({ camera, kenBurns: false })} />
    </>
  );
}
