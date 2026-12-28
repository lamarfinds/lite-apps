// Ideencenter: liegt als Datei auf dem Mac, damit Handy, iPad und Mac dasselbe zeigen. Ohne Verbindung wird hier gemerkt und später nachgereicht.
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { api } from '../lib/api.js';
import { uid, useUi } from './store.js';

export const PROJECT_COLORS = ['#c8f560', '#5b8cff', '#ff6b6b', '#ffc94d', '#b07cff', '#3dd6b5', '#ff9f43', '#ff6fd8'];
export const STATUS = [['idee', 'Idee'], ['geplant', 'Geplant'], ['arbeit', 'In Arbeit'], ['fertig', 'Fertig']];
export const statusOf = (i) => i.status ?? (i.done ? 'fertig' : 'idee');

const LISTEN = ['projects', 'ideas', 'regeln']; // regeln: Einstellungen, die auf allen Geräten gelten, z. B. ob jede Idee ein Projekt braucht
export const pflichtAn = (s) => !!s.regeln.find((r) => r.id === 'pflicht')?.an;
const EMPTY = () => ({ put: { projects: {}, ideas: {}, regeln: {} }, del: { projects: [], ideas: [], regeln: [] } });
export const useIdeas = create(persist((set, get) => {
  // Änderung hier anwenden und für den Mac vormerken
  const put = (kind, item) => {
    const x = { ...item, at: Date.now() }, list = get()[kind], has = list.some((o) => o.id === x.id), { offen } = get();
    set({ [kind]: has ? list.map((o) => (o.id === x.id ? x : o)) : kind === 'ideas' ? [x, ...list] : [...list, x],
      offen: { put: { ...offen.put, [kind]: { ...offen.put[kind], [x.id]: x } }, del: { ...offen.del, [kind]: offen.del[kind].filter((id) => id !== x.id) } } });
    soon();
  };
  const drop = (kind, ids) => {
    const gone = new Set(ids), { offen } = get();
    set({ [kind]: get()[kind].filter((o) => !gone.has(o.id)),
      offen: { put: { ...offen.put, [kind]: Object.fromEntries(Object.entries(offen.put[kind]).filter(([id]) => !gone.has(id))) }, del: { ...offen.del, [kind]: [...offen.del[kind], ...ids] } } });
    soon();
  };
  return {
    projects: [], ideas: [], regeln: [], offen: EMPTY(),
    active: 'all', // 'all', 'ohne' oder Projekt-id
    last: null, // Projekt der letzten Idee: die nächste kommt ohne Nachfrage auch dorthin
    addProject: (name) => {
      const da = get().projects.find((p) => p.name.toLowerCase() === name.toLowerCase());
      if (da) return da.id;
      const p = { id: uid(), name, color: PROJECT_COLORS.find((c) => !get().projects.some((p) => p.color === c)) ?? PROJECT_COLORS[get().projects.length % PROJECT_COLORS.length] };
      put('projects', p);
      return p.id;
    },
    setPflicht: (an) => put('regeln', { id: 'pflicht', an }),
    updateProject: (id, patch) => put('projects', { ...get().projects.find((p) => p.id === id), ...patch }),
    // Beide Lösch-Funktionen geben zurück, wie man es rückgängig macht. Ideen bleiben, wenn ihr Projekt geht
    deleteProject: (id) => {
      const project = get().projects.find((p) => p.id === id), ids = get().ideas.filter((i) => i.projectId === id).map((i) => i.id);
      const move = (projectId) => get().ideas.filter((i) => ids.includes(i.id)).forEach((i) => put('ideas', { ...i, projectId }));
      move(null); drop('projects', [id]);
      set({ active: get().active === id ? 'all' : get().active, last: get().last === id ? null : get().last });
      return () => { put('projects', project); move(id); };
    },
    addIdea: (text, more = {}) => {
      const t = text.trim();
      if (!t) return null;
      const { active, projects } = get(), profil = useUi.getState().profil;
      const idea = { id: uid(), projectId: projects.some((p) => p.id === active) ? active : null, text: t, status: 'idee', hook: '', notes: '', created: Date.now(), ...(profil && { profil }), ...more };
      put('ideas', idea);
      if (idea.projectId) set({ last: idea.projectId });
      return idea;
    },
    updateIdea: (id, patch) => put('ideas', { ...get().ideas.find((i) => i.id === id), ...patch }),
    deleteIdea: (id) => {
      const idea = get().ideas.find((i) => i.id === id);
      drop('ideas', [id]);
      return () => put('ideas', idea);
    },
  };
}, { name: 'content-factory-ideas', version: 2, migrate: (old) => {
  const offen = old.offen ?? { put: { projects: Object.fromEntries((old.projects ?? []).map((p) => [p.id, p])), ideas: Object.fromEntries((old.ideas ?? []).map((i) => [i.id, { ...i, status: i.done ? 'fertig' : 'idee' }])) } }, leer = EMPTY();
  return { ...old, regeln: old.regeln ?? [], last: old.last ?? null, offen: { put: { ...leer.put, ...offen.put }, del: { ...leer.del, ...offen.del } } };
} }));

// Mit dem Mac abgleichen: erst Offenes schicken, dann den gemeinsamen Stand übernehmen
let timer, running = false, again = false;
const soon = () => { clearTimeout(timer); timer = setTimeout(syncIdeas, 500); };
export async function syncIdeas() {
  clearTimeout(timer);
  if (running) { again = true; return; }
  running = true;
  try {
    const { offen } = useIdeas.getState(), dirty = Object.values(offen.put).some((x) => Object.keys(x).length) || Object.values(offen.del).some((x) => x.length);
    const both = dirty ? await api.post('/api/daten/ideen', { put: Object.fromEntries(LISTEN.map((k) => [k, Object.values(offen.put[k])])), del: offen.del }) : await api.get('/api/daten/ideen');
    useIdeas.setState((s) => {
      // Was während der Anfrage geändert wurde, bleibt offen und gewinnt
      const left = { put: {}, del: {} }, next = {};
      for (const k of LISTEN) {
        left.put[k] = Object.fromEntries(Object.entries(s.offen.put[k]).filter(([id, x]) => offen.put[k][id] !== x));
        left.del[k] = s.offen.del[k].filter((id) => !offen.del[k].includes(id));
        const mine = new Map((both[k] ?? []).filter((x) => !left.del[k].includes(x.id)).map((x) => [x.id, x]));
        for (const x of Object.values(left.put[k])) mine.set(x.id, x);
        next[k] = [...mine.values()];
      }
      next.ideas.sort((a, b) => b.created - a.created);
      return { ...next, offen: left, active: ['all', 'ohne'].includes(s.active) || next.projects.some((p) => p.id === s.active) ? s.active : 'all', last: next.projects.some((p) => p.id === s.last) ? s.last : null };
    });
  } catch { /* Mac gerade nicht erreichbar: bleibt vorgemerkt */ } finally { running = false; if (again) { again = false; soon(); } }
}
