import { useEffect, useRef, useState } from 'react';
import { useEditor, useUi } from '../state/store.js';
import { useLibrary } from '../state/library.js';
import { api } from '../lib/api.js';
import { watchTips } from './Tips.jsx';
import { askCrop } from './CropDialog.jsx';
import { deleteProject, newProject, openProject } from '../state/projects.js';
import { guarded } from './Projects.jsx';
import { toast } from './ui.jsx';
import { isSmall } from '../state/handy.js';
import { listenTicks } from '../lib/klang.js';
import { fromLibrary, pickFromLibrary } from './LibraryPicker.jsx';

// Bild aus der Library für eine Folie, als Datei wie frisch ausgewählt
async function pickSlide() {
  const i = await pickFromLibrary(['bild', 'sticker'], 'Bild für diese Folie');
  if (!i) return null;
  const url = /\.hei[cf]$/i.test(i.id) ? (await fromLibrary(i)).url : i.url, blob = await (await fetch(url)).blob();
  return new File([blob], `${i.name}.${blob.type.split('/')[1] ?? 'jpg'}`, { type: blob.type });
}

// Slideshow-Baukasten (Datei public/slideshow.html) als eigener Reiter.
// Bleibt immer geladen, damit eingesetzte Fotos beim Reiterwechsel nicht verloren gehen.
export default function Slideshow({ visible }) {
  const frame = useRef();
  const [msg, setMsg] = useState(''), [on, setOn] = useState(visible); // erst laden, wenn man sie braucht; am Mac schon vorher im Leerlauf
  useEffect(() => { if (visible) return setOn(true); if (isSmall()) return; const t = setTimeout(() => setOn(true), 6000); return () => clearTimeout(t); }, [visible]);
  const theme = useUi((s) => s.theme ?? 'auto');
  const paint = () => { const d = frame.current?.contentDocument?.documentElement; if (d) d.dataset.theme = theme; };
  useEffect(paint, [theme]);

  useEffect(() => {
    async function onMessage(e) {
      if (e.origin !== location.origin || e.source !== frame.current?.contentWindow || e.data?.type !== 'lf-slides') return;
      const files = (e.data.files ?? []).filter((f) => f instanceof File && f.type === 'image/png');
      if (!files.length) return;
      setMsg(`Importiere ${files.length} Folien …`);
      try {
        const res = await api.upload('/api/media', files);
        await useLibrary.getState().loadMedia();
        const media = useLibrary.getState().media;
        const items = res.filter((r) => r.id).map((r) => media.find((m) => m.id === r.id)).filter(Boolean);
        // Folien sind ein eigenes Video: ein angefangenes Projekt bleibt, wie es ist
        const old = useEditor.getState().project, started = old.clips.some((c) => c.track === 'video');
        if (started) await newProject({ title: 'Slideshow', format: items[0]?.height / items[0]?.width < 1.5 ? '4:5' : '9:16' });
        useEditor.getState().appendToVideo(items);
        setMsg('');
        useUi.setState({ tab: 'editor', leftTab: 'media' });
        const made = useEditor.getState().project.id, name = old.title || 'Ohne Titel';
        if (started) toast('Die Folien liegen in einem neuen Video', false, [`An „${name}“ anhängen`, guarded(async () => {
          await openProject(old.id);
          useEditor.getState().appendToVideo(items);
          await deleteProject(made);
        })]);
      } catch (err) {
        setMsg(`Import fehlgeschlagen: ${err.message}`);
      }
    }
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, []);

  return (
    <main className="slideshow" style={{ display: visible ? 'flex' : 'none' }}>
      {msg && <p className="slideshow-msg">{msg}</p>}
      {on && <iframe ref={frame} onLoad={() => { paint(); frame.current.contentWindow.cfCrop = askCrop; frame.current.contentWindow.cfPick = pickSlide; watchTips(frame.current.contentDocument, frame.current); listenTicks(frame.current.contentDocument); }} src="/slideshow.html?cf" aria-label="Slideshow-Baukasten" />}
    </main>
  );
}
