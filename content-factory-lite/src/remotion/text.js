// Text-Vorlagen und Schriften. Werte gelten für Vorschau und Export gleichermaßen.
// scale = Schriftgröße relativ zur Bildbreite (fontSize = scale * Breite * 0.25).

import { ANIM_IN } from './animations.js';

export const TEXT_STYLES = {
  haul: { label: 'Haul', text: '30KG HAUL', font: 'CF Montserrat-Black', fontUrl: '/library/fonts/Montserrat-Black.ttf', weight: 400, upper: true, color: '#ffffff', stroke: 0.13, strokeColor: '#000000', shadow: true, scale: 0.42, y: 22 },
  price: { label: 'Preis', text: '$11', font: 'CF Montserrat-Black', fontUrl: '/library/fonts/Montserrat-Black.ttf', weight: 400, color: '#4ade3a', stroke: 0.13, strokeColor: '#000000', shadow: true, scale: 0.42, y: 12 },
  word: { label: 'Einzelwort', text: 'das ist sehr wichtig', font: 'Arial Rounded MT Bold', weight: 700, color: '#ffffff', stroke: 0.07, strokeColor: '#1a1a1a', shadow: true, scale: 0.32, y: 62, animIn: 'single' },
  pixel: { label: 'Pixel-Box', text: 'because that is important', font: 'CF Silkscreen-Regular', fontUrl: '/library/fonts/Silkscreen-Regular.ttf', weight: 400, upper: true, color: '#ffffff', bg: '#2f3cff', stroke: 0, shadow: false, scale: 0.26, y: 74, animIn: 'single', radius: 0 },
  chrome: { label: 'Chrom', text: 'Chrome', font: 'Helvetica Neue', weight: 800, color: '#ffffff', chrome: true, stroke: 0.04, strokeColor: '#2a2a2a', shadow: true, scale: 0.4, y: 30 },
  headline: { label: 'Headline-Balken', text: 'Wie GTA 6 deine Kunst verändert', font: 'Impact', weight: 400, upper: true, color: '#ffffff', bg: '#000000', stroke: 0, shadow: false, scale: 0.24, y: 30, maxWidth: 96 },
  editorial: { label: 'Editorial', text: 'inspire:', font: 'Didot', weight: 400, italic: true, color: '#ff4d1a', stroke: 0, shadow: false, scale: 0.3, y: 40 },
  clean: { label: 'Clean', text: 'underrated', font: 'Helvetica Neue', weight: 500, color: '#ffffff', stroke: 0, shadow: true, scale: 0.2, y: 60 },
  typewriter: { label: 'Schreibmaschine', text: 'for example (-)', font: 'American Typewriter', weight: 400, color: '#ffffff', stroke: 0, shadow: true, scale: 0.18, y: 22, animIn: 'type' },
  words: { label: 'Wort für Wort', text: 'gamify ur brand', font: 'Georgia', weight: 700, color: '#ff5a1f', stroke: 0, shadow: false, scale: 0.26, y: 38, animIn: 'words' },
  neon: { label: 'Neon', text: 'KRASS', font: 'Avenir Next Condensed', weight: 800, upper: true, color: '#f6ff4a', glow: true, glowColor: '#f6ff4a', stroke: 0, shadow: false, scale: 0.45, y: 20 },
  marker: { label: 'Marker', text: 'Wichtig!', font: 'Helvetica Neue', weight: 800, color: '#111111', bg: '#f6ff4a', stroke: 0, shadow: false, scale: 0.24, y: 50, rotation: -3 },
  // Aus den Referenz-Reels: grüner 3D-Kategorie-Titel, leuchtende Kachel („5KG“), weißes Namens-Label.
  green3d: { label: 'Grün 3D', text: 'SCHUHE', font: 'CF Montserrat-Black', fontUrl: '/library/fonts/Montserrat-Black.ttf', weight: 400, italic: true, upper: true, color: '#5fe83a', stroke: 0.05, strokeColor: '#0e3f12', extrude: true, extrudeColor: '#0b3a10', glow: true, glowColor: '#3dff2e', shadow: true, scale: 0.4, y: 16 },
  glowTile: { label: 'Glow-Kachel', text: '5KG', font: 'CF Montserrat-Black', fontUrl: '/library/fonts/Montserrat-Black.ttf', weight: 400, upper: true, color: '#ffd21f', bg: 'rgba(28,28,30,0.72)', radius: 0.18, glow: true, glowColor: '#ffc400', stroke: 0, shadow: false, scale: 0.3, y: 14 },
  save: { label: 'Speichern-Aufruf', text: 'SPEICHER\nDAS VIDEO', font: 'CF Montserrat-Black', fontUrl: '/library/fonts/Montserrat-Black.ttf', weight: 400, upper: true, color: '#ffffff', color2: '#ff2626', stroke: 0, shadow: true, scale: 0.36, y: 48 },
  label: { label: 'Label', text: 'FEIYU', font: 'CF Montserrat-Black', fontUrl: '/library/fonts/Montserrat-Black.ttf', weight: 400, upper: true, color: '#111111', bg: '#ffffff', radius: 0.3, stroke: 0, shadow: true, scale: 0.22, y: 30 },
  // Look wie in der Slideshow: *Wort* = Limette, Stufen-Wörter (gewöhnlich … legendär) leuchten von selbst
  lfHead: { label: 'Titel mit *Wort*', text: 'Folg für mehr *Finds*', font: 'CF SpaceGrotesk-Bold', fontUrl: '/library/fonts/SpaceGrotesk-Bold.woff2', weight: 700, letterSpacing: 0.01, color: '#F5F5F5', stroke: 0, shadow: true, scale: 0.3, y: 30 },
  lfBody: { label: 'Text mit Stufen', text: 'Von gewöhnlich bis legendär', font: 'CF Inter', fontUrl: '/library/fonts/Inter.ttf', weight: 600, letterSpacing: 0.01, color: '#F5F5F5', stroke: 0, shadow: true, scale: 0.16, y: 40 },
  title3d: { label: '3D-Titel', text: '3 besten Jacken', font: 'Arial Black', weight: 900, upper: true, color: '#ffd23f', stroke: 0.08, strokeColor: '#111111', extrude: true, extrudeColor: '#111111', shadow: true, scale: 0.3, y: 25, rotation: -4 },
};

// Auf jedem Mac vorhanden, funktionieren also in Vorschau und Export ohne Download.
export const SYSTEM_FONTS = [
  'Helvetica Neue', 'Arial Rounded MT Bold', 'Arial Black', 'Impact', 'Futura', 'Avenir Next', 'Avenir Next Condensed',
  'Gill Sans', 'Georgia', 'Didot', 'Bodoni 72', 'Baskerville', 'Times New Roman', 'American Typewriter', 'Courier New',
  'Menlo', 'Rockwell', 'Copperplate', 'Marker Felt', 'Chalkboard SE', 'Noteworthy', 'Snell Roundhand',
];

// Eigene Text-Animationen zuerst, dann alle, die auch Sticker haben
export const TEXT_ANIM_IN = [['single', 'Einzelwort'], ['words', 'Wort für Wort'], ['type', 'Schreibmaschine'], ['letters', 'Buchstaben-Pop'], ['letters-up', 'Buchstaben hoch'],
  ['letters-flip', 'Buchstaben klappen'], ['letters-blur', 'Buchstaben scharf'], ['wave', 'Welle'], ['dance', 'Tanzen'], ['count', 'Zahl hochzählen'], ...ANIM_IN];

export const fontStack = (font) => `"${font}", "Helvetica Neue", sans-serif`;
