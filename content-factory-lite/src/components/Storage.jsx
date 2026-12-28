// Speicherort der Videos: warnt, wenn der Arbeitsordner auf dem Schreibtisch oder in iCloud liegt,
// und zieht ihn mit einem Klick nach „Filme/Content Factory Lite“ um.
import { create } from 'zustand';
import { CloudAlert, FolderOpen, Loader2, X } from 'lucide-react';
import { api } from '../lib/api.js';

export const useStorage = create(() => ({ info: null, dismissed: false, error: null }));

export async function loadStorage() {
  try { useStorage.setState({ info: await api.get('/api/storage') }); } catch { /* Backend startet noch */ }
}

const moving = (info) => ['copying', 'cleanup'].includes(info?.move?.status);

async function startMove() {
  useStorage.setState({ error: null });
  try {
    await api.post('/api/storage/move', {});
  } catch (e) {
    return useStorage.setState({ error: e.message });
  }
  const poll = async () => {
    await loadStorage();
    if (moving(useStorage.getState().info)) setTimeout(poll, 400);
  };
  poll();
}

const reveal = () => api.post('/api/storage/reveal', {}).catch(() => {});
const size = (b) => (b >= 1e9 ? `${(b / 1e9).toFixed(1).replace('.', ',')} GB` : `${Math.max(1, Math.round(b / 1e6))} MB`);
// /Users/name/Movies/Content Factory Lite → Filme › Content Factory Lite
export const prettyPath = (p = '') => p.replaceAll('\\', '/').replace(/^[A-Z]:\/Users\/[^/]+(?=\/Videos)/i, '')
  .replace(/^\/Users\/[^/]+\/Movies/, 'Filme').replace(/^\/Users\/[^/]+\/Desktop/, 'Schreibtisch')
  .replace(/^\/Users\/[^/]+\/Documents/, 'Dokumente').replace(/^\/Users\/[^/]+/, 'Benutzerordner')
  .split('/').filter(Boolean).join(' › ');

const needsMove = (info) => info && !info.fixed && (info.icloud || info.protected) && info.move?.status !== 'done';
const reason = (info) => (info.icloud
  ? 'Deine Videos liegen auf dem Schreibtisch, der mit iCloud synchronisiert wird. Das bremst den Mac, und Export oder App können hängen.'
  : 'Deine Videos liegen auf dem Schreibtisch. macOS fragt dort nach jedem App-Update neu um Erlaubnis, bis dahin hängt die App.');

function MoveProgress({ info }) {
  const pct = Math.round((info.move.progress ?? 0) * 100);
  return (
    <div className="storage-progress">
      <Loader2 size={15} className="spin" />
      <span>{info.move.status === 'cleanup' ? 'Räume den alten Ordner auf …' : `Ziehe um … ${pct} %`}</span>
      <div className="progress"><div className="progress-bar" style={{ width: `${pct}%` }} /></div>
    </div>
  );
}

// Leiste unter der Kopfzeile: erscheint nur, wenn der Ordner umziehen sollte oder gerade umzieht.
export function StorageBanner() {
  const { info, dismissed, error } = useStorage();
  if (!info) return null;
  const move = info.move;
  if (moving(info)) return <div className="storage-banner"><MoveProgress info={info} /></div>;
  if (move?.status === 'done' && !dismissed) {
    return (
      <div className="storage-banner ok">
        <span className="grow">
          Fertig: Deine Dateien liegen jetzt in <strong>{prettyPath(info.dir)}</strong>. Die alten Ordner sind im Papierkorb.
          {move.warning && <span className="error-text small"> {move.warning}</span>}
        </span>
        <button className="btn small" onClick={reveal}><FolderOpen size={14} /> Im Finder zeigen</button>
        <button className="icon-btn" onClick={() => useStorage.setState({ dismissed: true })} title="Schließen"><X size={16} /></button>
      </div>
    );
  }
  if (!needsMove(info) || dismissed) return null;
  return (
    <div className="storage-banner warn">
      <CloudAlert size={18} className="banner-icon" />
      <span className="grow">
        {reason(info)}
        {(error || move?.error) && <span className="error-text small"> {error || move.error}</span>}
      </span>
      <button className="btn primary small" onClick={startMove} title={`Neuer Ort: ${prettyPath(info.suggested)}`}>
        Nach „Filme“ umziehen{info.bytes ? ` (${size(info.bytes)})` : ''}
      </button>
      <button className="icon-btn" onClick={() => useStorage.setState({ dismissed: true })} title="Später"><X size={16} /></button>
    </div>
  );
}

// Im Projekt-Bereich rechts: wo die Dateien liegen, mit Finder-Knopf und Umzug.
export function StorageSettings() {
  const { info, error } = useStorage();
  if (!info) return null;
  return (
    <div className="hint-box storage-box">
      <div className="storage-head">
        <strong>Speicherort</strong>
        {!moving(info) && <button className="icon-btn" onClick={reveal} title="Im Finder zeigen"><FolderOpen size={15} /></button>}
      </div>
      <p className="storage-path" title={info.dir}>{prettyPath(info.dir)}</p>
      {moving(info) ? <MoveProgress info={info} /> : needsMove(info) && (
        <div className="btn-row">
          <button className="btn small primary" onClick={startMove}>Nach „Filme“ umziehen</button>
        </div>
      )}
      {needsMove(info) && !moving(info) && <p className="muted small hint-line">{info.icloud ? 'Liegt in iCloud: bitte umziehen.' : 'Liegt auf dem Schreibtisch: bitte umziehen.'}</p>}
      {(error || info.move?.error) && <p className="error-text small">{error || info.move.error}</p>}
    </div>
  );
}
