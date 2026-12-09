// Who is on an admin page: the admin, or null, and then the page answers as the site's 404 (anyone else never learns
// the pages exist), before it reads any form.
import type { AstroCookies } from 'astro';
import { currentUser, isAdmin } from '@shared/lib/store';

export async function adminUser(cookies: AstroCookies) {
  const user = await currentUser(cookies);
  return isAdmin(user) ? user : null;
}
