import { test } from 'node:test';
import assert from 'node:assert/strict';
import { oldHashPath, oldFlagsPath, loginSummary, notifySummary, countLabel } from '../src/lib/settings.ts';

test('oldHashPath: old #anchors go to their page; admin ones only for the admin', () => {
  assert.equal(oldHashPath('#shelf', false), '/settings/shelf');
  assert.equal(oldHashPath('#invites', false), '/settings/invites');
  assert.equal(oldHashPath('#gifts', false), '/settings/gifts');
  assert.equal(oldHashPath('#notifications', false), '/settings/notifications');
  assert.equal(oldHashPath('#your-account', false), '/settings/account');
  assert.equal(oldHashPath('#profile', false), '/settings/profile');
  assert.equal(oldHashPath('#collectors', true), '/admin/collectors');
  assert.equal(oldHashPath('#comments', true), '/admin/comments');
  assert.equal(oldHashPath('#collectors', false), null);
  assert.equal(oldHashPath('#theme', false), null);
  assert.equal(oldHashPath('', false), null);
});

test('oldFlagsPath: old ?flags on /settings go to their page with the whole query', () => {
  assert.equal(oldFlagsPath('?update'), '/settings/shelf?update');
  assert.equal(oldFlagsPath('?welcome'), '/settings/shelf?welcome');
  assert.equal(oldFlagsPath('?request'), '/settings/shelf?request');
  assert.equal(oldFlagsPath('?connected'), '/settings/shelf?connected');
  assert.equal(oldFlagsPath('?edit-invite'), '/settings/invites?edit-invite');
  assert.equal(oldFlagsPath('?gifted'), '/settings/gifts?gifted');
  assert.equal(oldFlagsPath('?telegram=added'), '/settings/account?telegram=added');
  assert.equal(oldFlagsPath('?renamed'), '/settings/profile?renamed');
  assert.equal(oldFlagsPath(''), null);
  assert.equal(oldFlagsPath('?nothing=1'), null);
});

test('row values', () => {
  assert.equal(loginSummary(true, true), 'Email and Telegram');
  assert.equal(loginSummary(true, false), 'Email');
  assert.equal(loginSummary(false, true), 'Telegram');
  assert.equal(notifySummary([['email'], ['email', 'telegram']]), 'Email and Telegram');
  assert.equal(notifySummary([['telegram'], []]), 'Telegram');
  assert.equal(notifySummary([[], []]), 'Off');
  assert.equal(countLabel(1, 'link working', 'links working', 'No link yet'), '1 link working');
  assert.equal(countLabel(3, 'link working', 'links working', 'No link yet'), '3 links working');
  assert.equal(countLabel(0, 'link working', 'links working', 'No link yet'), 'No link yet');
});
