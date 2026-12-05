import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildMessage } from '../src/lib/builds.ts';

const event = (kind, branch = 'main') => ({
  type: `cf.workersBuilds.worker.build.${kind}`,
  source: { type: 'workersBuilds.worker', workerName: 'web-music-ar-va-com' },
  payload: { buildUuid: 'b-1', buildTriggerMetadata: { branch, commitHash: '73a0634abcdef', commitMessage: 'Fix <b> & that\n\nbody' } },
  metadata: { accountId: 'acc' },
});

test('buildMessage: each build event names the Worker, its status, the commit, and links to the build', () => {
  const m = buildMessage(event('succeeded'));
  assert.equal(m.text, '<b>web-music-ar-va-com</b>: ✅ live\nmain · 73a0634 · Fix &lt;b&gt; &amp; that');
  assert.equal(m.url, 'https://dash.cloudflare.com/acc/workers/services/view/web-music-ar-va-com/production/builds/b-1');
  assert.match(buildMessage(event('started')).text, /build started/);
  assert.match(buildMessage(event('failed')).text, /build failed/);
  assert.match(buildMessage(event('canceled')).text, /build cancelled/);
  assert.match(buildMessage(event('succeeded', 'try-x')).text, /preview uploaded\ntry-x/);
  assert.equal(buildMessage({ type: 'cf.workersBuilds.worker.build.queued' }), null);
  assert.deepEqual(buildMessage({ type: 'cf.workersBuilds.worker.build.started' }), { text: '<b>worker</b>: ⏳ build started', url: null });
});
