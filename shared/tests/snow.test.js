import { test } from 'node:test';
import assert from 'node:assert/strict';
import { crystal, DRIFT, frontCount, paced, inSeason, levelCookie, newDrift, resample, settle, SNOW_DEFAULT, SNOW_LEVELS, levelFill, snowLevel, snowOn, step } from '../lib/snow.ts';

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

// A flake that doesn't sway or spin, so its x is its column (3 px each).
const flake = (o = {}) => ({ x: 150, y: 100, size: 10, depth: 0.5, vy: 50, sway: 0, swayT: 4, phase: 0, spin: 0, rot: 0, lands: true, ...o });
const view = { w: 400, h: 800 };
const flat = () => newDrift(300, seeded(1)).fill(3);

test('a flake falls by its speed, and scrolling moves it up by the scroll times its depth', () => {
  const f = flake();
  assert.equal(step(f, 0.1, 0, null, view, seeded(1)), null);
  assert.equal(f.y, 105);
  const g = flake();
  step(g, 0.1, 40, null, view, seeded(1));
  assert.equal(g.y, 85);
});

test('a flake behind the page that falls onto the drift settles there and starts again at the top', () => {
  const f = flake({ y: 494 });
  assert.equal(step(f, 0.1, 0, { left: 0, top: 500, drift: flat() }, view, seeded(1)), 50);
  assert.ok(f.y < 0);
});

test('nothing settles while scrolling: a flake the footer passes over starts again at the top', () => {
  const f = flake({ y: 494 });
  assert.equal(step(f, 0.1, 10, { left: 0, top: 490, drift: flat() }, view, seeded(1)), null);
  assert.ok(f.y < 0);
});

test('a flake in front never settles', () => {
  const f = flake({ y: 494, lands: false });
  assert.equal(step(f, 0.1, 0, { left: 0, top: 500, drift: flat() }, view, seeded(1)), null);
  assert.equal(f.y, 499);
});

test('flakes leaving the window come back: past the bottom at the top, above the top at the bottom', () => {
  const f = flake({ y: view.h + 41, vy: 0 });
  step(f, 0.1, 0, null, view, seeded(1));
  assert.ok(f.y < 0);
  const g = flake({ y: -100, vy: 0 });
  step(g, 0.1, 0, null, view, seeded(1));
  assert.equal(g.y, -100 + view.h + 120);
});

test('the drift starts as an uneven line of 2 to 3.5 px, a height per 3 px', () => {
  const d = newDrift(300, seeded(3));
  assert.equal(d.length, 101);
  assert.ok(d.every((v) => v >= 2 && v <= 3.5));
});

test('flakes heap up into a mound that stops at 20 px', () => {
  const d = flat();
  for (let i = 0; i < 100; i++) settle(d, 50, 10);
  assert.equal(Math.max(...d), DRIFT.MAX);
  assert.equal(d[50], 20);
  assert.ok(d[56] < 20);
});

test('a resized drift keeps its shape at the new width', () => {
  const d = newDrift(300, seeded(4));
  const r = resample(d, 600);
  assert.equal(r.length, 201);
  assert.equal(r[0], d[0]);
  assert.equal(r[200], d[100]);
});

test('a flake that crosses the drift line during a scroll starts again at the top without settling', () => {
  // y 494 → 494 + 5 − 0.5 × 0.5: it crosses the line at 499 this frame, but the page scrolled.
  const f = flake({ y: 494 });
  assert.equal(step(f, 0.1, 0.5, { left: 0, top: 500, drift: flat() }, view, seeded(1)), null);
  assert.ok(f.y < 0);
});

test('a flake already below the drift line never settles (the footer moved up over it)', () => {
  const f = flake({ y: 520 });
  assert.equal(step(f, 0.1, 0, { left: 0, top: 500, drift: flat() }, view, seeded(1)), null);
  assert.ok(f.y < 0);
});

test('three amounts: no snow, a little (the standard, in the middle), more: 13 flakes (user 2026-12-10)', () => {
  assert.deepEqual(SNOW_LEVELS.map((l) => l.name), ['Off', 'A little', 'More']);
  assert.deepEqual(SNOW_LEVELS.map((l) => l.count), [0, 7, 13]);
  assert.equal(SNOW_DEFAULT, 1);
  assert.deepEqual([0, 7, 13].map(frontCount), [0, 1, 1]);
  assert.deepEqual([0, 1, 2].map(levelFill), [0, 50, 100]);
});

test('the amount is read from the cookie; the five-stop values go to the nearest amount', () => {
  assert.equal(snowLevel(''), 1);
  assert.equal(snowLevel('snow=off'), 0);
  assert.equal(snowLevel('a=1; snow=more'), 2);
  // Saved by the five-stop slider: 1 A few (7) is a little; 2 Light (13), 3 More (20) and 4 Full (26) are nearest more.
  assert.deepEqual(['1', '2', '3', '4'].map((v) => snowLevel('snow=' + v)), [1, 2, 2, 2]);
  assert.equal(snowLevel('snow=x'), 1);
  assert.equal(snowLevel('nosnow=more'), 1);
});

test('each amount is saved so that reading it back gives the same amount; the standard is saved as nothing', () => {
  assert.deepEqual([0, 1, 2].map(levelCookie), ['off', null, 'more']);
  for (const l of [0, 2]) assert.equal(snowLevel('snow=' + levelCookie(l)), l);
});

// One second of frames at `hz`, with ±0.8 ms of jitter: how many of them move the snow.
const moves = (hz) => {
  let next = 0, n = 0;
  for (let i = 1; i <= hz; i++) {
    const t = (i * 1000) / hz + (i % 2 ? 0.8 : -0.8);
    const due = paced(t, next);
    if (due !== null) { next = due; n++; }
  }
  return n;
};

test('the snow moves about 60 times a second on any screen, and every frame on a 60 Hz one', () => {
  assert.equal(moves(60), 60);
  for (const hz of [75, 90, 120, 144]) assert.ok(Math.abs(moves(hz) - 60) <= 2, `${hz} Hz: ${moves(hz)} moves`);
  assert.equal(moves(30), 30);
});

test('after a pause (a hidden tab) the snow moves on the first frame back, without catching up', () => {
  assert.equal(paced(5000, 100), 5000);
  assert.equal(paced(5016.7, 5000), 5016.7);
});
