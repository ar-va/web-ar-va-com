// Telegram's login comes back here (ar-va.com/auth/telegram) with the signed user data: a login into the account that
// Telegram is connected to (store: telegramLogin), or, while settings is connecting Telegram, the confirm step instead.
import type { APIRoute } from 'astro';
import { env } from 'cloudflare:workers';
import { safeReturnPath, verifyTelegramLogin } from '@shared/lib/lib';
import { acceptPendingInvite, startSession, takeTelegramConnect, telegramLogin } from '@shared/lib/store';

export const prerender = false;

export const GET: APIRoute = async ({ url, cookies, redirect }) => {
  const returnTo = safeReturnPath(url.searchParams.get('return'), url.hostname);
  const tg = await verifyTelegramLogin(url.searchParams, env.TELEGRAM_BOT_TOKEN);
  if (!tg) return redirect(`/login?failed&return=${encodeURIComponent(returnTo)}`);
  // Connecting Telegram from settings: nobody logs in; the person confirms whose Telegram it is first.
  const connect = await takeTelegramConnect(cookies, tg, Number(url.searchParams.get('auth_date')), url.hostname);
  if (connect !== 'none') return redirect(`/auth/connect${connect === 'expired' ? '?expired' : ''}`);
  const user = await telegramLogin(tg);
  if (user === 'removed') return redirect(`/login?removed&return=${encodeURIComponent(returnTo)}`);
  // Someone who opened an invite before logging in becomes a collector now, however they got to this login (before
  // the session starts, so the account menu already knows). Telegram's window (/auth/done) carries on to its own page.
  const invited = await acceptPendingInvite(cookies, user, url.hostname);
  await startSession(cookies, { id: user.id, name: user.name, photoUrl: user.photo_url }, url.hostname);
  return redirect(invited && !returnTo.startsWith('/auth/done') ? `${url.protocol}//music.${url.host}/settings/shelf?welcome` : returnTo);
};
