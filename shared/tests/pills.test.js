import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

// Pills (.ctl, .btn-primary, .chip) take their size from --h / --pad / --icon (global.css "Pill edges"): the icon's pull
// toward its round end is worked out from them. A forced height or padding (!h-7, !px-2.5) changes the pill but not
// the sums, so the icon lands on the edge (Vincent's "Surprise me", 2026-12-05). Retune with [--h:…] [--pad:…] instead.
test('no pill forces its height, width or padding with an !important utility', () => {
  const root = new URL('../..', import.meta.url).pathname;
  const dirs = ['src', 'music/src', 'anon/src', 'brand/src', 'vincent/src', 'shared/components'];
  const found = [];
  for (const dir of dirs) {
    for (const file of readdirSync(join(root, dir), { recursive: true })) {
      if (!/\.(astro|ts)$/.test(file)) continue;
      readFileSync(join(root, dir, file), 'utf8').split('\n').forEach((line, i) => {
        // Each quoted string on the line as a list of class names: a pill class and a forced size in the same one.
        for (const [, text] of line.matchAll(/["'`]([^"'`]*)["'`]/g)) {
          const names = text.split(/\s+/);
          if (names.some((n) => ['ctl', 'btn-primary', 'chip'].includes(n)) && names.some((n) => /^([\w-]+:)*!(h|w|p[xylr]?)-|^([\w-]+:)*(h|w|p[xylr]?)-[\d.]+!$/.test(n))) {
            found.push(`${dir}/${file}:${i + 1}`);
          }
        }
      });
    }
  }
  assert.deepEqual(found, []);
});
