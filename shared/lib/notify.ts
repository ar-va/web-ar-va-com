// Messages to people: Telegram from the login bot, email, or both, as each person chose for each kind. Telegram
// only delivers to people who allowed the bot to message them (the login button asks); for everyone else it answers
// 403, which is fine to ignore.
import { env } from 'cloudflare:workers';
import { channelsFor, sha256, toEmail, type NoticeTopic } from './lib';

const MAIL_FROM = 'ARVA Music <music@ar-va.com>';
const SETTINGS = 'https://music.ar-va.com/settings#your-account';

/**
 * One email through Resend's HTTP API; true if Resend took it. Without RESEND_API_KEY it fails (logged without the
 * email, which may hold a login code); local runs set EMAIL_LOG=1 in .dev.vars to see emails in the log instead.
 * shortcut: Resend's free plan sends 100 emails a day (3,000 a month), login codes and messages together; past that,
 * sends are refused and logged. Upgrade to Resend Pro ($20/month) or Cloudflare Workers Paid's Email Sending then.
 */
export async function sendEmail(to: string, mail: { subject: string; html: string; text: string }) {
  const { RESEND_API_KEY: key, EMAIL_LOG } = env as { RESEND_API_KEY?: string; EMAIL_LOG?: string };
  if (!key && EMAIL_LOG === '1') {
    console.log(`email (not sent: no RESEND_API_KEY) to ${to}\nSubject: ${mail.subject}\n${mail.text}`);
    return true;
  }
  if (!key) {
    console.error('email not sent: RESEND_API_KEY is missing on this Worker');
    return false;
  }
  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ from: MAIL_FROM, to: [to], subject: mail.subject, html: mail.html, text: mail.text }),
  }).catch((e) => new Response(String(e), { status: 599 }));
  if (!res.ok) console.log(`email: ${res.status} ${(await res.text()).slice(0, 160)}`);
  return res.ok;
}

/** One Bot API call: Telegram's result if it accepted it (always truthy: the sent message, or true), else false. */
export async function bot<T = true>(method: string, body: object): Promise<T | false> {
  if (!env.TELEGRAM_BOT_TOKEN) return false;
  const res = await fetch(`https://api.telegram.org/bot${env.TELEGRAM_BOT_TOKEN}/${method}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  }).catch((e) => new Response(String(e), { status: 599 }));
  if (!res.ok) { console.log(`telegram ${method}: ${res.status} ${(await res.text()).slice(0, 120)}`); return false; }
  return ((await res.json().catch(() => ({ result: true }))) as { result: T }).result;
}

type Button = { text: string; url: string } | { text: string; callback_data: string };

/**
 * Sends each message to a person (by their account's id) wherever they want that kind of message (lib's channelsFor:
 * their choice in settings, else where all their messages went before): the bot to their Telegram, an email, both, or
 * nowhere. HTML, optional buttons under it; with `photo`, the text is the photo's caption (at most 1024 characters),
 * and a photo Telegram can't fetch sends the text alone. Returns, per message, whether it reached them anywhere.
 */
export async function notify(messages: { userId: number; topic: NoticeTopic; text: string; buttons?: Button[][]; photo?: string | null }[]) {
  // Each person's choice, Telegram and address, in one query. Where the account tables can't be read (anon's own
  // database has none), the old way: a positive id is a Telegram chat.
  const ids = [...new Set(messages.map((m) => m.userId))];
  const found = ids.length ? await env.DB.prepare(`SELECT u.id, u.notify, t.telegram_id, e.email, e.messages FROM users u
      LEFT JOIN telegram_accounts t ON t.user_id = u.id LEFT JOIN email_accounts e ON e.user_id = u.id
      WHERE u.id IN (${ids.map(() => '?').join(', ')})`).bind(...ids)
    .all<{ id: number; notify: string | null; telegram_id: number | null; email: string | null; messages: number | null }>()
    .then((r) => r.results, (e) => { console.log('message lookup failed', e); return null; }) : null;
  return Promise.all(messages.map(async (m) => {
    const { userId, topic, text, buttons, photo } = m;
    const person = found?.find((x) => x.id === userId);
    const chat = found ? person?.telegram_id ?? undefined : userId > 0 ? userId : undefined;
    const inbox = person?.email ? { email: person.email, messages: person.messages ?? 1 } : null;
    const channels = channelsFor(userId, chat !== undefined, inbox, person?.notify ?? null, topic);
    const sent = await Promise.all(channels.map(async (channel) => {
      if (channel === 'email') return sendEmail(inbox!.email, toEmail(m, SETTINGS));
      const markup = buttons && { reply_markup: { inline_keyboard: buttons } };
      if (photo && await bot('sendPhoto', { chat_id: chat, photo, caption: text, parse_mode: 'HTML', ...markup })) return true;
      return !!(await bot('sendMessage', { chat_id: chat, text, parse_mode: 'HTML', link_preview_options: { is_disabled: true }, ...markup }));
    }));
    return sent.some(Boolean);
  }));
}

// Button taps come to music.ar-va.com/api/telegram. Telegram sends this secret along, so nobody else can fake a tap;
// it's derived from the bot token, so there is no extra secret to set.
export const webhookSecret = async () => sha256(`webhook:${env.TELEGRAM_BOT_TOKEN}`);
/** Points the bot's button taps at this site (only taps: messages to the bot aren't needed). Idempotent. */
export async function connectWebhook(musicHost: string) {
  if (/localhost(:\d+)?$/.test(musicHost)) return false;
  return bot('setWebhook', { url: `https://${musicHost}/api/telegram`, secret_token: await webhookSecret(), allowed_updates: ['callback_query'] });
}
