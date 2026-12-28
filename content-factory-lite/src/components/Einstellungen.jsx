// Einstellungen: Leiste, Profile, Sicherung, andere Geräte, Links für Widgets und Kurzbefehle, Aussehen.
import { WIN } from '../lib/system.js';
import { useEffect, useRef, useState } from 'react';
import { create } from 'zustand';
import { Archive, Check, Cloud, Copy, Download, FolderOpen, FolderSync, GripVertical, History, Loader2, Minus, Pencil, Plus, RotateCcw, ShieldCheck, Smartphone } from 'lucide-react';
import { api } from '../lib/api.js';
import { START_BAR, START_TOP, ZIELE, barOf, zielOf } from '../lib/ziele.js';
import { useUi } from '../state/store.js';
import { useHandy } from '../state/handy.js';
import { useProfiles } from '../state/profile.js';
import { askChoice, askConfirm } from './AskText.jsx';
import { editProfile } from './Profile.jsx';
import { openPhone } from './Handy.jsx';
import { StorageSettings, prettyPath, useStorage } from './Storage.jsx';
import { Seg, toast } from './ui.jsx';
import { klang } from '../lib/klang.js';

const guard = (fn) => async (...a) => { try { return await fn(...a); } catch (e) { toast(e.message); } };
const size = (b) => (b >= 1e9 ? `${(b / 1e9).toFixed(1).replace('.', ',')} GB` : `${Math.max(1, Math.round(b / 1e6))} MB`);
const Switch = ({ on, onChange, children }) => <label className="field toggle"><input type="checkbox" checked={!!on} onChange={(e) => onChange(e.target.checked)} /><span>{children}</span></label>;

// ---------- Leiste: ziehen zum Ordnen, Minus nimmt heraus, unten stehen die übrigen ----------
function BarEditor() {
  const small = useHandy((s) => s.small), saved = useUi((s) => s.leiste), start = small ? START_BAR : START_TOP, max = small ? 4 : 8;
  const list = barOf(saved, start), rows = useRef(), [drag, setDrag] = useState(null);
  const set = (leiste) => useUi.setState({ leiste });
  const move = (id, to) => { const next = list.filter((x) => x !== id); next.splice(Math.max(0, Math.min(next.length, to)), 0, id); set(next); };
  const down = (id) => (e) => { e.preventDefault(); e.currentTarget.setPointerCapture(e.pointerId); setDrag(id); };
  const over = (e) => {
    if (!drag) return;
    const at = [...rows.current.children].findIndex((r) => { const b = r.getBoundingClientRect(); return e.clientY >= b.top && e.clientY < b.bottom; });
    if (at >= 0 && list[at] !== drag) { move(drag, at); klang('rast'); }
  };
  const rest = ZIELE.filter((z) => !list.includes(z.id));
  return (
    <>
      <div className="bar-rows" ref={rows}>{list.map((id, n) => {
        const { name, icon: Icon } = zielOf(id);
        return (
          <div key={id} className={`bar-row ${drag === id ? 'drag' : ''}`}>
            <button className="bar-grip" aria-label={`${name} verschieben, Pfeil hoch oder runter`} onPointerDown={down(id)} onPointerMove={over} onPointerUp={() => setDrag(null)} onPointerCancel={() => setDrag(null)}
              onKeyDown={(e) => { const d = { ArrowUp: -1, ArrowDown: 1 }[e.key]; if (d) { e.preventDefault(); move(id, n + d); } }}><GripVertical size={17} /></button>
            <Icon size={18} /><span className="grow">{name}</span>
            <button className="icon-btn" disabled={list.length < 2} onClick={() => set(list.filter((x) => x !== id))} title={`${name} herausnehmen`}><Minus size={16} /></button>
          </div>
        );
      })}</div>
      <p className="muted small">{list.length >= max ? `Voll. Nimm oben etwas heraus, dann kannst du hier etwas anderes hineinlegen: ${rest.slice(0, 3).map((z) => z.name).join(', ')} und mehr.` : 'Antippen, um es in die Leiste zu legen:'}</p>
      {list.length < max && <div className="picks bar-add">{rest.map(({ id, name, icon: Icon }) => <button key={id} onClick={() => set([...list, id])}><Icon size={14} /> {name}</button>)}</div>}
      {saved && <button className="btn small" onClick={() => set(undefined)}><RotateCcw size={14} /> Wie am Anfang</button>}
    </>
  );
}

// ---------- Sicherung ----------
const useBackup = create(() => ({ info: null }));
export const loadBackup = () => api.get('/api/sicherung').then((info) => useBackup.setState({ info })).catch(() => {});
const stamp = (s) => { const [d, t] = s.split(' '), at = new Date(`${d}T${t.replace(/\./g, ':')}`); return at.toLocaleString('de-DE', { weekday: 'short', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' }); };
const ago = (at) => { const h = (Date.now() - at) / 36e5; return h < 1 ? 'gerade eben' : h < 24 && new Date(at).getDate() === new Date().getDate() ? `heute um ${new Date(at).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' })}` : `am ${new Date(at).toLocaleDateString('de-DE', { day: 'numeric', month: 'long' })}`; };
function Backup() {
  const info = useBackup((s) => s.info), fern = useStorage((s) => s.info?.fern), run = info?.laeuft;
  useEffect(() => { loadBackup(); window.addEventListener('cf-sicherung', loadBackup); return () => window.removeEventListener('cf-sicherung', loadBackup); }, []);
  useEffect(() => { if (!run) return; const t = setInterval(loadBackup, 600); return () => clearInterval(t); }, [run]);
  if (!info) return <p className="muted">Lädt …</p>;
  const set = guard(async (patch) => { await api.put('/api/sicherung', patch); loadBackup(); });
  const go = guard(async () => { const p = api.post('/api/sicherung'); setTimeout(loadBackup, 150); const r = await p; await loadBackup(); toast(r.neu || r.weg ? `Gesichert: ${r.neu} ${r.neu === 1 ? 'Datei' : 'Dateien'} neu oder geändert` : 'Alles war schon gesichert'); });
  const pack = guard(async () => { const p = api.post('/api/sicherung/packen'); setTimeout(loadBackup, 150); const r = await p; await loadBackup(); toast(`„${r.datei}“ ist fertig, ${size(r.size)}`); });
  const aim = guard(async (standard) => { const r = await api.post('/api/sicherung/ziel', { standard }); if (r.ok) { await loadBackup(); toast('Neuer Ort gemerkt. Die nächste Sicherung landet dort.'); } });
  const back = guard(async (own) => {
    const stand = own ? undefined : await askChoice('Welchen Stand holen?', info.staende.map((s) => [s, stamp(s)]));
    if (!own && !stand) return;
    if (!(await askConfirm('Sicherung zurückholen?', 'Fehlende und geänderte Dateien kommen in den alten Stand. Was seitdem neu dazukam, bleibt. Dein jetziger Stand wird vorher gesichert.', 'Zurückholen', false))) return;
    const p = api.post('/api/sicherung/wieder', { stand }); setTimeout(loadBackup, 150); const r = await p; loadBackup();
    if (r.ok) toast(r.zurueck ? `${r.zurueck} ${r.zurueck === 1 ? 'Datei' : 'Dateien'} zurückgeholt${r.fehlt ? `, ${r.fehlt} fehlen in der Sicherung` : ''}` : 'Es war schon alles auf diesem Stand');
  });
  const pct = Math.round(info.teil * 100), label = { sichern: 'Sichert', packen: 'Packt', zurueck: 'Holt zurück' }[run];
  return (
    <>
      <div className={`backup-state ${info.fehler || !info.erreichbar ? 'bad' : info.letzte ? 'ok' : ''}`}>
        {run ? <Loader2 size={20} className="spin" /> : <ShieldCheck size={20} />}
        <span className="grow"><strong>{run ? `${label} … ${pct} %` : !info.erreichbar ? 'Das Laufwerk mit der Sicherung fehlt gerade' : info.letzte ? `Gesichert ${ago(info.letzte)}` : 'Noch nie gesichert'}</strong>
          {run ? <span className="progress"><i className="progress-bar" style={{ width: `${Math.max(2, pct)}%` }} /></span> : info.fehler && <span className="error-text small">{info.fehler}</span>}</span>
        <button className="btn primary" disabled={!!run} onClick={go}>Jetzt sichern</button>
      </div>
      <Switch on={info.auto} onChange={(auto) => set({ auto })}>Jeden Tag von selbst sichern, solange die App offen ist</Switch>
      <p className="muted small">Kopiert wird nur, was neu ist. Ersetztes und Gelöschtes bleibt mit Datum liegen. Passwörter und Schlüssel kommen nicht hinein.</p>
      {!fern && <>
        <div className="setting-line"><span className="grow"><strong>Ort</strong><span className="muted small ellipsis" title={info.ziel}>{prettyPath(info.ziel)}</span></span><button className="icon-btn" onClick={guard(() => api.post('/api/sicherung/zeigen'))} title="Im Finder zeigen"><FolderOpen size={16} /></button><button className="btn small" disabled={!!run} onClick={() => aim(false)}><FolderSync size={14} /> Ändern</button>{info.eigen && <button className="btn small" disabled={!!run} onClick={() => aim(true)}>Standard</button>}</div>
        {!info.eigen && <p className="hint-box small">Diese Sicherung liegt noch auf demselben Mac. Geht er kaputt, ist sie auch weg. Sicherer ist eine externe Festplatte oder iCloud Drive.</p>}
        <div className="btn-row wrap">
          <button className="btn" disabled={!!run || !info.staende.length} onClick={() => back(false)}><History size={15} /> Alten Stand holen</button>
          <button className="btn" disabled={!!run} onClick={() => back(true)}><FolderOpen size={15} /> Aus einer anderen Sicherung</button>
          <button className="btn" disabled={!!run} onClick={pack} title="Alles in einer einzigen Datei, zum Weglegen oder Verschicken"><Archive size={15} /> In eine Datei packen</button>
        </div>
        {info.dateien.map((f) => <p key={f.name} className="muted small">{f.name} · {size(f.size)}</p>)}
      </>}
    </>
  );
}

// ---------- Kurzbefehle ----------
const copy = guard(async (text, what = 'Kopiert') => { await navigator.clipboard.writeText(text); toast(what); });
function Links() {
  const [now, setNow] = useState('bibliothek'), link = now === 'idee' ? 'contentfactorylite://idee?text=Meine Idee' : `contentfactorylite://${now}`;
  return (
    <>
      <p className="muted small">Jeder Bereich hat einen Link. In der App „Kurzbefehle“ nimmst du die Aktion „URLs öffnen“ und fügst ihn ein. Dateien kannst du auch auf das Symbol im Dock ziehen, sie landen in der Library.</p>
      <div className="setting-line"><select value={now} onChange={(e) => setNow(e.target.value)} aria-label="Bereich">{ZIELE.map((z) => <option key={z.id} value={z.id}>{z.name}</option>)}<option value="idee">Idee notieren</option></select><button className="copy-line" onClick={() => copy(link, 'Link kopiert')}><span>{link}</span><Copy size={15} /></button></div>
    </>
  );
}

export default function Einstellungen() {
  const tones = useUi((s) => s.toene !== false), feels = useUi((s) => s.tippen !== false), finger = matchMedia('(pointer: coarse)').matches;
  const small = useHandy((s) => s.small), theme = useUi((s) => s.theme ?? 'auto'), jump = useUi((s) => s.settings), profiles = useProfiles((s) => s.list), now = useUi((s) => s.profil), fern = useStorage((s) => s.info?.fern), version = useStorage((s) => s.info?.version ?? ''), page = useRef();
  useEffect(() => { if (!jump) return; page.current.querySelector(`#s-${jump}`)?.scrollIntoView({ block: 'start' }); useUi.setState({ settings: null }); }, [jump]);
  const Card = ({ id, title, children }) => <section id={`s-${id}`}><h2>{title}</h2>{children}</section>;
  return (
    <main className="settings-page" ref={page}><div className="settings-cols">
      {Card({ id: 'leiste', title: small ? 'Leiste unten' : 'Leiste oben', children: <BarEditor /> })}
      {Card({ id: 'profile', title: 'Profile', children: <>
        {profiles.map((p) => <div className="bar-row" key={p.id}><i className="dot" style={{ background: p.color }} /><span className="grow">{p.name}</span>{p.id === now && <Check size={16} />}<button className="icon-btn" onClick={() => editProfile(p)} title={`„${p.name}“ ändern`}><Pencil size={15} /></button></div>)}
        <button className="btn small" onClick={() => editProfile()}><Plus size={14} /> Neues Profil</button>
        <p className="muted small">Umschalten kannst du oben am Pfeil. Neue Projekte und Ideen gehören zum gewählten Profil. Die Library ist für alle Profile dieselbe.</p>
      </> })}
      {Card({ id: 'sicherung', title: 'Sicherung', children: <Backup /> })}
      {fern === false && Card({ id: 'geraete', title: 'Handy und iPad', children: <><p className="muted small">Die Content Factory Lite läuft auch im Browser auf deinem Handy oder iPad, solange beide im selben WLAN sind und der Mac an ist.</p><button className="btn" onClick={openPhone}><Smartphone size={15} /> Gerät verbinden</button></> })}
      {fern === false && !WIN && Card({ id: 'links', title: 'Kurzbefehle', children: <Links /> })}
      {Card({ id: 'aussehen', title: 'Aussehen', children: <Seg label="Aussehen" value={theme} onChange={(v) => useUi.setState({ theme: v })} options={[['auto', 'Automatisch'], ['light', 'Hell'], ['dark', 'Dunkel']]} /> })}
      {Card({ id: 'toene', title: 'Töne', children: <><Switch on={tones} onChange={(toene) => { useUi.setState({ toene }); if (toene) klang('da'); }}>Kleine Töne, wenn etwas geklappt hat oder nicht</Switch>
        {finger && <><Switch on={feels} onChange={(tippen) => useUi.setState({ tippen })}>Kurz vibrieren</Switch><p className="muted small">Steht das Gerät auf stumm, bleiben die Töne still.</p></>}</> })}
      {fern === false && Card({ id: 'ort', title: 'Deine Dateien', children: <StorageSettings /> })}
      {Card({ id: 'ueber', title: 'Über', children: <div className="setting-line"><span className="grow"><strong>Content Factory Lite {version}</strong><span className="muted small">Läuft nur auf deinen Geräten, ohne Konto.</span></span></div> })}
    </div></main>
  );
}
