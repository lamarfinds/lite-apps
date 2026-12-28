// Erklärung beim Drüberfahren, für die App und die Slideshow. Ersetzt die langsamen Hinweise des Systems.
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { create } from 'zustand';
import { helpFor } from '../lib/help.js';

const useTip = create(() => ({ tip: null }));
const WAIT = 450, NEXT = 120; // ms: erst beim Verweilen, danach beim Weiterfahren schneller
let timer, current = null, closedAt = 0;

function hide() {
  clearTimeout(timer);
  if (current?.title && !current.el.title) current.el.title = current.title; // title zurückgeben (Name für Screenreader)
  current = null;
  if (useTip.getState().tip) { closedAt = Date.now(); useTip.setState({ tip: null }); }
}

// Beobachtet ein Dokument; frame = das iframe, in dem es liegt (Slideshow)
export function watchTips(doc, frame) {
  const over = (e) => {
    if (e.pointerType === 'touch' || e.buttons) return;
    let el = e.target, help = null;
    if (current?.el.contains(el) && el.closest('[title]') === null && !findInside(el, current.el, !!frame)) return;
    for (; el && el !== doc.body && el.matches; el = el.parentElement) if ((help = helpFor(el, !!frame))) break;
    if (el === current?.el) return;
    hide();
    if (!help) return;
    current = { el, title: el.title };
    if (el.title) el.removeAttribute('title'); // sonst käme der Hinweis des Systems zusätzlich
    const x = e.clientX;
    timer = setTimeout(() => {
      if (!el.isConnected) return;
      const r = el.getBoundingClientRect(), f = frame?.getBoundingClientRect() ?? { left: 0, top: 0 };
      useTip.setState({ tip: { ...help, x: f.left + (r.width > 260 ? x : r.left + r.width / 2), top: f.top + r.top, bottom: f.top + r.bottom } });
    }, Date.now() - closedAt < 300 ? NEXT : WAIT);
  };
  const out = (e) => { if (!e.relatedTarget) hide(); };
  const list = [['pointerover', over], ['pointerout', out], ['pointerdown', hide], ['keydown', hide], ['wheel', hide], ['dragstart', hide]];
  list.forEach(([n, f]) => doc.addEventListener(n, f, { capture: true, passive: true }));
  return () => { hide(); list.forEach(([n, f]) => doc.removeEventListener(n, f, { capture: true })); };
}
// Liegt zwischen el und dem gezeigten Element etwas mit eigener Erklärung?
function findInside(el, until, slides) {
  for (; el && el !== until; el = el.parentElement) if (el.matches && helpFor(el, slides)) return true;
  return false;
}

export function Tips() {
  const tip = useTip((s) => s.tip);
  const ref = useRef();
  const [pos, setPos] = useState(null);
  useEffect(() => watchTips(document), []);
  useLayoutEffect(() => {
    if (!tip) return setPos(null);
    const { offsetWidth: w, offsetHeight: h } = ref.current;
    setPos({ left: Math.max(8, Math.min(innerWidth - w - 8, tip.x - w / 2)), top: tip.bottom + h + 14 < innerHeight ? tip.bottom + 8 : Math.max(8, tip.top - h - 8) });
  }, [tip]);
  return tip && <div ref={ref} className="tip" role="tooltip" style={pos ?? { visibility: 'hidden' }}>{tip.name && <strong>{tip.name}</strong>}<span>{tip.text}</span></div>;
}
