// Übersicht aller Tasten, mit ? oder über die rechte Leiste.
import { create } from 'zustand';
import { useEffect } from 'react';
import { X } from 'lucide-react';

export const useShortcutsOpen = create(() => ({ open: false }));
const close = () => useShortcutsOpen.setState({ open: false });

const GROUPS = [
  ['Abspielen', [[['Leertaste'], 'Abspielen und anhalten'], [['←', '→'], 'Ein Bild zurück / vor'], [['⇧←', '⇧→'], 'Eine Sekunde zurück / vor'], [['↑', '↓'], 'Zum Schnitt davor / danach'], [['Pos1', 'Ende'], 'Anfang / Ende'], [['F'], 'Vollbild']]],
  ['Schneiden', [[['S'], 'Am Zeitzeiger teilen'], [['Q'], 'Alles links davon wegschneiden'], [['W'], 'Alles rechts davon wegschneiden'], [['⌫'], 'Löschen'], [['⌘Z'], 'Rückgängig'], [['⇧⌘Z'], 'Wiederholen']]],
  ['Clips', [[['⌘-Klick'], 'Mehrere auswählen'], [['⌘A'], 'Alles auswählen'], [['⌘C', '⌘X', '⌘V'], 'Kopieren, ausschneiden, einfügen'], [['⌥⌘V'], 'Nur das Aussehen einfügen'], [['⌘D'], 'Duplizieren'], [['Esc'], 'Auswahl aufheben']]],
  ['Ansicht', [[['+', '−'], 'Zeitleiste größer / kleiner'], [['⌘-Mausrad'], 'Zeitleiste stufenlos zoomen'], [['⇧Z'], 'Ganzes Video zeigen'], [['⌘S'], 'Jetzt speichern'], [['?'], 'Diese Übersicht']]],
];

export function ShortcutsDialog() {
  const open = useShortcutsOpen((s) => s.open);
  useEffect(() => {
    if (!open) return;
    const key = (e) => { if (e.key === 'Escape' || e.key === '?') { e.stopPropagation(); close(); } };
    window.addEventListener('keydown', key, true);
    return () => window.removeEventListener('keydown', key, true);
  }, [open]);
  if (!open) return null;
  return (
    <div className="modal-backdrop" onMouseDown={(e) => e.target === e.currentTarget && close()}>
      <div className="modal keys">
        <div className="modal-head"><h3>Tastenkürzel</h3><button className="icon-btn" onClick={close} title="Schließen (Esc)"><X size={18} /></button></div>
        <div className="keys-grid">
          {GROUPS.map(([name, rows]) => (
            <section key={name}><h4 className="section-title first">{name}</h4>
              <dl className="shortcuts">{rows.map(([keys, what]) => [<dt key={what}>{keys.map((k) => <kbd key={k}>{k}</kbd>)}</dt>, <dd key={`${what}-`}>{what}</dd>])}</dl>
            </section>
          ))}
        </div>
        <p className="muted small">Sounds und Sticker können eigene Tasten haben: im SFX- oder Sticker-Reiter auf „+ Taste“ klicken.</p>
      </div>
    </div>
  );
}
