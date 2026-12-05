// A form sent to the server shows it's working until the next page arrives (user 2026-12-04, from Emil Kowalski's
// "show a loading state on submit"): the button that sent it is disabled and marked busy, and `data-busy` on it swaps
// its label ("Saving…"). Forms a script sends itself (it calls preventDefault) are left alone. On every page (Layout).

document.addEventListener('submit', (e) => {
  const form = e.target as HTMLFormElement, sender = (e as SubmitEvent).submitter;
  // After the browser has read the form: disabled earlier, the button's own name=value (Save vs Revert all) would be
  // left out. Checked then too, so a script that cancels the submit later still wins.
  setTimeout(() => {
    if (e.defaultPrevented) return;
    // The button that sent it, and the form's `data-busy` one: Enter in a field sends through a hidden default button
    // (the editor's), and the visible Save should still say "Saving…".
    const buttons = new Set([sender, ...form.querySelectorAll('button[data-busy]')]);
    for (const button of buttons) {
      if (!(button instanceof HTMLButtonElement)) continue;
      button.disabled = true;
      button.setAttribute('aria-busy', 'true');
      if (button.dataset.busy) { button.dataset.label = button.textContent ?? ''; button.textContent = button.dataset.busy; }
    }
  });
});

// Back on this page from the next one (the browser's back/forward cache): ready again.
addEventListener('pageshow', (e) => {
  if (!e.persisted) return;
  for (const button of document.querySelectorAll<HTMLButtonElement>('button[aria-busy="true"]')) {
    button.disabled = false;
    button.removeAttribute('aria-busy');
    if (button.dataset.label !== undefined) { button.textContent = button.dataset.label; delete button.dataset.label; }
  }
});
