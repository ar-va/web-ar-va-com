// node --test shared/tests/ (Node ≥ 22.18 runs the .ts module directly)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash, createHmac } from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import {
  verifyTelegramLogin, vinylWear, oauthHeader, signablePath, seal, unseal, toShelfRecord, toReleaseDetail, shelfView, formatReleased, safeReturnPath, siteDomain, loginHref, vinylColor, vinylPick, safeVinyl, timeLeft, popularTracks, withMatchLinks, toCsv, safeDay, playCount, addedNeedsDate, telegramAuthUrl, tracklistToText, textToTracklist, safeStreamingUrl, activeLink, youtubeId, toolbarOpacity,
  barcodeOf, albumRows, toPressing,
} from '../lib/lib.ts';

const BOT = '123:test-bot-token';
function signed(fields, token = BOT) {
  const check = Object.keys(fields).sort().map((k) => `${k}=${fields[k]}`).join('\n');
  const hash = createHmac('sha256', createHash('sha256').update(token).digest()).update(check).digest('hex');
  return new URLSearchParams({ ...fields, hash });
}

test('Telegram login: valid, tampered, stale, wrong bot', async () => {
  const now = 1_800_000_000;
  const fields = { id: '42', first_name: 'Ada', last_name: 'L', username: 'ada', photo_url: 'https://t.me/i/a.jpg', auth_date: String(now - 60) };
  const p = signed(fields);
  p.set('return', '/arabor/1'); // our own parameter on the auth URL must not break the check
  assert.deepEqual(await verifyTelegramLogin(p, BOT, now), { id: 42, name: 'Ada L', username: 'ada', photoUrl: 'https://t.me/i/a.jpg' });

  const tampered = signed(fields);
  tampered.set('id', '43');
  assert.equal(await verifyTelegramLogin(tampered, BOT, now), null);
  assert.equal(await verifyTelegramLogin(signed({ ...fields, auth_date: String(now - 90_000) }), BOT, now), null);
  assert.equal(await verifyTelegramLogin(signed(fields, 'other'), BOT, now), null);
  assert.equal(await verifyTelegramLogin(signed(fields), '', now), null);
  const noPhoto = await verifyTelegramLogin(signed({ id: '7', username: 'x', auth_date: String(now), photo_url: 'javascript:alert(1)' }), BOT, now);
  assert.deepEqual(noPhoto, { id: 7, name: 'x', username: 'x', photoUrl: null });
});

test('OAuth HMAC-SHA1 matches the OAuth 1.0 spec example', async () => {
  // https://oauth.net/core/1.0/#sig_base_example
  const h = await oauthHeader('GET', 'http://photos.example.net/photos?file=vacation.jpg&size=original',
    { key: 'dpf43f3p2l4k3l03', secret: 'kd94hf93k423kf44' }, { key: 'nnch734d00sl2jdk', secret: 'pfkkdhi9sl3r4s00' }, {}, 1191242096, 'kllo9940pd9333jh');
  assert.match(h, /oauth_signature="tR3%2BTy81lMeYAr%2FFid0kMTYa%2FWM%3D"/);
  assert.match(h, /oauth_signature_method="HMAC-SHA1"/);
  assert.doesNotMatch(h, /kd94hf93k423kf44|pfkkdhi9sl3r4s00/); // no secret leaves the server
});

test('only own collection, identity and public release data can be signed', () => {
  assert.equal(signablePath('/users/arabor/collection/folders/0/releases?per_page=100&page=2', 'arabor'), 'https://api.discogs.com/users/arabor/collection/folders/0/releases?per_page=100&page=2');
  assert.ok(signablePath('/users/arabor/collection/fields', 'arabor'));
  assert.ok(signablePath('/oauth/identity', null));
  assert.ok(signablePath('/releases/37956252', null));
  for (const bad of ['/users/someone/collection/fields', '/users/arabor/collection/folders/0/releases/1/instances/2', '/marketplace/orders',
    'https://evil.example/releases/1', '//evil.example/releases/1', '/users/someone/wants', '/users/arabor/wants/1', '/releases/1/rating/x']) {
    assert.equal(signablePath(bad, 'arabor'), null, bad);
  }
  assert.equal(signablePath('/users/arabor/collection/fields', null), null);
  // The owner's own wantlist (the wishlist), with its pages.
  assert.equal(signablePath('/users/arabor/wants?per_page=100&page=2', 'arabor'), 'https://api.discogs.com/users/arabor/wants?per_page=100&page=2');
});

test('signablePath: search, versions, one collection release; POST only to folder 1', () => {
  const api = 'https://api.discogs.com';
  assert.equal(signablePath('/database/search?q=kind&type=master', 'arabor'), `${api}/database/search?q=kind&type=master`);
  assert.equal(signablePath('/masters/5460/versions?format=Vinyl&page=2', 'arabor'), `${api}/masters/5460/versions?format=Vinyl&page=2`);
  assert.equal(signablePath('/users/arabor/collection/releases/2003', 'arabor'), `${api}/users/arabor/collection/releases/2003`);
  assert.equal(signablePath('/users/arabor/collection/folders/1/releases/2003', 'arabor', 'POST'), `${api}/users/arabor/collection/folders/1/releases/2003`);
  // Reading is GET; the one write is adding to folder 1, the owner's own.
  assert.equal(signablePath('/users/arabor/collection/folders/1/releases/2003', 'arabor'), null);
  for (const bad of ['/users/arabor/collection/folders/0/releases/2003', '/users/other/collection/folders/1/releases/2003', '/database/search?q=x',
    '/users/arabor/collection/folders/1/releases/2003/instances/1', '/users/arabor/wants', '/releases/2003']) {
    assert.equal(signablePath(bad, 'arabor', 'POST'), null, bad);
  }
  assert.equal(signablePath('/users/arabor/collection/folders/1/releases/2003', null, 'POST'), null);
  assert.equal(signablePath('/users/other/collection/releases/2003', 'arabor'), null);
});

test('barcodeOf: 8 to 14 digits once spaces and dashes go, else null', () => {
  assert.equal(barcodeOf('0 74646 93622 5'), '074646936225');
  assert.equal(barcodeOf('5-099749-534728'), '5099749534728');
  assert.equal(barcodeOf('12345678'), '12345678');
  for (const bad of ['CL 1355', '1234567', '123456789012345', 'kind of blue', '']) assert.equal(barcodeOf(bad), null, bad);
});

test('albumRows: each album once (the album result\'s details), a release without a master as itself, at most max', () => {
  const rows = albumRows(
    [{ id: 5460, title: 'Miles Davis - Kind Of Blue', year: '1959', thumb: 'https://i.discogs.com/a.jpg' }, { id: 5460, title: 'Miles Davis - Kind Of Blue' }],
    [{ id: 1, master_id: 5460, title: 'x - y' }, { id: 2, master_id: 0, title: 'Nirvana (2) - B - Side', thumb: 'https://st.discogs.com/spacer.gif' }],
  );
  assert.deepEqual(rows, [
    { kind: 'master', id: 5460, title: 'Kind Of Blue', artist: 'Miles Davis', year: '1959', thumb: 'https://i.discogs.com/a.jpg' },
    { kind: 'release', id: 2, title: 'B - Side', artist: 'Nirvana', year: '', thumb: null },
  ]);
  assert.equal(albumRows(Array.from({ length: 12 }, (_, i) => ({ id: i + 1, title: `A - ${i}` })), [], 10).length, 10);
  assert.deepEqual(albumRows(undefined, null), []);
});

// User 2026-12-10: "Travis Scott" listed only other artists, "Astroworld" nothing. Discogs' album search with
// format=Vinyl leaves out albums whose main release isn't vinyl, and their vinyl pressings were dropped for having an album.
test('albumRows: vinyl pressings bring in their album, in the order Discogs found them, before the other albums', () => {
  const pressings = [
    { id: 11, master_id: 900, title: 'Travis Scott - Astroworld', year: '2023', thumb: 'https://i.discogs.com/a.jpg' },
    { id: 12, master_id: 900, title: 'Travis Scott - Astroworld', year: '2018' },
    { id: 13, master_id: 901, title: 'Travis Scott - Rodeo', year: '2015', thumb: 'https://i.discogs.com/r.jpg' },
  ];
  assert.deepEqual(albumRows([], pressings), [
    { kind: 'master', id: 900, title: 'Astroworld', artist: 'Travis Scott', year: '2018', thumb: 'https://i.discogs.com/a.jpg' },
    { kind: 'master', id: 901, title: 'Rodeo', artist: 'Travis Scott', year: '2015', thumb: 'https://i.discogs.com/r.jpg' },
  ]);
  const rows = albumRows([{ id: 100, title: 'Randy Travis - Always & Forever', year: '1987' }, { id: 901, title: 'Travis Scott - Rodeo', year: '2015' }], pressings);
  assert.deepEqual(rows.map((r) => r.id), [900, 901, 100]);
});

test('toPressing: a version or a search result → one line of year, country, label, catalogue number', () => {
  assert.deepEqual(toPressing({ id: 2003, title: 'Kind Of Blue', released: '1959', country: 'US', label: 'Columbia', catno: 'CL 1355', format: 'LP, Album, Mono', thumb: 'https://i.discogs.com/t.jpg' }), {
    id: 2003, title: 'Kind Of Blue', line: '1959 · US · Columbia · CL 1355', format: 'LP, Album, Mono', thumb: 'https://i.discogs.com/t.jpg',
  });
  // Search results: year, label and format as lists; "Vinyl" itself goes, empty and "none" parts are skipped.
  assert.deepEqual(toPressing({ id: 7, title: 'Miles Davis - Kind Of Blue', year: '1997', country: '', label: ['Columbia', 'Legacy'], catno: 'none', format: ['Vinyl', 'LP', 'Album', 'Reissue'], thumb: 'http://evil/t.jpg' }), {
    id: 7, title: 'Miles Davis - Kind Of Blue', line: '1997 · Columbia', format: 'LP, Album, Reissue', thumb: null,
  });
  assert.equal(toPressing({ id: 8, released: '0' }).line, '');
});

test('seal/unseal round trip; another key cannot open it', async () => {
  const sealed = await seal('{"key":"a","secret":"b"}', 'k1');
  assert.notEqual(sealed, await seal('{"key":"a","secret":"b"}', 'k1'));
  assert.equal(await unseal(sealed, 'k1'), '{"key":"a","secret":"b"}');
  await assert.rejects(unseal(sealed, 'k2'));
});

test('collection item → shelf record keeps only public fields, in Discogs order', () => {
  const item = {
    id: 37956252, instance_id: 99, date_added: '2026-10-14T21:19:56-07:00', rating: 5,
    notes: [{ field_id: 1, value: 'Mint (M)' }, { field_id: 3, value: 'Bought used.' }, { field_id: 4, value: '2026-10-14' }, { field_id: 5, value: '45 CAD' }],
    basic_information: {
      master_id: 939598, title: '★ (Blackstar)', year: 2026, cover_image: 'https://i.discogs.com/x.jpeg',
      artists: [{ name: 'Freddie Gibbs', anv: '', join: '&' }, { name: 'The Alchemist (2)', anv: 'Alchemist', join: '' }],
      labels: [{ name: 'Parlophone' }, { name: 'ISO Records' }, { name: 'Parlophone' }],
      formats: [{ name: 'Vinyl', qty: '2', descriptions: ['LP', 'Album'] }],
      genres: ['Jazz', 'Rock'], styles: ['Art Rock', 'Jazz'],
    },
  };
  const fields = [
    { id: 1, name: 'Media Condition', position: 1, public: true },
    { id: 3, name: 'Notes', position: 3, public: true },
    { id: 4, name: 'Purchased Date', position: 2, public: true },
    { id: 5, name: 'Price', position: 4, public: false },
  ];
  const r = toShelfRecord(item, fields);
  assert.equal(r.artist, 'Freddie Gibbs & Alchemist');
  assert.equal(r.labels, 'Parlophone, ISO Records');
  assert.equal(r.format, '2×Vinyl, LP, Album');
  assert.deepEqual(r.genres, ['Jazz', 'Rock']);
  assert.deepEqual(r.styles, ['Art Rock', 'Jazz']);
  assert.deepEqual(r.fields, [
    { name: 'Media Condition', value: 'Mint (M)' },
    { name: 'Purchased Date', value: '2026-10-14' },
    { name: 'Notes', value: 'Bought used.' },
  ]);
  assert.equal(toShelfRecord({ ...item, basic_information: { ...item.basic_information, cover_image: 'https://s.discogs.com/images/spacer.gif' } }, []).cover, null);
  assert.equal(toShelfRecord({ ...item, basic_information: { ...item.basic_information, cover_image: 'javascript:alert(1)' } }, []).cover, null);
  // A wantlist item's notes are text, not the collection's list of fields (the first live wantlist sync failed on it).
  assert.deepEqual(toShelfRecord({ ...item, notes: 'the red pressing' }, fields).fields, []);
  // Wrong types from a tampered upload are stored as text / lists of text, so no page that shows the record crashes.
  const odd = toShelfRecord({ ...item, date_added: 20260101, basic_information: { ...item.basic_information, title: { x: 1 }, genres: 'Rock', styles: [1, 'Jazz'] } }, []);
  assert.deepEqual([odd.title, odd.added, odd.genres, odd.styles], ['', '20260101', [], ['Jazz']]);
  assert.equal(shelfView(odd, null, {}).trackCount, 0);
});

test('release detail and dates', () => {
  const d = toReleaseDetail({ id: 1, released: '2026-07-24', year: 2026, country: 'Germany',
    tracklist: [{ position: '', title: 'Side A', duration: '', type_: 'heading' }, { position: 'A1', title: '★', duration: '9:57', type_: 'track' }] }, 2016);
  assert.equal(d.originalYear, 2016);
  assert.equal(d.uri, 'https://www.discogs.com/release/1');
  assert.equal(toReleaseDetail({ id: 2, uri: 'javascript:alert(1)' }, null).uri, 'https://www.discogs.com/release/2');
  assert.equal(toReleaseDetail({ id: 3, uri: 'https://www.discogs.com/release/3-X' }, null).uri, 'https://www.discogs.com/release/3-X');
  assert.deepEqual(d.tracklist.map((t) => t.heading), [true, false]);
  assert.equal(formatReleased('2026-07-24'), 'Jul 24, 2026');
  assert.equal(formatReleased('1977-00-00'), '1977');
  assert.equal(formatReleased('1977-03'), 'Mar 1977');
  assert.equal(formatReleased(null), null);
});

test('return paths and music paths', () => {
  const h = 'music.ar-va.com';
  assert.equal(safeReturnPath('/arabor/1#comments', h), '/arabor/1#comments');
  assert.equal(safeReturnPath('https://ar-va.com/blog/x#comments', h), 'https://ar-va.com/blog/x#comments');
  assert.equal(safeReturnPath('https://music.ar-va.com/arabor', 'ar-va.com'), 'https://music.ar-va.com/arabor');
  // Browsers delete tabs and line breaks from addresses: "/\t/evil.com" would become "//evil.com".
  for (const bad of ['//evil.com', '/\\evil.com', '/\t/evil.com', '/\n/evil.com', '/ /evil.com', 'https://evil.com', 'https://ar-va.com.evil.com/', 'https://evilar-va.com/', 'javascript:alert(1)', '', null]) {
    assert.equal(safeReturnPath(bad, h), '/', String(bad));
  }
  assert.equal(siteDomain('music.ar-va.com'), 'ar-va.com');
  assert.equal(siteDomain('ar-va.com'), 'ar-va.com');
  // login always on the main site, returning to the visitor's page
  assert.equal(loginHref(new URL('https://music.ar-va.com/arabor/1?x=1')), 'https://ar-va.com/login?return=' + encodeURIComponent('https://music.ar-va.com/arabor/1?x=1'));
  assert.equal(loginHref(new URL('http://music.localhost:4321/settings')), 'http://localhost:4321/login?return=' + encodeURIComponent('http://music.localhost:4321/settings'));
  assert.equal(loginHref(new URL('https://ar-va.com/_server-islands/x'), 'https://ar-va.com/blog/a#comments'), 'https://ar-va.com/login?return=' + encodeURIComponent('https://ar-va.com/blog/a#comments'));
});

test('vinyl colour from the format note', () => {
  assert.equal(vinylColor('180 Gram'), null);
  assert.equal(vinylColor('Red [Opaque Apple], 10th Anniversary Edition'), '#c62f34');
  assert.equal(vinylColor('Forest Green, Alternate Cover'), '#1f5f3a');
  assert.equal(vinylColor('White'), '#ece9e2');
  assert.equal(vinylColor('Milky Clear, Art Card'), '#ece9e2a6');
  // the edit page's pick: swatch, custom, see-through; nothing unsafe reaches the style attribute
  assert.equal(vinylPick('#c62f34', '#000000', false), '#c62f34');
  assert.equal(vinylPick('#c62f34', '#000000', true), '#c62f34a6');
  assert.equal(vinylPick('custom', '#12AB34', false), '#12ab34');
  assert.equal(vinylPick('#d8dde673', '', true), '#d8dde673');
  assert.equal(vinylPick('red; background:url(x)', '', false), '');
  assert.equal(safeVinyl('#fff'), null);
  assert.equal(vinylColor('Clear'), '#d8dde673');
  assert.equal(vinylColor('Pink Translucent [Vodka Sauce]'), '#ec74a8a6');
  assert.equal(vinylColor('Blue Sunset Labels, Gatefold'), null);
  assert.equal(vinylColor(''), null);
});

test('tracklist text round trip and streaming links', () => {
  const tracks = [{ position: '', title: 'Side A', duration: '', heading: true }, { position: 'A1', title: 'Lazarus', duration: '6:22', heading: false }, { position: 'A2', title: 'Untimed', duration: '', heading: false }];
  assert.equal(tracklistToText(tracks), '## Side A\nA1 | Lazarus | 6:22\nA2 | Untimed');
  assert.deepEqual(textToTracklist(tracklistToText(tracks)), tracks);
  assert.deepEqual(textToTracklist('Intro | 1:05\nJust a title\n\nB1 | A | B | 3:00'), [
    { position: '', title: 'Intro', duration: '1:05', heading: false },
    { position: '', title: 'Just a title', duration: '', heading: false },
    { position: 'B1', title: 'A | B', duration: '3:00', heading: false },
  ]);
  assert.equal(safeStreamingUrl(' https://open.spotify.com/album/abc ', 'spotify'), 'https://open.spotify.com/album/abc');
  assert.equal(safeStreamingUrl('https://evil.example/album', 'spotify'), null);
  assert.equal(safeStreamingUrl('javascript:alert(1)', 'apple'), null);
  assert.equal(safeStreamingUrl('http://music.apple.com/x', 'apple'), null);
  assert.ok(safeStreamingUrl('https://music.youtube.com/playlist?list=x', 'youtube'));
});

test('owner edits override Discogs key by key', async () => {
  const { recordDefaults, recordValues, shelfView, displayDate } = await import('../lib/lib.ts');
  const r = { instanceId: 1, releaseId: 2, masterId: 3, artist: 'David Bowie', title: '★', year: 2026, cover: null, labels: 'ISO', format: 'Vinyl, LP', genres: ['Jazz', 'Rock'], styles: ['Art Rock'], added: '2026-10-14T00:00:00-07:00', rating: 0, fields: [{ name: 'Notes', value: 'Gift' }] };
  const d = { released: '2026-07-24', originalYear: 2016, firstReleased: '2016-01-08', country: 'Germany', tracklist: [{ position: 'A1', title: 'Blackstar', duration: '9:57', heading: false }], uri: 'https://www.discogs.com/release/2' };
  const defaults = recordDefaults(r, d);
  assert.equal(defaults.released, '2016-01-08');
  assert.equal(defaults.tracklist, 'A1 | Blackstar | 9:57');
  assert.equal(defaults['field:Notes'], 'Gift');
  const v = recordValues(defaults, { title: 'Blackstar', 'field:Gone': 'x', spotify: 'https://open.spotify.com/album/1' });
  assert.equal(v.title, 'Blackstar');
  assert.equal(v.artist, 'David Bowie');
  assert.equal(v['field:Gone'], undefined);
  assert.equal(displayDate('2016-01-08'), 'Jan 8, 2016');
  assert.equal(displayDate('around 1975'), 'around 1975');
  const s = shelfView(r, d, { genre: 'Jazz, Art Rock', released: 'January 1975' });
  assert.deepEqual(s.genres, ['Jazz', 'Art Rock']);
  assert.equal(s.releasedYear, 1975);
  assert.equal(s.released, 'January 1975');
  assert.equal(s.trackCount, 1);
  assert.deepEqual(shelfView(r, d, { spotify: 'https://open.spotify.com/album/x' }).links, { spotify: 'https://open.spotify.com/album/x', apple: '', youtube: '' });
  assert.equal(shelfView(r, null, {}).releasedYear, null);
  assert.deepEqual(shelfView({ ...r, genres: ['Folk, World, & Country', 'Rock'] }, null, {}).genres, ['Folk, World, & Country', 'Rock']);
});

test('tracklist: per-track links, side headings, shelf names', async () => {
  const { textToTracklist, tracklistToText, withSideHeadings, checkShelfName } = await import('../lib/lib.ts');
  const shelfName = (v) => checkShelfName(v).name ?? null;
  const tracks = textToTracklist('A1 | Lazarus | 6:22 | https://open.spotify.com/track/1 https://music.apple.com/x/song/2 https://evil.example/3\nA2 | Dollar Days | https://music.youtube.com/watch?v=4');
  assert.deepEqual(tracks[0].links, { spotify: 'https://open.spotify.com/track/1', apple: 'https://music.apple.com/x/song/2' });
  assert.equal(tracks[0].duration, '6:22');
  assert.deepEqual(tracks[1], { position: 'A2', title: 'Dollar Days', duration: '', heading: false, links: { youtube: 'https://music.youtube.com/watch?v=4' } });
  assert.deepEqual(textToTracklist(tracklistToText(tracks)), tracks);

  const t = (position) => ({ position, title: position, duration: '', heading: false });
  const two = withSideHeadings([t('A1'), t('A2'), t('B1')]);
  assert.deepEqual(two.map((x) => (x.heading ? `# ${x.title}` : x.position)), ['# Side A', '1', '2', '# Side B', '1']);
  const four = withSideHeadings([t('A1'), t('B1'), t('C1'), t('D1')]);
  assert.deepEqual(four.filter((x) => x.heading).map((x) => x.title), ['Disc 1, Side A', 'Disc 1, Side B', 'Disc 2, Side C', 'Disc 2, Side D']);
  assert.deepEqual(withSideHeadings([t('1'), t('2')]).map((x) => x.position), ['1', '2']);
  assert.equal(withSideHeadings([t('A1'), t('A2')]).length, 2);
  const own = [{ position: '', title: 'Part one', duration: '', heading: true }, t('A1'), t('B1')];
  assert.deepEqual(withSideHeadings(own), own);

  assert.equal(shelfName(' Artur '), 'artur');
  assert.equal(shelfName('a-r-t'), 'a-r-t');
  for (const bad of ['ab', '-ab', 'ab-', 'a--b', '1234', 'settings', 'Login', 'export', 'a b', 'ar.va', 'x'.repeat(31), '']) assert.equal(shelfName(bad), null, bad);
});

test('comment links and notifications', async () => {
  const { linkify, commentNotices } = await import('../lib/lib.ts');
  assert.deepEqual(linkify('see https://ar-va.com/blog/x, and http://a.b/c?d=1.'), [
    { text: 'see ' }, { url: 'https://ar-va.com/blog/x' }, { text: ', and ' }, { url: 'http://a.b/c?d=1' }, { text: '.' }]);
  assert.deepEqual(linkify('javascript:alert(1) no links'), [{ text: 'javascript:alert(1) no links' }]);

  const base = { authorId: 1, authorName: 'Ann <b>', ownerId: 9, parentAuthorId: null, title: 'Blackstar & co', body: 'Nice <i>', url: 'https://music.ar-va.com/a/1#comment-5' };
  const owner = commentNotices(base);
  assert.equal(owner.length, 1);
  assert.equal(owner[0].userId, 9);
  assert.match(owner[0].text, /^<b>Ann &lt;b&gt;<\/b> commented on <b>Blackstar &amp; co<\/b>:\n\nNice &lt;i&gt;\n\n<a href="https:\/\/music\.ar-va\.com\/a\/1#comment-5">/);
  assert.deepEqual(commentNotices({ ...base, authorId: 9 }), []); // own shelf: nobody
  const reply = commentNotices({ ...base, parentAuthorId: 4 });
  assert.deepEqual(reply.map((n) => [n.userId, n.text.includes('replied to your comment')]), [[4, true], [9, false]]);
  assert.deepEqual(reply.map((n) => n.kind), ['reply', 'place-reply']); // saved for the bell
  assert.equal(owner[0].kind, 'comment');
  assert.deepEqual(commentNotices({ ...base, parentAuthorId: 9 }).map((n) => n.userId), [9]); // owner replied to: one message
  assert.deepEqual(commentNotices({ ...base, ownerId: null }), []);
});

test('streaming matches, cover sources, gallery', async () => {
  const { pickAlbum, normalizeName, withMatchLinks, safeCoverUrl, gallery, recordDefaults, shelfView, streamingSearch } = await import('../lib/lib.ts');
  assert.equal(normalizeName('Sherane A.K.A Master Splinter’s Daughter'), normalizeName('Sherane a.k.A Master Splinter\'s Daughter'));
  assert.equal(normalizeName('good kid, m.A.A.d city (Deluxe Version)'), 'good kid m a a d city');
  assert.equal(normalizeName('Ночь'), 'ночь');
  const c = (title, artist = 'Kendrick Lamar') => ({ title, artist });
  assert.equal(pickAlbum([c('good kid, m.A.A.d city (Deluxe Version)'), c('good kid, m.A.A.d city'), c('DAMN.')], 'Kendrick Lamar', 'Good Kid, M.A.A.D City').title, 'good kid, m.A.A.d city');
  assert.equal(pickAlbum([c('good kid, m.A.A.d city (Deluxe Version)')], 'Kendrick Lamar', 'Good Kid, M.A.A.D City').title, 'good kid, m.A.A.d city (Deluxe Version)');
  assert.equal(pickAlbum([c('Good Kid, M.A.A.D City', 'Someone Else')], 'Kendrick Lamar', 'Good Kid, M.A.A.D City'), null);
  assert.equal(pickAlbum([c('Mr. Morale')], 'Kendrick Lamar', 'Good Kid, M.A.A.D City'), null);
  assert.equal(pickAlbum([c('Alfredo', 'Freddie Gibbs & The Alchemist'), c('Alfredo 2', 'Freddie Gibbs & The Alchemist')], 'Freddie Gibbs & The Alchemist', 'Alfredo II').title, 'Alfredo 2');
  assert.equal(pickAlbum([c('★ - Single', 'David Bowie'), c('Blackstar', 'David Bowie')], 'David Bowie', '★ (Blackstar)').title, 'Blackstar');
  assert.equal(normalizeName('I Robot vi'), 'i robot 6');
  assert.equal(pickAlbum([c('Unlocked', 'Denzel Curry & Kenny Beats')], 'Denzel Curry X Kenny Beats', 'Unlocked').title, 'Unlocked');
  assert.equal(pickAlbum([c('At Newport', 'Louis Armstrong & Eddie Condon')], 'Louis Armstrong And Eddie Condon', 'At Newport').title, 'At Newport');
  const { firstArtist } = await import('../lib/lib.ts');
  assert.equal(firstArtist('Louis Armstrong And Eddie Condon'), 'Louis Armstrong');
  assert.equal(firstArtist('Bernstein Conducts Tchaikovsky, New York Philharmonic'), 'Bernstein Conducts Tchaikovsky');
  assert.equal(firstArtist('Denzel Curry X Kenny Beats'), 'Denzel Curry');

  const m = { apple: { url: 'https://music.apple.com/us/album/1', artwork: 'https://is1-ssl.mzstatic.com/x/1200x1200bb.jpg', tracks: [{ title: 'Sherane a.k.A Master Splinter’s Daughter', url: 'https://music.apple.com/t1' }] },
    spotify: { url: 'https://open.spotify.com/album/s', tracks: [{ title: "Sherane a.k.a Master Splinter's Daughter", url: 'https://open.spotify.com/track/s1' }] } };
  const tracks = [{ position: 'A1', title: "Sherane A.K.A Master Splinter's Daughter", duration: '', heading: false }, { position: 'A2', title: 'Other', duration: '', heading: false, links: { apple: 'https://music.apple.com/mine' } }];
  const linked = withMatchLinks(tracks, m);
  assert.deepEqual(linked[0].links, { apple: 'https://music.apple.com/t1', spotify: 'https://open.spotify.com/track/s1' });
  assert.deepEqual(linked[1].links, { apple: 'https://music.apple.com/mine' });

  assert.ok(safeCoverUrl('https://is3-ssl.mzstatic.com/image/x.jpg'));
  assert.ok(safeCoverUrl('https://i.discogs.com/abc.jpeg'));
  for (const ok of ['https://i.scdn.co/image/ab67', 'https://lh3.googleusercontent.com/x=w544', 'https://i.ytimg.com/vi/x/hq.jpg']) assert.ok(safeCoverUrl(ok), ok);
  for (const bad of ['https://evil.example/x.jpg', 'http://i.discogs.com/x', 'javascript:alert(1)', '', null]) assert.equal(safeCoverUrl(bad), null);

  assert.deepEqual(gallery('https://i.discogs.com/c', 'https://i.discogs.com/c', ['https://i.discogs.com/p1', 'https://i.discogs.com/p2']), ['https://i.discogs.com/c', 'https://i.discogs.com/p2']);
  assert.deepEqual(gallery('https://is1-ssl.mzstatic.com/a', 'https://i.discogs.com/c', ['https://i.discogs.com/p1', 'https://i.discogs.com/p2']), ['https://is1-ssl.mzstatic.com/a', 'https://i.discogs.com/p1', 'https://i.discogs.com/p2']);

  const r = { instanceId: 1, releaseId: 2, masterId: 0, artist: 'Kendrick Lamar', title: 'Good Kid', year: 2022, cover: 'https://i.discogs.com/c', labels: '', format: '', genres: [], styles: [], added: '2024-12-21T00:00:00-08:00', rating: 0, fields: [] };
  const d = { released: null, originalYear: 2012, country: null, tracklist: tracks, uri: 'https://www.discogs.com/release/2' };
  const defaults = recordDefaults(r, d, m);
  assert.equal(defaults.apple, 'https://music.apple.com/us/album/1');
  assert.match(defaults.tracklist, /https:\/\/open\.spotify\.com\/track\/s1/);
  assert.equal(shelfView(r, d, { cover: 'https://is1-ssl.mzstatic.com/a' }, m).cover, 'https://is1-ssl.mzstatic.com/a');
  assert.equal(shelfView(r, d, { cover: 'https://evil.example/a' }, m).cover, 'https://i.discogs.com/c');
  assert.equal(streamingSearch('a b', 'track').spotify, 'https://open.spotify.com/search/a%20b/tracks');
});

test('runtime and renumber', async () => {
  const { runtime, renumber } = await import('../lib/lib.ts');
  const tr = (duration, heading = false) => ({ position: '', title: 'x', duration, heading });
  assert.equal(runtime([tr('', true), tr('4:52'), tr('3:08')]), '8 min');
  assert.equal(runtime([tr('45:00'), tr('30:00')]), '1 h 15 min');
  assert.equal(runtime([tr('4:52'), tr('')]), null);
  assert.equal(runtime([tr('abc')]), null);
  assert.equal(runtime([]), null);
  assert.deepEqual(renumber(['A2', 'A1', 'B1', 'A3', 'B2']), ['A1', 'A2', 'B1', 'A3', 'B2']);
  assert.deepEqual(renumber(['3', '1', '2']), ['1', '2', '3']);
  assert.deepEqual(renumber(['CD1-2', '', 'A5']), ['CD1-2', '', 'A1']);
});

test('timeAgo: just now, minutes, hours, one day, days', async () => {
  const { timeAgo } = await import('../lib/lib.ts');
  const now = 1_800_000_000;
  assert.equal(timeAgo(now - 20, now), 'just now');
  assert.equal(timeAgo(now - 300, now), '5 min ago');
  assert.equal(timeAgo(now - 7200, now), '2 h ago');
  assert.equal(timeAgo(now - 86400, now), '1 day ago');
  assert.equal(timeAgo(now - 3 * 86400, now), '3 days ago');
});

test('seenUpTo: the bell is seen up to the newest alert shown, never back, never past now', async () => {
  const { seenUpTo } = await import('../lib/lib.ts');
  assert.equal(seenUpTo(null, 100, 200), 100); // an alert arriving after the page was shown stays new
  assert.equal(seenUpTo(150, 100, 200), 150);
  assert.equal(seenUpTo(null, 999, 200), 200);
  assert.equal(seenUpTo(null, undefined, 200), 200);
  assert.equal(seenUpTo(null, 'x', 200), 200);
});

test('timeLeft rounds up to days, hours or minutes', () => {
  assert.equal(timeLeft(1000 + 7 * 86400, 1000), '7 days');
  assert.equal(timeLeft(1000 + 86400, 1000), '1 day');
  assert.equal(timeLeft(1000 + 5 * 3600 - 10, 1000), '5 hours');
  assert.equal(timeLeft(1000 + 1800, 1000), '30 minutes');
  assert.equal(timeLeft(1000, 1000), '1 minute');
});

test('popularTracks marks up to 3 tracks clearly ahead in YouTube plays; withMatchLinks adds YouTube links', () => {
  const t = (title) => ({ position: '', title, duration: '', heading: false });
  const tracks = ['★', 'Lazarus', 'Sue', 'Girl Loves Me', 'Dollar Days'].map(t);
  const yt = (pairs) => ({ youtube: { tracks: pairs.map(([title, views]) => ({ title, views, url: `https://music.youtube.com/watch?v=${title}` })) } });
  const m = yt([['★', 1094617], ['Lazarus', 1985839], ['Sue (Or In A Season Of Crime)', 297436], ['Girl Loves Me', 311979], ['Dollar Days', 447650]]);
  assert.deepEqual([...popularTracks(tracks, m).keys()], ['lazarus', '★']); // titleKey keeps "★"
  // evenly played: no marks; too few matched tracks: no marks
  assert.equal(popularTracks(tracks, yt([['★', 100], ['Lazarus', 120], ['Sue', 90], ['Girl Loves Me', 110]])).size, 0);
  assert.equal(popularTracks(tracks, yt([['★', 9000], ['Lazarus', 10]])).size, 0);
  assert.equal(withMatchLinks([t('Sue')], m)[0].links.youtube, 'https://music.youtube.com/watch?v=Sue (Or In A Season Of Crime)');
  // a symbols-only title (★) matches only itself, not the start of every title
  assert.equal(withMatchLinks([t('★')], m)[0].links.youtube, 'https://music.youtube.com/watch?v=★');
  assert.equal(withMatchLinks([t('Unlisted')], m)[0].links, undefined);
  // the owner's own link wins
  assert.equal(withMatchLinks([{ ...t('Sue'), links: { youtube: 'https://music.youtube.com/watch?v=mine' } }], m)[0].links.youtube, 'https://music.youtube.com/watch?v=mine');
});

test('toCsv quotes what needs it, neutralises formulas, starts with a BOM; safeDay takes real days only', () => {
  const csv = toCsv([['Artist', 'Album'], ['Chet Baker', 'Sings, "Vol. 1"'], ['=HYPERLINK("x")', 'line\nbreak']]);
  assert.ok(csv.startsWith('﻿'));
  assert.equal(csv.slice(1), 'Artist,Album\r\nChet Baker,"Sings, ""Vol. 1"""\r\n"\'=HYPERLINK(""x"")","line\nbreak"\r\n');
  assert.equal(safeDay('2024-02-29'), '2024-02-29');
  assert.equal(safeDay('2023-02-29'), null);
  assert.equal(safeDay('2024-13-01'), null);
  assert.equal(safeDay('2024'), null);
});

test('playCount reads YouTube Music play counts', () => {
  assert.equal(playCount('72M plays'), 72_000_000);
  assert.equal(playCount('1.2K plays'), 1200);
  assert.equal(playCount('950 plays'), 950);
  assert.equal(playCount('1,234 plays'), 1234);
  assert.equal(playCount(''), 0);
});

test('addedNeedsDate: missing or bulk-entry Discogs dates ask, until set or confirmed', () => {
  assert.equal(addedNeedsDate('', {}, 1), true);
  assert.equal(addedNeedsDate('2026-01-25T10:00:00-08:00', {}, 24), true);
  assert.equal(addedNeedsDate('2026-01-25T10:00:00-08:00', {}, 4), false);
  assert.equal(addedNeedsDate('2026-01-25T10:00:00-08:00', { added: '2019-05-01' }, 24), false);
  assert.equal(addedNeedsDate('', { addedChecked: '1' }, 1), false);
});

test('telegramAuthUrl: Telegram login window for the bot domain, back to /auth/done with where to go next', () => {
  const u = new URL(telegramAuthUrl('123', 'https://ar-va.com', 'https://music.ar-va.com/invite/abc?accept'));
  assert.equal(u.origin + u.pathname, 'https://oauth.telegram.org/auth');
  assert.equal(u.searchParams.get('bot_id'), '123');
  assert.equal(u.searchParams.get('origin'), 'https://ar-va.com');
  const back = new URL(u.searchParams.get('return_to'));
  assert.equal(back.origin + back.pathname, 'https://ar-va.com/auth/done');
  assert.equal(back.searchParams.get('next'), 'https://music.ar-va.com/invite/abc?accept');
});

test('shelf addresses: none may be one of the site’s own pages (avatars too), whatever its case', async () => {
  const { checkShelfName, isReservedAddress } = await import('../lib/lib.ts');
  for (const page of ['avatars', 'settings', 'api', 'auth', 'invite', 'export']) {
    assert.ok('error' in checkShelfName(page), page);
    assert.ok(isReservedAddress(page.toUpperCase()), page);
  }
  assert.ok(!isReservedAddress('arabor'));
  assert.deepEqual(checkShelfName('avatars-shelf'), { name: 'avatars-shelf' }); // what a Discogs user named "avatars" gets
});

test('checkShelfName: offensive and look-official names refused, ordinary ones fine', async () => {
  const { checkShelfName, nameKey } = await import('../lib/lib.ts');
  const ok = (v, admin = false) => 'name' in checkShelfName(v, admin);
  // offensive, also with digits for letters or split by dashes
  for (const v of ['n1gg3r-fan', 'fu-ck-this', 'sh1t', 'nazi-records', 'kkk-vinyl', 'rape', 'jazz-1488', 'big-dick']) assert.equal(ok(v), false, v);
  // ordinary names that merely contain a short word
  for (const v of ['raccoon-records', 'cocktail-jazz', 'grapefruit', 'torpedo', 'classic-rock', 'steamboat', 'marvaldo', 'sussex-sounds']) assert.equal(ok(v), true, v);
  // authority / brand words: the admin only
  for (const v of ['arva', 'official-arva', 'admin-records', 'discogs-shelf', 'team-vinyl', 'spotify']) {
    assert.equal(ok(v), false, v);
    assert.equal(ok(v, true), true, `admin ${v}`);
  }
  assert.equal(ok('settings', true), false); // the site's own addresses: not even for the admin
  assert.equal(nameKey('A-r_a.b-o-r'), 'arabor');
});

test('release details from an upload: wrong types become text, sizes are capped, nothing crashes the page', () => {
  const d = toReleaseDetail({ id: 7, tracklist: [{ position: 1, title: 5, duration: { x: 1 } }, null, 'x', ...Array(400).fill({ title: 'T' })], country: { x: 1 }, released: ['2020'], year: 'soon', images: 'nope' }, null);
  assert.deepEqual(d.tracklist[0], { position: '1', title: '5', duration: '', heading: false });
  assert.deepEqual(d.tracklist[1], { position: '', title: '', duration: '', heading: false });
  assert.equal(d.tracklist.length, 300);
  assert.equal(d.country, null);
  assert.equal(d.released, null);
  assert.equal(d.originalYear, null);
  assert.deepEqual(d.images, []);
  // What the album page does with a tracklist (it threw "s.normalize is not a function" on a number title).
  const linked = withMatchLinks(d.tracklist.slice(0, 2), { apple: { url: 'https://music.apple.com/a', tracks: [{ title: '5', url: 'https://music.apple.com/s' }] } });
  assert.equal(linked[0].links.apple, 'https://music.apple.com/s');
  assert.equal(toReleaseDetail({ id: 7, year: 1999 }, 1972).originalYear, 1972);
  assert.equal(toReleaseDetail({ id: 7, year: 1999 }, null).originalYear, 1999);
});

test('invite links: only working ones count (not revoked, not expired, uses left), and the last use is taken once', () => {
  const db = new DatabaseSync(':memory:');
  db.exec('CREATE TABLE invite_links (id TEXT PRIMARY KEY, created_by INTEGER, expires_at INTEGER, max_uses INTEGER, uses INTEGER NOT NULL DEFAULT 0, revoked_at INTEGER)');
  const now = 1000;
  const add = db.prepare('INSERT INTO invite_links (id, created_by, expires_at, max_uses, uses, revoked_at) VALUES (?, 1, ?, ?, ?, ?)');
  add.run('forever', null, null, 0, null);
  add.run('last-use', 2000, 5, 4, null);
  add.run('expires-now', 1000, null, 0, null);
  add.run('expired', 999, null, 0, null);
  add.run('revoked', null, null, 0, 900);
  add.run('used-up', null, 1, 1, null);
  const working = (alias = '') => db.prepare(`SELECT ${alias}id AS id FROM invite_links ${alias.slice(0, -1)} WHERE ${activeLink(alias)} ORDER BY ${alias}id`).all(now).map((r) => r.id);
  assert.deepEqual(working(), ['forever', 'last-use']);
  assert.deepEqual(working('l.'), ['forever', 'last-use']);
  // acceptInvite's update: the fifth use of a five-use link works once, then the link is used up.
  const accept = db.prepare(`UPDATE invite_links SET uses = uses + 1 WHERE id = ?2 AND ${activeLink()} RETURNING created_by`);
  assert.deepEqual({ ...accept.get(now, 'last-use') }, { created_by: 1 });
  assert.equal(accept.get(now, 'last-use'), undefined);
  assert.deepEqual(working(), ['forever']);
});


test('youtubeId: track links from YouTube Music, YouTube and youtu.be; anything else is null', () => {
  assert.equal(youtubeId('https://music.youtube.com/watch?v=zqNTltOGh5c'), 'zqNTltOGh5c');
  assert.equal(youtubeId('https://www.youtube.com/watch?list=OLAK5&v=zqNTltOGh5c&t=3'), 'zqNTltOGh5c');
  assert.equal(youtubeId('https://youtu.be/zqNTltOGh5c'), 'zqNTltOGh5c');
  assert.equal(youtubeId('https://music.youtube.com/browse/MPREb_abc'), null);
  assert.equal(youtubeId('https://evil.example/watch?v=zqNTltOGh5c'), null);
  assert.equal(youtubeId('https://music.youtube.com/watch?v=zqNTltOGh5cX'), null);
  assert.equal(youtubeId(undefined), null);
});

test('vinylWear: the same record always looks the same; records differ, a quarter clean, fingerprints on the grooves', () => {
  assert.equal(vinylWear(1007), vinylWear(1007));
  const all = Array.from({ length: 2000 }, (_, i) => vinylWear(1000 + i * 7));
  assert.ok(new Set(all).size > 1900);
  const share = (re) => all.filter((s) => re.test(s)).length / all.length;
  assert.ok(Math.abs(share(/--smudges: none/) - 0.25) < 0.05, `clean ${share(/--smudges: none/)}`);
  assert.ok(Math.abs(share(/smudges-light/) - 0.45) < 0.05);
  assert.ok(Math.abs(share(/smudges-more/) - 0.3) < 0.05);
  assert.ok(Math.abs(share(/--fp-at/) - 0.55) < 0.05);
  for (const s of all) {
    const fp = s.match(/--fp-at: (\d+)% (\d+)%/);
    if (fp) assert.ok(Math.hypot(fp[1] - 50, fp[2] - 50) >= 14 && Math.hypot(fp[1] - 50, fp[2] - 50) <= 31, s);
    assert.match(s, /^--smudges: [\w(),-]+; --sx: \d+%; --sy: \d+%; --sheen: \d+deg/);
  }
});

test('alerts: own only, live text, deleted comments gone', async () => {
  const { NOTIFICATIONS_SQL } = await import('../lib/lib.ts');
  const db = new DatabaseSync(':memory:');
  db.exec(`CREATE TABLE users (id INTEGER PRIMARY KEY, name TEXT, photo_url TEXT);
    CREATE TABLE comments (id INTEGER PRIMARY KEY, author_id INTEGER, body TEXT);
    CREATE TABLE post_comments (id INTEGER PRIMARY KEY, author_id INTEGER, body TEXT);
    CREATE TABLE notifications (id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER, source TEXT, comment_id INTEGER, kind TEXT, title TEXT, url TEXT, created_at INTEGER);
    INSERT INTO users VALUES (1, 'Ann', NULL), (2, 'Bo', NULL);
    INSERT INTO comments VALUES (10, 1, 'first'), (11, 1, 'second');
    INSERT INTO post_comments VALUES (10, 2, 'a blog comment with the same id');
    INSERT INTO notifications (user_id, source, comment_id, kind, title, url, created_at) VALUES
      (2, 'comments', 10, 'comment', 'Blackstar', '/a/1#comment-10', 100),
      (2, 'comments', 11, 'comment', 'Blackstar', '/a/1#comment-11', 101),
      (1, 'comments', 10, 'reply', 'Blackstar', '/a/1#comment-10', 102);
    UPDATE comments SET body = 'edited' WHERE id = 10;
    DELETE FROM comments WHERE id = 11;`);
  const rows = db.prepare(NOTIFICATIONS_SQL).all(2).map((r) => ({ ...r }));
  assert.equal(rows.length, 1);
  assert.equal(rows[0].body, 'edited');
  assert.equal(rows[0].name, 'Ann');
  assert.equal(rows[0].kind, 'comment');
});

test('All comments (admin): 50 at a time below a cursor, read by id without a sort, links only where the shelf has an address', async () => {
  const { SITE_COMMENTS_SQL, POST_COMMENTS_SQL, toSiteComment } = await import('../lib/lib.ts');
  const db = new DatabaseSync(':memory:');
  db.exec(`CREATE TABLE users (id INTEGER PRIMARY KEY, name TEXT, photo_url TEXT, shelf_name TEXT, discogs_username TEXT, photo_source TEXT, comments_off_at INTEGER);
    CREATE TABLE comments (id INTEGER PRIMARY KEY AUTOINCREMENT, shelf_id INTEGER, instance_id INTEGER, author_id INTEGER, body TEXT, created_at INTEGER, parent_id INTEGER);
    CREATE TABLE post_comments (id INTEGER PRIMARY KEY AUTOINCREMENT, slug TEXT, author_id INTEGER, body TEXT, created_at INTEGER, parent_id INTEGER);
    CREATE TABLE records (user_id INTEGER, instance_id INTEGER, data TEXT, PRIMARY KEY (user_id, instance_id));
    CREATE TABLE overrides (user_id INTEGER, instance_id INTEGER, data TEXT, PRIMARY KEY (user_id, instance_id));
    INSERT INTO users VALUES (1, 'Ann', NULL, 'ann', NULL, NULL, NULL), (2, 'Bo', NULL, NULL, NULL, 'upload', 5);
    INSERT INTO records VALUES (1, 7, '{"title":"Blackstar"}');
    INSERT INTO overrides VALUES (1, 7, '{"title":"★"}');`);
  const add = db.prepare('INSERT INTO comments (shelf_id, instance_id, author_id, body, created_at) VALUES (1, 7, 2, ?, ?)');
  for (let i = 1; i <= 60; i++) add.run(`c${i}`, 1000 + i);
  for (const sql of [SITE_COMMENTS_SQL, POST_COMMENTS_SQL]) {
    const plan = db.prepare(`EXPLAIN QUERY PLAN ${sql}`).all(1).map((r) => r.detail).join(' | ');
    assert.doesNotMatch(plan, /TEMP B-TREE/, plan); // walks the newest ids and stops at 50
  }
  const rows = db.prepare(SITE_COMMENTS_SQL).all(Number.MAX_SAFE_INTEGER);
  assert.equal(rows.length, 50);
  assert.equal(rows[0].body, 'c60');
  const older = db.prepare(SITE_COMMENTS_SQL).all(11); // "Show older": below the last id shown
  assert.equal(older.length, 10);
  assert.equal(older[0].body, 'c10');

  const c = { id: 5, body: 'Hi', created_at: 100, parent_id: null, name: 'Bo', photo_url: null };
  const view = (x) => { const s = toSiteComment(x); return [s.place, s.href, s.reply]; };
  assert.deepEqual(view({ ...c, ...rows[0], id: 5 }).slice(0, 2), ['★, Ann’s shelf', '/ann/7#comment-5']);
  assert.deepEqual(view({ ...c, instance_id: 0, owner: 'Ann', shelf: 'ann' }), ['Ann’s records', '/ann#comment-5', false]);
  assert.deepEqual(view({ ...c, instance_id: 7, owner: 'Bo', shelf: '', record: 'Ночь', parent_id: 3 }), ['Ночь, Bo’s shelf', null, true]); // no address: no link
  assert.deepEqual(view({ ...c, instance_id: 7, owner: null, shelf: '', record: null }), ['a removed record, a removed shelf', null, false]);
  assert.deepEqual(view({ ...c, post: 'my post' }), ['the blog post my post', 'https://ar-va.com/blog/my%20post#comment-5', false]);
  // What the admin page needs to act on it: which table, its thread, and its author's state.
  const s = toSiteComment({ ...c, ...rows[0] });
  assert.deepEqual([s.source, s.thread, s.uploaded, s.off], ['comments', { shelfId: 1, instanceId: 7 }, true, true]);
  const p = toSiteComment({ ...c, post: 'my post', photo_source: null, comments_off_at: null });
  assert.deepEqual([p.source, p.thread, p.uploaded, p.off], ['post_comments', { slug: 'my post' }, false, false]);
});

test('mergeCommentPages: newest first across both, each table resumes where it stopped', async () => {
  const { mergeCommentPages } = await import('../lib/lib.ts');
  const mk = (source, id, at) => ({ source, id, created_at: at });
  const shelves = Array.from({ length: 50 }, (_, i) => mk('comments', 100 - i, 1000 - i * 2)); // 1000, 998, …
  const blog = [mk('post_comments', 9, 999), mk('post_comments', 8, 10)];
  const page = mergeCommentPages(shelves, blog, { c: 1e15, p: 1e15 });
  assert.equal(page.items.length, 50);
  assert.deepEqual(page.items.slice(0, 3).map((x) => x.id), [100, 9, 99]);
  assert.deepEqual(page.next, { c: 52, p: 9 }); // 49 shelf comments shown (100…52), blog 9 shown, blog 8 not yet
  const last = mergeCommentPages([mk('comments', 3, 5)], [], { c: 4, p: 0 });
  assert.deepEqual([last.items.length, last.next], [1, null]); // both finished
  const blogOnly = mergeCommentPages([], blog, { c: 0, p: 1e15 });
  assert.deepEqual([blogOnly.items.map((x) => x.id), blogOnly.next], [[9, 8], null]);
  const quiet = mergeCommentPages([], [], { c: 1e15, p: 1e15 }); // nothing at all
  assert.deepEqual([quiet.items, quiet.next], [[], null]);
});

test('COMMENTS_OFF_SQL lists only stopped people, latest first', async () => {
  const { COMMENTS_OFF_SQL } = await import('../lib/lib.ts');
  const db = new DatabaseSync(':memory:');
  db.exec(`CREATE TABLE users (id INTEGER PRIMARY KEY, name TEXT, photo_url TEXT, comments_off_at INTEGER);
    INSERT INTO users VALUES (1, 'Ann', NULL, NULL), (2, 'Bo', NULL, 50), (3, 'Cy', NULL, 70);`);
  assert.deepEqual(db.prepare(COMMENTS_OFF_SQL).all().map((r) => r.id), [3, 2]);
});

test('normalizeEmail: one form per address, nonsense refused', async () => {
  const { normalizeEmail } = await import('../lib/lib.ts');
  assert.equal(normalizeEmail('  David@Example.COM '), 'david@example.com');
  for (const bad of ['a@b', 'a b@c.d', '@c.d', 'a@@c.d', 'a@c.d.', `${'a'.repeat(300)}@c.d`, 42, null, '']) assert.equal(normalizeEmail(bad), null, String(bad));
});

test('newLoginCode: six digits, varied', async () => {
  const { newLoginCode } = await import('../lib/lib.ts');
  const codes = Array.from({ length: 200 }, () => newLoginCode());
  assert.ok(codes.every((c) => /^\d{6}$/.test(c)), codes.find((c) => !/^\d{6}$/.test(c)));
  assert.ok(new Set(codes).size > 150);
});

test('toEmail: a Telegram message as an email, escaped, link buttons only, footer when asked', async () => {
  const { toEmail } = await import('../lib/lib.ts');
  const m = {
    text: '<b>Maya</b> commented on <b>Blackstar &amp; co</b>:\n\nNice &lt;i&gt;\n\n<a href="https://music.ar-va.com/a/1#comment-5">Open the comment</a>',
    buttons: [[{ text: 'Open', url: 'https://music.ar-va.com/a/1' }, { text: 'I gave it', callback_data: 'gift:1:d:2' }]],
  };
  const e = toEmail(m, 'https://music.ar-va.com/settings#account');
  assert.equal(e.subject, 'Maya commented on Blackstar & co');
  assert.match(e.html, /Nice &lt;i&gt;/);
  assert.match(e.html, /href="https:\/\/music\.ar-va\.com\/a\/1"/);
  assert.doesNotMatch(e.html, /I gave it/);
  assert.match(e.html, /settings#account/);
  assert.match(e.text, /Open the comment: https:\/\/music\.ar-va\.com\/a\/1#comment-5/);
  assert.match(e.text, /Nice <i>/);
  assert.doesNotMatch(e.text, /<b>/);
  assert.doesNotMatch(toEmail(m, null).html, /settings#account/);
  assert.doesNotMatch(toEmail({ ...m, photo: 'http://x/y.jpg' }).html, /<img[^>]+x\/y\.jpg/); // only https photos
  assert.match(toEmail({ ...m, photo: 'https://i.discogs.com/y.jpg' }).html, /<img[^>]+src="https:\/\/i\.discogs\.com\/y\.jpg"/);
  assert.equal(toEmail({ text: 'You reserved this for Artur. Nobody else can reserve it now.' }).subject, 'You reserved this for Artur');
  assert.match(toEmail({ text: 'Tracks\n<blockquote expandable>1. A</blockquote>' }).html, /<blockquote[^>]*>1\. A<\/blockquote>/);
});

test('login codes: at most 3 per address per 15 minutes, decided in the one statement that stores them', async () => {
  const { LOGIN_CODE_SQL } = await import('../lib/lib.ts');
  const db = new DatabaseSync(':memory:');
  db.exec('CREATE TABLE email_codes (email TEXT PRIMARY KEY, code_hash TEXT NOT NULL, expires_at INTEGER NOT NULL, tries INTEGER NOT NULL DEFAULT 0, window_at INTEGER NOT NULL, sends INTEGER NOT NULL, link_hash TEXT, connect_user INTEGER, tries_at INTEGER NOT NULL DEFAULT 0)');
  const ask = (hash, now, connect = null) => db.prepare(LOGIN_CODE_SQL).get('a@x.com', hash, now + 600, now, `link-${hash}`, connect).sends;
  assert.deepEqual([ask('h1', 1000), ask('h2', 1001), ask('h3', 1002), ask('h4', 1003), ask('h5', 1004)], [1, 2, 3, 4, 5]);
  db.prepare('UPDATE email_codes SET tries = 2').run();
  const kept = db.prepare('SELECT code_hash, tries, expires_at, link_hash FROM email_codes').get();
  assert.deepEqual({ ...kept }, { code_hash: 'h3', tries: 2, expires_at: 1602, link_hash: 'link-h3' }); // refused ones change nothing about the code or link
  assert.equal(ask('h6', 1000 + 900), 1); // a new window
  // A new code doesn't give new tries: wrong ones count for the whole day (audit 2026-12-05).
  assert.deepEqual({ ...db.prepare('SELECT code_hash, tries, window_at FROM email_codes').get() }, { code_hash: 'h6', tries: 2, window_at: 1900 });
});

test('login codes: wrong tries count per address per day, whatever code they were for', async () => {
  const { LOGIN_CODE_SQL, LOGIN_TRIES_PER_DAY } = await import('../lib/lib.ts');
  const db = new DatabaseSync(':memory:');
  db.exec('CREATE TABLE email_codes (email TEXT PRIMARY KEY, code_hash TEXT NOT NULL, expires_at INTEGER NOT NULL, tries INTEGER NOT NULL DEFAULT 0, window_at INTEGER NOT NULL, sends INTEGER NOT NULL, link_hash TEXT, connect_user INTEGER, tries_at INTEGER NOT NULL DEFAULT 0)');
  const ask = (now) => db.prepare(LOGIN_CODE_SQL).get('a@x.com', `h${now}`, now + 600, now, null, null);
  // The check (store's checkLoginCode): one try used per typed code, refused at the day's limit.
  const guess = (now) => db.prepare('UPDATE email_codes SET tries = tries + 1 WHERE email = ? AND expires_at > ? AND tries < ? RETURNING tries').get('a@x.com', now, LOGIN_TRIES_PER_DAY);
  let now = 10_000, guesses = 0;
  // An attacker asking for a new code every 15 minutes all day, guessing each time.
  for (let window = 0; window < 96; window++, now += 900) {
    const row = ask(now);
    if (row.tries >= LOGIN_TRIES_PER_DAY) continue; // the email has a link only (loginSend): no code to guess
    while (guess(now + 1)) guesses++;
  }
  assert.equal(guesses, LOGIN_TRIES_PER_DAY);
  // A day after the first try of that day: tries again.
  assert.equal(ask(10_000 + 86400).tries, 0);
});

test('a login email: wait past 3 in 15 minutes; past the day\'s wrong codes a link only, so nobody can lock the owner out', async () => {
  const { loginSend, loginCodeEmail, LOGIN_TRIES_PER_DAY: max } = await import('../lib/lib.ts');
  assert.equal(loginSend({ sends: 1, tries: 0 }), 'code');
  assert.equal(loginSend({ sends: 3, tries: max - 1 }), 'code');
  assert.equal(loginSend({ sends: 1, tries: max }), 'link');
  assert.equal(loginSend({ sends: 4, tries: max }), 'wait');
  assert.equal(loginSend({ sends: 4, tries: 0 }), 'wait');
  const l = loginCodeEmail(null, 'https://ar-va.com/auth/link?t=x');
  assert.equal(l.subject, 'Your ar-va.com login link');
  assert.match(l.html, /href="https:\/\/ar-va\.com\/auth\/link\?t=x"/);
  assert.match(l.text, /https:\/\/ar-va\.com\/auth\/link\?t=x/);
  assert.doesNotMatch(l.text + l.html, /type this code|null/);
});

test('login codes: a code to connect an address remembers the account, a login code clears it', async () => {
  const { LOGIN_CODE_SQL } = await import('../lib/lib.ts');
  const db = new DatabaseSync(':memory:');
  db.exec('CREATE TABLE email_codes (email TEXT PRIMARY KEY, code_hash TEXT NOT NULL, expires_at INTEGER NOT NULL, tries INTEGER NOT NULL DEFAULT 0, window_at INTEGER NOT NULL, sends INTEGER NOT NULL, link_hash TEXT, connect_user INTEGER, tries_at INTEGER NOT NULL DEFAULT 0)');
  db.prepare(LOGIN_CODE_SQL).get('a@x.com', 'h1', 1600, 1000, null, 42);
  assert.equal(db.prepare('SELECT connect_user FROM email_codes').get().connect_user, 42);
  db.prepare(LOGIN_CODE_SQL).get('a@x.com', 'h2', 1601, 1001, 'link', null);
  assert.equal(db.prepare('SELECT connect_user FROM email_codes').get().connect_user, null);
});

test('messageChannel: the way an account first logged in, else the other; email only while on', async () => {
  const { messageChannel } = await import('../lib/lib.ts');
  assert.equal(messageChannel(5, true, null), 'telegram');
  assert.equal(messageChannel(5, true, { messages: 1 }), 'telegram'); // Telegram account that added an email
  assert.equal(messageChannel(5, false, { messages: 1 }), 'email'); // it removed Telegram
  assert.equal(messageChannel(5, false, { messages: 0 }), null);
  assert.equal(messageChannel(-3, true, { messages: 1 }), 'email'); // email account that connected Telegram
  assert.equal(messageChannel(-3, true, { messages: 0 }), null); // messages off stays off
  assert.equal(messageChannel(-3, true, null), 'telegram'); // it removed its email
  assert.equal(messageChannel(-3, false, null), null);
});

test('channelsFor: the person’s choice per kind, else where messages went before, only to what’s connected', async () => {
  const { channelsFor } = await import('../lib/lib.ts');
  const prefs = JSON.stringify({ comments: ['email', 'telegram'], gifts: ['email'], invites: [] });
  assert.deepEqual(channelsFor(5, true, { messages: 1 }, prefs, 'comments'), ['email', 'telegram']);
  assert.deepEqual(channelsFor(5, true, { messages: 1 }, prefs, 'gifts'), ['email']);
  assert.deepEqual(channelsFor(5, true, { messages: 1 }, prefs, 'invites'), []); // chose none: none
  assert.deepEqual(channelsFor(5, true, { messages: 1 }, prefs, 'admin'), ['telegram']); // not chosen yet: as before
  assert.deepEqual(channelsFor(5, false, { messages: 1 }, prefs, 'comments'), ['email']); // Telegram removed since
  assert.deepEqual(channelsFor(-3, false, { messages: 0 }, null, 'comments'), []); // old "messages off" until they choose
  assert.deepEqual(channelsFor(-3, true, null, 'not json', 'gifts'), ['telegram']);
});

test('signed / readSigned: only untouched, only with the key, only while fresh', async () => {
  const { signed, readSigned } = await import('../lib/lib.ts');
  const v = await signed({ u: 42 }, 'k', 1000);
  assert.deepEqual(await readSigned(v, 'k', 600, 1300), { u: 42, iat: 1000 });
  assert.equal(await readSigned(v, 'k', 600, 1601), null); // too old
  assert.equal(await readSigned(v, 'other', 600, 1300), null); // another key
  const [body, sig] = v.split('.');
  const forged = Buffer.from(JSON.stringify({ u: 7, iat: 1000 })).toString('base64url');
  assert.equal(await readSigned(`${forged}.${sig}`, 'k', 600, 1300), null); // payload swapped
  assert.equal(await readSigned(`${body}.${sig}.x`, 'k', 600, 1300), null);
  assert.equal(await readSigned(undefined, 'k', 600, 1300), null);
  assert.equal(await readSigned(v, '', 600, 1300), null); // no key: nothing is trusted
});

test('connectCodeEmail: the code, no link', async () => {
  const { connectCodeEmail } = await import('../lib/lib.ts');
  const m = connectCodeEmail('123456');
  assert.match(m.subject, /^123456 /);
  assert.match(m.text, /123456/);
  assert.doesNotMatch(m.html, /<a /);
});

test('loginCodeHash: keyed, per address, so a copy of the database can’t be reversed into codes', async () => {
  const { loginCodeHash, sha256 } = await import('../lib/lib.ts');
  const h = await loginCodeHash('123456', 'a@x.com', 'k1');
  assert.match(h, /^[0-9a-f]{64}$/);
  assert.equal(h, await loginCodeHash('123456', 'a@x.com', 'k1'));
  assert.notEqual(h, await sha256('123456'));
  assert.notEqual(h, await loginCodeHash('123456', 'a@x.com', 'k2'));
  assert.notEqual(h, await loginCodeHash('123456', 'b@x.com', 'k1'));
});

test('emails follow the brand: logo, paper and card, Plex Sans, Kikyō links, Slate footer; the login code in Plex Mono', async () => {
  const { toEmail, loginCodeEmail } = await import('../lib/lib.ts');
  const e = toEmail({ text: '<b>Maya</b> replied:\n\nHi\n\n<a href="https://music.ar-va.com/a/1#comment-5">Open the comment</a>' }, 'https://music.ar-va.com/settings#your-account');
  assert.match(e.html, /<img[^>]+src="https:\/\/music\.ar-va\.com\/brand\/arva-horizontal-ink-kashiwa\.png"[^>]+alt="ARVA"/);
  assert.match(e.html, /background:#FDFDFB/);
  assert.match(e.html, /border:1px solid #D8DBE6/);
  assert.match(e.html, /font-family:'IBM Plex Sans'/);
  assert.match(e.html, /<a href="https:\/\/music\.ar-va\.com\/a\/1#comment-5" style="color:#4A45B5[^"]*">Open the comment<\/a>/);
  assert.match(e.html, /color:#565F89[^>]*>You’re getting this/);
  assert.doesNotMatch(e.html, /#6b7280|#d4d4d8/);

  const c = loginCodeEmail('482913', 'https://ar-va.com/auth/link?t=x');
  assert.equal(c.subject, '482913 is your ar-va.com code');
  assert.match(c.html, /font-family:'IBM Plex Mono'[^>]*>482913</);
  assert.match(c.html, /arva-horizontal-ink-kashiwa\.png/);
  assert.match(c.text, /482913/);
  assert.match(c.text, /10 minutes/);
  assert.doesNotMatch(c.html, /Turn these emails off/); // codes always come, there's nothing to turn off
});

test('login link: the email has a Log in button to it, the code stays for typing elsewhere; addresses shown partly hidden', async () => {
  const { loginCodeEmail, maskEmail } = await import('../lib/lib.ts');
  const link = 'https://ar-va.com/auth/link?t=abc123&return=%2F';
  const e = loginCodeEmail('482913', link);
  assert.match(e.html, /<a href="https:\/\/ar-va\.com\/auth\/link\?t=abc123&amp;return=%2F"[^>]*>Log in<\/a>/);
  assert.match(e.html, /482913/);
  assert.match(e.text, /Log in: https:\/\/ar-va\.com\/auth\/link\?t=abc123&return=%2F/);
  assert.match(e.text, /482913/);
  assert.equal(maskEmail('david@example.com'), 'd•••@example.com');
  assert.equal(maskEmail('a@x.org'), 'a•••@x.org');
});

test('names and photos: Telegram fills them until the person chooses, uploads and choices stick, Telegram’s photo is kept', async () => {
  const { PHOTO_SQL, TELEGRAM_LINKED_SQL, TELEGRAM_LOGIN_SQL, TELEGRAM_REMOVED_SQL } = await import('../lib/lib.ts');
  const db = new DatabaseSync(':memory:');
  db.exec(`CREATE TABLE users (id INTEGER PRIMARY KEY, name TEXT NOT NULL, username TEXT, photo_url TEXT, created_at INTEGER NOT NULL,
    name_set INTEGER NOT NULL DEFAULT 0, photo_source TEXT, telegram_photo TEXT)`);
  const row = (id = 5) => ({ ...db.prepare('SELECT name, username, photo_url, photo_source, telegram_photo FROM users WHERE id = ?').get(id) });
  const login = (name, photo) => db.prepare(TELEGRAM_LOGIN_SQL).get(5, name, 'tg', photo, 1);
  const photo = (choice, url = null, id = 5) => db.prepare(PHOTO_SQL).run(id, choice, url);
  const UP = 'https://music.ar-va.com/avatars/k1';

  login('Tg Name', 'https://t.me/a.jpg');
  assert.deepEqual(row(), { name: 'Tg Name', username: 'tg', photo_url: 'https://t.me/a.jpg', photo_source: null, telegram_photo: 'https://t.me/a.jpg' });
  db.prepare("UPDATE users SET name = 'Artur', name_set = 1 WHERE id = 5").run(); // setName
  login('Tg Name', 'https://t.me/b.jpg');
  assert.deepEqual([row().name, row().photo_url], ['Artur', 'https://t.me/b.jpg']); // the chosen name stays; the photo follows Telegram
  photo('upload', UP);
  login('Tg Name', 'https://t.me/c.jpg');
  assert.deepEqual(row(), { name: 'Artur', username: 'tg', photo_url: UP, photo_source: 'upload', telegram_photo: 'https://t.me/c.jpg' });
  photo('none');
  assert.deepEqual([row().photo_url, row().photo_source], [null, 'none']);
  login('Tg Name', 'https://t.me/d.jpg');
  assert.equal(row().photo_url, null); // "none" sticks too
  photo('telegram');
  assert.deepEqual([row().photo_url, row().photo_source], ['https://t.me/d.jpg', null]);

  // An account from before step 5: Telegram's photo only in photo_url. An upload keeps it for "Use Telegram photo".
  db.prepare("INSERT INTO users (id, name, photo_url, created_at) VALUES (6, 'Old', 'https://t.me/old.jpg', 1)").run();
  photo('upload', UP, 6);
  assert.deepEqual([row(6).photo_url, row(6).telegram_photo], [UP, 'https://t.me/old.jpg']);
  photo('telegram', null, 6);
  assert.equal(row(6).photo_url, 'https://t.me/old.jpg');

  // An email-first account: Telegram's photo when it's connected, not over an upload; gone again when it's removed.
  db.prepare("INSERT INTO users (id, name, created_at) VALUES (-1, 'Email', 1)").run();
  db.prepare(TELEGRAM_LINKED_SQL).get('em', 'https://t.me/e.jpg', -1);
  assert.equal(row(-1).photo_url, 'https://t.me/e.jpg');
  db.prepare(TELEGRAM_REMOVED_SQL).run(-1);
  assert.deepEqual([row(-1).photo_url, row(-1).telegram_photo], [null, null]);
  photo('upload', UP, -1);
  db.prepare(TELEGRAM_LINKED_SQL).get('em', 'https://t.me/f.jpg', -1);
  db.prepare(TELEGRAM_REMOVED_SQL).run(-1);
  assert.equal(row(-1).photo_url, UP); // an upload stays through both
});

test('avatarSrc: a safe photo address, else the leaf on one of four colours by account (negative ids too)', async () => {
  const { avatarSrc, PHOTO_RULE } = await import('../lib/lib.ts');
  assert.equal(avatarSrc('https://t.me/i/userpic/320/a.jpg', 1), 'https://t.me/i/userpic/320/a.jpg');
  assert.equal(avatarSrc('http://localhost:4323/avatars/abc', 1), 'http://localhost:4323/avatars/abc');
  for (const bad of ['http://evil.example/a.jpg', 'javascript:alert(1)', 'data:image/svg+xml,<svg/>', '', null]) {
    assert.match(avatarSrc(bad, 6), /^\/brand\/avatars\/arva-avatar-leaf-bengara-white\.svg$/, String(bad));
  }
  assert.equal(avatarSrc(null, -1), avatarSrc(null, 1)); // |id| % 4
  assert.equal(new RegExp(PHOTO_RULE.source).test('https://x'), true); // what the header's inline script rebuilds
});

test('rowChanges: a sync writes only new and changed rows, and deletes only those that left', async () => {
  const { rowChanges } = await import('../lib/lib.ts');
  const stored = new Map([[1, 'a'], [2, 'b'], [3, 'c']]);
  assert.deepEqual(rowChanges(stored, new Map([[1, 'a'], [2, 'b'], [3, 'c']])), { put: [], gone: [] }); // nothing new: nothing written
  assert.deepEqual(rowChanges(stored, new Map([[1, 'a'], [2, 'B'], [3, 'c'], [4, 'd']])), { put: [[2, 'B'], [4, 'd']], gone: [] });
  assert.deepEqual(rowChanges(stored, new Map([[3, 'c']])), { put: [], gone: [1, 2] });
  assert.deepEqual(rowChanges(new Map(), new Map([[9, 'z']])), { put: [[9, 'z']], gone: [] }); // a first sync
});

test('ADMIN_COUNTS_SQL counts people, collectors, records and recent comments', async () => {
  const { ADMIN_COUNTS_SQL } = await import('../lib/lib.ts');
  const db = new DatabaseSync(':memory:');
  db.exec(`CREATE TABLE users (id INTEGER PRIMARY KEY, is_collector INTEGER NOT NULL DEFAULT 0, created_at INTEGER, shelf_request_at INTEGER, comments_off_at INTEGER);
    CREATE TABLE records (user_id INTEGER, instance_id INTEGER);
    CREATE TABLE comments (id INTEGER PRIMARY KEY, created_at INTEGER);
    CREATE TABLE post_comments (id INTEGER PRIMARY KEY, created_at INTEGER);
    INSERT INTO users VALUES (1, 0, 10, NULL, NULL), (2, 1, 10, NULL, NULL), (3, 0, 990, NULL, NULL), (4, 0, 10, 980, NULL), (5, 0, 10, NULL, 985);
    INSERT INTO records VALUES (2, 1), (2, 2), (2, 3);
    INSERT INTO comments (created_at) VALUES (10), (20), (995);
    INSERT INTO post_comments (created_at) VALUES (996);`);
  const row = db.prepare(ADMIN_COUNTS_SQL).get(900, 1); // since 900, the admin is 1
  assert.deepEqual({ ...row }, { people: 5, new_people: 1, collectors: 2, records: 3, comments: 2, newest_comment: 996, requests: 1, stopped: 1 });
  db.exec('DELETE FROM comments; DELETE FROM post_comments;');
  assert.equal(db.prepare(ADMIN_COUNTS_SQL).get(900, 1).newest_comment, null); // no comments yet
});

test('SHELF_REQUESTS_SQL: people who asked, not collectors nor the admin, newest first, with their email', async () => {
  const { SHELF_REQUESTS_SQL } = await import('../lib/lib.ts');
  const db = new DatabaseSync(':memory:');
  db.exec(`CREATE TABLE users (id INTEGER PRIMARY KEY, name TEXT, username TEXT, photo_url TEXT, is_collector INTEGER NOT NULL DEFAULT 0, shelf_request_at INTEGER);
    CREATE TABLE email_accounts (email TEXT PRIMARY KEY, user_id INTEGER NOT NULL UNIQUE, messages INTEGER NOT NULL DEFAULT 1);
    INSERT INTO users VALUES (1, 'Admin', NULL, NULL, 0, 970), (2, 'Col', NULL, NULL, 1, 975), (4, 'Dee', NULL, NULL, 0, 980), (6, 'Fay', 'fay', NULL, 0, 990), (7, 'Gus', NULL, NULL, 0, NULL);
    INSERT INTO email_accounts VALUES ('d@x.com', 4, 1);`);
  assert.deepEqual(db.prepare(SHELF_REQUESTS_SQL).all(1).map((r) => [r.id, r.email]), [[6, null], [4, 'd@x.com']]);
});

test('MATCH_KEPT_SQL: a fresh match stays when another collector has or wants the release', async () => {
  const { MATCH_KEPT_SQL } = await import('../lib/lib.ts');
  const db = new DatabaseSync(':memory:');
  db.exec(`CREATE TABLE users (id INTEGER PRIMARY KEY);
    CREATE TABLE records (user_id INTEGER NOT NULL, instance_id INTEGER NOT NULL, data TEXT NOT NULL, PRIMARY KEY (user_id, instance_id));
    CREATE TABLE wants (user_id INTEGER NOT NULL, release_id INTEGER NOT NULL, data TEXT NOT NULL, PRIMARY KEY (user_id, release_id));
    CREATE TABLE matches (release_id INTEGER PRIMARY KEY, data TEXT NOT NULL, matched_at INTEGER NOT NULL);
    INSERT INTO users VALUES (1), (2), (3);
    INSERT INTO records VALUES (1, 10, '{"releaseId":100}'), (2, 20, '{"releaseId":100}'), (1, 11, '{"releaseId":200}'), (1, 12, '{"releaseId":300}');
    INSERT INTO wants VALUES (2, 300, '{}');
    INSERT INTO matches VALUES (100, '{}', 950), (200, '{}', 950), (300, '{}', 950), (400, '{}', 950);`);
  // Collector 1 asks to match again; matches from before 900 are stale.
  const kept = (release, user = 1, stale = 900) => db.prepare(MATCH_KEPT_SQL).get(release, stale, user)?.kept === 1;
  assert.equal(kept(100), true); // collector 2 has it on the shelf too
  assert.equal(kept(300), true); // collector 2 wants it
  assert.equal(kept(200), false); // only collector 1 has it
  assert.equal(kept(400), false); // nobody else has it
  assert.equal(kept(100, 1, 960), false); // stale: anyone may match it again
  assert.equal(kept(500), false); // not matched yet
});

test('toolbarOpacity: full until the toolbar lets go, then gone over 24 px', () => {
  for (const left of [-10, 0, 0.5]) assert.equal(toolbarOpacity(left), 1);
  assert.equal(toolbarOpacity(6), 0.75);
  assert.equal(toolbarOpacity(12), 0.5);
  assert.equal(toolbarOpacity(24), 0);
  assert.equal(toolbarOpacity(40), 0);
});

test('isoLength: YouTube API lengths as the tracklist writes them', async () => {
  const { isoLength } = await import('../lib/lib.ts');
  assert.equal(isoLength('PT3M41S'), '3:41');
  assert.equal(isoLength('PT45S'), '0:45');
  assert.equal(isoLength('PT4M'), '4:00');
  assert.equal(isoLength('PT1H2M3S'), '1:02:03');
  assert.equal(isoLength('P0D'), ''); // live or unknown
  assert.equal(isoLength(''), '');
});

test('withMatchLinks: a track without a Discogs length takes YouTube’s; Discogs’ stays; none stays empty', async () => {
  const { withMatchLinks } = await import('../lib/lib.ts');
  const t = (title, duration) => ({ position: '', title, duration, heading: false });
  const y = (title, duration) => ({ title, url: `https://music.youtube.com/watch?v=${title.length}`, views: 1, ...(duration !== undefined && { duration }) });
  const out = withMatchLinks([t('So What', ''), t('Freddie Freeloader', '9:46'), t('Blue In Green', '')],
    { youtube: { url: null, tracks: [y('So What', '9:22'), y('Freddie Freeloader', '9:49'), y('Blue In Green')] } });
  assert.deepEqual(out.map((x) => x.duration), ['9:22', '9:46', '']);
});

test('YOUTUBE_BACKFILL_SQL: matches without YouTube, without its album page, or without lengths', async () => {
  const { YOUTUBE_BACKFILL_SQL } = await import('../lib/lib.ts');
  const db = new DatabaseSync(':memory:');
  db.exec(`CREATE TABLE records (user_id INTEGER, instance_id INTEGER, data TEXT);
    CREATE TABLE matches (release_id INTEGER PRIMARY KEY, data TEXT NOT NULL, matched_at INTEGER NOT NULL);`);
  const yt = { 1: null, 2: { tracks: [] }, 3: { url: 'u', tracks: [{ title: 'a', url: 'x', views: 1 }] },
    4: { url: 'u', tracks: [{ title: 'a', url: 'x', views: 1, duration: '' }] }, 5: { url: null, tracks: [] }, 6: 'null' };
  for (const [id, y] of Object.entries(yt)) {
    db.prepare('INSERT INTO records VALUES (1, ?, ?)').run(Number(id), JSON.stringify({ releaseId: Number(id), artist: 'A', title: `T${id}`, added: `2026-0${id}-01` }));
    db.prepare('INSERT INTO matches VALUES (?, ?, 0)').run(Number(id), y === null ? '{}' : y === 'null' ? '{"youtube":null}' : JSON.stringify({ youtube: y }));
  }
  const rows = db.prepare(YOUTUBE_BACKFILL_SQL).all(1, 10);
  assert.deepEqual(rows.map((r) => r.releaseId).sort(), [1, 2, 3]);
  // The stored YouTube part comes along, so a match picked only for lengths keeps its links (review 2026-12-10).
  assert.equal(JSON.parse(rows.find((r) => r.releaseId === 3).youtube).url, 'u');
  assert.equal(rows.find((r) => r.releaseId === 1).youtube, null);
});

test('trackLength: only a time ("m:ss", "h:mm:ss") is kept from YouTube Music’s length column', async () => {
  const { trackLength } = await import('../lib/lib.ts');
  assert.equal(trackLength('3:41'), '3:41');
  assert.equal(trackLength('11:33'), '11:33');
  assert.equal(trackLength('1:02:03'), '1:02:03');
  assert.equal(trackLength('E'), '');
  assert.equal(trackLength('3.41'), '');
  assert.equal(trackLength(''), '');
  assert.equal(trackLength(undefined), '');
});
