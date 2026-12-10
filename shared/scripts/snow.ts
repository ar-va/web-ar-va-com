// Snow's layers and switches (spec: claude-notes/specs/2026-12-09-snow-design.md). Loaded on every page by the Layout;
// it does nothing unless the Layout's pre-paint script set `data-snow` on <html> (a site that has snow, in season, with
// motion allowed). Far flakes fall behind the page (z-index −1: under sleeves, cards, buttons, over the page colour),
// near and soft ones in front. Each flake is drawn once (lib/snow.ts); CSS moves it (global.css, `.snow`).
import { crystal, snowOn } from '../lib/snow';
import { setSiteCookie } from './cookie';

const html = document.documentElement;
const between = (a: number, b: number) => a + Math.random() * (b - a);

function layer(side: 'back' | 'front', count: number, min: number, max: number, a0: number, a1: number, soft = false) {
  const box = document.querySelector<HTMLElement>(`.snow.${side}`) ?? document.body.appendChild(Object.assign(document.createElement('div'), { className: `snow ${side}` }));
  box.setAttribute('aria-hidden', 'true');
  for (let i = 0; i < count; i++) {
    const flake = document.createElement('span'), sway = document.createElement('span');
    const size = between(min, max), fall = between(16, 30) * (soft ? 1.3 : 1);
    flake.className = soft ? 'flake soft' : 'flake';
    flake.style.cssText = `left:${between(0, 100)}%;width:${size}px;height:${size}px;opacity:${between(a0, a1)};--fall:${fall}s;--delay:${-between(0, fall)}s;`
      + `--sway:${between(8, 34)}px;--sway-t:${between(3, 7)}s;--spin:${(Math.random() < 0.5 ? -1 : 1) * between(60, 300)}deg`;
    sway.innerHTML = crystal(Math.random);
    flake.append(sway);
    box.append(flake);
  }
}

let built = false;
function show() {
  const on = html.dataset.snow === 'on';
  // Once per page: a page restored from the back-forward cache keeps its flakes.
  if (on && !built) {
    built = true;
    layer('back', 14, 5, 11, 0.35, 0.6);
    layer('front', 8, 9, 16, 0.45, 0.75);
    layer('front', 4, 22, 34, 0.18, 0.32, true);
  }
  for (const s of document.querySelectorAll('[data-snow-switch]')) s.setAttribute('aria-checked', String(on));
}

if (html.dataset.snow) {
  for (const s of document.querySelectorAll('[data-snow-switch]')) {
    s.addEventListener('click', () => {
      const on = html.dataset.snow !== 'on';
      setSiteCookie('snow', on ? null : 'off');
      html.dataset.snow = on ? 'on' : 'off';
      show();
    });
  }
  // A page kept by the back-forward cache comes back as it was left: switched since (on another page), it follows.
  addEventListener('pageshow', (e) => {
    if (!e.persisted) return;
    html.dataset.snow = snowOn(document.cookie) ? 'on' : 'off';
    show();
  });
  show();
}
