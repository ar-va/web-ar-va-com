// The theme, one choice for every ar-va.com site: a `theme` cookie (Domain=ar-va.com, a year) of `light` or `dark`, or
// none for System, which follows the device and changes with it (user 2026-12-04). Layout's inline script applies it
// before the page paints; this module keeps it applied (System follows the device live), keeps every picker
// (ThemePicker: the account menu) in step, and tells settings' cards (`themechange`). Loaded on every page by the Layout.
import { circleReveal } from './reveal';

export type ThemeChoice = 'system' | 'light' | 'dark';
const device = matchMedia('(prefers-color-scheme: dark)');

/** The saved choice: the cookie, then the older per-site one (localStorage), else System. */
export function themeChoice(): ThemeChoice {
  const saved = document.cookie.match(/(?:^|; )theme=(dark|light)/)?.[1];
  if (saved) return saved as ThemeChoice;
  try { const old = localStorage.getItem('theme'); if (old === 'dark' || old === 'light') return old; } catch {}
  return 'system';
}

const dark = () => document.documentElement.classList.contains('dark');

function show() {
  const choice = themeChoice();
  document.documentElement.classList.toggle('dark', choice === 'system' ? device.matches : choice === 'dark');
  document.documentElement.dataset.themeChoice = choice;
  for (const button of document.querySelectorAll<HTMLElement>('[data-theme-set]')) button.setAttribute('aria-pressed', String(button.dataset.themeSet === choice));
  document.dispatchEvent(new CustomEvent('themechange', { detail: choice }));
}

/** Saves the choice and shows it; from (x, y) the new theme spreads as a circle where the browser can (reveal.ts). */
export function setThemeChoice(choice: ThemeChoice, from?: { x: number; y: number }) {
  // Browsers refuse Domain=localhost: locally the cookie is the host's own.
  const site = location.hostname.endsWith('localhost') ? '' : `; domain=${location.hostname.split('.').slice(-2).join('.')}`;
  document.cookie = choice === 'system'
    ? `theme=; path=/; max-age=0; samesite=lax${site}`
    : `theme=${choice}; path=/; max-age=31536000; samesite=lax${site}`;
  try { localStorage.removeItem('theme'); } catch {}
  const willBeDark = choice === 'system' ? device.matches : choice === 'dark';
  if (from && willBeDark !== dark()) circleReveal(from.x, from.y, show);
  else show();
}

// A picker's button: that choice, spreading from the button.
for (const button of document.querySelectorAll<HTMLElement>('[data-theme-set]')) {
  button.addEventListener('click', () => {
    const box = button.getBoundingClientRect();
    setThemeChoice(button.dataset.themeSet as ThemeChoice, { x: box.left + box.width / 2, y: box.top + box.height / 2 });
  });
}
// System follows the device as it changes (an evening switch to dark, say).
device.addEventListener('change', () => { if (themeChoice() === 'system') show(); });
show();
