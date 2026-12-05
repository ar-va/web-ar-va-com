// Menus and panels that open from a button: the whole panel, items and all, fades in while it grows from 96 % to its
// size, anchored at the button (user 2026-12-04: the earlier morph, a button-sized pill clipped open with the items
// fading in a beat later, looked like a circle with an overlay coming over it, frame by frame: an animated clip-path
// repaints the glass panel every frame, 3–5× the painting of this in a Chrome trace, and an iPhone shows it). Opacity
// and transform only, which the compositor animates; none with reduced motion. Used by the account menu (Header's
// inline script, via window.growFrom), Sort, Filter, the listen menus and the edit page's track links.
// The spring below is no longer the menus': folding parts, the player and the shelf's re-sort still use it.

/** A spring like Sileo's, quicker (user, 2026-11-21: Sileo's 0.6 s felt slow): framer-motion's model with bounce 0.28
 *  over 0.2 s, a ~4 % overshoot, as a CSS linear() easing sampled once. */
const BOUNCE = 0.28, SETTLE = 0.2; // seconds (0.38, then 0.3 until user 2026-12-04: menus faster)
export const spring = (() => {
  const bounce = BOUNCE, duration = SETTLE;
  const w0 = (2 * Math.PI) / duration, zeta = 1 - bounce, wd = w0 * Math.sqrt(1 - zeta * zeta);
  const x = (t: number) => 1 - Math.exp(-zeta * w0 * t) * (Math.cos(wd * t) + ((zeta * w0) / wd) * Math.sin(wd * t));
  // Safari before 17.2 has no linear() easing, and animate() throws on it: a plain ease-out there.
  if (!CSS.supports('animation-timing-function', 'linear(0, 1)')) return 'cubic-bezier(0.2, 0.9, 0.25, 1)';
  return `linear(${Array.from({ length: 41 }, (_, i) => x((i / 40) * SETTLE * 1.3).toFixed(4)).join(', ')})`;
})();
export const DURATION = SETTLE * 1.3 * 1000; // sampled a little past SETTLE, where it has come to rest
/** Closing: quicker than opening and without the bounce (menus, folding parts). Ease-out, so it moves at once (it
 *  accelerated away, 160 ms, until 2026-12-04, which read as slow). */
export const CLOSE_MS = 120, CLOSE_EASE = 'cubic-bezier(0.23, 1, 0.32, 1)';
// The same spring for CSS transitions elsewhere (the player's volume capsule): var(--spring) over var(--spring-time).
document.documentElement.style.setProperty('--spring', spring);
document.documentElement.style.setProperty('--spring-time', `${Math.round(DURATION)}ms`);

/** Where a panel grows from: the button's centre across, and down its edge nearest the button (its middle when the
 *  panel lies over its button, like the listen menu). */
function origin(el: HTMLElement, from?: Element | null) {
  const box = el.getBoundingClientRect(), o = from?.getBoundingClientRect();
  if (!box.width || !box.height || !o) return 'top center';
  const x = Math.min(box.width, Math.max(0, o.left + o.width / 2 - box.left));
  const over = o.top >= box.top - 1 && o.bottom <= box.bottom + 1;
  const y = over ? o.top + o.height / 2 - box.top : o.top + o.height / 2 < box.top + box.height / 2 ? 0 : box.height;
  return `${x}px ${y}px`;
}
const OPEN_MS = 180, EASE_OUT = 'cubic-bezier(0.23, 1, 0.32, 1)';
const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
// Closing from the keyboard (Escape, or Enter / Space on a choice) is instant: a keyboard action isn't animated
// (user 2026-12-04, from Emil Kowalski's "You don't need animations").
let keyAt = -Infinity;
const pressed = () => { keyAt = performance.now(); };
addEventListener('keydown', pressed, true);
addEventListener('keyup', pressed, true);
const byKeyboard = () => performance.now() - keyAt < 100;
// A panel that is shrinking away: its animations, so opening it again mid-way can cancel them (and its hiding).
const closing = new WeakMap<HTMLElement, Animation[]>();
const stopClosing = (el: HTMLElement) => { closing.get(el)?.forEach((a) => a.cancel()); closing.delete(el); };

/** Opening: call right after the panel is shown (before the browser paints it). */
export function growFrom(el: HTMLElement, from?: Element | null) {
  stopClosing(el);
  if (still()) return;
  const at = origin(el, from);
  el.animate(
    [{ opacity: 0, transform: 'scale(0.96)', transformOrigin: at }, { opacity: 1, transform: 'none', transformOrigin: at }],
    { duration: OPEN_MS, easing: EASE_OUT },
  );
}

/** Closing: the same in reverse, quicker (CLOSE_MS); then `hide()` really hides it. Opening it again meanwhile
 *  (growFrom) cancels this, and the hide with it. From the keyboard it just closes. */
export function shrinkTo(el: HTMLElement, from: Element | null | undefined, hide: () => void) {
  stopClosing(el);
  if (still() || byKeyboard()) return hide();
  const at = origin(el, from);
  const fade = el.animate(
    [{ opacity: 1, transform: 'none', transformOrigin: at }, { opacity: 0, transform: 'scale(0.96)', transformOrigin: at }],
    { duration: CLOSE_MS, easing: CLOSE_EASE, fill: 'forwards' },
  );
  closing.set(el, [fade]);
  fade.onfinish = () => { closing.delete(el); hide(); fade.cancel(); };
}

declare global { interface Window { growFrom?: typeof growFrom; shrinkTo?: typeof shrinkTo } }
window.growFrom = growFrom;
window.shrinkTo = shrinkTo;
