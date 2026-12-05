import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

// Avatar.astro picks the leaf's colour from the account id; without one it asked for "leaf-undefined" (a broken image:
// anon's answerer, 2026-12-05). Every caller on every site passes `id`.
test('every <Avatar> passes the account id', () => {
  const root = new URL('../..', import.meta.url).pathname;
  const missing = [];
  for (const dir of ['src', 'music/src', 'anon/src', 'brand/src', 'vincent/src', 'shared/components']) {
    for (const file of readdirSync(join(root, dir), { recursive: true })) {
      if (!file.endsWith('.astro')) continue;
      readFileSync(join(root, dir, file), 'utf8').split('\n').forEach((line, i) => {
        if (/<Avatar\s/.test(line) && !/\sid=\{/.test(line)) missing.push(`${dir}/${file}:${i + 1}`);
      });
    }
  }
  assert.deepEqual(missing, []);
});
