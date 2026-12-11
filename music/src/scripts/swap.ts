// The album page's comments and note change in place (2026-12-10: posting a comment or saving the note reloaded the
// page, so the album stopped playing). A form in a [data-swap] block posts in the background, and a link in one that
// opens this page again (the note's Edit, and Cancel back to the note) loads in the background; the block is then
// replaced by its new version from the page the server answers with. If anything fails, the form posts and the link
// opens as usual. Scripts that set up a block listen for `swapped` (its new element as detail).

const swap = async (box: HTMLElement, url: string, init?: RequestInit) => {
  const res = await fetch(url, init);
  if (!res.ok || new URL(res.url).pathname !== location.pathname) throw new Error('not this page');
  const next = new DOMParser().parseFromString(await res.text(), 'text/html').getElementById(box.id);
  if (!next) throw new Error('no such block');
  const known = new Set([...box.querySelectorAll('[id]')].map((el) => el.id));
  box.replaceWith(next);
  document.dispatchEvent(new CustomEvent('swapped', { detail: next }));
  // Where the reader carries on: the field that asks for it (the note's editor, a comment that wasn't accepted), the
  // comment just posted, or the block.
  const target = next.querySelector<HTMLElement>('[autofocus], [aria-describedby$="-error"]')
    ?? [...next.querySelectorAll<HTMLElement>('[data-comment]')].find((el) => !known.has(el.id))
    ?? next;
  if (!target.matches('a[href], button, input, textarea, select, [tabindex]')) target.tabIndex = -1;
  target.focus({ preventScroll: true });
  target.scrollIntoView({ block: 'nearest', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' });
};

document.addEventListener('submit', (e) => {
  const form = e.target as HTMLFormElement;
  const box = form.closest<HTMLElement>('[data-swap][id]');
  // Attributes, not form.action / form.method: the comment forms have a field named "action", which hides the property.
  if (!box || e.defaultPrevented || form.getAttribute('method')?.toLowerCase() !== 'post') return;
  e.preventDefault();
  const url = new URL(form.getAttribute('action') ?? '', location.href).href;
  swap(box, url, { method: 'POST', body: new FormData(form, e.submitter) }).catch(() => HTMLFormElement.prototype.submit.call(form));
});

document.addEventListener('click', (e) => {
  const link = (e.target as Element).closest?.<HTMLAnchorElement>('a[href]');
  const box = link?.closest<HTMLElement>('[data-swap][id]');
  if (!link || !box || e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || link.target) return;
  const url = new URL(link.href);
  // This page with a query (Edit: ?note), or this page at this block (Cancel); a jump elsewhere on the page stays a jump.
  if (url.origin !== location.origin || url.pathname !== location.pathname || (!url.search && url.hash !== `#${box.id}`)) return;
  e.preventDefault();
  swap(box, url.href).catch(() => { location.href = link.href; });
});
