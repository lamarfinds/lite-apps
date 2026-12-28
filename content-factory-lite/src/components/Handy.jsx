// Handy koppeln: QR-Code oder Zahlencode zeigen, gekoppelte Geräte verwalten. Nur am Mac zu sehen.
import { useEffect, useState } from 'react';
import { create } from 'zustand';
import { Smartphone, Trash2, X } from 'lucide-react';
import { api } from '../lib/api.js';
import { useStorage } from './Storage.jsx';
import { qrPath } from './Werkzeuge.jsx';
import { when } from './Projects.jsx';
import { toast } from './ui.jsx';

const useDialog = create(() => ({ open: false, info: null }));
const put = (info) => useDialog.setState({ info });
const guard = (fn) => async (...a) => { try { put(await fn(...a)); } catch (e) { toast(e.message); } };
const switchTo = guard(async (on) => { const info = await api.post('/api/handy', { on }); return on ? api.post('/api/handy/code') : info; });
const newCode = guard(() => api.post('/api/handy/code'));
const forget = guard((id) => api.del(`/api/handy/${id}`));

export const openPhone = async () => { await api.get('/api/handy').then(put).catch((e) => toast(e.message)); useDialog.setState({ open: true }); if (useDialog.getState().info?.on) newCode(); };
export function PhoneButton() {
  const fern = useStorage((s) => s.info?.fern), on = useDialog((s) => s.info?.on);
  useEffect(() => { if (fern === false) api.get('/api/handy').then(put).catch(() => {}); }, [fern]);
  if (fern !== false) return null;
  return <button className={`icon-btn phone-btn ${on ? 'on' : ''}`} onClick={openPhone} title={on ? 'Handy-Zugang ist an' : 'Content Factory Lite am Handy oder iPad benutzen'}><Smartphone size={16} /></button>;
}

export function PhoneDialog() {
  const { open, info } = useDialog(), [, tick] = useState(0);
  const close = () => useDialog.setState({ open: false });
  useEffect(() => {
    if (!open) return;
    const again = () => api.get('/api/handy').then(put).catch(() => {}), key = (e) => { if (e.key === 'Escape') { e.stopPropagation(); close(); } };
    const t = setInterval(() => { tick((n) => n + 1); again(); }, 2500); // zeigt ein neues Gerät gleich an
    window.addEventListener('keydown', key, true);
    return () => { clearInterval(t); window.removeEventListener('keydown', key, true); };
  }, [open]);
  if (!open || !info) return null;
  const host = info.name ?? info.ip, address = host && `http://${host}:${info.port}`;
  const qr = info.on && info.pair && address ? qrPath(`http://${info.ip ?? host}:${info.port}/koppeln?k=${info.pair.key}`) : null;
  return (
    <div className="modal-backdrop" onMouseDown={(e) => e.target === e.currentTarget && close()}>
      <div className="modal phone-modal" role="dialog" aria-label="Am Handy benutzen">
        <div className="modal-head"><h3>Am Handy benutzen</h3><button className="icon-btn" onClick={close} title="Schließen (Esc)"><X size={18} /></button></div>
        <label className="field toggle"><input type="checkbox" checked={info.on} onChange={(e) => switchTo(e.target.checked)} /><span>Handy-Zugang im WLAN</span></label>
        {!info.on ? <p className="muted">Ist der Zugang an, öffnest du die Content Factory Lite auch auf dem Handy. Es braucht dasselbe WLAN, und der Mac muss an sein, denn er rechnet. Hinein kommen nur Geräte, die du hier koppelst.</p>
          : !info.ip ? <p className="error-text">Der Mac ist gerade in keinem WLAN.</p>
            : qr ? (
              <>
                <div className="phone-pair">
                  <svg viewBox={`0 0 ${qr.size} ${qr.size}`} role="img" aria-label="QR-Code zum Koppeln"><rect width={qr.size} height={qr.size} rx="2" fill="#fff" /><path fill="#0a0a0a" d={qr.d} shapeRendering="crispEdges" /></svg>
                  <ol><li>Halte die Kamera vom Handy auf den Code.</li><li>Tippe auf den Link, der erscheint.</li><li>Teilen › „Zum Home-Bildschirm“, dann liegt sie bei deinen Apps.</li></ol>
                </div>
                <p className="muted small">Ohne Kamera: <strong className="pick-text">{address}</strong> öffnen und diesen Code eintippen</p>
                <p className="phone-code" aria-label={`Code ${info.pair.code}`}>{info.pair.code.slice(0, 3)} {info.pair.code.slice(3)}</p>
                <p className="muted small">Der Code gilt 10 Minuten und nur für ein Gerät.</p>
              </>
            ) : <button className="btn primary full" onClick={newCode}>Noch ein Gerät koppeln</button>}
        {info.devices.length > 0 && <><h4 className="section-title">Gekoppelt</h4>{info.devices.map((d) => <div key={d.id} className="list-row"><Smartphone size={15} /><span className="grow ellipsis">{d.name}</span><span className="muted small">seit {when(d.at)}</span><button className="icon-btn danger" onClick={() => forget(d.id)} title="Dieses Gerät darf nicht mehr hinein"><Trash2 size={14} /></button></div>)}</>}
      </div>
    </div>
  );
}
