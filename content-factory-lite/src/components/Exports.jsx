// Fertige Videos: Meldung nach dem Export, Betrachter und die Knöpfe zum Weitergeben.
import { useEffect } from 'react';
import { Download, FolderOpen, Play, Share, X } from 'lucide-react';
import { api } from '../lib/api.js';
import { startExport, useExport } from '../state/exports.js';
import { useStorage } from './Storage.jsx';
import { download } from '../lib/sammlung.js';
import { toast } from './ui.jsx';

export const exportUrl = (file) => `/exports/${encodeURIComponent(file)}`;
const tell = (e) => toast(e.message);

export function ExportActions({ file, small }) {
  const canShare = useStorage((s) => s.info?.share); // nur in der Mac-App
  const fern = useStorage((s) => s.info?.fern), size = small ? 'btn small' : 'btn';
  if (fern) return <button className={size} onClick={() => download(exportUrl(file), file)}><Download size={15} /> Aufs Handy laden</button>;
  return (
    <>
      <button className={size} onClick={() => api.post('/api/reveal', { file }).catch(tell)}><FolderOpen size={15} /> Im Finder zeigen</button>
      {canShare && <button className={size} title="Mit AirDrop ans Handy schicken oder an eine App weitergeben" onClick={() => api.post('/api/share', { file }).catch(tell)}><Share size={15} /> Teilen</button>}
    </>
  );
}

// Unter dem Export-Knopf, sobald der Export fertig ist oder scheitert. Stört beim Weiterarbeiten nicht.
export function ExportCard() {
  const job = useExport((s) => s.job);
  if (!job || !['done', 'error'].includes(job.status)) return null;
  const close = () => useExport.setState({ job: null });
  const watch = () => useExport.setState({ watch: job.file, job: null });
  return (
    <div className={`export-card ${job.status}`} role="status">
      <button className="icon-btn export-close" onClick={close} title="Schließen"><X size={16} /></button>
      {job.status === 'done' ? (
        <>
          <button className="export-thumb" onClick={watch} title="Ansehen"><video src={`${exportUrl(job.file)}#t=0.5`} muted playsInline preload="metadata" /><Play size={20} fill="currentColor" /></button>
          <div className="grow">
            <strong>Fertig: {job.title}</strong><span className="muted small export-file" title={job.file}>{job.file}</span>
            <div className="export-actions"><button className="btn small primary" onClick={watch}><Play size={14} /> Ansehen</button><ExportActions file={job.file} small /></div>
          </div>
        </>
      ) : (
        <div className="grow">
          <strong>Export von „{job.title}“ hat nicht geklappt</strong>
          <p className="error-text small">{job.error}</p>
          {job.detail && <details className="error-detail"><summary>Technische Details</summary><code>{job.detail}</code></details>}
          <div className="export-actions"><button className="btn small" onClick={startExport}>Nochmal versuchen</button></div>
        </div>
      )}
    </div>
  );
}

export function ExportViewer() {
  const file = useExport((s) => s.watch);
  const close = () => useExport.setState({ watch: null });
  useEffect(() => {
    if (!file) return;
    const key = (e) => { if (e.key === 'Escape') close(); };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [file]);
  if (!file) return null;
  return (
    <div className="modal-backdrop" onMouseDown={(e) => e.target === e.currentTarget && close()}>
      <div className="modal viewer">
        <div className="modal-head"><h3 className="ellipsis" title={file}>{file.replace(/\.mp4$/, '')}</h3><button className="icon-btn" onClick={close} title="Schließen (Esc)"><X size={18} /></button></div>
        <video src={exportUrl(file)} controls autoPlay loop playsInline />
        <div className="modal-row end"><ExportActions file={file} /></div>
      </div>
    </div>
  );
}
