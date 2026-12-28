import { useState } from 'react';
import { Ear, MapPin, Plus } from 'lucide-react';
import { previewSound, stopPreview, triggerSound, useLibrary } from '../state/library.js';
import { useUi } from '../state/store.js';
import { Chips, FavButton, ImportButton, KeyBadge, SearchField, favDragProps, useCategories } from './LibraryBits.jsx';
import { setDragData } from './LeftPanel.jsx';
import { Seg } from './ui.jsx';

const COLORS = ['#FF5D73', '#FF9F43', '#FFD23F', '#C8F560', '#3DD6B5', '#4CC9F0', '#7B8CFF', '#B07CFF', '#FF6FD8'];
const colorFor = (s) => COLORS[[...s].reduce((a, c) => a + c.charCodeAt(0), 0) % COLORS.length];

function SoundButton({ sound, sorting }) {
  const key = useLibrary((s) => s.board.keys[sound.id]);
  const flash = useLibrary((s) => s.flash[sound.id]);
  const listen = useUi((s) => s.soundMode === 'listen');
  return (
    <div className={`sound-btn ${sorting ? 'sortable' : ''}`} style={{ '--b': colorFor(sound.category) }}
      {...favDragProps(sound.id, sorting, (e) => setDragData(e, { ...sound, type: 'audio' }))}>
      <button
        key={flash} /* neuer Key startet die Drück-Animation neu */
        className={`sound-face ${flash ? 'pressed' : ''}`}
        onClick={() => triggerSound(sound)}
        onMouseEnter={listen ? undefined : () => previewSound(sound)} onMouseLeave={stopPreview} onDragStart={stopPreview}
        title={`${sound.name} · ${sound.duration.toFixed(1)} s${key ? ` · Taste ${key.toUpperCase()}` : ''}${sorting ? '\nZiehen zum Sortieren' : (listen ? '\nKlicken: anhören, nochmal: stoppen · zum Setzen oben auf „Platzieren“' : '\nDrüberfahren: vorhören · Klicken: am Playhead setzen · oder auf die SFX-Spur ziehen')}`}>
        <span className="sound-name">{sound.name}</span>
      </button>
      <KeyBadge id={sound.id} />
      <FavButton id={sound.id} />
    </div>
  );
}

export default function Soundboard() {
  const sounds = useLibrary((s) => s.sounds);
  const { cats, active, setCat, shown, sorting } = useCategories(sounds, 'soundCat');
  const mode = useUi((s) => s.soundMode ?? 'place');
  const [query, setQuery] = useState('');
  const [adding, setAdding] = useState(false);
  const q = query.trim().toLowerCase();

  return (
    <div className="soundboard">
      <div className="search-row">
        <SearchField value={query} onChange={setQuery} placeholder={`${sounds.length} Sounds durchsuchen`} />
        <button className={`icon-btn raised ${adding ? 'on' : ''}`} onClick={() => setAdding(!adding)} title="Sounds importieren" aria-expanded={adding}><Plus size={17} /></button>
      </div>
      {adding && <ImportButton target="sounds" accept="audio/*,.mp3,.wav,.m4a" label="Sounds importieren" hint="MP3, WAV, M4A · ein ganzer Ordner wird zur Kategorie" />}
      <Seg label="Was ein Klick auf einen Sound macht" value={mode} onChange={(soundMode) => useUi.setState({ soundMode })}
        options={[['listen', 'Anhören', Ear, 'Klick spielt den Sound nur ab, setzt nichts'], ['place', 'Platzieren', MapPin, 'Klick setzt den Sound am Playhead in die SFX-Spur']]} />
      {!sounds.length && <p className="empty muted small">Noch keine Sounds. Zieh Dateien oder einen ganzen Ordner ins Fenster: Der Ordner wird zur Kategorie.</p>}
      {sounds.length > 0 && (
        <>
          {!q && <Chips cats={cats} active={active} setCat={setCat} />}
          <p className="muted small hint-line">
            {sorting ? 'Zieh die Knöpfe, um deine Favoriten zu sortieren.' : mode === 'listen' ? 'Klick oder Taste spielt nur ab.' : 'Klick oder Taste setzt den Sound am Playhead. Drüberfahren: vorhören.'}
          </p>
          <div className="sound-grid">{(q ? sounds.filter((s) => `${s.name} ${s.category}`.toLowerCase().includes(q)) : shown).map((s) => <SoundButton key={s.id} sound={s} sorting={sorting && !q} />)}</div>
        </>
      )}
    </div>
  );
}
