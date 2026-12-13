// Music notes that float out of a sleeve's opening (shelf hover, album roll-out and spin). Each note is a small
// span inside the sleeve, animated once and removed. Nothing happens for people who prefer reduced motion.
// A not-found page's record (data-dead-notes) sends out dead notes instead (user 2026-12-12): notes with × heads, a note
// with no pitch, and one time in three a 404 whose 0 is a whole note, at the notes' size and on their path. Drawn,
// since IBM Plex has no music symbols and Android's fonts cover them unevenly.

const GLYPHS = ['♪', '♫', '♩', '♬'];
const svg = (box: string, height: string, d: string) =>
  `<svg viewBox="${box}" style="display:block;height:${height}" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;
const DEAD = [
  svg('0 0 11 16', '.8em', '<path d="M1.4 10l5.2 5.2m0-5.2l-5.2 5.2M6.6 10V1c.4 2.6 3.6 3.4 3 7"/>'),
  svg('0 0 17 16', '.85em', '<path d="M1.4 10l5.2 5.2m0-5.2l-5.2 5.2m9-6.2l5.2 5.2m0-5.2l-5.2 5.2M6.6 10V2.2m9 6.8V1.2"/><path d="M6.6 2.2l9-1" stroke-width="2.2"/>'),
];
const FOUR = svg('0 0 22.2 10', 'max(9px,.52em)', '<path d="M4.6 9.4V.6l-4 6h5.6m13.6 2.8V.6l-4 6h5.6" stroke-width="1.3"/>'
  + '<path fill="currentColor" stroke="none" fill-rule="evenodd" d="M7.617 6.231a3.6 2.9 -20 1 0 6.766 -2.462a3.6 2.9 -20 1 0 -6.766 2.462zm2.236 -2.869a2 1.15 55 1 0 2.294 3.276a2 1.15 55 1 0 -2.294 -3.276z"/>');
const pick = <T>(list: T[]) => list[Math.floor(Math.random() * list.length)];
const rand = (min: number, max: number) => min + Math.random() * (max - min);
const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

/** One note leaving the sleeve: from the top opening (shelf) or the right one (rolled-out record). */
export function emitNote(sleeve: HTMLElement, from: 'top' | 'right') {
  if (reduced()) return;
  const note = document.createElement('span');
  note.className = 'flying-note';
  const dead = !!sleeve.closest('[data-dead-notes]');
  if (dead) note.innerHTML = Math.random() < 1 / 3 ? FOUR : pick(DEAD);
  else note.textContent = pick(GLYPHS);
  note.setAttribute('aria-hidden', 'true');
  const w = sleeve.offsetWidth;
  const x = from === 'top' ? rand(0.25, 0.75) * w : rand(1.15, 1.38) * w;
  const y = from === 'top' ? rand(-0.05, 0.05) * w : rand(0.25, 0.7) * w;
  // A dead note starts at 15 px, where its × still reads as one.
  note.style.cssText = `left:${x}px;top:${y}px;font-size:${rand(dead ? 15 : 13, 23)}px`;
  sleeve.append(note);
  // Shelf notes fade out before the top of their shelf unit (5rem above the sleeve); hero notes rise past the
  // record's edge rather than drifting right into the title.
  const dx = from === 'top' ? rand(-0.22, 0.22) * w : rand(-0.05, 0.18) * w;
  // ...and stay whole inside the hero's clipped edge at any turn and at the end's 1.1 scale. The edge itself: Chrome
  // ignores the hero's overflow-clip-margin while only one axis is clipped.
  if (from === 'right') {
    const edge = (sleeve.closest('[data-hero]')?.getBoundingClientRect().right ?? innerWidth) - sleeve.getBoundingClientRect().left;
    note.style.left = `${Math.min(x, edge - Math.max(0, dx) - Math.hypot(note.offsetWidth, note.offsetHeight) * 0.55)}px`;
  }
  const dy = from === 'top' ? -rand(0.22, 0.34) * w : -rand(0.3, 0.6) * w;
  const turn = rand(-30, 30);
  const peak = rand(0.35, 0.9);
  note.animate(
    [
      { transform: 'translate(-50%, -50%) scale(0.7) rotate(0deg)', opacity: 0 },
      { opacity: peak, offset: 0.2 },
      { opacity: peak * 0.8, offset: 0.7 },
      { transform: `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px)) scale(1.1) rotate(${turn}deg)`, opacity: 0 },
    ],
    { duration: rand(1400, 2400), easing: 'cubic-bezier(0.2, 0.6, 0.3, 1)' },
  ).finished.then(() => note.remove(), () => note.remove());
}

/** A burst of notes spread over `ms` milliseconds; its timers, so it can be called off. */
export function emitBurst(sleeve: HTMLElement, from: 'top' | 'right', count: number, ms: number, delay = 0) {
  return Array.from({ length: count }, () => window.setTimeout(() => emitNote(sleeve, from), delay + rand(0, ms)));
}

/** Notes keep coming from the top while a shelf record is hovered (with a mouse) or focused from the keyboard, once
 *  it has rested there a moment: passing over a shelf stays quiet (user 2026-12-04), and leaving stops every note. */
export function notesOnHover(selector: string) {
  const timers = new WeakMap<Element, number[]>();
  const start = (link: Element) => {
    const sleeve = link.querySelector<HTMLElement>('.sleeve');
    if (!sleeve || timers.has(link) || reduced()) return;
    const own: number[] = [];
    timers.set(link, own);
    own.push(window.setTimeout(() => {
      own.push(...emitBurst(sleeve, 'top', 3, 500), window.setInterval(() => emitNote(sleeve, 'top'), 420));
    }, 250));
  };
  // Timeouts and intervals share one list of ids, so clearTimeout ends both.
  const stop = (link: Element) => { timers.get(link)?.forEach((id) => clearTimeout(id)); timers.delete(link); };
  for (const link of document.querySelectorAll(selector)) {
    link.addEventListener('pointerenter', (e) => { if ((e as PointerEvent).pointerType === 'mouse') start(link); });
    link.addEventListener('pointerleave', () => stop(link));
    link.addEventListener('focus', () => { if (link.matches(':focus-visible')) start(link); });
    link.addEventListener('blur', () => stop(link));
  }
}
