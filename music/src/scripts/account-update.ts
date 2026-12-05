// "Update from Discogs" in the account menu (shared/components/Header.astro), on the music site: the update runs here,
// the arrows turn while it does, and the line under it says how far along it is, then how it ended (user 2026-12-04;
// it used to open settings). Without this script the item still opens settings, which runs it there.
import { syncShelf } from '../lib/sync';

const item = document.querySelector<HTMLAnchorElement>('#account-menu [data-menu="update"]');
const status = item?.querySelector('[data-update-status]');
item?.addEventListener('click', async (e) => {
  e.preventDefault();
  if (!status || item.getAttribute('aria-busy') === 'true') return;
  item.setAttribute('aria-busy', 'true');
  const say = (message: string) => { status.textContent = message; };
  try {
    await syncShelf(say);
  } catch (error) {
    const message = (error as Error).message;
    // 401: Discogs no longer accepts the connection (revoked or expired); Settings reconnects it.
    say(`The update stopped: ${message}${/\b401\b/.test(message) ? ' Reconnect Discogs in Settings.' : ''}`);
  } finally {
    item.removeAttribute('aria-busy');
  }
});
