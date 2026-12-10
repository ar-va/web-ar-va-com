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
