import { test } from 'node:test';
import assert from 'node:assert/strict';
import { accentScale, composite, contrast, hexToOklch } from '../lib/color.ts';

// The brand's Kikyō scale (shared/styles/global.css).
const KIKYO = { 100: '#e4e8ff', 200: '#cbd1ff', 400: '#979cf7', 500: '#5d59cc', 600: '#4a45b5', 700: '#3d3891' };
const hueGap = (a, b) => Math.abs(((a - b + 540) % 360) - 180);

test('accentScale: a grey cover keeps the brand scale', () => {
  assert.equal(accentScale(KIKYO, '#7a7a7a'), null);
  assert.equal(accentScale(KIKYO, '#1f1f22'), null);
});

test('accentScale: the cover hue, the brand lightness, readable in every hue', () => {
  for (let h = 0; h < 360; h += 15) {
    const from = `#${[0, 120, 240].map((o) => Math.round(150 + 90 * Math.cos(((h + o) * Math.PI) / 180)).toString(16).padStart(2, '0')).join('')}`;
    const s = accentScale(KIKYO, from);
    assert.ok(s, from);
    const hue = hexToOklch(from).h;
    for (const shade of ['200', '500', '600']) assert.ok(hueGap(hexToOklch(s[shade]).h, hue) < 6, `${from} ${shade}`);
    for (const shade of Object.keys(KIKYO)) assert.ok(Math.abs(hexToOklch(s[shade]).l - hexToOklch(KIKYO[shade]).l) < 0.01, `${from} ${shade}`);
    // The player's pairs (global.css --on-*): light "on" text on its tint; dark text on 500 mixed into the surface.
    assert.ok(contrast(s[700], s[100]) >= 4.5, `${from} light`);
    assert.ok(contrast(s[200], composite(s[500], 0.45, '#1e2029')) >= 4.5, `${from} dark`);
    // The progress line against the light and dark cards.
    assert.ok(contrast(s[600], '#fdfdfb') >= 3 && contrast(s[400], '#1e2029') >= 3, `${from} line`);
  }
});

test('accentScale: a muted cover gives a calmer accent than a vivid one', () => {
  const vivid = hexToOklch(accentScale(KIKYO, '#d0302a')[600]).c;
  const muted = hexToOklch(accentScale(KIKYO, '#8a6a5f')[600]).c;
  assert.ok(muted < vivid * 0.8, `${muted} ${vivid}`);
});
