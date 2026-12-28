import { createRoot } from 'react-dom/client';
import App from './App.jsx';
import './styles.css';
import * as store from './state/store.js';
import * as library from './state/library.js';
import * as player from './lib/player.js';

if (/Macintosh.*Electron/.test(navigator.userAgent)) document.documentElement.classList.add('electron');
document.addEventListener('gesturestart', (e) => e.preventDefault(), { passive: false }); // Safari hält sich nicht an „user-scalable=no“
// Nur im Entwicklungsmodus: Zugriff für Tests über die Browser-Konsole
if (import.meta.env.DEV) window.__cf = { ...store, ...library, ...player };

createRoot(document.getElementById('root')).render(<App />);
