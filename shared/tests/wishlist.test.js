// node --test shared/tests/ (the wishlist's rules: links, wishes, owned records, reservations, reminders)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseStreamingLink, toWish, isOwned, reserveState, reminderDue, safeGiveOn, splitArtistAlbum, shopLink, reservationEnds } from '../lib/wishlist.ts';

test('album links from the three services', () => {
  assert.deepEqual(parseStreamingLink('https://music.apple.com/ua/album/blackstar/1059043043'), { service: 'apple', id: '1059043043', country: 'ua' });
  assert.deepEqual(parseStreamingLink('https://music.apple.com/us/album/1059043043?i=1'), { service: 'apple', id: '1059043043', country: 'us' });
  assert.deepEqual(parseStreamingLink(' https://open.spotify.com/album/2w1YJXWMIco9EurFGcZbVG?si=x '), { service: 'spotify', id: '2w1YJXWMIco9EurFGcZbVG' });
  assert.deepEqual(parseStreamingLink('https://open.spotify.com/intl-de/album/2w1YJXWMIco9EurFGcZbVG'), { service: 'spotify', id: '2w1YJXWMIco9EurFGcZbVG' });
  assert.deepEqual(parseStreamingLink('https://music.youtube.com/browse/MPREb_abcDEF123'), { service: 'youtube', id: 'MPREb_abcDEF123' });
  assert.deepEqual(parseStreamingLink('https://music.youtube.com/playlist?list=OLAK5uy_kQ1'), { service: 'youtube', id: 'VLOLAK5uy_kQ1' });
  assert.deepEqual(parseStreamingLink('https://www.youtube.com/playlist?list=OLAK5uy_kQ1'), { service: 'youtube', id: 'VLOLAK5uy_kQ1' });
  for (const bad of [
    'https://open.spotify.com/track/2w1YJXWMIco9EurFGcZbVG',
    'https://music.apple.com/us/artist/david-bowie/559',
    'https://music.youtube.com/playlist?list=PLabc',
    'https://evil.example/album/2w1YJXWMIco9EurFGcZbVG',
    'http://open.spotify.com/album/2w1YJXWMIco9EurFGcZbVG',
    'not a link',
  ]) assert.equal(parseStreamingLink(bad), null, bad);
});

test('wishes: text stays text, foreign hosts dropped, limits kept', () => {
  const tracks = Array.from({ length: 301 }, (_, i) => `${i + 1} | Song ${i + 1} | 3:00`).join('\n');
  const w = toWish({ artist: ' David Bowie ', title: '<script>alert(1)</script>', year: '2016', cover: 'https://evil.example/x.jpg', tracklist: tracks,
    links: { spotify: 'https://open.spotify.com/album/x', apple: 'javascript:alert(1)', youtube: '' }, note: 'the\n\n\n\nred one' });
  assert.equal(w.artist, 'David Bowie');
  assert.equal(w.title, '<script>alert(1)</script>');
  assert.equal(w.year, 2016);
  assert.equal(w.cover, null);
  assert.equal(w.tracklist.split('\n').length, 300);
  assert.deepEqual(w.links, { spotify: 'https://open.spotify.com/album/x', apple: '', youtube: '' });
  assert.equal(w.note, 'the\n\nred one');
  assert.equal(toWish({ artist: 'x', title: 'y', cover: 'https://i.scdn.co/image/ab67' }).cover, 'https://i.scdn.co/image/ab67');
  assert.equal(toWish({ artist: 'x', title: 'y', year: '1700' }).year, null);
  assert.equal(toWish({ artist: 'x', title: 'y'.repeat(400) }).title.length, 300);
  assert.deepEqual(toWish({ artist: '', title: 'y' }), { error: 'Add the artist and the album.' });
  // Where to get it: shops, one per line (a name and / or link each), at most 5, each one line, capped.
  assert.deepEqual(toWish({ artist: 'x', title: 'y', where: ['  Rough Trade https://www.roughtrade.com/x \n\n second line ', '', '  '] }).where, ['Rough Trade https://www.roughtrade.com/x second line']);
  assert.deepEqual(toWish({ artist: 'x', title: 'y', where: 'Any record shop' }).where, ['Any record shop']); // one line, as before
  assert.equal(toWish({ artist: 'x', title: 'y', where: Array(8).fill('shop') }).where.length, 5);
  assert.equal(toWish({ artist: 'x', title: 'y', where: ['z'.repeat(400)] }).where[0].length, 300);
  assert.deepEqual(toWish({ artist: 'x', title: 'y' }).where, []);
  assert.deepEqual(toWish(null), { error: 'Add the artist and the album.' });
});

test('owned: same master, else same release, else same names', () => {
  const shelf = { masters: new Set([10]), releases: new Set([20]), names: new Set() };
  shelf.names.add('alfredo|alfredo 2');
  assert.equal(isOwned({ masterId: 10, releaseId: 99, artist: 'a', title: 'b' }, shelf), true);
  assert.equal(isOwned({ masterId: 0, releaseId: 20, artist: 'a', title: 'b' }, shelf), true);
  assert.equal(isOwned({ masterId: 11, releaseId: 21, artist: 'a', title: 'b' }, shelf), false);
  assert.equal(isOwned({ artist: 'Alfredo', title: 'Alfredo II' }, shelf), true);
  assert.equal(isOwned({ artist: 'Alfredo', title: 'Alfredo III' }, shelf), false);
});

test('who sees what of a reservation', () => {
  assert.equal(reserveState(5, 1, 1), 'none'); // the owner, even though it's reserved
  assert.equal(reserveState(null, 1, 1), 'none');
  assert.equal(reserveState(5, null, 1), 'taken'); // logged out: reserved shows (user 2026-11-25), not by whom
  assert.equal(reserveState(0, null, 1), 'taken'); // "reserved, by someone not named" (what logged-out pages get)
  assert.equal(reserveState(null, null, 1), 'login');
  assert.equal(reserveState(null, 2, 1), 'free');
  assert.equal(reserveState(2, 2, 1), 'mine');
  assert.equal(reserveState(5, 2, 1), 'taken');
});

test('reminders', () => {
  const day = 86400;
  const at = (d) => Date.parse(`${d}T09:00:00Z`) / 1000;
  const r = (o) => ({ created_at: at('2026-12-01'), give_on: null, reminded_at: null, ...o });
  assert.equal(reminderDue(r({ give_on: '2026-12-25' }), '2026-12-22'), 'before');
  assert.equal(reminderDue(r({ give_on: '2026-12-25' }), '2026-12-23'), null);
  assert.equal(reminderDue(r({ give_on: '2026-12-25' }), '2026-12-26'), 'after');
  assert.equal(reminderDue(r({ give_on: '2026-12-25', reminded_at: at('2026-12-22') }), '2026-12-22'), null); // not twice a day
  assert.equal(reminderDue(r({}), '2026-12-14'), null);
  assert.equal(reminderDue(r({}), '2026-12-15'), 'nudge');
  assert.equal(reminderDue(r({ reminded_at: at('2026-12-15') }), '2027-01-13'), null);
  assert.equal(reminderDue(r({ reminded_at: at('2026-12-15') }), '2027-01-14'), 'nudge');
  assert.equal(reminderDue(r({ created_at: at('2026-12-01') - 100 * day, reminded_at: at('2026-11-30') }), '2026-12-01'), null);
});

test('giving dates: today up to a year ahead', () => {
  assert.equal(safeGiveOn('2026-12-25', '2026-11-24'), '2026-12-25');
  assert.equal(safeGiveOn('2026-11-24', '2026-11-24'), '2026-11-24');
  assert.equal(safeGiveOn('2026-11-23', '2026-11-24'), null);
  assert.equal(safeGiveOn('2027-11-25', '2026-11-24'), null);
  assert.equal(safeGiveOn('2026-02-30', '2026-01-01'), null);
  assert.equal(safeGiveOn('', '2026-11-24'), null);
});

test('typed "artist – album" in the one-line box', () => {
  assert.deepEqual(splitArtistAlbum('Radiohead – In Rainbows'), { artist: 'Radiohead', title: 'In Rainbows' });
  assert.deepEqual(splitArtistAlbum('  Кино - Группа крови '), { artist: 'Кино', title: 'Группа крови' });
  assert.deepEqual(splitArtistAlbum('Sly & the Family Stone — There’s a Riot Goin’ On'), { artist: 'Sly & the Family Stone', title: 'There’s a Riot Goin’ On' });
  // Only the first dash splits; a hyphen inside a word doesn't.
  assert.deepEqual(splitArtistAlbum('Jay-Z - The Blueprint - Deluxe'), { artist: 'Jay-Z', title: 'The Blueprint - Deluxe' });
  assert.deepEqual(splitArtistAlbum('In Rainbows'), { artist: '', title: 'In Rainbows' });
  assert.deepEqual(splitArtistAlbum(''), { artist: '', title: '' });
});

test('the reservation message: details, escaped, under Telegram\'s caption limit, with buttons', async () => {
  const { reservationCard } = await import('../lib/wishlist.ts');
  const tracks = Array.from({ length: 60 }, (_, i) => ({ position: String(i + 1), title: `Song <${i + 1}> with a fairly long title`, duration: '4:52', heading: false }));
  const card = reservationCard({
    ownerFirst: 'Artur', title: 'Alfredo & <b>', artist: 'Freddie Gibbs', year: 2020, top: true, tracks,
    note: 'The red pressing, please', where: ['Rough Trade https://www.roughtrade.com/x', 'https://www.amazon.ca/dp/1', 'Any record shop'], giveOn: null,
    links: { spotify: 'https://open.spotify.com/album/x', apple: '', youtube: 'https://music.youtube.com/browse/MPREb_x' },
    pageUrl: 'https://music.ar-va.com/artur/wishlist/c-5', item: 'c:5', ownerId: 42,
  });
  const visible = card.caption.replace(/<[^>]+>/g, '').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&').replace(/&quot;/g, '"');
  assert.ok(visible.length <= 1024, `caption is ${visible.length}`);
  assert.match(card.caption, /<b>Alfredo &amp; &lt;b&gt;<\/b>/);
  assert.match(card.caption, /Freddie Gibbs/);
  assert.match(card.caption, /2020/);
  assert.match(card.caption, /most wanted/);
  assert.match(card.caption, /The red pressing, please/);
  assert.match(card.caption, /<blockquote expandable>[\s\S]*1\. Song &lt;1&gt;/);
  assert.match(card.caption, /more on the website/);
  assert.ok(!/<b>.*<script/i.test(card.caption));
  const buttons = card.buttons.flat();
  assert.deepEqual(buttons[0], { text: 'Open on the website', url: 'https://music.ar-va.com/artur/wishlist/c-5' });
  assert.ok(buttons.some((b) => b.url === 'https://www.roughtrade.com/x' && b.text === 'Buy at Rough Trade'));
  assert.ok(buttons.some((b) => b.url === 'https://www.amazon.ca/dp/1' && b.text === 'Buy at amazon.ca'));
  assert.ok(buttons.some((b) => b.text === 'Spotify') && buttons.some((b) => b.text === 'YouTube Music') && !buttons.some((b) => b.text === 'Apple Music'));
  assert.ok(buttons.some((b) => b.callback_data === 'gift:42:c:5') && buttons.some((b) => b.callback_data === 'unres:42:c:5'));
  // The date row: no date yet opens this month's calendar (no trailing ":"; the bot's pattern wouldn't match it).
  assert.ok(buttons.some((b) => b.text === '📅 Set the giving date' && b.callback_data === 'cal:42:c:5'));
  // A short album fits whole, with no "more" line; no shop link, no button for it.
  const small = reservationCard({ ownerFirst: 'Artur', title: 'X', artist: 'Y', year: null, top: false, tracks: tracks.slice(0, 3), note: null,
    where: ['Any record shop'], giveOn: null, links: { spotify: '', apple: '', youtube: '' }, pageUrl: 'https://m/x', item: 'd:1', ownerId: 42 });
  assert.ok(!/more on the website/.test(small.caption) && /Any record shop/.test(small.caption));
  assert.ok(!small.buttons.flat().some((b) => /Buy at/.test(b.text)));
});

test('a shop line as a button: its name and its link', () => {
  assert.deepEqual(shopLink('Rough Trade https://www.roughtrade.com/x'), { label: 'Rough Trade', url: 'https://www.roughtrade.com/x' });
  assert.deepEqual(shopLink('https://www.amazon.ca/dp/B08'), { label: 'amazon.ca', url: 'https://www.amazon.ca/dp/B08' });
  assert.deepEqual(shopLink('Any record shop'), { label: 'Any record shop', url: null });
  assert.deepEqual(shopLink('Sound Shop: https://sound.example/a, ask for Ben'), { label: 'Sound Shop, ask for Ben', url: 'https://sound.example/a' });
});

test('reservations end after 60 days, or a week after a later giving date', () => {
  const at = (d) => Date.parse(`${d}T09:00:00Z`) / 1000;
  assert.equal(reservationEnds({ created_at: at('2026-11-25'), give_on: null }), '2027-01-24');
  assert.equal(reservationEnds({ created_at: at('2026-11-25'), give_on: '2026-12-25' }), '2027-01-24'); // earlier date: 60 days
  assert.equal(reservationEnds({ created_at: at('2026-11-25'), give_on: '2027-03-01' }), '2027-03-08'); // a later date holds it
  // Three days before the end: "ending"; it wins over a nudge the same day; never twice a day.
  const r = { created_at: at('2026-11-25'), give_on: null, reminded_at: null };
  assert.equal(reminderDue(r, '2027-01-21'), 'ending');
  assert.equal(reminderDue({ ...r, reminded_at: at('2027-01-21') }, '2027-01-21'), null);
  assert.equal(reminderDue({ ...r, give_on: '2027-03-01' }, '2027-03-05'), 'ending');
});

test('the giving-date calendar in Telegram', async () => {
  const { calendarKeyboard } = await import('../lib/wishlist.ts');
  const rows = calendarKeyboard({ ownerId: 42, item: 'c:5', month: '2026-11', today: '2026-11-25', selected: '2026-11-28' });
  const flat = rows.flat();
  // Title and navigation: no going back before this month.
  assert.equal(rows[0][1].text, 'November 2026');
  assert.equal(rows[0][0].callback_data, 'noop');
  assert.equal(rows[0][2].callback_data, 'cal:42:c:5:2026-12');
  assert.deepEqual(rows[1].map((b) => b.text), ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su']);
  // Nov 1 2026 is a Sunday: six blanks first; past days aren't buttons, today and later are; the picked one is marked.
  assert.deepEqual(rows[2].slice(0, 6).map((b) => b.callback_data), Array(6).fill('noop'));
  assert.equal(flat.find((b) => b.text === '24')?.callback_data, 'noop');
  assert.equal(flat.find((b) => b.text === '25')?.callback_data, 'day:42:c:5:2026-11-25');
  assert.ok(flat.some((b) => b.text === '•28•' && b.callback_data === 'day:42:c:5:2026-11-28'));
  assert.ok(flat.every((b) => ('callback_data' in b ? b.callback_data.length <= 64 : true)));
  assert.ok(flat.some((b) => b.text === 'Clear the date' && b.callback_data === 'day:42:c:5:none'));
  assert.ok(flat.some((b) => b.text === 'Back' && b.callback_data === 'back:42:c:5'));
  // A year ahead is the last month: no › there; ‹ goes back.
  const last = calendarKeyboard({ ownerId: 42, item: 'c:5', month: '2027-11', today: '2026-11-25', selected: null });
  assert.equal(last[0][2].callback_data, 'noop');
  assert.equal(last[0][0].callback_data, 'cal:42:c:5:2027-10');
  assert.equal(last.flat().find((b) => b.text === '26')?.callback_data, 'noop'); // past today + 365
  assert.ok(!last.flat().some((b) => b.text === 'Clear the date'));
});

test('gifts: a Discogs want comes back 30 days after its gift and can be reserved again; a site wish stays gone', async () => {
  const { DatabaseSync } = await import('node:sqlite');
  const { RESERVE_SQL } = await import('../lib/wishlist.ts');
  const { giftHides } = await import('../lib/lib.ts');
  const db = new DatabaseSync(':memory:');
  db.exec(`CREATE TABLE reservations (owner_id INTEGER NOT NULL, item TEXT NOT NULL, user_id INTEGER NOT NULL, created_at INTEGER NOT NULL,
    give_on TEXT, reminded_at INTEGER, gifted_at INTEGER, PRIMARY KEY (owner_id, item))`);
  const now = Math.floor(Date.now() / 1000), day = 86400;
  const gift = (item, daysAgo) => db.prepare('INSERT INTO reservations (owner_id, item, user_id, created_at, gifted_at) VALUES (1, ?, 9, ?, ?)').run(item, now - 40 * day, now - daysAgo * day);
  gift('d:100', 40); gift('d:200', 5); gift('c:7', 40);
  const hidden = db.prepare(`SELECT item FROM reservations WHERE ${giftHides()} ORDER BY item`).all().map((r) => r.item);
  assert.deepEqual(hidden, ['c:7', 'd:200']);
  const reserve = (item, user, max = 20) => db.prepare(RESERVE_SQL).get(1, item, user, now, null, max)?.item ?? 'taken';
  assert.equal(reserve('d:100', 3), 'd:100'); // the old gift makes way: a new, open reservation
  assert.deepEqual({ ...db.prepare("SELECT user_id, gifted_at FROM reservations WHERE item = 'd:100'").get() }, { user_id: 3, gifted_at: null });
  assert.equal(reserve('d:100', 4), 'taken'); // now open: someone else can't
  assert.equal(reserve('d:200', 4), 'taken'); // a recent gift still hides it
  assert.equal(reserve('c:7', 4), 'taken'); // a site wish that was given stays given
  assert.equal(reserve('d:300', 4), 'd:300'); // nothing there yet
  // The reserver's limit is part of the statement (stress test 2026-12-05: checked before it, parallel requests passed it).
  for (let i = 0; i < 3; i++) assert.equal(reserve(`c:${50 + i}`, 6, 3), `c:${50 + i}`);
  assert.equal(reserve('c:60', 6, 3), 'taken'); // a fourth with a limit of 3
  assert.equal(db.prepare('SELECT count(*) AS n FROM reservations WHERE user_id = 6').get().n, 3);
});
