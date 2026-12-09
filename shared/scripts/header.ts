// The site header slides away while you scroll down and comes back as soon as you scroll up (user 2026-12-04). It stays
// near the top of the page, while one of its menus is open, and when the keyboard moves into it. html[data-header-hidden]
// does the moving (global.css); --header-h tells what sticks to the top (list toolbars) and anchor jumps its height.
const bar = document.querySelector<HTMLElement>('[data-site-header]');
if (bar) {
  const root = document.documentElement;
  new ResizeObserver(() => root.style.setProperty('--header-h', `${bar.offsetHeight}px`)).observe(bar);
  // At the very top nothing is under the bar, so it drops its frost and is just part of the page (user 2026-12-09: after
  // scrolling back up it still looked like an overlay there, in another colour).
  const atTop = () => root.toggleAttribute('data-page-top', scrollY < 1);
  atTop();
  let lastY = Math.max(0, scrollY);
  addEventListener('scroll', () => {
    atTop();
    const y = Math.max(0, scrollY); // iOS bounces past the top: negative
    // Small moves (a resting finger, a bounce) count only once they add up to 8 px.
    if (Math.abs(y - lastY) < 8 && y > bar.offsetHeight) return;
    root.toggleAttribute('data-header-hidden', y > lastY && y > bar.offsetHeight && !bar.querySelector('[aria-expanded="true"]'));
    lastY = y;
  }, { passive: true });
  bar.addEventListener('focusin', () => root.removeAttribute('data-header-hidden'));
}
