// Handy: schmaler Bildschirm, alles mit einem Daumen erreichbar. Welches Fenster gerade von unten offen ist, steht in sheet.
import { create } from 'zustand';
import { useUi } from './store.js';

export const useHandy = create(() => ({ small: false, upright: false, sheet: null })); // sheet: 'left' (Medien, Sticker …) | 'right' (Bearbeiten) | null
const narrow = globalThis.matchMedia?.('(max-width: 819px), (max-height: 480px) and (pointer: coarse)');
const apply = () => { useHandy.setState({ small: narrow.matches, sheet: null }); document.documentElement.classList.toggle('handy', narrow.matches); };
if (narrow) { apply(); narrow.addEventListener('change', apply); }
// iPad: Finger statt Maus (größere Knöpfe, siehe .finger in styles.css) und hochkant eine eigene Aufteilung im Editor
const finger = globalThis.matchMedia?.('(any-pointer: coarse)'), upright = globalThis.matchMedia?.('(orientation: portrait)');
const turn = () => { useHandy.setState({ upright: upright.matches }); document.documentElement.classList.toggle('finger', finger.matches && !navigator.userAgent.includes('Electron')); };
if (finger) { turn(); finger.addEventListener('change', turn); upright.addEventListener('change', turn); }
export const isSmall = () => useHandy.getState().small;
// Links etwas zeigen (Medien, Untertitel …). Am Handy muss dafür das Fenster von unten aufgehen.
export const openLeft = (patch) => { useUi.setState({ tab: 'editor', ...patch }); if (isSmall()) setTimeout(() => useHandy.setState({ sheet: 'left' }), 60); };
export const closeSheet = () => useHandy.setState({ sheet: null });
