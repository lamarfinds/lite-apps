// Was gerade läuft: Hochladen mit echtem Fortschritt, längere Anfragen und die Verbindung (wichtig am Handy).
import { create } from 'zustand';

export const useLoad = create(() => ({ part: null, waiting: 0, lost: false })); // part: 0–1 beim Hochladen, waiting: Anfragen über 0,4 s
const count = (n) => useLoad.setState((s) => ({ waiting: s.waiting + n }));
const QUIET = /\/api\/(strip|peaks|proxy|storage|handy$|daten|sicherung|anbindung)/; // läuft nebenbei, dafür kein Balken

export async function track(url, run) {
  if (QUIET.test(url)) return run();
  let shown = false;
  const timer = setTimeout(() => { shown = true; count(1); }, 400); // kurze Anfragen blitzen nicht auf
  try { return await run(); } finally { clearTimeout(timer); if (shown) count(-1); }
}

// fetch kennt beim Senden keinen Fortschritt, deshalb XMLHttpRequest
export const send = (url, form) => new Promise((ok, no) => {
  const x = new XMLHttpRequest();
  x.open('POST', url);
  x.upload.onprogress = (e) => { if (e.lengthComputable) useLoad.setState({ part: e.loaded / e.total }); };
  x.onload = () => { let data = {}; try { data = JSON.parse(x.responseText); } catch { /* leer */ } x.status < 400 ? ok(data) : no(Object.assign(new Error(data.error || x.statusText), { status: x.status })); };
  x.onerror = () => no(new Error('Die Verbindung ist abgebrochen. Bitte nochmal versuchen.'));
  x.onloadend = () => useLoad.setState({ part: null });
  useLoad.setState({ part: 0 });
  x.send(form);
});

// Meldungen vom Mac: „es gibt Neues“. Bricht die Leitung ab, verbindet sie sich von selbst neu.
export function listen(onNews) {
  let source, late, again, stop = false;
  const open = () => {
    source = new EventSource('/api/events');
    source.onopen = () => { clearTimeout(late); if (useLoad.getState().lost) { useLoad.setState({ lost: false }); for (const w of ['media', 'library', 'projects', 'ideen', 'profile']) onNews(w); } };
    source.onmessage = (e) => onNews(e.data);
    source.onerror = () => {
      clearTimeout(late);
      late = setTimeout(() => useLoad.setState({ lost: true }), 2500);
      if (source.readyState !== 2) return;
      source.close(); clearTimeout(again);
      again = setTimeout(async () => {
        const res = await fetch('/api/storage').catch(() => null);
        if (res?.status === 401) return location.reload(); // Handy wurde am Mac entfernt: zeigt wieder „Koppeln“
        if (!stop) open();
      }, 2000);
    };
  };
  open();
  return () => { stop = true; clearTimeout(late); clearTimeout(again); source.close(); };
}
