// The site header stays at the top while you scroll (user 2026-12-10: no hiding, so the phone header's change into the
// pill always plays out; global.css). --header-h tells what sticks under it (list toolbars) and anchor jumps its height.
import { toolbarOpacity } from '../lib/lib';

const bar = document.querySelector<HTMLElement>('[data-site-header]');
if (bar) {
  const root = document.documentElement;
  new ResizeObserver(() => root.style.setProperty('--header-h', `${bar.offsetHeight}px`)).observe(bar);
  // At the very top nothing is under the bar, so it drops its frost and is just part of the page (user 2026-12-09: after
  // scrolling back up it still looked like an overlay there, in another colour).
  const atTop = () => root.toggleAttribute('data-page-top', scrollY < 1);
  // Where the shelf ends its toolbar lets go and scrolls up: it fades out before it reaches the header.
  const toolbars = document.querySelectorAll<HTMLElement>('.stick-under-header');
  const fade = () => toolbars.forEach((el) => {
    const opacity = toolbarOpacity(parseFloat(getComputedStyle(el).top) - el.getBoundingClientRect().top);
    if (opacity === 1) el.style.removeProperty('--fade'); else el.style.setProperty('--fade', String(opacity));
    el.style.pointerEvents = opacity === 0 ? 'none' : '';
  });
  // A page that scrolls less than the phone header's change from bar to pill (72 px, global.css) would leave it half
  // way: there the pill switches at once instead (audit 2026-12-10).
  const short = () => root.toggleAttribute('data-short', root.scrollHeight - innerHeight < 72);
  const update = () => { atTop(); fade(); short(); };
  update();
  // Scrolling doesn't change the page's height, so it doesn't ask for it (audit 2026-12-10).
  addEventListener('scroll', () => { atTop(); fade(); }, { passive: true });
  // The page or the window changing size (rotating, a filter, more records) moves things without a scroll.
  addEventListener('resize', update);
  new ResizeObserver(update).observe(document.body);
}
