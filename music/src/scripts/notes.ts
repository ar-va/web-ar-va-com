// Music notes that float out of a sleeve's opening (shelf hover, album roll-out and spin). Each note is a small
// span inside the sleeve, animated once and removed. Nothing happens for people who prefer reduced motion.
// A hero can name its own (data-notes, a JSON list of words): a not-found page's record sends out "404" and "not found"
// in mixed sizes (user 2026-12-10).

const GLYPHS = ['♪', '♫', '♩', '♬'];
const rand = (min: number, max: number) => min + Math.random() * (max - min);
const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

/** One note leaving the sleeve: from the top opening (shelf) or the right one (rolled-out record). */
export function emitNote(sleeve: HTMLElement, from: 'top' | 'right') {
  if (reduced()) return;
  const note = document.createElement('span');
  note.className = 'flying-note';
  const words = sleeve.closest<HTMLElement>('[data-notes]')?.dataset.notes;
  const glyphs: string[] = words ? JSON.parse(words) : GLYPHS;
  note.textContent = glyphs[Math.floor(Math.random() * glyphs.length)];
  note.setAttribute('aria-hidden', 'true');
  const w = sleeve.offsetWidth;
  // Words are wider than a note: from the right they start nearer the record and lean left, away from the title.
  const x = from === 'top' ? rand(0.25, 0.75) * w : words ? rand(0.95, 1.25) * w : rand(1.15, 1.38) * w;
  const y = from === 'top' ? rand(-0.05, 0.05) * w : rand(0.25, 0.7) * w;
  note.style.cssText = `left:${x}px;top:${y}px;font-size:${words ? rand(11, 30) : rand(13, 23)}px;white-space:nowrap`;
  sleeve.append(note);
  // Shelf notes fade out before the top of their shelf unit (5rem above the sleeve); hero notes rise past the
  // record's edge rather than drifting right into the title.
  const dx = from === 'top' ? rand(-0.22, 0.22) * w : words ? rand(-0.15, 0.05) * w : rand(-0.05, 0.18) * w;
  // ...and stay inside the hero's clipped edge (on a phone, the screen's), whole.
  if (words) {
    const edge = (sleeve.closest('[data-hero]')?.getBoundingClientRect().right ?? innerWidth) + 20 - sleeve.getBoundingClientRect().left;
    note.style.left = `${Math.min(x, edge - Math.max(0, dx) - note.offsetWidth / 2)}px`;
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
