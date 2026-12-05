import { test } from 'node:test';
import assert from 'node:assert/strict';
import { clampView, cropRect, MAX_ZOOM, scaleOf, startView, zoomTo } from '../src/lib/crop.ts';

const near = (a, b) => Math.abs(a - b) < 1e-9;

test('a new picture just covers the stage, centred: a wide one keeps its middle square', () => {
  const v = startView(400, 200, 100);
  assert.equal(scaleOf(v), 0.5);
  const r = cropRect(v);
  assert.deepEqual([r.sx, r.sy + 0, r.size], [100, 0, 200]);
});

test('dragging stops where the picture would leave part of the stage empty', () => {
  const v = startView(400, 200, 100);
  assert.deepEqual([clampView({ ...v, x: 50, y: 30 }).x, clampView({ ...v, x: 50, y: 30 }).y], [0, 0]);
  assert.deepEqual([clampView({ ...v, x: -500, y: -30 }).x, clampView({ ...v, x: -500, y: -30 }).y], [-100, 0]);
});

test('zooming keeps the point under the finger still, stays between 1 and the most, and keeps the stage covered', () => {
  const v = startView(300, 300, 100);
  const z = zoomTo(v, 2, 25, 25);
  // The picture's point that was under (25, 25) is still there.
  const before = { x: (25 - v.x) / scaleOf(v), y: (25 - v.y) / scaleOf(v) };
  const after = { x: (25 - z.x) / scaleOf(z), y: (25 - z.y) / scaleOf(z) };
  assert.ok(near(before.x, after.x) && near(before.y, after.y));
  assert.equal(zoomTo(v, 99).zoom, MAX_ZOOM);
  assert.equal(zoomTo(z, 0.2).zoom, 1);
  const out = zoomTo(z, 1, 0, 0);
  assert.deepEqual([out.x, out.y], [0, 0]);
  const r = cropRect(zoomTo(v, 2));
  assert.ok(near(r.size, 150) && near(r.sx, 75) && near(r.sy, 75));
});
