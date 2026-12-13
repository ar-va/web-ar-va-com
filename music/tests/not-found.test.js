import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ownWay, backWay, notFoundTracks, nearest } from '../src/lib/not-found.ts';

const here = new URL('https://music.ar-va.com/arabor/999');

test('ownWay: the visitor’s shelf, the settings to set it up, or where to ask for one', () => {
  assert.deepEqual(ownWay('Ar bor'), { title: 'Your shelf', href: '/Ar%20bor' });
  assert.deepEqual(ownWay(''), { title: 'Set up your shelf', href: '/settings/shelf' });
  assert.deepEqual(ownWay(null), { title: 'Ask for a shelf of your own', href: '/settings/shelf' });
});

test('backWay: only another page of this site', () => {
  assert.deepEqual(backWay('https://music.ar-va.com/arabor?view=list#all-records', here), { title: 'Back to the last page', href: '/arabor?view=list#all-records' });
  assert.equal(backWay('https://example.com/arabor', here), null);
  assert.equal(backWay('https://music.ar-va.com/arabor/999', here), null);
  assert.equal(backWay(null, here), null);
  assert.equal(backWay('not a url', here), null);
  // a path starting with // would be read as another site's address
  assert.equal(backWay('https://music.ar-va.com//evil.example/x', here), null);
});

test('notFoundTracks: the page’s ways, back, All shelves on side A; the visitor’s own on side B', () => {
  const t = notFoundTracks([{ title: 'Artur’s shelf', href: '/arabor' }], { title: 'Back to the last page', href: '/maya' }, ownWay(null));
  assert.deepEqual(t.a.map((x) => [x.position, x.title, x.href]), [['A1', 'Artur’s shelf', '/arabor'], ['A2', 'Back to the last page', '/maya'], ['A3', 'All shelves', '/']]);
  assert.deepEqual(t.b.map((x) => [x.position, x.title, x.href]), [['B1', 'Ask for a shelf of your own', '/settings/shelf']]);
});

test('notFoundTracks: no address twice', () => {
  // came from the shelves page; a collector on their own missing record
  const t = notFoundTracks([{ title: 'Artur’s shelf', href: '/arabor' }], { title: 'Back to the last page', href: '/' }, ownWay('arabor'));
  assert.deepEqual(t.a.map((x) => x.href), ['/arabor', '/']);
  // back to an address that has a name keeps the name
  assert.deepEqual(t.a.map((x) => x.title), ['Artur’s shelf', 'All shelves']);
  assert.deepEqual(t.b, []);
});

test('nearest: a typo of a known address, within two letters and a third of its length', () => {
  const ways = [{ title: 'Settings', href: '/settings' }, { title: 'Artur’s shelf', href: '/arabor' }, { title: 'Ana’s shelf', href: '/Ana%20Lu' }];
  assert.deepEqual(nearest('settngs', ways), ways[0]);
  assert.deepEqual(nearest('ARBOR', ways), ways[1]);
  assert.deepEqual(nearest('ana lou', ways), ways[2]);
  assert.equal(nearest('about', ways), null);
  // too short to tell a typo from another word
  assert.equal(nearest('ab', [{ title: 'x', href: '/ax' }]), null);
  // the closest wins
  assert.deepEqual(nearest('arabo', [{ title: 'far', href: '/arbx' }, ...ways]), ways[1]);
});

test('notFoundTracks: back to your own shelf keeps its name, on side B', () => {
  const t = notFoundTracks([], { title: 'Back to the last page', href: '/arabor' }, ownWay('arabor'));
  assert.deepEqual(t.a.map((x) => x.title), ['All shelves']);
  assert.deepEqual(t.b.map((x) => [x.title, x.href]), [['Your shelf', '/arabor']]);
});

test('nearest: a long junk address costs next to nothing (a Worker has 10 ms)', () => {
  const ways = Array.from({ length: 60 }, (_, i) => ({ title: `${i}`, href: `/shelf${i}x` }));
  const typed = 'a'.repeat(16000);
  // The fastest of five: the whole suite runs files in parallel, which slowed a single run to 4.7 ms once; the slow
  // version this guards against took 39 ms every time.
  let best = Infinity;
  for (let i = 0; i < 5; i++) {
    const start = performance.now();
    assert.equal(nearest(typed, ways), null);
    best = Math.min(best, performance.now() - start);
  }
  assert.ok(best < 3, `took ${best.toFixed(1)} ms`);
});
