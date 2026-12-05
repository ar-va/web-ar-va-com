// The Worker for music.ar-va.com.
import { serve } from '../../shared/worker';
import { siteDomain } from '../../shared/lib/lib';
import { adminTelegramId, db, dbRequest } from '../../shared/lib/store';
import { bot, connectWebhook } from '../../shared/lib/notify';
import { applyEvent, CLEANUP, finished, pushKey, pushText, site, type BuildEvent, type Cleanup, type Push } from './lib/builds';
import { endExpiredReservations, sendReminders } from './lib/wishes';

// The cron has no request to take the host from.
const HOST = 'music.ar-va.com';

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    // The one login page is on ar-va.com (the Telegram bot's domain): music.ar-va.com/login goes there, back here after.
    // (Only on the music host: were ar-va.com ever pointed at this Worker, it must not redirect to itself.)
    if (url.hostname.startsWith('music.') && (url.pathname === '/login' || url.pathname === '/login/')) {
      const login = new URL(`${url.protocol}//${siteDomain(url.host)}/login`);
      login.searchParams.set('return', url.searchParams.get('return') ?? `${url.origin}/`);
      return Response.redirect(login.href, 302);
    }
    return serve(request, env, ctx);
  },
  // Daily (wrangler.jsonc): wishlist reservations past their time end; reminders for the rest, whose buttons tap back to
  // /api/telegram.
  async scheduled(_controller, _env, ctx) {
    ctx.waitUntil(dbRequest.run({ bookmark: null }, async () => {
      await connectWebhook(HOST);
      // Ended ones first, so nobody is reminded about a reservation that ends today.
      console.log(`wishlist reservations ended: ${await endExpiredReservations(`https://${HOST}`)}`);
      console.log(`wishlist reminders sent: ${await sendReminders(`https://${HOST}`)}`);
    }));
  },
  // Every Worker's builds come through the `worker-builds` queue (one batch at a time, wrangler.jsonc): one Telegram
  // message per pushed commit, a line per Worker, edited as its build moves on. Edits don't ping, so a push pings once;
  // a failed build also gets a reply, which does. Its state is saved first, so a retried event redraws rather than
  // repeats; only the first send is retried (3 times, then dropped): a missed edit is redrawn by the next event.
  // An hour after a push's builds all went live (or were cancelled), its message goes: each event that leaves it so
  // queues a cleanup note for then, which deletes it only if no build has failed meanwhile (user 2026-12-04: failures stay).
  async queue(batch, env) {
    const d = await db(), chat = adminTelegramId(), now = Math.floor(Date.now() / 1000);
    const find = (key: string) => d.prepare('SELECT message_id, data FROM build_messages WHERE commit_hash = ?').bind(key)
      .first<{ message_id: number | null; data: string }>();
    for (const message of batch.messages) {
      // Cloudflare's event types are any string, so the cleanup note is told apart by its own value.
      if ((message.body as Cleanup).type === CLEANUP) {
        const { key } = message.body as Cleanup;
        const row = await find(key), push = row && (JSON.parse(row.data) as Push);
        if (row?.message_id && push && finished(push)) {
          await bot('deleteMessages', { chat_id: chat, message_ids: [row.message_id, ...(push.replies ?? [])] });
          await d.prepare('DELETE FROM build_messages WHERE commit_hash = ?').bind(key).run();
        }
        message.ack();
        continue;
      }
      const event = message.body as BuildEvent, key = pushKey(event);
      const row = await find(key);
      const before = row ? (JSON.parse(row.data) as Push) : null;
      const push = applyEvent(before, event);
      if (!push) { message.ack(); continue; }
      await d.batch([
        d.prepare('INSERT INTO build_messages (commit_hash, data, created_at) VALUES (?, ?, ?) ON CONFLICT (commit_hash) DO UPDATE SET data = excluded.data')
          .bind(key, JSON.stringify(push), now),
        d.prepare('DELETE FROM build_messages WHERE created_at < ?').bind(now - 30 * 86400),
      ]);
      const text = pushText(push), shown = { chat_id: chat, text, parse_mode: 'HTML', link_preview_options: { is_disabled: true } };
      let messageId = row?.message_id;
      if (!messageId) {
        const sent = await bot<{ message_id: number }>('sendMessage', shown);
        if (!sent) { message.retry(); continue; }
        messageId = sent.message_id;
        await d.prepare('UPDATE build_messages SET message_id = ? WHERE commit_hash = ?').bind(messageId, key).run();
      } else if (text !== pushText(before!)) await bot('editMessageText', { ...shown, message_id: messageId });
      const worker = event.source?.workerName ?? 'worker', build = push.builds[worker];
      if (build?.status === 'failed' && JSON.stringify(before?.builds[worker]) !== JSON.stringify(build)) {
        const reply = await bot<{ message_id: number }>('sendMessage', {
          chat_id: chat, parse_mode: 'HTML', text: `❌ <b>${site(worker)}</b> build failed`,
          reply_parameters: { message_id: messageId, allow_sending_without_reply: true },
          ...(build.url && { reply_markup: { inline_keyboard: [[{ text: 'Open build', url: build.url }]] } }),
        });
        // Kept with the push, so a rebuild that fixes it lets the cleanup take the reply too.
        if (reply) {
          push.replies = [...(push.replies ?? []), reply.message_id];
          await d.prepare('UPDATE build_messages SET data = ? WHERE commit_hash = ?').bind(JSON.stringify(push), key).run();
        }
      }
      if (finished(push)) await env.BUILDS.send({ type: CLEANUP, key } satisfies Cleanup, { delaySeconds: 3600 });
      message.ack();
    }
  },
} satisfies ExportedHandler<Env>;
