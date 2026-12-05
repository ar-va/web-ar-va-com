import { test } from 'node:test';
import assert from 'node:assert/strict';
import { applyEvent, finished, pushKey, pushText, site } from '../src/lib/builds.ts';

const event = (kind, worker = 'web-music-ar-va-com', uuid = `b-${worker}`, branch = 'main') => ({
  type: `cf.workersBuilds.worker.build.${kind}`,
  source: { type: 'workersBuilds.worker', workerName: worker },
  payload: { buildUuid: uuid, buildTriggerMetadata: { branch, commitHash: '73a0634abcdef', commitMessage: 'Fix <b> & that\n\nbody' } },
  metadata: { accountId: 'acc' },
});
const url = (worker) => `https://dash.cloudflare.com/acc/workers/services/view/${worker}/production/builds/b-${worker}`;

test('site: Worker names as their addresses', () => {
  assert.equal(site('web-ar-va-com'), 'ar-va.com');
  assert.equal(site('web-music-ar-va-com'), 'music.ar-va.com');
  assert.equal(site('something-else'), 'something-else');
});

test('one push: a line per Worker, each updated in place as its build moves on', () => {
  let push = applyEvent(null, event('started'));
  push = applyEvent(push, event('started', 'web-ar-va-com'));
  push = applyEvent(push, event('succeeded'));
  push = applyEvent(push, event('failed', 'web-ar-va-com'));
  assert.equal(pushText(push), [
    '<b>73a0634</b> · main',
    'Fix &lt;b&gt; &amp; that',
    `✅ <a href="${url('web-music-ar-va-com')}">music.ar-va.com</a> live`,
    `❌ <a href="${url('web-ar-va-com')}">ar-va.com</a> failed`,
  ].join('\n'));
  assert.equal(pushKey(event('started')), '73a0634abcdef');
});

test('a late "started" for a finished build changes nothing; a new build of the same Worker does', () => {
  const done = applyEvent(applyEvent(null, event('started')), event('succeeded'));
  assert.deepEqual(applyEvent(done, event('started')), done);
  assert.match(pushText(applyEvent(done, event('started', 'web-music-ar-va-com', 'b-again'))), /⏳ .*music\.ar-va\.com<\/a> building/);
});

test('other branches upload a preview; cancelled and unknown events', () => {
  assert.match(pushText(applyEvent(null, event('succeeded', 'web-anon-ar-va-com', 'x', 'try'))), /^<b>73a0634<\/b> · try\n.*\n✅ .*anon\.ar-va\.com<\/a> preview uploaded$/);
  assert.match(pushText(applyEvent(null, event('canceled'))), /⏹ .*cancelled$/);
  assert.equal(applyEvent(null, { type: 'cf.workersBuilds.worker.build.queued' }), null);
  assert.equal(pushText(applyEvent(null, { type: 'cf.workersBuilds.worker.build.started' })), '⏳ worker building');
});

test('finished: only when every build went live or was cancelled', () => {
  const live = applyEvent(applyEvent(null, event('succeeded')), event('canceled', 'web-ar-va-com'));
  assert.equal(finished(live), true);
  assert.equal(finished(applyEvent(live, event('started', 'web-anon-ar-va-com'))), false);
  const failed = applyEvent(live, event('failed', 'web-anon-ar-va-com'));
  assert.equal(finished(failed), false);
  // A rebuild that fixes it finishes the push again, and the replies are kept with it.
  failed.replies = [7];
  const fixed = applyEvent(failed, event('succeeded', 'web-anon-ar-va-com', 'b-again'));
  assert.equal(finished(fixed), true);
  assert.deepEqual(fixed.replies, [7]);
});
