// A Telegram message to the admin (@arvasitebot, the bot ar-va.com already uses) when a new message arrives, sent after
// the page has answered (waitUntil). Senders get no notifications: they come back to their private link.
import { env } from 'cloudflare:workers';
import { bot } from '@shared/lib/notify';
import { escapeHtml, excerpt } from './core';

export async function newMessageNotice(m: { id: number; body: string; wantsPublic: boolean }, origin: string) {
  const userId = Number(env.ADMIN_TELEGRAM_ID) || 0;
  if (!userId) return false;
  const what = m.wantsPublic ? 'asks to be public' : 'private';
  // Straight to the admin's Telegram (its account id is its chat): anon's own database has no accounts for notify() to
  // look up (audit 2026-12-05: that lookup failed and logged an error on every message).
  return !!(await bot('sendMessage', {
    chat_id: userId, parse_mode: 'HTML', link_preview_options: { is_disabled: true },
    text: `<b>New anonymous message</b> (${what}):\n\n${escapeHtml(excerpt(m.body, 600))}`,
    reply_markup: { inline_keyboard: [[{ text: 'Open the inbox', url: `${origin}/admin#m-${m.id}` }]] },
  }));
}
