// "Add a record" (AddRecord.astro): Discogs' albums for typed words, an album's vinyl pressings, the pressings with a
// typed barcode or catalogue number; the pressing picked shows at the bottom with its own button, which adds it to the
// owner's Discogs collection and shelf (lib/sync.ts addPressing), then opens its page.
import { addPressing, discogsPressings, discogsSearch, ownedCopies } from '../lib/sync';
import { canScan, startScan } from './scan';
import { barcodeOf, type AlbumRow, type Pressing } from '@shared/lib/lib';

type Row = { kind: 'album'; album: AlbumRow & { pressing?: Pressing } } | { kind: 'pressing'; pressing: Pressing; withTitle: boolean } | { kind: 'heading'; text: string };

/** What a failed Discogs call says to the collector. */
const failure = (e: unknown) => {
  const status = (e as { status?: number }).status;
  if (status === 429 || e instanceof TypeError) return 'Discogs is busy or didn’t answer. Try again in a moment.';
  if (status === 401) return 'Discogs no longer accepts this site’s access. Reconnect it in Settings, under Your shelf.';
  if (status) return `Discogs answered with an error (${status}). Try again in a moment.`;
  return e instanceof Error ? e.message : 'Something went wrong.';
};

for (const root of document.querySelectorAll<HTMLElement>('[data-add-record]')) {
  const $ = <T extends HTMLElement>(name: string) => root.querySelector<T>(`[data-add-${name}]`)!;
  const dialog = $<HTMLDialogElement>('dialog'), openBtn = $<HTMLButtonElement>('open');
  const box = $<HTMLInputElement>('search'), filter = $<HTMLInputElement>('filter');
  const status = $('status'), hint = $('hint'), list = $<HTMLUListElement>('results');
  const albumHead = $('album'), albumTitle = $('album-title');
  const pickBar = $('pick'), go = $<HTMLButtonElement>('go'), owned = $('owned');
  // The label only: the + icon beside it stays.
  const goLabel = go.querySelector<HTMLElement>('[data-add-go-label]')!;
  const username = root.dataset.discogs!, base = root.dataset.base!;

  let seq = 0; // each search or album opened; an older answer arriving late is dropped
  let timer = 0;
  let albums: Row[] = []; // the last search's rows, for "Albums"
  let pressings: Pressing[] = []; // the open album's pressings
  let picked: { pressing: Pressing; copies: number[] | null } | null = null;
  let active = -1;
  const say = (text: string) => { status.textContent = text; hint.hidden = !!text || !!list.children.length; };

  // ---- The list ----
  const options = () => [...list.querySelectorAll<HTMLElement>('[role=option]')];
  const input = () => (albumHead.hidden ? box : filter);
  const setActive = (i: number) => {
    active = i;
    options().forEach((o, j) => o.setAttribute('aria-selected', String(j === i || o.dataset.id === String(picked?.pressing.id))));
    const o = options()[i];
    if (o) { input().setAttribute('aria-activedescendant', o.id); o.scrollIntoView({ block: 'nearest' }); }
    else input().removeAttribute('aria-activedescendant');
  };
  const cover = (src: string | null, size: number) => {
    const img = document.createElement('img');
    img.alt = ''; img.width = img.height = size; img.referrerPolicy = 'no-referrer'; img.loading = 'lazy';
    img.className = `${size > 40 ? 'w-12 h-12' : 'w-10 h-10'} shrink-0 rounded-md object-cover bg-zinc-200 dark:bg-zinc-800`;
    if (src) img.src = src;
    return img;
  };
  const lines = (top: string, below: string) => {
    const text = document.createElement('span');
    text.className = 'min-w-0 flex-1';
    const a = document.createElement('span'); a.className = 'block truncate font-medium'; a.textContent = top;
    const b = document.createElement('span'); b.className = 'block truncate text-xs opacity-70'; b.textContent = below;
    text.append(a, b);
    return text;
  };
  const render = (rows: Row[]) => {
    list.replaceChildren(...rows.map((row, i) => {
      const li = document.createElement('li');
      if (row.kind === 'heading') {
        li.setAttribute('role', 'presentation');
        li.className = 'px-2.5 pt-3 pb-1 text-xs font-medium uppercase tracking-wide text-zinc-500';
        li.textContent = row.text;
        return li;
      }
      li.id = `add-opt-${i}`;
      li.setAttribute('role', 'option');
      li.className = 'flex items-center gap-3 rounded-2xl px-2.5 py-2 cursor-pointer text-sm text-zinc-800 dark:text-zinc-200 hover:bg-zinc-900/5 dark:hover:bg-white/10 aria-selected:bg-(--on-bg) aria-selected:text-(--on-text)';
      if (row.kind === 'album') {
        const a = row.album;
        li.append(cover(a.thumb, 48), lines(a.title, [a.artist, (a.kind === 'release' && a.pressing?.line) || a.year].filter(Boolean).join(' · ')));
      } else {
        const p = row.pressing;
        li.dataset.id = String(p.id);
        li.append(cover(p.thumb, 40), row.withTitle ? lines(p.title, [p.line, p.format].filter(Boolean).join(' · ')) : lines(p.line || p.title, p.format));
      }
      // click, not mousedown: a scroll that starts on a row isn't a pick.
      li.addEventListener('click', () => choose(row));
      return li;
    }));
    box.setAttribute('aria-expanded', String(!!list.children.length));
    hint.hidden = !!status.textContent || !!list.children.length;
    setActive(-1);
  };

  // ---- Searching ----
  const run = async (text: string) => {
    const mine = ++seq;
    say('Searching Discogs…');
    try {
      const found = await discogsSearch(text);
      if (mine !== seq) return;
      const code = barcodeOf(text);
      albums = [
        ...(found.pressings.length ? [{ kind: 'heading' as const, text: code ? `Barcode ${code}` : 'Pressings with that catalogue number' }] : []),
        ...found.pressings.map((p) => ({ kind: 'pressing' as const, pressing: p, withTitle: true })),
        ...(found.pressings.length && found.albums.length ? [{ kind: 'heading' as const, text: 'Albums' }] : []),
        ...found.albums.map((a) => ({ kind: 'album' as const, album: a })),
      ];
      render(albums);
      say(albums.length ? '' : code
        ? `Discogs has no pressing with barcode ${code}. Search by artist and album instead.`
        : `Nothing on Discogs for “${text}”. Try fewer words, or the artist and album only.`);
    } catch (e) {
      if (mine === seq) say(failure(e));
    }
  };
  box.addEventListener('input', () => {
    clearTimeout(timer);
    showAlbums();
    const text = box.value.trim();
    if (text.length < 3) { seq++; albums = []; render([]); say(''); return; }
    timer = window.setTimeout(() => run(text), 500);
  });

  // ---- An album's pressings ----
  const shown = () => {
    const words = filter.value.toLowerCase().split(/\s+/).filter(Boolean);
    return pressings.filter((p) => words.every((w) => `${p.line} ${p.format}`.toLowerCase().includes(w)));
  };
  const showPressings = () => {
    const rows = shown();
    render(rows.map((p) => ({ kind: 'pressing', pressing: p, withTitle: false })));
    if (pressings.length && !rows.length) say('No pressing matches that filter.');
    else if (status.textContent === 'No pressing matches that filter.') say('');
  };
  const openAlbum = async (a: AlbumRow) => {
    const mine = ++seq;
    pressings = [];
    filter.value = '';
    albumTitle.textContent = [a.artist, a.title].filter(Boolean).join(' – ');
    albumHead.hidden = false;
    render([]);
    say('Loading the pressings…');
    try {
      await discogsPressings(a.id, (all) => {
        pressings = all;
        showPressings();
        say('');
      }, () => mine !== seq);
      if (mine === seq && !pressings.length) say('Discogs lists no vinyl pressing of this album.');
    } catch (e) {
      if (mine === seq) say(failure(e));
    }
    // With a mouse or keys only: on a touch screen the keyboard would cover the list.
    if (mine === seq && matchMedia('(pointer: fine)').matches) filter.focus({ preventScroll: true });
  };
  const showAlbums = () => {
    if (albumHead.hidden) return;
    seq++;
    albumHead.hidden = true;
    render(albums);
    say('');
  };
  filter.addEventListener('input', showPressings);
  $('back').addEventListener('click', () => { showAlbums(); box.focus(); });

  // ---- Picking and adding ----
  const choose = (row: Row) => {
    if (row.kind === 'album') {
      if (row.album.kind === 'master') return void openAlbum(row.album);
      if (row.album.pressing) pick(row.album.pressing, `${row.album.artist} – ${row.album.title}`);
    } else if (row.kind === 'pressing') pick(row.pressing, row.withTitle ? row.pressing.title : albumTitle.textContent ?? '');
  };
  const pick = async (p: Pressing, title: string) => {
    picked = { pressing: p, copies: null };
    setActive(active);
    const img = $<HTMLImageElement>('pick-cover');
    if (p.thumb) img.src = p.thumb; else img.removeAttribute('src');
    $('pick-title').textContent = title;
    $('pick-line').textContent = [p.line, p.format].filter(Boolean).join(' · ');
    pickBar.hidden = false;
    go.disabled = true;
    goLabel.textContent = 'Add to my shelf';
    owned.textContent = 'Checking your collection…';
    try {
      const copies = await ownedCopies(username, p.id);
      if (picked?.pressing !== p) return;
      picked.copies = copies;
      goLabel.textContent = copies.length ? 'Add another copy' : 'Add to my shelf';
      owned.textContent = copies.length ? `This pressing is in your collection already${copies.length > 1 ? ` (${copies.length} copies)` : ''}.` : '';
    } catch (e) {
      if (picked?.pressing !== p) return;
      picked.copies = null;
      owned.textContent = `${failure(e)} I couldn’t check whether you have it already.`;
    }
    go.disabled = false;
  };
  go.addEventListener('click', async () => {
    if (!picked || go.disabled) return;
    const { pressing } = picked;
    go.disabled = true;
    goLabel.textContent = 'Adding…';
    let before: number[] | null = picked.copies;
    try {
      // copies unknown (the check failed): read them now, so the new copy can be told from an old one.
      before ??= await ownedCopies(username, pressing.id);
      const instanceId = await addPressing(username, pressing.id, before, (m) => (owned.textContent = m));
      owned.textContent = 'Added. Opening it…';
      location.href = `${base}/${instanceId}`;
    } catch (e) {
      owned.textContent = failure(e);
      // Whatever happened at Discogs, the button says what a tap does now, and a copy that did arrive is said.
      if (picked?.pressing !== pressing) return;
      const copies = await ownedCopies(username, pressing.id).catch(() => null);
      if (picked?.pressing !== pressing) return;
      if (before && copies?.some((c) => !before.includes(c))) owned.textContent = 'It’s in your Discogs collection; your shelf shows it after the next sync.';
      picked.copies = copies;
      goLabel.textContent = copies?.length ? 'Add another copy' : 'Add to my shelf';
      go.disabled = false;
    }
  });

  // ---- Keys: ↑ ↓ move, Enter picks (Esc closes the dialog: the browser's own) ----
  for (const field of [box, filter]) {
    field.addEventListener('keydown', (e) => {
      const n = options().length;
      if (e.key === 'ArrowDown' && n) { e.preventDefault(); setActive((active + 1) % n); }
      else if (e.key === 'ArrowUp' && n) { e.preventDefault(); setActive(active <= 0 ? n - 1 : active - 1); }
      else if (e.key === 'Enter') {
        e.preventDefault();
        if (active >= 0) options()[active].click();
        else if (field === box && box.value.trim().length >= 3) { clearTimeout(timer); run(box.value.trim()); }
      }
    });
  }

  // ---- Scanning: the camera only on the button, and off again on a code, the button, closing, a hidden tab ----
  const scanBtn = $<HTMLButtonElement>('scan'), camera = $('camera'), video = $<HTMLVideoElement>('video');
  let stopScan: (() => void) | null = null;
  const cameraOff = () => {
    stopScan?.();
    stopScan = null;
    camera.hidden = true;
    scanBtn.setAttribute('aria-pressed', 'false');
  };
  scanBtn.hidden = !canScan();
  scanBtn.addEventListener('click', () => {
    if (stopScan) { cameraOff(); say(''); return; }
    showAlbums();
    camera.hidden = false;
    scanBtn.setAttribute('aria-pressed', 'true');
    say('Hold the barcode inside the frame.');
    stopScan = startScan(video, (code) => {
      cameraOff();
      navigator.vibrate?.(40);
      box.value = code;
      clearTimeout(timer);
      run(code);
    }, (e) => {
      cameraOff();
      const name = (e as { name?: string }).name;
      say(name === 'NotAllowedError' ? 'The camera isn’t allowed for this site. Type the barcode instead, or allow the camera in the browser’s settings.'
        : name === 'NotFoundError' || name === 'OverconstrainedError' ? 'No camera found. Type the barcode instead.'
        : name === 'ReaderError' ? 'The barcode reader didn’t load. Type the barcode instead, or try again.'
        : 'The camera didn’t start. Type the barcode instead.');
    });
  });
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden' && stopScan) { cameraOff(); say('The camera stopped while the page was hidden.'); } });
  box.addEventListener('input', () => { if (stopScan) cameraOff(); });

  // ---- Opening and closing ----
  const open = () => {
    if (dialog.open) return;
    dialog.showModal();
    box.focus();
  };
  openBtn.addEventListener('click', open);
  $('close').addEventListener('click', () => dialog.close());
  // A tap on the backdrop (outside the card) closes it, like Esc.
  dialog.addEventListener('click', (e) => { if (e.target === dialog) dialog.close(); });
  dialog.addEventListener('close', () => { cameraOff(); seq++; clearTimeout(timer); openBtn.focus({ preventScroll: true }); });
  if (new URLSearchParams(location.search).has('add')) open();
}
