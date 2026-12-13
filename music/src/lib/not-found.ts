// The tracklist of a not-found page (NotFound.astro): side A the ways out of where you are, side B your own shelf.

export interface Way { title: string; href: string }
export interface Track extends Way { position: string }

/** Side B. `shelf`: the visitor's shelf address; '' for a collector who hasn't connected Discogs yet (who has no shelf to
 *  go to yet, 2026-12-12 critique); null for anyone else. Settings' shelf part is where the footer's "Ask for a shelf" goes. */
export const ownWay = (shelf: string | null): Way =>
  shelf ? { title: 'Your shelf', href: `/${encodeURIComponent(shelf)}` }
  : { title: shelf === '' ? 'Set up your shelf' : 'Ask for a shelf of your own', href: '/settings/shelf' };

/** "Back to the last page": only when the visitor came from another page of this site (a link, not history.back(), so it
 *  works without script and never leaves the site). */
export function backWay(referer: string | null, here: URL): Way | null {
  try {
    const from = new URL(referer ?? '');
    // a path starting with // would be read as another site's address (https://music.ar-va.com//evil.example)
    if (from.origin !== here.origin || from.pathname.startsWith('//') || from.pathname + from.search === here.pathname + here.search) return null;
    return { title: 'Back to the last page', href: from.pathname + from.search + from.hash };
  } catch {
    return null;
  }
}

/** Side A: the page's own ways, back (the most specific way after them, 2026-12-12 critique), All shelves; side B: the
 *  visitor's own. An address already listed is left out; back to an address that has a name here keeps the name. */
export function notFoundTracks(ways: Way[], back: Way | null, own: Way): { a: Track[]; b: Track[] } {
  const seen = new Set<string>();
  const side = (letter: string, list: (Way | null)[]) => list
    .filter((w): w is Way => !!w && !seen.has(w.href) && !!seen.add(w.href))
    .map((w, i) => ({ ...w, position: `${letter}${i + 1}` }));
  const all = { title: 'All shelves', href: '/' };
  const a = side('A', [...ways, back && [...ways, all, own].some((w) => w.href === back.href) ? null : back, all]);
  return { a, b: side('B', [own]) };
}

/** The known address `typed` (one path segment, as decoded) is most likely a typo of (2026-12-12 critique: /settngs
 *  said a shelf was missing): within two letters and a third of its length, as shorter words can't be told apart from
 *  other words, ignoring case; the closest, or null. */
export function nearest(typed: string, ways: Way[]): Way | null {
  const t = typed.toLowerCase();
  let best: Way | null = null;
  let most = Math.min(2, Math.floor(t.length / 3));
  for (const w of ways) {
    const known = decodeURIComponent(w.href.slice(1)).toLowerCase();
    // words further apart in length are further apart in letters: a long junk address costs nothing
    if (Math.abs(known.length - t.length) > most) continue;
    const d = distance(t, known);
    if (d <= most) { best = w; most = d - 1; }
  }
  return best;
}

/** Letters to add, drop or change to turn one word into the other (Levenshtein), a row at a time. */
function distance(a: string, b: string) {
  let row = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++) next[j] = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    row = next;
  }
  return row[b.length];
}
