// Who is on a settings page, with the ways their account logs in and where its messages go. Each settings page
// refreshes the header's `who` cookie, as the single page did.
import type { AstroCookies } from 'astro';
import { channelsFor } from '@shared/lib/lib';
import { currentUser, emailOf, setWho, telegramOf } from '@shared/lib/store';

export async function settingsUser(cookies: AstroCookies, url: URL) {
  const user = await currentUser(cookies);
  if (!user) return null;
  const [inbox, telegram] = await Promise.all([emailOf(user), telegramOf(user)]);
  const channels = (topic: Parameters<typeof channelsFor>[4]) => channelsFor(user.id, !!telegram, inbox, user.notify, topic);
  setWho(cookies, user, url.hostname);
  return { user, inbox, telegram, channels };
}
