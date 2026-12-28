// Dünner Balken ganz oben: Hochladen mit Prozent, sonst läuft er durch, solange etwas dauert. Dazu die Meldung, wenn der Mac nicht antwortet.
import { WifiOff } from 'lucide-react';
import { useLoad } from '../state/laden.js';

export default function LoadBar() {
  const { part, waiting, lost } = useLoad();
  const sending = part != null, pct = Math.round((part ?? 0) * 100);
  return (
    <>
      <div className={`load-bar ${sending && part < 1 ? 'fixed' : sending || waiting ? 'flow' : ''}`} role="progressbar" aria-hidden={!sending && !waiting} aria-valuenow={sending ? pct : undefined}><i style={sending && part < 1 ? { transform: `scaleX(${Math.max(0.03, part)})` } : undefined} /></div>
      {lost && <div className="lost" role="status"><WifiOff size={16} /> <span>Keine Verbindung zum Mac. Ich versuche es weiter …</span></div>}
    </>
  );
}
