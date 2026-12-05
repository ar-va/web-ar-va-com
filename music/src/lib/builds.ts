// Workers Builds events (the `worker-builds` queue, music/wrangler.jsonc) as one Telegram message per push: a line per
// Worker, edited in place as its build moves on (user 2026-12-04: a push of five Workers sent ten messages).
// Event shape: developers.cloudflare.com/queues/event-subscriptions/events-schemas/ (Workers Builds).
import { escapeHtml } from '../../../shared/lib/lib.ts';

export type BuildEvent = {
  type: string;
  source?: { workerName?: string };
  payload?: { buildUuid?: string; buildTriggerMetadata?: { branch?: string; commitHash?: string; commitMessage?: string } };
  metadata?: { accountId?: string };
};
type Status = 'started' | 'succeeded' | 'failed' | 'canceled';
/** What's known about one push: its commit, each Worker's latest build, and the failure replies sent about it. */
export type Push = {
  commit: string; subject: string; branch: string; builds: Record<string, { status: Status; uuid?: string; url: string | null }>;
  replies?: number[];
};
/** Our own note on the same queue, sent an hour ahead: delete this push's message if it's still all done. */
export const CLEANUP = 'build-message-cleanup';
export type Cleanup = { type: typeof CLEANUP; key: string };

const SHOWN: Record<Status, string> = { started: '⏳ {} building', succeeded: '✅ {} live', failed: '❌ {} failed', canceled: '⏹ {} cancelled' };

/** The row a push is kept under: its commit (a build started by hand has none: its own id). */
export const pushKey = (e: BuildEvent) => e.payload?.buildTriggerMetadata?.commitHash || e.payload?.buildUuid || 'unknown';

/** `web-music-ar-va-com` → music.ar-va.com, `web-ar-va-com` → ar-va.com; any other name as it is. */
export function site(worker: string) {
  const m = worker.match(/^web-(?:(.+)-)?ar-va-com$/);
  return !m ? worker : m[1] ? `${m[1]}.ar-va.com` : 'ar-va.com';
}

/** Every build of the push went live or was cancelled: none still running, none failed. */
export const finished = (push: Push) => Object.values(push.builds).every((b) => b.status === 'succeeded' || b.status === 'canceled');

/** The push with this event in it, or null for an event type it doesn't know. */
export function applyEvent(push: Push | null, event: BuildEvent): Push | null {
  const status = event.type?.split('.').pop() as Status;
  if (!(status in SHOWN)) return null;
  const meta = event.payload?.buildTriggerMetadata ?? {};
  const next: Push = push
    ? structuredClone(push)
    : { commit: (meta.commitHash ?? '').slice(0, 7), subject: (meta.commitMessage ?? '').split('\n')[0], branch: meta.branch ?? '', builds: {} };
  const worker = event.source?.workerName ?? 'worker', uuid = event.payload?.buildUuid, accountId = event.metadata?.accountId;
  // A "started" arriving late (a retried delivery) doesn't undo the same build's result.
  const before = next.builds[worker];
  if (status === 'started' && before && before.uuid === uuid && before.status !== 'started') return next;
  next.builds[worker] = {
    status, uuid,
    url: accountId && uuid ? `https://dash.cloudflare.com/${accountId}/workers/services/view/${worker}/production/builds/${uuid}` : null,
  };
  return next;
}

/** The push's message (HTML): commit, its subject, then a line per Worker linking to its build. */
export function pushText(push: Push) {
  const subject = push.subject.length > 120 ? `${push.subject.slice(0, 119)}…` : push.subject;
  const lines = Object.entries(push.builds).map(([worker, b]) => {
    const name = escapeHtml(site(worker));
    // Builds of other branches only upload a preview version; only main goes live.
    const shown = b.status === 'succeeded' && push.branch && push.branch !== 'main' ? '✅ {} preview uploaded' : SHOWN[b.status];
    return shown.replace('{}', b.url ? `<a href="${escapeHtml(b.url)}">${name}</a>` : name);
  });
  const head = [push.commit && `<b>${escapeHtml(push.commit)}</b>`, escapeHtml(push.branch)].filter(Boolean).join(' · ');
  return [head, escapeHtml(subject), ...lines].filter(Boolean).join('\n');
}
