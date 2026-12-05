// "Update from Discogs" in the account menu (shared/components/Header.astro), on the music site: opening the menu says
// when the shelf was last updated; clicking runs the update right there, the arrows turn while it does, and the same line
// says how far along it is, then how it ended (user 2026-12-04; it used to open settings). Without this script the item
// still opens settings, which runs it there.
import { timeAgo } from '@shared/lib/lib';
import { shelfStatus, syncShelf } from '../lib/sync';

const item = document.querySelector<HTMLAnchorElement>('#account-menu [data-menu="update"]');
const status = item?.querySelector('[data-update-status]');
const busy = () => item?.getAttribute('aria-busy') === 'true';

// Asked once, when the menu first opens (not on every page load).
let asked = false;
document.getElementById('account')?.addEventListener('click', async () => {
  if (asked || !item || item.hidden || !status) return;
  asked = true;
  const { syncedAt } = await shelfStatus().catch(() => ({ syncedAt: null }));
  if (syncedAt && !busy()) status.textContent = `Updated ${timeAgo(syncedAt)}`;
});

item?.addEventListener('click', async (e) => {
  e.preventDefault();
  if (!status || busy()) return;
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
