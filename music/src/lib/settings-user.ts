// Who is on a settings page, with the ways their account logs in and where its messages go. Each settings page
// refreshes the header's `who` cookie, as the single page did.
import type { AstroCookies } from 'astro';
import { channelsFor, NOTICE_TOPICS } from '@shared/lib/lib';
import { canCollect, currentUser, emailOf, isAdmin, setWho, telegramOf } from '@shared/lib/store';

export async function settingsUser(cookies: AstroCookies, url: URL) {
  const user = await currentUser(cookies);
  if (!user) return null;
  const [inbox, telegram] = await Promise.all([emailOf(user), telegramOf(user)]);
  const channels = (topic: Parameters<typeof channelsFor>[4]) => channelsFor(user.id, !!telegram, inbox, user.notify, topic);
  setWho(cookies, user, url.hostname);
  // The kinds of messages this person can get: invites only until they have a shelf, shelf requests for the admin.
  const topics = NOTICE_TOPICS.filter((t) => (t.key === 'invites' ? !canCollect(user) : t.key === 'admin' ? isAdmin(user) : true));
  return { user, inbox, telegram, channels, topics };
}
