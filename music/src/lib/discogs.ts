// Discogs, server side. The server never calls Discogs: Cloudflare's shared outgoing address is over Discogs'
// per-address limit (measured 2026-10-27: 71 of 25 used before our first request). Instead it signs requests that
// the collector's browser sends (src/music/sync.ts) and stores what the browser brings back.
import { env } from 'cloudflare:workers';
import { isReservedAddress, MATCH_KEPT_SQL, oauthHeader, rowChanges, safeCoverUrl, safeStreamingUrl, seal, signablePath, toReleaseDetail, toShelfRecord, unseal, YOUTUBE_BACKFILL_SQL, type CollectionField, type Match } from '@shared/lib/lib';
import { spotifyMatch } from './spotify';
import { youtubeLengths, youtubeMatch } from './youtube';
import { db, shelfChanged, type User } from '@shared/lib/store';
import { closeOwnedReservations, closeReservations } from './wishes';

type Token = { key: string; secret: string };
const API = 'https://api.discogs.com';
const now = () => Math.floor(Date.now() / 1000);
const tokenOf = async (u: User): Promise<Token> => JSON.parse(await unseal(u.discogs_token!, env.TOKEN_KEY));
const signed = async (method: 'GET' | 'POST', url: string, token?: Token, extra?: Record<string, string>) =>
  ({ method, url, authorization: await oauthHeader(method, url, { key: env.DISCOGS_CONSUMER_KEY, secret: env.DISCOGS_CONSUMER_SECRET }, token, extra) });

// ---- Connect (OAuth 1.0a, https://www.discogs.com/developers/#page:authentication,header:authentication-oauth-flow) ----

export const requestTokenRequest = (callbackUrl: string) => signed('GET', `${API}/oauth/request_token`, undefined, { oauth_callback: callbackUrl });

export async function savePending(user: User, token: string, secret: string) {
  const d = await db();
  await d.batch([
    d.prepare('DELETE FROM oauth_pending WHERE created_at < ?').bind(now() - 900),
    d.prepare('INSERT OR REPLACE INTO oauth_pending (token, secret, user_id, created_at) VALUES (?, ?, ?, ?)').bind(token, await seal(secret, env.TOKEN_KEY), user.id, now()),
  ]);
}

/** The signed access_token request for a pending sign-in, or null when it expired or isn't this user's. */
export async function accessTokenRequest(user: User, requestToken: string, verifier: string) {
  const d = await db();
  const pending = await d.prepare('SELECT secret FROM oauth_pending WHERE token = ? AND user_id = ? AND created_at > ?')
    .bind(requestToken, user.id, now() - 900).first<{ secret: string }>();
  await d.prepare('DELETE FROM oauth_pending WHERE token = ?').bind(requestToken).run();
  if (!pending) return null;
  return signed('POST', `${API}/oauth/access_token`, { key: requestToken, secret: await unseal(pending.secret, env.TOKEN_KEY) }, { oauth_verifier: verifier });
}

export async function saveToken(user: User, token: Token) {
  await (await db()).prepare('UPDATE users SET discogs_token = ? WHERE id = ?').bind(await seal(JSON.stringify(token), env.TOKEN_KEY), user.id).run();
}

/** Links the Discogs username (from /oauth/identity). Returns an error message or null. */
export async function setUsername(user: User, username: string) {
  // shortcut: the browser reports the username, so an invited collector could claim another (unclaimed) name; fine while shelves are invite-only.
  if (!/^[\w.-]{1,64}$/.test(username)) return 'Discogs sent an unexpected username.';
  const d = await db();
  // A shelf is found by its chosen address or its Discogs name, so neither may be someone else's.
  const taken = await d.prepare('SELECT discogs_username = ?1 AS discogs FROM users WHERE (discogs_username = ?1 OR shelf_name = lower(?1)) AND id != ?2')
    .bind(username, user.id).first<{ discogs: number }>();
  if (taken?.discogs) return `The Discogs account “${username}” is already connected to another shelf.`;
  if (taken) return `“${username}” is already another collector’s shelf address, so the two shelves would clash. Please message the site’s admin.`;
  const switched = user.discogs_username && user.discogs_username.toLowerCase() !== username.toLowerCase();
  // A Discogs name that's one of the site's own addresses (settings, api, avatars…) would put the shelf behind that
  // page: it gets "<name>-shelf" instead, unless the collector already chose an address (audit 2026-12-05).
  const address = isReservedAddress(username) ? `${username.toLowerCase()}-shelf` : null;
  await d.batch([
    ...(switched ? [d.prepare('DELETE FROM records WHERE user_id = ?').bind(user.id), d.prepare('DELETE FROM wants WHERE user_id = ?').bind(user.id)] : []),
    // collection_hash: the next upload is read in full (a switched account starts with an empty shelf); record_count:
    // counted again; shelf_version: a new cache key for the shelf page (shelfData).
    d.prepare(`UPDATE users SET discogs_username = ?, shelf_name = COALESCE(shelf_name, ?), sync_error = NULL, collection_hash = NULL,
      record_count = NULL, shelf_version = shelf_version + 1 WHERE id = ?`).bind(username, address, user.id),
  ]);
  return null;
}

/** A signed GET for one of the URLs `signablePath` allows, or null. */
export async function signFor(user: User, path: string, method: 'GET' | 'POST' = 'GET') {
  const url = signablePath(path, user.discogs_username, method);
  return url && user.discogs_token ? signed(method, url, await tokenOf(user)) : null;
}

// ---- What the browser brings back ----

const RELEASE_MAX_AGE = 30 * 86400;

/** A collection upload byte for byte the same as the last one (api/discogs.ts compares their hashes first). */
export async function collectionUnchanged(user: User) {
  const d = await db();
  const row = await d.prepare(`UPDATE users SET synced_at = ?1, sync_error = NULL,
    record_count = COALESCE(record_count, (SELECT COUNT(*) FROM records WHERE user_id = ?2)) WHERE id = ?2 RETURNING record_count`)
    .bind(now(), user.id).first<{ record_count: number }>();
  return { count: row?.record_count ?? 0, missing: await missingReleases(user) };
}

// Lists cut to fit one statement each: D1 allows 100 bound parameters per statement.
const chunks = <T>(list: T[], size: number) => Array.from({ length: Math.ceil(list.length / size) }, (_, i) => list.slice(i * size, (i + 1) * size));

/** Brings the shelf in line with an uploaded collection, and keeps the upload's hash (`hash`) to know it again next time. */
export async function saveCollection(user: User, fields: CollectionField[], items: any[], hash: string) {
  if (!Array.isArray(fields) || !Array.isArray(items) || items.length > 10_000) throw new Error('Unexpected collection data');
  const records = items.map((i) => toShelfRecord(i, fields));
  if (records.some((r) => !Number.isSafeInteger(r.instanceId) || !Number.isSafeInteger(r.releaseId))) throw new Error('Unexpected collection data');
  const d = await db();
  const next = new Map(records.map((r) => [r.instanceId, JSON.stringify(r)]));
  const { results } = await d.prepare('SELECT instance_id, data FROM records WHERE user_id = ?').bind(user.id).all<{ instance_id: number; data: string }>();
  // Only what changed is written (daily write limits): most syncs find nothing new, one new record is one row.
  const { put, gone } = rowChanges(new Map(results.map((r) => [r.instance_id, r.data])), next);
  const writes = [
    ...chunks(put, 33).map((chunk) => d.prepare(`INSERT INTO records (user_id, instance_id, data) VALUES ${chunk.map(() => '(?, ?, ?)').join(', ')}
      ON CONFLICT (user_id, instance_id) DO UPDATE SET data = excluded.data`).bind(...chunk.flatMap(([id, data]) => [user.id, id, data]))),
    ...chunks(gone, 99).map((chunk) => d.prepare(`DELETE FROM records WHERE user_id = ? AND instance_id IN (${chunk.map(() => '?').join(', ')})`)
      .bind(user.id, ...chunk)),
  ];
  await d.batch([...writes,
    d.prepare('UPDATE users SET synced_at = ?, sync_error = NULL, record_count = ? WHERE id = ?').bind(now(), next.size, user.id)]);
  // A wished-for record that's now on the shelf: whoever reserved it is told, and the reservation closes. Then the
  // upload's hash is kept: if this stops halfway, the same upload isn't skipped next time but closes them then (audit
  // 2026-12-05: kept first, a retry was skipped and the reservations stayed open).
  await closeOwnedReservations(user);
  await d.prepare('UPDATE users SET collection_hash = ? WHERE id = ?').bind(hash, user.id).run();
  return { count: next.size, missing: await missingReleases(user) };
}

/** One copy the collector just added to Discogs from the site ("Add a record"): on the shelf at once, without waiting
 *  for the next collection upload, which will find it unchanged. */
export async function saveAdded(user: User, fields: CollectionField[], item: any) {
  if (!Array.isArray(fields) || typeof item?.basic_information !== 'object' || !item.basic_information) throw new Error('Unexpected collection data');
  const r = toShelfRecord(item, fields);
  if (!Number.isSafeInteger(r.instanceId) || !Number.isSafeInteger(r.releaseId)) throw new Error('Unexpected collection data');
  const d = await db();
  // collection_hash: the next upload is read in full; shelf_version: the shelf page's cache key changes (shelfData).
  const [, row] = await d.batch<{ record_count: number }>([
    d.prepare(`INSERT INTO records (user_id, instance_id, data) VALUES (?, ?, ?)
      ON CONFLICT (user_id, instance_id) DO UPDATE SET data = excluded.data`).bind(user.id, r.instanceId, JSON.stringify(r)),
    d.prepare(`UPDATE users SET collection_hash = NULL, shelf_version = shelf_version + 1,
      record_count = (SELECT COUNT(*) FROM records WHERE user_id = ?1) WHERE id = ?1 RETURNING record_count`).bind(user.id),
  ]);
  await closeOwnedReservations(user);
  return { instanceId: r.instanceId, count: row.results[0]?.record_count ?? 0, missing: await missingReleases(user), unmatched: await unmatchedReleases(user) };
}

/**
 * Replaces the user's Discogs wantlist (their wishlist when they pick Discogs). Like the collection, nothing is written
 * when nothing changed; wants that left the list close their reservations (the reserver is told).
 */
export async function saveWants(user: User, items: any[]) {
  if (!Array.isArray(items) || items.length > 10_000) throw new Error('Unexpected wantlist data');
  // A want is a release (no collection instance): its release id stands in for the instance id.
  const wants = items.map((i) => toShelfRecord({ ...i, instance_id: i?.id }, []));
  if (wants.some((w) => !Number.isSafeInteger(w.releaseId))) throw new Error('Unexpected wantlist data');
  const d = await db();
  const rows = new Map(wants.map((w) => [w.releaseId, JSON.stringify(w)]));
  const { results } = await d.prepare('SELECT release_id, data FROM wants WHERE user_id = ?').bind(user.id).all<{ release_id: number; data: string }>();
  // Only what changed is written (as for the collection).
  const { put, gone: left } = rowChanges(new Map(results.map((r) => [r.release_id, r.data])), rows);
  if (!put.length && !left.length) return { count: rows.size };
  await d.batch([
    ...chunks(put, 33).map((chunk) => d.prepare(`INSERT INTO wants (user_id, release_id, data) VALUES ${chunk.map(() => '(?, ?, ?)').join(', ')}
      ON CONFLICT (user_id, release_id) DO UPDATE SET data = excluded.data`).bind(...chunk.flatMap(([id, data]) => [user.id, id, data]))),
    ...chunks(left, 99).map((chunk) => d.prepare(`DELETE FROM wants WHERE user_id = ? AND release_id IN (${chunk.map(() => '?').join(', ')})`)
      .bind(user.id, ...chunk)),
  ]);
  await shelfChanged(user.id); // the wishlist's count
  const gone = results.filter((r) => !rows.has(r.release_id)).map((r) => ({ key: `d:${r.release_id}`, title: String(JSON.parse(r.data).title ?? '') }));
  await closeReservations(user, gone, 'removed');
  return { count: rows.size };
}

// Releases a user has or wants: details and streaming matches are fetched for both (the wishlist shows them too).
const HAS_OR_WANTS = '(SELECT user_id, data FROM records UNION ALL SELECT user_id, data FROM wants)';
const hasOrWants = (d: D1Database | D1DatabaseSession, userId: number, releaseId: number) => d.prepare(
  `SELECT json_extract(data, '$.artist') AS artist, json_extract(data, '$.title') AS title FROM records WHERE user_id = ?1 AND json_extract(data, '$.releaseId') = ?2
   UNION ALL SELECT json_extract(data, '$.artist'), json_extract(data, '$.title') FROM wants WHERE user_id = ?1 AND release_id = ?2 LIMIT 1`,
).bind(userId, releaseId).first<{ artist: string; title: string }>();

/** Releases on the user's shelf or wantlist without fresh details (or cached before the first-release date was added). */
export async function missingReleases(user: User) {
  const d = await db();
  const { results } = await d.prepare(
    `SELECT DISTINCT json_extract(r.data, '$.releaseId') AS releaseId, json_extract(r.data, '$.masterId') AS masterId FROM ${HAS_OR_WANTS} r
     LEFT JOIN releases rel ON rel.id = json_extract(r.data, '$.releaseId') AND rel.fetched_at > ?
       AND json_type(rel.data, '$.firstReleased') IS NOT NULL AND json_type(rel.data, '$.images') IS NOT NULL
     WHERE r.user_id = ? AND rel.id IS NULL`,
  ).bind(now() - RELEASE_MAX_AGE, user.id).all<{ releaseId: number; masterId: number }>();
  return results;
}

/**
 * Caches a release's details, only for releases on the uploader's own shelf. The cache is shared by everyone who owns
 * the release, so a row is replaced only when it's stale or lacks the newer keys (the same test as missingReleases):
 * another collector can't overwrite fresh details.
 */
export async function saveRelease(user: User, release: any, masterYear: unknown, firstReleased: unknown) {
  const id = Number(release?.id);
  const d = await db();
  const owned = Number.isSafeInteger(id) && await hasOrWants(d, user.id, id);
  if (!owned) return false;
  const detail = toReleaseDetail(release, Number.isSafeInteger(masterYear) ? (masterYear as number) : null, typeof firstReleased === 'string' ? firstReleased : null);
  await d.prepare(`INSERT INTO releases (id, data, fetched_at) VALUES (?1, ?2, ?3) ON CONFLICT (id) DO UPDATE SET data = excluded.data, fetched_at = excluded.fetched_at
    WHERE releases.fetched_at <= ?4 OR json_type(releases.data, '$.firstReleased') IS NULL OR json_type(releases.data, '$.images') IS NULL`)
    .bind(id, JSON.stringify(detail), now(), now() - RELEASE_MAX_AGE).run();
  return true;
}

// ---- Streaming matches (Apple Music found by the browser, Spotify looked up here) ----

const MATCH_MAX_AGE = 60 * 86400;

/** Releases on the shelf not (recently) looked up on the streaming services, with the names to search for. */
export async function unmatchedReleases(user: User) {
  const { results } = await (await db()).prepare(
    `SELECT DISTINCT json_extract(r.data, '$.releaseId') AS releaseId, json_extract(r.data, '$.artist') AS artist, json_extract(r.data, '$.title') AS title
     FROM ${HAS_OR_WANTS} r LEFT JOIN matches m ON m.release_id = json_extract(r.data, '$.releaseId') AND m.matched_at > ?
     WHERE r.user_id = ? AND m.release_id IS NULL`,
  ).bind(now() - MATCH_MAX_AGE, user.id).all<{ releaseId: number; artist: string; title: string }>();
  return results;
}

/**
 * Records matched before YouTube (or before YouTube Music's album pages were used, 2026-10-30: no `url` key) get their
 * YouTube tracks and album page here, and those matched before lengths were kept (2026-12-10) their lengths, newest
 * records first (the ones on top of the shelf), a few per call: run in the background when the owner's shelf asks for
 * missing details. An album that fails is retried on a later visit.
 */
export async function backfillYoutube(user: User, limit = 10) {
  const d = await db();
  const { results } = await d.prepare(YOUTUBE_BACKFILL_SQL).bind(user.id, limit).all<{ releaseId: number; artist: string; title: string; youtube: string | null }>();
  for (const r of results) {
    const old: Match['youtube'] = r.youtube ? JSON.parse(r.youtube) : null;
    // Matched with its album page looked up (url set, or null: not there) before lengths were kept: only the lengths are
    // added, its links stay (review 2026-12-10: matching again could swap a good album page for other uploads).
    if (old?.tracks?.length && old.url !== undefined) {
      const tracks = await youtubeLengths(old);
      if (tracks) await d.prepare(`UPDATE matches SET data = json_set(data, '$.youtube.tracks', json(?)) WHERE release_id = ?`).bind(JSON.stringify(tracks), r.releaseId).run();
      continue;
    }
    const youtube = await youtubeMatch(r.artist, r.title);
    // Failed (YouTube Music blocked and the API out of quota): try that one again on a later visit, go on with the rest.
    if (youtube === undefined) continue;
    await d.prepare(`UPDATE matches SET data = json_set(data, '$.youtube', json(?)) WHERE release_id = ?`).bind(JSON.stringify(youtube), r.releaseId).run();
  }
}

/**
 * Stores what the browser found on Apple Music (checked) plus a Spotify lookup; only for releases on the user's shelf.
 * 'shared': another collector has or wants the release and its match is fresh, so it stays (nothing is looked up).
 */
export async function saveMatch(user: User, releaseId: number, apple: any, artist?: unknown, title?: unknown) {
  const d = await db();
  const record = Number.isSafeInteger(releaseId) && await hasOrWants(d, user.id, releaseId);
  if (!record) return false;
  const kept = await d.prepare(MATCH_KEPT_SQL).bind(releaseId, now() - MATCH_MAX_AGE, user.id).first<{ kept: number }>();
  if (kept?.kept) return 'shared';
  const match: Match = {};
  const albumUrl = typeof apple?.url === 'string' ? safeStreamingUrl(apple.url, 'apple') : null;
  if (albumUrl) {
    match.apple = {
      url: albumUrl,
      artwork: typeof apple.artwork === 'string' ? safeCoverUrl(apple.artwork) : null,
      tracks: (Array.isArray(apple.tracks) ? apple.tracks : []).slice(0, 100)
        .map((t: any) => ({ title: String(t?.title ?? '').slice(0, 300), url: typeof t?.url === 'string' ? safeStreamingUrl(t.url, 'apple') : null }))
        .filter((t: { title: string; url: string | null }) => t.title && t.url),
    };
  }
  // The owner's edited artist and title when re-matching from the edit page (Discogs' spelling otherwise).
  const name = (v: unknown, fallback: string) => (typeof v === 'string' && v.trim() ? v.trim().slice(0, 300) : fallback);
  const [a, t] = [name(artist, record.artist), name(title, record.title)];
  let spotifyFailed = false;
  const [spotify, youtube] = await Promise.all([
    spotifyMatch(a, t).catch((e) => { console.log(`spotify match failed for ${releaseId}: ${e instanceof Error ? e.message : e}`); spotifyFailed = true; return undefined; }),
    youtubeMatch(a, t),
  ]);
  if (spotify) match.spotify = spotify;
  if (youtube !== undefined) match.youtube = youtube;
  // A Spotify error isn't "not on Spotify": dated so the album is looked up again in a day, not in 60 days (not on the
  // next visit either: a lasting failure, like expired keys, would re-match every album, and spend YouTube quota, on every visit).
  await d.prepare('INSERT OR REPLACE INTO matches (release_id, data, matched_at) VALUES (?, ?, ?)')
    .bind(releaseId, JSON.stringify(match), spotifyFailed ? now() - MATCH_MAX_AGE + 86400 : now()).run();
  return 'saved';
}
