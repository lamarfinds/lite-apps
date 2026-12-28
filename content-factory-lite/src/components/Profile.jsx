// Oben neben dem Namen: Profil wählen, anlegen, ändern. Ein Profil ist z. B. eine Marke mit eigenen Projekten und Ideen. Die Library teilen sich alle.
import { useEffect, useState } from 'react';
import { create } from 'zustand';
import { Check, ChevronDown, Pencil, Plus, Trash2, X } from 'lucide-react';
import { useUi } from '../state/store.js';
import { PROJECT_COLORS } from '../state/ideas.js';
import { deleteProfile, saveProfile, useProfiles } from '../state/profile.js';
import { askChoice, askConfirm } from './AskText.jsx';
import { toast } from './ui.jsx';

const COLORS = ['#d4de7f', '#e9a7bd', ...PROJECT_COLORS.slice(1)];
const useForm = create(() => ({ form: null }));
export const editProfile = (p = {}) => useForm.setState({ form: p });

export function ProfileMenu() {
  const [open, setOpen] = useState(false), list = useProfiles((s) => s.list), id = useUi((s) => s.profil ?? '');
  const now = list.find((p) => p.id === id), pick = (profil) => () => { setOpen(false); useUi.setState({ profil }); };
  return (
    <div className="profile-menu">
      <button className="profile-btn" aria-expanded={open} aria-haspopup="menu" onClick={() => setOpen(!open)} title="Profil wechseln">
        <i style={{ background: now?.color ?? 'var(--faint)' }} /><span className="ellipsis">{now?.name ?? 'Alle Profile'}</span><ChevronDown size={15} />
      </button>
      {open && (
        <>
          <div className="menu-backdrop" onClick={() => setOpen(false)} />
          <div className="menu-pop profile-pop" role="menu">
            <button className="menu-row" role="menuitemradio" aria-checked={!id} onClick={pick('')}><i style={{ background: 'var(--faint)' }} /><span className="grow">Alle Profile</span>{!id && <Check size={16} />}</button>
            {list.map((p) => (
              <div className="profile-line" key={p.id}>
                <button className="menu-row" role="menuitemradio" aria-checked={p.id === id} onClick={pick(p.id)}><i style={{ background: p.color }} /><span className="grow ellipsis">{p.name}</span>{p.id === id && <Check size={16} />}</button>
                <button className="icon-btn" onClick={() => { setOpen(false); editProfile(p); }} title={`„${p.name}“ ändern`}><Pencil size={14} /></button>
              </div>
            ))}
            <button className="menu-row" onClick={() => { setOpen(false); editProfile(); }}><Plus size={16} /><span className="grow">Neues Profil</span></button>
          </div>
        </>
      )}
    </div>
  );
}

export function ProfileDialog() {
  const form = useForm((s) => s.form), [name, setName] = useState(''), [color, setColor] = useState(COLORS[0]);
  useEffect(() => { if (form) { setName(form.name ?? ''); setColor(form.color ?? COLORS[useProfiles.getState().list.length % COLORS.length]); } }, [form]);
  if (!form) return null;
  const close = () => useForm.setState({ form: null });
  const save = async (e) => { e.preventDefault(); try { await saveProfile({ ...form, name: name.trim(), color }); close(); } catch (x) { toast(x.message); } };
  const remove = async () => { if (!(await askConfirm(`Profil „${form.name}“ löschen?`, 'Projekte und Ideen bleiben. Du findest sie unter „Alle Profile“.'))) return; try { await deleteProfile(form.id); close(); } catch (x) { toast(x.message); } };
  return (
    <div className="modal-backdrop" onMouseDown={(e) => e.target === e.currentTarget && close()} onKeyDown={(e) => { if (e.key === 'Escape' && !document.querySelector('.ask')) close(); }}>
      <form className="modal" role="dialog" aria-label={form.id ? 'Profil ändern' : 'Neues Profil'} onSubmit={save}>
        <div className="modal-head"><h3>{form.id ? 'Profil ändern' : 'Neues Profil'}</h3><button type="button" className="icon-btn" onClick={close} title="Schließen (Esc)"><X size={18} /></button></div>
        <input className="ask-input" value={name} maxLength={30} autoFocus placeholder="z. B. Privat" aria-label="Name" onChange={(e) => setName(e.target.value)} />
        <div className="dots" role="radiogroup" aria-label="Farbe">{COLORS.map((c) => <button type="button" key={c} role="radio" aria-checked={c === color} aria-label={c} style={{ '--c': c }} onClick={() => setColor(c)} />)}</div>
        <div className="modal-row end">
          {form.id && <button type="button" className="btn danger" onClick={remove}><Trash2 size={15} /> Löschen</button>}
          <button className="btn primary" disabled={!name.trim()}>Speichern</button>
        </div>
      </form>
    </div>
  );
}

// Zu welchem Profil gehört das? Liefert die Kennung, '' für keins, null bei Abbrechen
export const chooseProfile = (now) => askChoice('Zu welchem Profil gehört das?', [['', 'Kein Profil'], ...useProfiles.getState().list.map((p) => [p.id, p.name, p.color])], now ?? '');
