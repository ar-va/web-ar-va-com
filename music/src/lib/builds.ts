// Workers Builds events (the `worker-builds` queue, music/wrangler.jsonc) as Telegram messages to the admin.
// Event shape: developers.cloudflare.com/queues/event-subscriptions/events-schemas/ (Workers Builds).
import { escapeHtml } from '../../../shared/lib/lib.ts';

export type BuildEvent = {
  type: string;
  source?: { workerName?: string };
  payload?: { buildUuid?: string; buildTriggerMetadata?: { branch?: string; commitHash?: string; commitMessage?: string } };
  metadata?: { accountId?: string };
};

const STATUS: Record<string, string> = {
  started: '⏳ build started',
  succeeded: '✅ live',
  failed: '❌ build failed',
  canceled: '⏹ build cancelled',
};

/** The message for one event (HTML) and a link to the build, or null for an event type it doesn't know. */
export function buildMessage(event: BuildEvent) {
  const kind = event.type?.split('.').pop() ?? '';
  if (!STATUS[kind]) return null;
  const worker = event.source?.workerName ?? 'worker';
  const { branch = '', commitHash = '', commitMessage = '' } = event.payload?.buildTriggerMetadata ?? {};
  // Builds of other branches only upload a preview version; only main goes live.
  const status = kind === 'succeeded' && branch && branch !== 'main' ? '✅ preview uploaded' : STATUS[kind];
  const subject = commitMessage.split('\n')[0];
  const commit = [branch, commitHash.slice(0, 7), subject.length > 120 ? `${subject.slice(0, 119)}…` : subject].filter(Boolean).join(' · ');
  const { accountId } = event.metadata ?? {};
  const uuid = event.payload?.buildUuid;
  return {
    text: `<b>${escapeHtml(worker)}</b>: ${status}${commit ? `\n${escapeHtml(commit)}` : ''}`,
    url: accountId && uuid ? `https://dash.cloudflare.com/${accountId}/workers/services/view/${worker}/production/builds/${uuid}` : null,
  };
}
