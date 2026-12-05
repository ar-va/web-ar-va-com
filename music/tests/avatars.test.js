import { test } from 'node:test';
import assert from 'node:assert/strict';
import { avatarKey, imageType } from '../src/lib/avatars.ts';

const bytes = (...b) => new Uint8Array([...b, ...Array(16).fill(0)]);

test('imageType: JPEG, PNG and WebP by their first bytes; anything else refused', () => {
  assert.equal(imageType(bytes(0xff, 0xd8, 0xff, 0xe0)), 'image/jpeg');
  assert.equal(imageType(bytes(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a)), 'image/png');
  assert.equal(imageType(bytes(0x52, 0x49, 0x46, 0x46, 1, 2, 3, 4, 0x57, 0x45, 0x42, 0x50)), 'image/webp');
  assert.equal(imageType(new TextEncoder().encode('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>')), null);
  assert.equal(imageType(bytes(0x52, 0x49, 0x46, 0x46, 1, 2, 3, 4, 0x57, 0x41, 0x56, 0x45)), null); // RIFF WAVE
  assert.equal(imageType(new TextEncoder().encode('GIF89a')), null);
  assert.equal(imageType(new Uint8Array(0)), null);
});

test('avatarKey: only this site’s upload addresses', () => {
  assert.equal(avatarKey('https://music.ar-va.com/avatars/AbC-_123456789012345678901'), 'AbC-_123456789012345678901');
  assert.equal(avatarKey('https://t.me/i/userpic/320/abc.jpg'), null);
  assert.equal(avatarKey('https://music.ar-va.com/avatars/../x'), null);
  assert.equal(avatarKey(null), null);
});
