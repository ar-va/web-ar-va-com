// Snow (2026-12-09, user: faint, unique flakes for the mood, by season, switchable off). The season, the switch-off
// cookie, and the crystal drawing; shared/scripts/snow.ts makes the layers. Spec: claude-notes/specs/2026-12-09-snow-design.md.

/** December to the end of February, by the visitor's own date. The Layout's pre-paint script repeats this test. */
export const inSeason = (d: Date) => [11, 0, 1].includes(d.getMonth());

/** On unless switched off: a `snow=off` cookie, shared by the ar-va.com sites like `theme`. */
export const snowOn = (cookie: string) => !/(?:^|; )snow=off/.test(cookie);

/** A six-sided crystal, never the same twice: one arm (a stem, 1–3 pairs of branches, sometimes a tip) turned six
 *  times, sometimes a hexagon in the middle. `rnd` is Math.random, or a seeded one in tests. */
export function crystal(rnd: () => number): string {
  const between = (a: number, b: number) => a + rnd() * (b - a);
  const L = 9, arm = [`M0 ${-L}V0`];
  const pairs = 1 + Math.floor(rnd() * 3);
  for (let i = 0; i < pairs; i++) {
    const t = between(0.3, 0.85) * L, b = between(1.4, 4) * (1 - (t / L) * 0.45), a = (between(48, 64) * Math.PI) / 180;
    const x = (Math.sin(a) * b).toFixed(2), y = (-t - Math.cos(a) * b).toFixed(2);
    arm.push(`M0 ${-t.toFixed(2)}L${x} ${y}M0 ${-t.toFixed(2)}L${-x} ${y}`);
  }
  if (rnd() < 0.3) {
    const r = between(0.9, 1.6);
    arm.push(`M0 ${(-L - r).toFixed(2)}l${(r * 0.87).toFixed(2)} ${(r / 2).toFixed(2)}v${r.toFixed(2)}l${(-r * 0.87).toFixed(2)} ${(r / 2).toFixed(2)}`);
  }
  let g = '';
  for (let k = 0; k < 6; k++) g += `<path transform="rotate(${k * 60})" d="${arm.join('')}"/>`;
  if (rnd() < 0.45) {
    const r = between(1.4, 3.2), p = [];
    for (let k = 0; k < 6; k++) p.push(`${(Math.sin((k * Math.PI) / 3) * r).toFixed(2)} ${(-Math.cos((k * Math.PI) / 3) * r).toFixed(2)}`);
    g += `<path d="M${p.join('L')}Z"/>`;
  }
  return `<svg viewBox="-11 -11 22 22" fill="none" stroke="currentColor" stroke-width="${between(0.7, 1.25).toFixed(2)}" stroke-linecap="round" stroke-linejoin="round">${g}</svg>`;
}

// Motion and the drift (spec, "Change 2": nine in ten behind the page, depth on scroll, a drift on the footer).

/** The drift on the footer's top line: a height per `COL` px, at most `MAX` px, on a canvas `H` px tall. */
export const DRIFT = { COL: 3, MAX: 20, H: 26 } as const;

/** A falling flake. `depth` < 1 is behind the page (lags the scroll), > 1 in front; `lands`: it can settle on the drift. */
export interface Flake { x: number; y: number; size: number; depth: number; vy: number; sway: number; swayT: number; phase: number; spin: number; rot: number; lands: boolean }
/** The footer's top line in the window (`top`, `left`) and the drift's heights on it. */
export interface Ground { left: number; top: number; drift: Float32Array }

/** Where the flake is across, swaying either side of its `x`. */
export const swayX = (f: Flake) => f.x + Math.sin((f.phase * 2 * Math.PI) / f.swayT) * f.sway;

const restart = (f: Flake, w: number, rnd: () => number) => { f.y = -60 + rnd() * 40; f.x = rnd() * w; };

/** Moves a flake on by `dt` seconds and `dy` px of scroll (the page moved up `dy`, the flake `dy × depth`). Returns the
 *  drift column it settled on, else null. Only on a frame without scroll: the footer sweeping over a flake as the page
 *  scrolls doesn't heap snow, the flake starts again at the top. */
export function step(f: Flake, dt: number, dy: number, ground: Ground | null, view: { w: number; h: number }, rnd: () => number): number | null {
  const before = f.y + f.size * 0.35;
  f.y += f.vy * dt - dy * f.depth;
  f.phase += dt;
  f.rot += f.spin * dt;
  if (f.lands && ground) {
    const col = Math.round((swayX(f) - ground.left) / DRIFT.COL);
    if (col >= 0 && col < ground.drift.length) {
      const line = ground.top - ground.drift[col] + 2;
      if (f.y + f.size * 0.35 >= line) {
        const settled = dy === 0 && before < line ? col : null;
        restart(f, view.w, rnd);
        return settled;
      }
    }
  }
  if (f.y > view.h + 40) restart(f, view.w, rnd);
  else if (f.y < -80) { f.y += view.h + 120; f.x = rnd() * view.w; }
  return null;
}

/** A fresh drift for a footer `width` px wide: an uneven line 2–3.5 px high. */
export function newDrift(width: number, rnd: () => number): Float32Array {
  const d = new Float32Array(Math.ceil(width / DRIFT.COL) + 1), a = rnd() * 100, b = rnd() * 100;
  for (let i = 0; i < d.length; i++) d[i] = 2.75 + 0.6 * Math.sin(i * 0.11 + a) * Math.sin(i * 0.037 + b) + (rnd() - 0.5) * 0.3;
  return d;
}

/** A flake of `size` px settles at `col`: a soft mound half its size high, about its width across, never above MAX. */
export function settle(drift: Float32Array, col: number, size: number) {
  const w = Math.max(2, Math.round(size / DRIFT.COL)), high = size * 0.5;
  for (let k = -2 * w; k <= 2 * w; k++) {
    const i = col + k;
    if (i >= 0 && i < drift.length) drift[i] = Math.min(DRIFT.MAX, drift[i] + high * Math.exp(-(k * k) / (w * w)));
  }
}

/** The same drift for a footer now `width` px wide. */
export function resample(drift: Float32Array, width: number): Float32Array {
  const n = Math.ceil(width / DRIFT.COL) + 1, out = new Float32Array(n);
  for (let i = 0; i < n; i++) out[i] = drift[Math.round((i * (drift.length - 1)) / Math.max(1, n - 1))];
  return out;
}

// How much snow (spec, "Change 3" and "Change 5"): a slider from no snow to more.

/** The slider's stops, their names and how many flakes fall: no snow, a little in the middle, more (user 2026-12-10:
 *  "I want that position to be the middle of the line: no snow, a little, more"; it had five stops that day. More was
 *  26, the most there had been, then 13: "I think more snow should be 13"). */
export const SNOW_LEVELS = [
  { name: 'Off', count: 0 },
  { name: 'A little', count: 7 },
  { name: 'More', count: 13 },
] as const;

/** The standard amount, with nothing saved: a little, the middle stop. */
export const SNOW_DEFAULT = 1;

/** The amount saved in the `snow` cookie: `off`, `more`, else (or none) the standard. The five-stop slider saved `1`–`4`:
 *  `2`, `3` and `4` (13, 20 and 26 flakes) are nearest more, `1` (7) is a little. */
export function snowLevel(cookie: string): number {
  const v = cookie.match(/(?:^|; )snow=([^;]*)/)?.[1];
  return v === 'off' ? 0 : v === 'more' || v === '2' || v === '3' || v === '4' ? 2 : SNOW_DEFAULT;
}

/** The cookie value for an amount; the standard is no cookie at all. */
export const levelCookie = (level: number) => (level === 0 ? 'off' : level === SNOW_DEFAULT ? null : 'more');

/** How far along the slider's line an amount is, in percent (its filled part). */
export const levelFill = (level: number) => (level * 100) / (SNOW_LEVELS.length - 1);

/** How many of `n` flakes fall in front of the page: about one in ten. */
export const frontCount = (n: number) => Math.round(n / 10);

/** About 60 moves a second on any screen. `next` is when the next move is due; a frame at `t` within 2 ms of it (or
 *  later) moves the snow and gets the deadline after it, else null. Each deadline follows the last one, not the frame,
 *  so a 75 or 144 Hz screen still makes about 60 (a reset to `t` gave 75 Hz 38). After a pause it starts from `t`,
 *  without catching up. The time a move covers (`dt`) is measured separately, from the last move. */
export const paced = (t: number, next: number): number | null => (t < next - 2 ? null : Math.max(next + 1000 / 60, t));
