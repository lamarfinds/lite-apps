// Handy: Fenster, die von unten kommen, mit dem Finger wieder nach unten schieben. Angefasst wird oben, wo der Strich ist.
import { closeSheet, isSmall } from '../state/handy.js';

let hold = null; // { el, y, t, dy }
const close = (el) => {
  if (!el.classList.contains('modal')) return closeSheet();
  el.closest('.modal-backdrop')?.dispatchEvent(new MouseEvent('mousedown', { bubbles: true })); // wie ein Klick daneben
};
const reset = (el) => { el.style.transform = ''; el.style.transition = ''; };

export function startSwipes() {
  document.addEventListener('touchstart', (e) => {
    hold = null;
    if (!isSmall() || e.touches.length !== 1) return;
    const el = e.target.closest('.modal, .left-body, .panel.right');
    if (!el || e.target.closest('button, input, select, textarea, a, video')) return;
    const y = e.touches[0].clientY;
    if (y - el.getBoundingClientRect().top > 62) return;
    hold = { el, y, t: e.timeStamp, dy: 0 };
  }, { passive: true });
  document.addEventListener('touchmove', (e) => {
    if (!hold) return;
    hold.dy = Math.max(0, e.touches[0].clientY - hold.y);
    if (hold.dy < 4) return;
    e.preventDefault();
    hold.el.style.animation = 'none'; hold.el.style.transition = 'none'; hold.el.style.transform = `translateY(${hold.dy}px)`;
  }, { passive: false });
  const end = (e) => {
    if (!hold) return;
    const { el, dy, t } = hold, quick = dy > 30 && dy / Math.max(1, e.timeStamp - t) > 0.5;
    hold = null;
    if (dy < 4) return;
    const away = e.type === 'touchend' && (dy > 110 || quick);
    el.style.transition = 'transform 0.22s cubic-bezier(0.2, 0.8, 0.2, 1)';
    el.style.transform = away ? 'translateY(105%)' : 'none';
    setTimeout(() => { if (away) close(el); requestAnimationFrame(() => reset(el)); }, away ? 200 : 230);
  };
  document.addEventListener('touchend', end); document.addEventListener('touchcancel', end);
}
