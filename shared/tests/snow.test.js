import { test } from 'node:test';
import assert from 'node:assert/strict';
import { crystal, inSeason, snowOn } from '../lib/snow.ts';

test('snow falls from December 1 to the end of February, by the local date', () => {
  assert.equal(inSeason(new Date(2026, 10, 30)), false);
  assert.equal(inSeason(new Date(2026, 11, 1)), true);
  assert.equal(inSeason(new Date(2027, 0, 15)), true);
  assert.equal(inSeason(new Date(2028, 1, 29)), true);
  assert.equal(inSeason(new Date(2027, 2, 1)), false);
});

test('snow is on unless the snow cookie says off', () => {
  assert.equal(snowOn(''), true);
  assert.equal(snowOn('theme=dark'), true);
  assert.equal(snowOn('a=1; snow=off'), false);
  assert.equal(snowOn('nosnow=off'), true);
});

// A small seeded generator, so the same seed draws the same flake.
const seeded = (s) => () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;

test('each crystal is a six-armed SVG, the same for the same seed and different for another', () => {
  const a = crystal(seeded(7));
  assert.ok(a.startsWith('<svg'));
  assert.equal(a.match(/transform="rotate\(/g).length, 6);
  assert.equal(crystal(seeded(7)), a);
  assert.notEqual(crystal(seeded(8)), a);
});
