// Profile: z. B. eine Marke. Das gewählte Profil gilt für dieses Gerät; Projekte und Ideen, die darin entstehen, gehören dazu. Produkte, Sticker und alles andere in der Library gelten für alle Profile.
import { create } from 'zustand';
import { api } from '../lib/api.js';
import { uid, useUi } from './store.js';

export const useProfiles = create(() => ({ list: [] }));
export async function loadProfiles() {
  try {
    const { profile } = await api.get('/api/daten/profile');
    useProfiles.setState({ list: profile });
    if (useUi.getState().profil && !profile.some((p) => p.id === useUi.getState().profil)) useUi.setState({ profil: '' });
  } catch { /* Backend startet noch */ }
}
const send = async (body) => useProfiles.setState({ list: (await api.post('/api/daten/profile', body)).profile });
export const saveProfile = (p) => send({ put: { profile: [{ ...p, id: p.id ?? uid(), at: Date.now() }] } });
export const deleteProfile = async (id) => { await send({ del: { profile: [id] } }); if (useUi.getState().profil === id) useUi.setState({ profil: '' }); };
export const inProfile = (x, profil) => !profil || x?.profil === profil;
