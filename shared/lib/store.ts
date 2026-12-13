// D1: users, sessions, invites, synced records, cached release details, comments.
import { env } from 'cloudflare:workers';
import { AsyncLocalStorage } from 'node:async_hooks';
import type { AstroCookies } from 'astro';
import { activeLink, type ShelfRequest, type AdminCounts, SHELF_REQUESTS_SQL, ADMIN_COUNTS_SQL, escapeHtml, channelsFor, PHOTO_SQL, TELEGRAM_LINKED_SQL, TELEGRAM_LOGIN_SQL, TELEGRAM_REMOVED_SQL, commentNotices, connectCodeEmail, loginCodeEmail, loginCodeHash, loginSend, readSigned, signed, type Channel, type NoticeTopic, LOGIN_CODE_SQL, LOGIN_TRIES_PER_DAY, nameKey, newLoginCode, NOTICE_VERBS, NOTIFICATIONS_SQL, POST_COMMENTS_SQL, SHELF_THREAD, SITE_COMMENTS_SQL, COMMENTS_OFF, COMMENTS_OFF_SQL, mergeCommentPages, type CommentCursor, seenUpTo, toSiteComment, type NoticeKind, randomToken, seal, sha256, shelfView, siteDomain, unseal, type Match, type Overrides, type ReleaseDetail, type ShelfRecord } from './lib';
import { notify, sendEmail } from './notify';

// Tables are created lazily (no migration step in the deploy).
const SCHEMA = [
  `CREATE TABLE IF NOT EXISTS users (id INTEGER PRIMARY KEY, name TEXT NOT NULL, username TEXT, photo_url TEXT,
    is_collector INTEGER NOT NULL DEFAULT 0, discogs_username TEXT UNIQUE COLLATE NOCASE, discogs_token TEXT,
    synced_at INTEGER, sync_error TEXT, created_at INTEGER NOT NULL, shelf_name TEXT, shelf_note TEXT, invited_by INTEGER, shelf_request_at INTEGER,
    wishlist_source TEXT, notifications_seen_at INTEGER, notify TEXT, name_set INTEGER NOT NULL DEFAULT 0, photo_source TEXT, telegram_photo TEXT,
    collection_hash TEXT, record_count INTEGER, shelf_version INTEGER NOT NULL DEFAULT 0)`,
  `CREATE UNIQUE INDEX IF NOT EXISTS users_shelf_name ON users (shelf_name)`,
  `CREATE TABLE IF NOT EXISTS sessions (id TEXT PRIMARY KEY, user_id INTEGER NOT NULL, expires_at INTEGER NOT NULL)`,
  // Invite links since 2026-10-30, like Discord's: expiry and number of uses chosen by the creator; the code is kept
  // encrypted (TOKEN_KEY) so its creator can copy it again, and looked up by its hash (id).
  `CREATE TABLE IF NOT EXISTS invite_links (id TEXT PRIMARY KEY, code TEXT NOT NULL, created_by INTEGER NOT NULL, created_at INTEGER NOT NULL,
    expires_at INTEGER, max_uses INTEGER, uses INTEGER NOT NULL DEFAULT 0, revoked_at INTEGER)`,
  `CREATE INDEX IF NOT EXISTS invite_links_by_creator ON invite_links (created_by)`,
  `CREATE TABLE IF NOT EXISTS oauth_pending (token TEXT PRIMARY KEY, secret TEXT NOT NULL, user_id INTEGER NOT NULL, created_at INTEGER NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS records (user_id INTEGER NOT NULL, instance_id INTEGER NOT NULL, data TEXT NOT NULL, PRIMARY KEY (user_id, instance_id))`,
  // "Is this release on the user's shelf?" (each detail upload and match) without reading the whole shelf each time.
  `CREATE INDEX IF NOT EXISTS records_release ON records (user_id, json_extract(data, '$.releaseId'))`,
  `CREATE TABLE IF NOT EXISTS releases (id INTEGER PRIMARY KEY, data TEXT NOT NULL, fetched_at INTEGER NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS comments (id INTEGER PRIMARY KEY AUTOINCREMENT, shelf_id INTEGER NOT NULL, instance_id INTEGER NOT NULL,
    author_id INTEGER NOT NULL, body TEXT NOT NULL, created_at INTEGER NOT NULL, parent_id INTEGER, edited_at INTEGER)`,
  `CREATE INDEX IF NOT EXISTS comments_by_record ON comments (shelf_id, instance_id)`,
  `CREATE TABLE IF NOT EXISTS post_comments (id INTEGER PRIMARY KEY AUTOINCREMENT, slug TEXT NOT NULL, author_id INTEGER NOT NULL,
    body TEXT NOT NULL, created_at INTEGER NOT NULL, parent_id INTEGER, edited_at INTEGER)`,
  `CREATE INDEX IF NOT EXISTS post_comments_by_slug ON post_comments (slug)`,
  `CREATE TABLE IF NOT EXISTS matches (release_id INTEGER PRIMARY KEY, data TEXT NOT NULL, matched_at INTEGER NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS overrides (user_id INTEGER NOT NULL, instance_id INTEGER NOT NULL, data TEXT NOT NULL, PRIMARY KEY (user_id, instance_id))`,
  // Wishlists (2026-11-24, music/src/lib/wishes.ts): the Discogs wantlist as synced, the albums added on the site, and
  // reservations of either (item = 'd:<release id>' or 'c:<wish id>'), which the owner never sees.
  `CREATE TABLE IF NOT EXISTS wants (user_id INTEGER NOT NULL, release_id INTEGER NOT NULL, data TEXT NOT NULL, PRIMARY KEY (user_id, release_id))`,
  `CREATE TABLE IF NOT EXISTS wishes (id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER NOT NULL, data TEXT NOT NULL, created_at INTEGER NOT NULL)`,
  `CREATE INDEX IF NOT EXISTS wishes_by_user ON wishes (user_id)`,
  `CREATE TABLE IF NOT EXISTS reservations (owner_id INTEGER NOT NULL, item TEXT NOT NULL, user_id INTEGER NOT NULL, created_at INTEGER NOT NULL,
    give_on TEXT, reminded_at INTEGER, gifted_at INTEGER, PRIMARY KEY (owner_id, item))`,
  `CREATE INDEX IF NOT EXISTS reservations_by_user ON reservations (user_id)`,
  // The owner's "Most wanted" star on wishlist records, either list (user 2026-11-25).
  `CREATE TABLE IF NOT EXISTS wish_stars (owner_id INTEGER NOT NULL, item TEXT NOT NULL, PRIMARY KEY (owner_id, item))`,
  // The header bell's alerts (2026-11-26): one row per person told about a new comment (commentNotices), pointing at
  // the comment in `source` (comments / post_comments), so its current text is shown and a deleted one drops out.
  `CREATE TABLE IF NOT EXISTS notifications (id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER NOT NULL, source TEXT NOT NULL,
    comment_id INTEGER NOT NULL, kind TEXT NOT NULL, title TEXT NOT NULL, url TEXT NOT NULL, created_at INTEGER NOT NULL)`,
  `CREATE INDEX IF NOT EXISTS notifications_by_user ON notifications (user_id, id)`,
  // Accounts that log in with an email code (2026-11-26): their users row has a negative id (Telegram ids are
  // positive); the address, and whether they want messages by email. Codes waiting to be typed, stored as hashes.
  `CREATE TABLE IF NOT EXISTS email_accounts (email TEXT PRIMARY KEY, user_id INTEGER NOT NULL UNIQUE, messages INTEGER NOT NULL DEFAULT 1)`,
  `CREATE TABLE IF NOT EXISTS email_codes (email TEXT PRIMARY KEY, code_hash TEXT NOT NULL, expires_at INTEGER NOT NULL,
    tries INTEGER NOT NULL DEFAULT 0, window_at INTEGER NOT NULL, sends INTEGER NOT NULL, link_hash TEXT, connect_user INTEGER,
    tries_at INTEGER NOT NULL DEFAULT 0)`,
  // Telegram accounts connected to an account (2026-12-05: either way in, one account). Filled once from the Telegram
  // accounts that existed (their id is their Telegram id); a marker in `migrations` keeps it to once, so a Telegram
  // someone removes isn't put back on the next start. Statements of this batch run in order, in one transaction.
  `CREATE TABLE IF NOT EXISTS migrations (name TEXT PRIMARY KEY)`,
  `CREATE TABLE IF NOT EXISTS telegram_accounts (telegram_id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL UNIQUE)`,
  `INSERT OR IGNORE INTO telegram_accounts (telegram_id, user_id) SELECT id, id FROM users
    WHERE id > 0 AND NOT EXISTS (SELECT 1 FROM migrations WHERE name = 'telegram_accounts')`,
  `INSERT OR IGNORE INTO migrations (name) VALUES ('telegram_accounts')`,
  // The admin's Telegram message for each pushed commit, edited as its builds move on (music/src/lib/builds.ts).
  `CREATE TABLE IF NOT EXISTS build_messages (commit_hash TEXT PRIMARY KEY, message_id INTEGER, data TEXT NOT NULL, created_at INTEGER NOT NULL)`,
];

// Changes to existing tables after launch (new columns are also in the definitions above, for a fresh database). Each
// runs once per Worker instance alongside the schema; "duplicate column" errors are ignored. (shelf_name, parent_id,
// edited_at got a one-off manual ALTER in October 2026.) The one-use `invites` table was replaced by invite_links on
// 2026-10-30 and is dropped (user: fine to delete the old links).
const COLUMNS = ['ALTER TABLE users ADD COLUMN shelf_note TEXT', 'ALTER TABLE users ADD COLUMN invited_by INTEGER', 'ALTER TABLE users ADD COLUMN shelf_request_at INTEGER', 'DROP TABLE IF EXISTS invites',
  'ALTER TABLE users ADD COLUMN wishlist_source TEXT', 'ALTER TABLE users ADD COLUMN notifications_seen_at INTEGER',
  'ALTER TABLE email_codes ADD COLUMN link_hash TEXT', 'ALTER TABLE email_codes ADD COLUMN connect_user INTEGER',
  'ALTER TABLE users ADD COLUMN notify TEXT', 'ALTER TABLE users ADD COLUMN name_set INTEGER NOT NULL DEFAULT 0',
  'ALTER TABLE users ADD COLUMN photo_source TEXT', 'ALTER TABLE users ADD COLUMN telegram_photo TEXT',
  'ALTER TABLE email_codes ADD COLUMN tries_at INTEGER NOT NULL DEFAULT 0', 'ALTER TABLE users ADD COLUMN collection_hash TEXT',
  'ALTER TABLE users ADD COLUMN record_count INTEGER', 'ALTER TABLE users ADD COLUMN shelf_version INTEGER NOT NULL DEFAULT 0',
  'ALTER TABLE users ADD COLUMN comments_off_at INTEGER'];

let ready: Promise<unknown> | null = null;

// One round trip per Worker instance: the database is far from most visitors (each trip ~0.3 s from North America).
export async function db() {
  ready ??= Promise.all([
    env.DB.batch(SCHEMA.map((s) => env.DB.prepare(s))),
    ...COLUMNS.map((s) => env.DB.prepare(s).run().catch(() => null)),
  ]).catch((e) => { ready = null; throw e; });
  await ready;
  const request = dbRequest.getStore();
  if (!request) return env.DB;
  return (request.session ??= env.DB.withSession(request.bookmark ?? 'first-unconstrained'));
}

/**
 * One D1 session per request (set up in src/worker.ts). Read replication is on: a session reads from the nearest
 * copy (visitors in Europe aren't sent to North America), writes go to the primary, and a visitor who has just
 * written something carries its bookmark, so their next page waits for a copy that already has it.
 */
export const dbRequest = new AsyncLocalStorage<{ bookmark: string | null; session?: D1DatabaseSession }>();

const now = () => Math.floor(Date.now() / 1000);
// Rows with a JSON `data` column, as a map by one of their columns.
export const byId = <T>(rows: unknown[], key: string) => new Map((rows as Record<string, any>[]).map((r) => [r[key] as number, JSON.parse(r.data) as T]));

export interface User {
  id: number;
  name: string;
  username: string | null;
  photo_url: string | null;
  is_collector: number;
  discogs_username: string | null;
  discogs_token: string | null;
  synced_at: number | null;
  sync_error: string | null;
  created_at: number;
  /** The owner's chosen shelf address (music.ar-va.com/<shelf_name>); the Discogs username always works too. */
  shelf_name: string | null;
  /** The owner's short note about their collection, shown on their shelf and in the directory. */
  shelf_note: string | null;
  /** Who invited them (invite links since 2026-10-30). */
  invited_by: number | null;
  /** When they last asked for a shelf ("Request a shelf"), unix seconds. */
  shelf_request_at: number | null;
  /** Which wishlist their shelf shows: 'discogs' (the wantlist) or the one made on the site (null / 'custom'). */
  wishlist_source: string | null;
  /** When they last opened the header's bell, unix seconds (alerts after it are new). */
  notifications_seen_at: number | null;
  /** Where each kind of message goes (JSON, topic → channels; null: not chosen yet). lib's channelsFor. */
  notify: string | null;
  /** 1 once they chose their name here (settings, or a new email account's first step): Telegram logins keep it. */
  name_set: number;
  /** Where photo_url comes from (accounts step 5): null = Telegram's (or none while there's no Telegram), 'upload' = one
   *  they uploaded (R2, music's /avatars/), 'none' = they chose none (the ARVA leaf shows). */
  photo_source: 'upload' | 'none' | null;
  /** When the admin stopped them commenting (admin → Comments), unix seconds; null = they may comment. */
  comments_off_at: number | null;
  /** Telegram's photo, kept while another one is chosen, so "Use my Telegram photo" can bring it back. */
  telegram_photo: string | null;
  /** SHA-256 of the last collection upload (music api/discogs.ts): the same one again isn't read (audit 2026-12-05). */
  collection_hash: string | null;
  /** How many records the shelf has, kept at each save (null: not since 2026-12-05; counted once when asked). */
  record_count: number | null;
  /** Goes up with every edit of a record on the shelf and every change to its wishlist (shelfChanged): part of the cache
   *  keys of the shelf page (shelfData) and the wishlist count (music wishes.ts), so a change shows at once. */
  shelf_version: number;
}

/** The address a shelf is linked under: the chosen name, else the Discogs username. */
export const shelfSlug = (u: { shelf_name: string | null; discogs_username: string | null }) => u.shelf_name || u.discogs_username || '';

export const isAdmin = (u: User | null) => !!u && !!env.ADMIN_TELEGRAM_ID && String(u.id) === env.ADMIN_TELEGRAM_ID;
export const canCollect = (u: User | null) => !!u && (u.is_collector === 1 || isAdmin(u));

/** A Telegram account's login: its name and photo from Telegram (unless they chose their own here), its @username. */
export async function saveTelegramUser(u: { id: number; name: string; username: string | null; photoUrl: string | null }) {
  return (await (await db()).prepare(TELEGRAM_LOGIN_SQL).bind(u.id, u.name, u.username, u.photoUrl, now()).first<User>())!;
}

export const userById = async (id: number) => (await db()).prepare('SELECT * FROM users WHERE id = ?').bind(id).first<User>();

// ---- Sessions (the cookie holds a random token; D1 holds only its hash) ----

// One cookie for ar-va.com and music.ar-va.com, so a login on either counts on both.
const COOKIE = '__Secure-session';
const SESSION_DAYS = 30;
// Browsers refuse Domain=localhost, so locally each host keeps its own cookie.
const cookieDomain = (hostname: string) => (siteDomain(hostname) === 'localhost' ? undefined : siteDomain(hostname));

// Readable by the header script on every page (pre-rendered ones too), it grants nothing: first name, photo, id, and for
// collectors their shelf address (s) or that Discogs still needs connecting (d), for the account menu.
const WHO_COOKIE = 'who';
const cookieOptions = (hostname: string) => ({ secure: true, sameSite: 'lax', path: '/', maxAge: SESSION_DAYS * 86400, domain: cookieDomain(hostname) } as const);

/** Writes the header's `who` cookie; settings refreshes it on each visit (after connecting Discogs, a new address…). */
export function setWho(cookies: AstroCookies, user: User, hostname: string) {
  const shelf = canCollect(user) ? (user.discogs_username ? { s: shelfSlug(user) } : { d: 1 }) : {};
  // i: the account id, only to pick the same leaf avatar as everywhere else (lib avatarSrc) while there's no photo.
  // a: the admin, whose account menu has Admin (it only shows the link; the admin pages check for themselves).
  cookies.set(WHO_COOKIE, JSON.stringify({ n: user.name.split(' ')[0], p: user.photo_url, i: user.id, ...shelf, ...(isAdmin(user) ? { a: 1 } : {}) }), cookieOptions(hostname));
}

export async function startSession(cookies: AstroCookies, user: { id: number; name: string; photoUrl: string | null }, hostname: string) {
  const token = randomToken();
  const d = await db();
  const [, , row] = await d.batch([
    // Expired logins are cleared here, so the table doesn't keep one dead row per login forever.
    d.prepare('DELETE FROM sessions WHERE expires_at < ?').bind(now()),
    d.prepare('INSERT INTO sessions (id, user_id, expires_at) VALUES (?, ?, ?)').bind(await sha256(token), user.id, now() + SESSION_DAYS * 86400),
    d.prepare('SELECT * FROM users WHERE id = ?').bind(user.id),
  ]);
  cookies.set(COOKIE, token, { ...cookieOptions(hostname), httpOnly: true });
  // The row always exists: the Telegram callback saves the user before starting the session.
  const saved = row.results[0] as User | undefined;
  if (saved) setWho(cookies, saved, hostname);
}

// ---- Email accounts ----

const CODE_SECONDS = 600;
// The key login codes are hashed with (loginCodeHash): codes are made and checked only by ar-va.com's Worker.
const codeKey = () => env.TELEGRAM_BOT_TOKEN ?? '';

/**
 * Emails a new login code and login link (`link` turns the link's random key into its address), unless this address
 * already had 3 in the last 15 minutes ('failed': the email didn't go; 'link': the link only, past the day's wrong
 * codes). The link's key is stored hashed like the code.
 */
export async function requestLoginCode(email: string, link: (key: string) => string): Promise<'sent' | 'link' | 'wait' | 'failed'> {
  const code = newLoginCode();
  const key = randomToken();
  const row = await (await db()).prepare(LOGIN_CODE_SQL)
    .bind(email, await loginCodeHash(code, email, codeKey()), now() + CODE_SECONDS, now(), await linkHash(key), null).first<{ sends: number; tries: number }>();
  const send = row ? loginSend(row) : 'wait';
  if (send === 'wait') return 'wait';
  // Past the day's wrong codes the email has the link only ('link'): typed codes stay refused (checkLoginCode).
  if (!await sendEmail(email, loginCodeEmail(send === 'code' ? code : null, link(key)))) return 'failed';
  return send === 'code' ? 'sent' : 'link';
}

// A login link's key (128 random bits: no tries to count) is looked up by its hash alone.
const linkHash = (key: string) => loginCodeHash(key, 'link', codeKey());

/** The address a login link (still valid) is for: its page shows it before the person presses Log in. */
export async function loginLinkEmail(key: string) {
  return (await (await db()).prepare('SELECT email FROM email_codes WHERE link_hash = ? AND expires_at > ?')
    .bind(await linkHash(key), now()).first<{ email: string }>())?.email ?? null;
}

/** Uses a login link: once, and the code sent with it goes too. */
export async function useLoginLink(key: string) {
  return (await (await db()).prepare('DELETE FROM email_codes WHERE link_hash = ? AND expires_at > ? RETURNING email')
    .bind(await linkHash(key), now()).first<{ email: string }>())?.email ?? null;
}

/**
 * After a right code or a used login link: the account (made on first use), an invite opened before logging in, the
 * same session as a Telegram login; returns where to go next (a new account first chooses its name).
 */
export async function finishEmailLogin(cookies: AstroCookies, url: URL, email: string, returnTo: string) {
  const { user, isNew } = await emailAccount(email);
  const invited = await acceptPendingInvite(cookies, user, url.hostname);
  await startSession(cookies, { id: user.id, name: user.name, photoUrl: null }, url.hostname);
  const next = invited ? `${url.protocol}//music.${url.host}/settings/shelf?welcome` : returnTo;
  return isNew ? `/auth/name?return=${encodeURIComponent(next)}` : next;
}

/**
 * Checks a typed code. Each check uses up one of the day's tries first (LOGIN_TRIES_PER_DAY, in one statement, so
 * parallel guesses can't get more); the right code is used up too. The row stays after the tries run out, so the
 * limits still hold. 'locked': the day's tries are used up.
 * `connectUser`: a code to add the address to that account (settings), never a login code, and the other way round.
 */
export async function checkLoginCode(email: string, code: string, connectUser: number | null = null): Promise<'ok' | 'wrong' | 'expired' | 'locked'> {
  const d = await db();
  const row = await d.prepare('UPDATE email_codes SET tries = tries + 1 WHERE email = ? AND expires_at > ? AND tries < ? AND connect_user IS ? RETURNING code_hash, tries')
    .bind(email, now(), LOGIN_TRIES_PER_DAY, connectUser).first<{ code_hash: string; tries: number }>();
  if (!row) {
    const left = await d.prepare('SELECT tries FROM email_codes WHERE email = ?').bind(email).first<{ tries: number }>();
    return (left?.tries ?? 0) >= LOGIN_TRIES_PER_DAY ? 'locked' : 'expired';
  }
  if (/^\d{6}$/.test(code.trim()) && row.code_hash === await loginCodeHash(code.trim(), email, codeKey())) {
    await d.prepare('DELETE FROM email_codes WHERE email = ?').bind(email).run();
    return 'ok';
  }
  return row.tries >= LOGIN_TRIES_PER_DAY ? 'locked' : 'wrong';
}

const NAME_MAX = 64;
const cleanName = (s: unknown) => (typeof s === 'string' ? s.replace(/\s+/g, ' ').trim() : '');

/** The account for a checked address, made on first use (next negative id). Until they choose a name (auth/name), a
 *  neutral one: nothing of the address is ever shown. */
const NEW_NAME = 'Newcomer';
export async function emailAccount(email: string): Promise<{ user: User; isNew: boolean }> {
  const d = await db();
  const find = () => d.prepare('SELECT users.* FROM email_accounts JOIN users ON users.id = email_accounts.user_id WHERE email = ?').bind(email).first<User>();
  for (let attempt = 0; ; attempt++) {
    const found = await find();
    if (found) return { user: found, isNew: false };
    const id = ((await d.prepare('SELECT MIN(id) AS id FROM users WHERE id < 0').first<{ id: number | null }>())?.id ?? 0) - 1;
    try {
      // One transaction: an address claimed meanwhile (or the id taken) rolls both back, and the loop looks again.
      await d.batch([
        d.prepare('INSERT INTO users (id, name, created_at) VALUES (?, ?, ?)').bind(id, NEW_NAME, now()),
        d.prepare('INSERT INTO email_accounts (email, user_id) VALUES (?, ?)').bind(email, id),
      ]);
      return { user: (await find())!, isNew: true };
    } catch (e) {
      if (attempt >= 2) throw e;
    }
  }
}

/** The account's address and whether it wants messages by email; null while it has none. */
export const emailOf = async (user: User) =>
  (await db()).prepare('SELECT email, messages FROM email_accounts WHERE user_id = ?').bind(user.id).first<{ email: string; messages: number }>();

/** The account's Telegram (its id, which is also the chat the bot writes to); null while none is connected. */
export const telegramOf = async (user: User) =>
  (await db()).prepare('SELECT telegram_id FROM telegram_accounts WHERE user_id = ?').bind(user.id).first<{ telegram_id: number }>();

/** The account a Telegram account is connected to (the bot's button taps name people by their Telegram id). */
export const userByTelegram = async (telegramId: number | undefined) => (telegramId
  ? (await db()).prepare('SELECT users.* FROM telegram_accounts JOIN users ON users.id = telegram_accounts.user_id WHERE telegram_id = ?').bind(telegramId).first<User>()
  : null);

/** Where the account's messages of one kind go (lib's channelsFor): its choice, else as before; [] = nowhere. */
export async function channelsOf(user: User, topic: NoticeTopic) {
  const [telegram, email] = await Promise.all([telegramOf(user), emailOf(user)]);
  return channelsFor(user.id, !!telegram, email, user.notify, topic);
}

/** Settings → Notifications: the chosen channels for the kinds shown there; the other kinds keep what they had. */
export async function setNotify(user: User, chosen: Partial<Record<NoticeTopic, Channel[]>>) {
  let had: Record<string, unknown> = {};
  try { had = user.notify ? JSON.parse(user.notify) : {}; } catch {}
  await (await db()).prepare('UPDATE users SET notify = ? WHERE id = ?').bind(JSON.stringify({ ...had, ...chosen }), user.id).run();
}

/** Anyone names themselves (accounts step 4, 2026-12-05); from then on Telegram logins keep it (saveTelegramUser).
 *  Returns an error message or null. */
export async function setName(user: User, name: unknown) {
  const clean = cleanName(name);
  if (!clean) return 'Write your name first.';
  if (clean.length > NAME_MAX) return `Names can be up to ${NAME_MAX} characters.`;
  await (await db()).prepare('UPDATE users SET name = ?, name_set = 1 WHERE id = ?').bind(clean, user.id).run();
  return null;
}

/**
 * Settings → photo (accounts step 5): an uploaded one (its URL), 'none' (the ARVA leaf), or 'telegram' (Telegram's
 * again). Telegram's photo is kept aside meanwhile (telegram_photo). Returns the address of an upload it replaced, for
 * the caller to delete from R2.
 */
export async function setPhoto(user: User, choice: { upload: string } | 'none' | 'telegram') {
  const d = await db();
  // The photo before, read in the same transaction as the change: two uploads at once each get back the one they
  // really replaced, so neither file is left behind (audit 2026-12-05).
  const [before] = await d.batch([
    d.prepare('SELECT photo_url, photo_source FROM users WHERE id = ?').bind(user.id),
    d.prepare(PHOTO_SQL).bind(user.id, typeof choice === 'object' ? 'upload' : choice, typeof choice === 'object' ? choice.upload : null),
  ]);
  const old = before.results[0] as { photo_url: string | null; photo_source: string | null } | undefined;
  return old?.photo_source === 'upload' ? old.photo_url : null;
}

// ---- One account, two ways in (docs/superpowers/specs/2026-12-05-accounts-design.md) ----

type TelegramProfile = { id: number; name: string; username: string | null; photoUrl: string | null };

/**
 * The account a Telegram login is for: the one that Telegram is connected to (an email account's too). Otherwise a new
 * Telegram account (its id is the Telegram id), unless an account with that id had Telegram removed: 'removed', it
 * logs in by email and connects Telegram again. Telegram accounts take their name (until they choose one here) and
 * photo from Telegram; an account that started with email gets the @username, and the photo while it has none.
 */
export async function telegramLogin(tg: TelegramProfile): Promise<User | 'removed'> {
  const d = await db();
  for (let attempt = 0; ; attempt++) {
    const linked = await userByTelegram(tg.id);
    if (linked) {
      if (linked.id === tg.id) return saveTelegramUser(tg);
      return (await d.prepare(TELEGRAM_LINKED_SQL).bind(tg.username, tg.photoUrl, linked.id).first<User>())!;
    }
    if (await userById(tg.id)) return 'removed';
    try {
      // One transaction: a second login at the same moment rolls this back, and the loop finds the account it made.
      const [made] = await d.batch([
        d.prepare('INSERT INTO users (id, name, username, photo_url, telegram_photo, created_at) VALUES (?1, ?2, ?3, ?4, ?4, ?5) RETURNING *').bind(tg.id, tg.name, tg.username, tg.photoUrl, now()),
        d.prepare('INSERT INTO telegram_accounts (telegram_id, user_id) VALUES (?, ?)').bind(tg.id, tg.id),
      ]);
      return made.results[0] as User;
    } catch (e) {
      if (attempt >= 2) throw e;
    }
  }
}

/**
 * Settings → add an email: a code to it, for this account only ('taken': another account has it; 'yours': this one
 * already does; 'has': this account already has an address). The code works only typed in settings while logged in
 * as this account (checkLoginCode with connectUser), so a forwarded email adds nothing.
 */
export async function requestConnectCode(user: User, email: string): Promise<'sent' | 'wait' | 'locked' | 'failed' | 'taken' | 'yours' | 'has'> {
  const d = await db();
  const [owner, own] = await Promise.all([
    d.prepare('SELECT user_id FROM email_accounts WHERE email = ?').bind(email).first<{ user_id: number }>(),
    emailOf(user),
  ]);
  if (owner) return owner.user_id === user.id ? 'yours' : 'taken';
  if (own) return 'has';
  const code = newLoginCode();
  const row = await d.prepare(LOGIN_CODE_SQL)
    .bind(email, await loginCodeHash(code, email, codeKey()), now() + CODE_SECONDS, now(), null, user.id).first<{ sends: number; tries: number }>();
  // The login's limits (loginSend); past the day's wrong codes there's no link to send instead, so it's locked.
  const send = row ? loginSend(row) : 'wait';
  if (send !== 'code') return send === 'wait' ? 'wait' : 'locked';
  return (await sendEmail(email, connectCodeEmail(code))) ? 'sent' : 'failed';
}

/** Settings → the typed code: the address joins this account (messages on), unless it was taken meanwhile. */
export async function connectEmail(user: User, email: string, code: string): Promise<'ok' | 'wrong' | 'expired' | 'locked' | 'taken'> {
  const checked = await checkLoginCode(email, code, user.id);
  if (checked !== 'ok') return checked;
  try {
    await (await db()).prepare('INSERT INTO email_accounts (email, user_id) VALUES (?, ?)').bind(email, user.id).run();
    return 'ok';
  } catch {
    return 'taken';
  }
}

/** Removing a way in: only while the other one stays (one statement each, so two at once can't remove both). */
export async function removeEmail(user: User) {
  const r = await (await db()).prepare('DELETE FROM email_accounts WHERE user_id = ?1 AND EXISTS (SELECT 1 FROM telegram_accounts WHERE user_id = ?1)').bind(user.id).run();
  return r.meta.changes > 0;
}
export async function removeTelegram(user: User) {
  const d = await db();
  const r = await d.prepare('DELETE FROM telegram_accounts WHERE user_id = ?1 AND EXISTS (SELECT 1 FROM email_accounts WHERE user_id = ?1)').bind(user.id).run();
  if (!r.meta.changes) return false;
  // Its photo goes with it (spec: removing a way in removes its data); an uploaded one stays.
  await d.prepare(TELEGRAM_REMOVED_SQL).bind(user.id).run();
  return true;
}

// Connecting Telegram (spec: accounts step 2). Settings (music) starts it: a signed, 10-minute token for this account
// in a cookie both hosts read. Telegram's login comes back to ar-va.com/auth/telegram: with that token, and signed data
// newer than it, the Telegram account waits (signed, 10 minutes) for the person to confirm it on /auth/connect; a link
// someone else prepared can't connect their Telegram to your account (no token, or data older than it, and you see
// whose Telegram it is before anything changes).
const TG_CONNECT = 'tg_connect', TG_PENDING = 'tg_pending', CONNECT_SECONDS = 600;
const connectKey = () => (env.TELEGRAM_BOT_TOKEN ? `connect:${env.TELEGRAM_BOT_TOKEN}` : '');
const shortCookie = (hostname: string) => ({ ...cookieOptions(hostname), httpOnly: true, maxAge: CONNECT_SECONDS });
export type PendingTelegram = { u: number; t: number; n: string; un: string | null; p: string | null };

export async function startTelegramConnect(cookies: AstroCookies, user: User, hostname: string) {
  cookies.set(TG_CONNECT, await signed({ u: user.id }, connectKey()), shortCookie(hostname));
}

/**
 * On /auth/telegram: 'none' (no connect under way: a login), 'pending' (the Telegram account waits for confirming),
 * or 'expired' (a token too old, for someone else, or older than Telegram's data: nothing happens).
 */
export async function takeTelegramConnect(cookies: AstroCookies, tg: TelegramProfile, authDate: number, hostname: string): Promise<'none' | 'pending' | 'expired'> {
  const raw = cookies.get(TG_CONNECT)?.value;
  if (!raw) return 'none';
  cookies.delete(TG_CONNECT, { path: '/', domain: cookieDomain(hostname) });
  const [token, user] = await Promise.all([readSigned<{ u: number }>(raw, connectKey(), CONNECT_SECONDS), currentUser(cookies)]);
  if (!token || !user || token.u !== user.id || authDate < token.iat - 5) return 'expired';
  const pending: PendingTelegram = { u: user.id, t: tg.id, n: tg.name, un: tg.username, p: tg.photoUrl };
  cookies.set(TG_PENDING, await signed(pending, connectKey()), shortCookie(hostname));
  return 'pending';
}

/** The Telegram account waiting to be confirmed for this account, or null (none, too old, or someone else's). */
export async function pendingTelegram(cookies: AstroCookies, user: User) {
  const p = await readSigned<PendingTelegram>(cookies.get(TG_PENDING)?.value, connectKey(), CONNECT_SECONDS);
  return p && p.u === user.id ? p : null;
}

/** Confirmed: the Telegram account joins this one ('taken': another account has it; 'has': this one already has one). */
export async function connectTelegram(cookies: AstroCookies, user: User, p: PendingTelegram, hostname: string): Promise<'ok' | 'taken' | 'has'> {
  cookies.delete(TG_PENDING, { path: '/', domain: cookieDomain(hostname) });
  const d = await db();
  if (await d.prepare('SELECT 1 FROM telegram_accounts WHERE telegram_id = ?').bind(p.t).first()) return 'taken';
  try {
    await d.batch([
      d.prepare('INSERT INTO telegram_accounts (telegram_id, user_id) VALUES (?, ?)').bind(p.t, user.id),
      d.prepare(TELEGRAM_LINKED_SQL).bind(p.un, p.p, user.id),
    ]);
    return 'ok';
  } catch {
    return (await d.prepare('SELECT 1 FROM telegram_accounts WHERE telegram_id = ?').bind(p.t).first()) ? 'taken' : 'has';
  }
}

export async function currentUser(cookies: AstroCookies): Promise<User | null> {
  const token = cookies.get(COOKIE)?.value;
  if (!token) return null;
  return (await db()).prepare('SELECT users.* FROM sessions JOIN users ON users.id = sessions.user_id WHERE sessions.id = ? AND expires_at > ?')
    .bind(await sha256(token), now()).first<User>();
}

export async function endSession(cookies: AstroCookies, hostname: string) {
  const token = cookies.get(COOKIE)?.value;
  if (token) await (await db()).prepare('DELETE FROM sessions WHERE id = ?').bind(await sha256(token)).run();
  cookies.delete(COOKIE, { path: '/', domain: cookieDomain(hostname) });
  cookies.delete(WHO_COOKIE, { path: '/', domain: cookieDomain(hostname) });
}

// ---- Invites ----

/** "Request a shelf": once a week at most; the admin gets a Telegram message (settings sends it). */
export const REQUEST_EVERY_DAYS = 7;
export async function requestShelf(user: User): Promise<'sent' | 'recent' | 'collector'> {
  if (canCollect(user)) return 'collector';
  const res = await (await db()).prepare('UPDATE users SET shelf_request_at = ?1 WHERE id = ?2 AND (shelf_request_at IS NULL OR shelf_request_at < ?3)')
    .bind(now(), user.id, now() - REQUEST_EVERY_DAYS * 86400).run();
  return res.meta.changes ? 'sent' : 'recent';
}
export const adminTelegramId = () => Number(env.ADMIN_TELEGRAM_ID) || 0;

/** Discord's choices (0 = never / no limit). "Never" and "No limit" are the admin's only (user, 2026-10-30). */
export const INVITE_EXPIRY = [['30 minutes', 1800], ['1 hour', 3600], ['6 hours', 21600], ['12 hours', 43200], ['1 day', 86400], ['7 days', 604800], ['Never', 0]] as const;
export const INVITE_USES = [['No limit', 0], ['1 use', 1], ['5 uses', 5], ['10 uses', 10], ['25 uses', 25], ['50 uses', 50], ['100 uses', 100]] as const;
/** What `user` may pick, and their defaults: Discord's (7 days, no limit) for the admin, 7 days and 10 uses otherwise. */
export function inviteOptions(user: User) {
  const admin = isAdmin(user);
  return {
    expiry: INVITE_EXPIRY.filter(([, v]) => admin || v > 0),
    uses: INVITE_USES.filter(([, v]) => admin || v > 0),
    defaults: { expiresIn: 604800, maxUses: admin ? 0 : 10 },
  };
}
/** Active invite links a collector may have at once (the admin has no limit): keeps growth, and the bill, in check. */
export const OPEN_INVITES_MAX = 5;

/**
 * A new invite link (`expiresIn` seconds, `maxUses`; 0 = never / no limit). Values `by` may not pick become their
 * defaults. Null when `by` already has too many working links.
 */
export async function createInvite(by: User, expiresIn: number, maxUses: number) {
  const { expiry, uses, defaults } = inviteOptions(by);
  if (!expiry.some(([, v]) => v === expiresIn)) expiresIn = defaults.expiresIn;
  if (!uses.some(([, v]) => v === maxUses)) maxUses = defaults.maxUses;
  const d = await db();
  if (!isAdmin(by)) {
    const open = await d.prepare(`SELECT COUNT(*) AS n FROM invite_links WHERE created_by = ?2 AND ${activeLink()}`).bind(now(), by.id).first<{ n: number }>();
    if ((open?.n ?? 0) >= OPEN_INVITES_MAX) return null;
  }
  // Short like a Discord code (10 characters, ~60 bits): links expire or run out, and are revocable.
  const code = randomToken().slice(0, 10);
  await d.prepare('INSERT INTO invite_links (id, code, created_by, created_at, expires_at, max_uses) VALUES (?, ?, ?, ?, ?, ?)')
    .bind(await sha256(code), await seal(code, env.TOKEN_KEY), by.id, now(), expiresIn ? now() + expiresIn : null, maxUses || null).run();
  return code;
}

/**
 * Someone asked for a shelf and the admin sends them an invite (the admin page's Send invite, the Telegram button under
 * the request): a one-use, 7-day link made as the admin, sent the way they get invite messages. `sent` false: it didn't
 * go out, so the admin passes `link` on another way; `why` says which way failed. The caller checks canCollect first.
 */
export async function inviteToShelf(admin: User, person: User, host: string) {
  const link = `https://${host}/invite/${await createInvite(admin, 604800, 1)}`;
  const [sent] = await notify([{
    userId: person.id,
    topic: 'invites',
    text: `<b>${escapeHtml(admin.name)}</b> invited you to put your record collection on music.ar-va.com.\n\nThe link works once, for 7 days.`,
    buttons: [[{ text: 'Accept the invite', url: link }]],
  }]);
  const why: 'telegram' | 'email' = (await channelsOf(person, 'invites')).includes('telegram') ? 'telegram' : 'email';
  return { link, sent: !!sent, why };
}

/** The admin page's counts (comments and new people: the last 30 days). */
export async function adminCounts() {
  return (await (await db()).prepare(ADMIN_COUNTS_SQL).bind(now() - 30 * 86400, adminTelegramId()).first<AdminCounts>())!;
}

export async function listShelfRequests() {
  return (await (await db()).prepare(SHELF_REQUESTS_SQL).bind(adminTelegramId()).all<ShelfRequest>()).results;
}

/** Active invite links, newest first: the user's own, or everyone's for the admin (like Discord's Invites tab). */
export async function listInvites(by: User) {
  const mine = isAdmin(by) ? '' : ' AND l.created_by = ?2';
  const q = (await db()).prepare(`SELECT l.id, l.code, l.created_by, l.created_at, l.expires_at, l.max_uses, l.uses, users.name AS inviter
    FROM invite_links l JOIN users ON users.id = l.created_by WHERE ${activeLink('l.')}${mine} ORDER BY l.created_at DESC, l.rowid DESC LIMIT 50`);
  const { results } = await (mine ? q.bind(now(), by.id) : q.bind(now()))
    .all<{ id: string; code: string; created_by: number; created_at: number; expires_at: number | null; max_uses: number | null; uses: number; inviter: string }>();
  // A link sealed with an older TOKEN_KEY can't be shown any more (it still works); it's left out.
  const shown = await Promise.all(results.map(async (r) => ({ ...r, code: await unseal(r.code, env.TOKEN_KEY).catch(() => null) })));
  return shown.filter((r): r is typeof r & { code: string } => r.code !== null);
}

/** Stops a link working: its creator's, or any for the admin. */
export async function revokeInvite(by: User, id: string) {
  await (await db()).prepare(`UPDATE invite_links SET revoked_at = ? WHERE id = ? AND revoked_at IS NULL${isAdmin(by) ? '' : ' AND created_by = ?'}`)
    .bind(...[now(), id, ...(isAdmin(by) ? [] : [by.id])]).run();
}

/**
 * A working invite: who sent it (their shelf for the preview), when it expires and how many uses are left (null =
 * never / no limit). Null when the code is used up, expired, revoked or unknown.
 */
export async function inviteDetails(code: string) {
  return (await db()).prepare(`SELECT users.id, users.name, users.photo_url, users.shelf_name, users.discogs_username, l.expires_at, l.max_uses - l.uses AS uses_left
    FROM invite_links l JOIN users ON users.id = l.created_by WHERE l.id = ?2 AND ${activeLink('l.')}`).bind(now(), await sha256(code))
    .first<{ id: number; name: string; photo_url: string | null; shelf_name: string | null; discogs_username: string | null; expires_at: number | null; uses_left: number | null }>();
}

// The invite someone opened while logged out: whichever way they then log in (Telegram's window, the login page, the
// login page's other buttons), the Telegram callback accepts it, so the invite isn't lost on the way.
const INVITE_COOKIE = 'invite';
export const rememberInvite = (cookies: AstroCookies, code: string, hostname: string) =>
  cookies.set(INVITE_COOKIE, code, { ...cookieOptions(hostname), maxAge: 86400, httpOnly: true });
export const hasPendingInvite = (cookies: AstroCookies) => cookies.has(INVITE_COOKIE);
/** Accepts the remembered invite (once) for someone who isn't a collector yet; true if that made them one. */
export async function acceptPendingInvite(cookies: AstroCookies, user: User, hostname: string) {
  const code = cookies.get(INVITE_COOKIE)?.value;
  if (!code) return false;
  cookies.delete(INVITE_COOKIE, { path: '/', domain: cookieDomain(hostname) });
  return !canCollect(user) && (await acceptInvite(code, user));
}

/** Makes the user a collector (and remembers who invited them) if the link still works. Returns false otherwise. */
export async function acceptInvite(code: string, user: User) {
  const d = await db();
  const link = await d.prepare(`UPDATE invite_links SET uses = uses + 1 WHERE id = ?2 AND ${activeLink()} RETURNING created_by`)
    .bind(now(), await sha256(code)).first<{ created_by: number }>();
  if (!link) return false;
  await d.prepare('UPDATE users SET is_collector = 1, invited_by = ? WHERE id = ?').bind(link.created_by, user.id).run();
  return true;
}

/** Disconnects Discogs and removes the shelf; `revoke` also takes away collector access (admin only). */
export async function removeShelf(userId: number, revoke: boolean) {
  const d = await db();
  await d.batch([
    d.prepare('DELETE FROM records WHERE user_id = ?').bind(userId),
    // The Discogs copies go (a reconnect brings them back, and edits, reservations and stars on them reattach by id).
    d.prepare('DELETE FROM wants WHERE user_id = ?').bind(userId),
    // The albums added on the site, reservations and stars only when the admin removes the collector: disconnecting
    // Discogs to reconnect must not lose them (nobody is told: the shelf itself is gone).
    ...(revoke ? ['wishes WHERE user_id', 'reservations WHERE owner_id', 'wish_stars WHERE owner_id'].map((t) => d.prepare(`DELETE FROM ${t} = ?`).bind(userId)) : []),
    // collection_hash too: the shelf is empty now, so the next upload must be saved in full.
    d.prepare(`UPDATE users SET discogs_username = NULL, discogs_token = NULL, synced_at = NULL, sync_error = NULL, collection_hash = NULL, record_count = NULL${revoke ? ', is_collector = 0' : ''} WHERE id = ?`).bind(userId),
    // Someone no longer a collector can't bring in others with links they made before.
    ...(revoke ? [d.prepare('UPDATE invite_links SET revoked_at = ? WHERE created_by = ? AND revoked_at IS NULL').bind(now(), userId)] : []),
  ]);
}

// ---- Shelves ----

const collectorSql = (table = '') => `(${table}is_collector = 1 OR ${table}id = ${Number(env.ADMIN_TELEGRAM_ID) || 0})`;
// The shelf at music.ar-va.com/<?1>: by its chosen name or its Discogs username.
export const ownerWhere = () => `(shelf_name = lower(?1) OR discogs_username = ?1) AND discogs_username IS NOT NULL AND ${collectorSql()}`;

export async function shelfOwner(name: string) {
  return (await db()).prepare(`SELECT * FROM users WHERE ${ownerWhere()}`).bind(name).first<User>();
}

/** Sets (or clears, with null) the user's shelf address. Returns an error message or null. */
export async function setShelfName(user: User, name: string | null) {
  const d = await db();
  // Taken, or a look-alike of another collector's address or Discogs name (dashes, underscores and dots ignored).
  const key = (col: string) => `replace(replace(replace(lower(${col}), '-', ''), '_', ''), '.', '')`;
  if (name && await d.prepare(`SELECT id FROM users WHERE id != ?2 AND (${key('shelf_name')} = ?1 OR ${key('discogs_username')} = ?1)`).bind(nameKey(name), user.id).first()) {
    return 'That address is taken, or too close to another collector’s. Please pick another.';
  }
  await d.prepare('UPDATE users SET shelf_name = ? WHERE id = ?').bind(name, user.id).run();
  return null;
}

export { SHELF_THREAD };
const commentsSql = `SELECT c.id, body, c.created_at, c.edited_at, c.parent_id, author_id, users.name, users.username, users.photo_url
  FROM comments c JOIN users ON users.id = c.author_id`;

/**
 * Everything a shelf page shows, in one round trip: the owner (by shelf name or Discogs username), their records with
 * edits, cached details and streaming matches, and the comments on the shelf itself.
 */
export async function shelfData(name: string) {
  const d = await db();
  const [users, comments] = await d.batch([
    d.prepare(`SELECT * FROM users WHERE ${ownerWhere()}`).bind(name),
    d.prepare(`${commentsSql} WHERE shelf_id = (SELECT id FROM users WHERE ${ownerWhere()}) AND instance_id = ${SHELF_THREAD} ORDER BY c.id`).bind(name),
  ]);
  const owner = (users.results[0] as User | undefined) ?? null;
  // The records with their details, matches and edits: kept 5 minutes under a key that changes with every new
  // collection upload and every edit, so changes show at once; details found in the background show within 5 minutes.
  const records = owner ? await cached(`shelf:${owner.id}:${owner.collection_hash}:${owner.shelf_version}`, 300, () => shelfRecordsView(owner.id)) : [];
  return { owner, records, comments: comments.results as Comment[] };
}

/** A shelf's records as its page shows them: the owner's edits applied, newest first (by their own "Added on" dates). */
async function shelfRecordsView(userId: number) {
  const releaseIds = `(SELECT json_extract(data, '$.releaseId') FROM records WHERE user_id = ?1)`;
  const d = await db();
  const q = (sql: string) => d.prepare(sql).bind(userId);
  const [records, overrides, releases, matches] = await d.batch([
    q('SELECT data FROM records WHERE user_id = ?1'),
    q('SELECT instance_id, data FROM overrides WHERE user_id = ?1'),
    q(`SELECT id, data FROM releases WHERE id IN ${releaseIds}`),
    q(`SELECT release_id, data FROM matches WHERE release_id IN ${releaseIds}`),
  ]);
  const details = byId<ReleaseDetail>(releases.results, 'id');
  const edits = byId<Overrides>(overrides.results, 'instance_id');
  const found = byId<Match>(matches.results, 'release_id');
  return (records.results as { data: string }[]).map((r) => JSON.parse(r.data) as ShelfRecord)
    .map((r) => shelfView(r, details.get(r.releaseId) ?? null, edits.get(r.instanceId) ?? {}, found.get(r.releaseId) ?? null))
    .sort((a, b) => b.added.localeCompare(a.added));
}

/** Everything for the owner's CSV export, in one round trip: each record with its cached details, match and edits. */
export async function collectionExport(userId: number) {
  const releaseIds = `(SELECT json_extract(data, '$.releaseId') FROM records WHERE user_id = ?1)`;
  const d = await db();
  const [records, overrides, releases, matches] = await d.batch([
    d.prepare('SELECT data FROM records WHERE user_id = ?1').bind(userId),
    d.prepare('SELECT instance_id, data FROM overrides WHERE user_id = ?1').bind(userId),
    d.prepare(`SELECT id, data FROM releases WHERE id IN ${releaseIds}`).bind(userId),
    d.prepare(`SELECT release_id, data FROM matches WHERE release_id IN ${releaseIds}`).bind(userId),
  ]);
  const details = byId<ReleaseDetail>(releases.results, 'id');
  const edits = byId<Overrides>(overrides.results, 'instance_id');
  const found = byId<Match>(matches.results, 'release_id');
  return (records.results as { data: string }[]).map((row) => {
    const record = JSON.parse(row.data) as ShelfRecord;
    return { record, detail: details.get(record.releaseId) ?? null, match: found.get(record.releaseId) ?? null, overrides: edits.get(record.instanceId) ?? {} };
  });
}

export async function setShelfNote(userId: number, note: string | null) {
  await (await db()).prepare('UPDATE users SET shelf_note = ? WHERE id = ?').bind(note, userId).run();
}

/** Everything a record page shows, in one round trip: owner, record, the owner's edits, cached details, match, comments. */
export async function recordData(name: string, instanceId: number) {
  const owner = `(SELECT id FROM users WHERE ${ownerWhere()})`;
  const releaseId = `(SELECT json_extract(data, '$.releaseId') FROM records WHERE user_id = ${owner} AND instance_id = ?2)`;
  const d = await db();
  const q = (sql: string) => d.prepare(sql).bind(name, instanceId);
  const [users, records, overrides, releases, matches, comments, shelfSize] = await d.batch([
    d.prepare(`SELECT * FROM users WHERE ${ownerWhere()}`).bind(name),
    q(`SELECT data FROM records WHERE user_id = ${owner} AND instance_id = ?2`),
    q(`SELECT data FROM overrides WHERE user_id = ${owner} AND instance_id = ?2`),
    q(`SELECT data FROM releases WHERE id = ${releaseId}`),
    q(`SELECT data FROM matches WHERE release_id = ${releaseId}`),
    q(`${commentsSql} WHERE shelf_id = ${owner} AND instance_id = ?2 ORDER BY c.id`),
    // The owner's card under the album shows their shelf's size: the stored count (counting the shelf, which reads every
    // record, only for a shelf not saved since the count was kept; audit 2026-12-05).
    d.prepare(`SELECT COALESCE(record_count, (SELECT COUNT(*) FROM records WHERE user_id = users.id)) AS n FROM users WHERE ${ownerWhere()}`).bind(name),
  ]);
  const one = <T>(r: { results: unknown[] }) => (r.results[0] ? (JSON.parse((r.results[0] as { data: string }).data) as T) : null);
  return {
    owner: (users.results[0] as User | undefined) ?? null,
    record: one<ShelfRecord>(records),
    overrides: one<Overrides>(overrides) ?? {},
    detail: one<ReleaseDetail>(releases),
    match: one<Match>(matches),
    comments: comments.results as Comment[],
    shelfSize: (shelfSize.results[0] as { n: number } | undefined)?.n ?? 0,
  };
}

/**
 * How many of the owner's records Discogs dated on this record's day (a bulk-entry day means the date is doubtful). It
 * reads the whole shelf, so only the owner's record page asks (the question is only theirs; audit 2026-12-05: every
 * visitor's page counted, and a crawl of a big shelf's record pages read millions of rows).
 */
export async function sameDayCount(userId: number, instanceId: number) {
  return (await (await db()).prepare(`SELECT COUNT(*) AS n FROM records WHERE user_id = ?1 AND substr(json_extract(data, '$.added'), 1, 10) =
    (SELECT substr(json_extract(data, '$.added'), 1, 10) FROM records WHERE user_id = ?1 AND instance_id = ?2)`).bind(userId, instanceId).first<{ n: number }>())?.n ?? 0;
}

export async function adminShelfOwner() {
  return (await db()).prepare('SELECT * FROM users WHERE id = ? AND discogs_username IS NOT NULL').bind(Number(env.ADMIN_TELEGRAM_ID) || 0).first<User>();
}

/** For the admin: every collector, with who invited them. */
export async function listCollectors() {
  const { results } = await (await db()).prepare(`SELECT users.*, referrer.name AS invited_by_name
    FROM users LEFT JOIN users referrer ON referrer.id = users.invited_by
    WHERE ${collectorSql('users.')} ORDER BY users.name`).all<User & { invited_by_name: string | null }>();
  return results;
}

/**
 * The same answer for `seconds` at this Cloudflare location (the Workers Cache API), for what crawlers fetch most: the
 * shelf list reads every record of every shelf, a shelf page about five times its records. Audit 2026-12-05: since
 * September 2026, D1's free plan stops answering for the rest of the day after 5 million rows read. Public data only
 * (it's in the pages anyway), as JSON; a cache that fails just means loading it.
 */
export async function cached<T>(key: string, seconds: number, load: () => Promise<T>): Promise<T> {
  // Under this deploy's version (wrangler.jsonc version_metadata): a deploy that changes what's kept never gets the
  // last deploy's answers (audit 2026-12-05).
  const version = (env as { CF_VERSION_METADATA?: { id: string } }).CF_VERSION_METADATA?.id ?? '';
  const url = `https://music.ar-va.com/__data-cache/${version}/${encodeURIComponent(key)}`;
  const cache = (globalThis as { caches?: { default?: Cache } }).caches?.default;
  const hit = await cache?.match(url).catch(() => undefined);
  if (hit) return hit.json() as Promise<T>;
  const value = await load();
  await cache?.put(url, new Response(JSON.stringify(value), { headers: { 'Content-Type': 'application/json', 'Cache-Control': `max-age=${seconds}` } }))
    .catch((e) => console.log('cache put failed', key, e));
  return value;
}

/** The shelf list (music.ar-va.com, the login page, invites): kept 5 minutes (cached), a new record shows within that. */
export const directory = (perShelf = 5) => cached(`directory:${perShelf}`, 300, () => loadDirectory(perShelf));
/** The shelves page's shelves, names and addresses only (no records read): what a mistyped address is compared with. */
export const shelfNames = () => cached('shelf-names', 300, async () => (await (await db()).prepare(
  `SELECT name, shelf_name, discogs_username FROM users WHERE discogs_username IS NOT NULL AND ${collectorSql()}
    AND EXISTS (SELECT 1 FROM records WHERE user_id = users.id)`,
).all<{ name: string; shelf_name: string | null; discogs_username: string }>()).results);

/** Every shelf with its latest records, most recently added to first, in one round trip (reads every record: cached). */
async function loadDirectory(perShelf: number) {
  const latest = `SELECT user_id, instance_id, data FROM (SELECT user_id, instance_id, data,
    ROW_NUMBER() OVER (PARTITION BY user_id ORDER BY json_extract(data, '$.added') DESC) AS n FROM records) WHERE n <= ${perShelf}`;
  const d = await db();
  const [shelves, records, overrides] = await d.batch([
    d.prepare(`SELECT users.id, users.name, users.username, users.photo_url, users.discogs_username, users.shelf_name, users.shelf_note,
      COUNT(*) AS count, MAX(json_extract(records.data, '$.added')) AS latest,
      (SELECT COUNT(*) FROM comments WHERE shelf_id = users.id AND instance_id = ${SHELF_THREAD}) AS comments
      FROM users JOIN records ON records.user_id = users.id
      WHERE discogs_username IS NOT NULL AND ${collectorSql('users.')} GROUP BY users.id ORDER BY latest DESC`),
    d.prepare(latest),
    d.prepare(`SELECT o.user_id, o.instance_id, o.data FROM overrides o JOIN (${latest}) l ON l.user_id = o.user_id AND l.instance_id = o.instance_id`),
  ]);
  const edits = new Map((overrides.results as { user_id: number; instance_id: number; data: string }[]).map((o) => [`${o.user_id}/${o.instance_id}`, JSON.parse(o.data) as Overrides]));
  const byUser = new Map<number, ReturnType<typeof shelfView>[]>();
  for (const row of records.results as { user_id: number; instance_id: number; data: string }[]) {
    const r = JSON.parse(row.data) as ShelfRecord;
    const list = byUser.get(row.user_id) ?? [];
    list.push(shelfView(r, null, edits.get(`${row.user_id}/${row.instance_id}`) ?? {}));
    byUser.set(row.user_id, list);
  }
  return (shelves.results as { id: number; name: string; username: string | null; photo_url: string | null; discogs_username: string;
    shelf_name: string | null; shelf_note: string | null; count: number; comments: number }[])
    .map((s) => ({ ...s, records: (byUser.get(s.id) ?? []).sort((a, b) => b.added.localeCompare(a.added)) }));
}

export async function shelfRecord(userId: number, instanceId: number) {
  const row = await (await db()).prepare('SELECT data FROM records WHERE user_id = ? AND instance_id = ?').bind(userId, instanceId).first<{ data: string }>();
  return row ? (JSON.parse(row.data) as ShelfRecord) : null;
}

// ---- Owner edits: only the changed values are stored; Discogs' own data stays untouched underneath ----

export async function saveOverrides(userId: number, instanceId: number, data: Overrides) {
  const d = await db();
  await d.batch([
    Object.keys(data).length
      ? d.prepare('INSERT OR REPLACE INTO overrides (user_id, instance_id, data) VALUES (?, ?, ?)').bind(userId, instanceId, JSON.stringify(data))
      : d.prepare('DELETE FROM overrides WHERE user_id = ? AND instance_id = ?').bind(userId, instanceId),
    d.prepare(SHELF_CHANGED_SQL).bind(userId),
  ]);
}

// New cache keys for the shelf page and the wishlist count (User.shelf_version), so a change shows at once, to everyone.
const SHELF_CHANGED_SQL = 'UPDATE users SET shelf_version = shelf_version + 1 WHERE id = ?';
/** After a change to a shelf's wishlist (its own list, the source shown, a gift): its count shows it at once. */
export async function shelfChanged(userId: number) {
  await (await db()).prepare(SHELF_CHANGED_SQL).bind(userId).run();
}

// ---- Comments ----

export const COMMENT_MAX = 2000;
const COMMENTS_PER_10_MIN = 10;

export interface Comment {
  id: number; body: string; created_at: number; edited_at: number | null; parent_id: number | null;
  author_id: number; name: string; username: string | null; photo_url: string | null;
}

/** A comment thread: a record on a shelf, or a blog post. */
export type Thread = { shelfId: number; instanceId: number } | { slug: string };

const threadSql = (t: Thread) => 'slug' in t
  ? { table: 'post_comments', cols: ['slug'], where: 'slug = ?', args: [t.slug] }
  : { table: 'comments', cols: ['shelf_id', 'instance_id'], where: 'shelf_id = ? AND instance_id = ?', args: [t.shelfId, t.instanceId] };

export async function listComments(t: Thread) {
  const { table, where, args } = threadSql(t);
  const { results } = await (await db()).prepare(
    `SELECT c.id, body, c.created_at, c.edited_at, c.parent_id, author_id, users.name, users.username, users.photo_url FROM ${table} c
     JOIN users ON users.id = c.author_id WHERE ${where} ORDER BY c.id`,
  ).bind(...args).all<Comment>();
  return results;
}

/** Comment text as stored, or an error message. */
function commentText(body: string) {
  const text = body.replace(/\r\n/g, '\n').trim();
  if (!text) return { error: 'Write something first.' };
  if (text.length > COMMENT_MAX) return { error: `Comments can be up to ${COMMENT_MAX} characters.` };
  return { text };
}

/**
 * Saves a comment (or a reply, with `parentId`). Replies stay one level deep: answering a reply attaches it to the
 * same top comment, but `parentAuthorId` is the person actually answered (for the notification).
 */
export async function addComment(t: Thread, author: User, body: string, parentId: number | null = null):
  Promise<{ error: string } | { id: number; parentAuthorId: number | null }> {
  if (author.comments_off_at) return { error: COMMENTS_OFF };
  const checked = commentText(body);
  if ('error' in checked) return checked;
  const d = await db();
  const recent = await d.prepare(
    `SELECT (SELECT COUNT(*) FROM comments WHERE author_id = ?1 AND created_at > ?2)
          + (SELECT COUNT(*) FROM post_comments WHERE author_id = ?1 AND created_at > ?2) AS n`,
  ).bind(author.id, now() - 600).first<number>('n');
  if ((recent ?? 0) >= COMMENTS_PER_10_MIN) return { error: 'That’s a lot of comments at once. Try again in a few minutes.' };
  const { table, cols, where, args } = threadSql(t);
  let parent: { id: number; parent_id: number | null; author_id: number } | null = null;
  if (parentId) {
    parent = await d.prepare(`SELECT id, parent_id, author_id FROM ${table} WHERE id = ? AND ${where}`).bind(parentId, ...args).first();
    if (!parent) return { error: 'That comment isn’t here any more.' };
  }
  const res = await d.prepare(`INSERT INTO ${table} (${cols.join(', ')}, author_id, body, created_at, parent_id) VALUES (${cols.map(() => '?').join(', ')}, ?, ?, ?, ?)`)
    .bind(...args, author.id, checked.text, now(), parent ? parent.parent_id ?? parent.id : null).run();
  return { id: Number(res.meta.last_row_id), parentAuthorId: parent?.author_id ?? null };
}

/** The author edits their own comment. Returns an error message or null. */
export async function editComment(t: Thread, commentId: number, user: User, body: string) {
  if (user.comments_off_at) return COMMENTS_OFF; // so an old comment can't be rewritten either
  const checked = commentText(body);
  if ('error' in checked) return checked.error;
  const { table, where, args } = threadSql(t);
  await (await db()).prepare(`UPDATE ${table} SET body = ?, edited_at = ? WHERE id = ? AND author_id = ? AND ${where}`)
    .bind(checked.text, now(), commentId, user.id, ...args).run();
  return null;
}

/** Who may delete: the author and the admin; on a record also the shelf's owner. */
export const canDeleteComment = (t: Thread, authorId: number, user: User | null) =>
  !!user && (user.id === authorId || isAdmin(user) || (!('slug' in t) && t.shelfId === user.id));

/**
 * A comment form posted to a page (new comment, reply, edit or delete): the same on shelves, records and blog posts.
 * A new comment tells the people concerned on Telegram (`about.ownerId`: the place's owner; `about.url`: the page,
 * without its #). Returns the anchor to go back to, or an error (with the text to put back in the box).
 */
export async function commentForm(t: Thread, form: FormData, user: User, about: { ownerId: number | null; title: string; url: string },
  waitUntil: (p: Promise<unknown>) => void): Promise<{ anchor: string } | { error: string; draft: string }> {
  const id = Number(form.get('id'));
  const body = String(form.get('body') ?? '');
  if (form.get('action') === 'delete') {
    await deleteComment(t, id, user);
    return { anchor: 'comments' };
  }
  if (form.get('action') === 'edit') {
    const error = await editComment(t, id, user, body);
    return error ? { error, draft: '' } : { anchor: `comment-${id}` };
  }
  const saved = await addComment(t, user, body, Number(form.get('parent_id')) || null);
  if ('error' in saved) return { error: saved.error, draft: body };
  const url = `${about.url}#comment-${saved.id}`;
  const notices = commentNotices({
    authorId: user.id, authorName: user.name, ownerId: about.ownerId, parentAuthorId: saved.parentAuthorId, title: about.title, body: body.trim(), url,
  });
  // The same people find it in the header's bell (also those Telegram can't message). After the page answers: the
  // comment is saved, and a failure here mustn't show an error (a retry would post it twice).
  if (notices.length) {
    const d = await db();
    const add = d.prepare('INSERT INTO notifications (user_id, source, comment_id, kind, title, url, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)');
    waitUntil(d.batch(notices.map((n) => add.bind(n.userId, threadSql(t).table, saved.id, n.kind, about.title, url, now())))
      .catch((e) => console.error('Saving comment alerts failed', e)));
  }
  waitUntil(notify(notices.map((n) => ({ ...n, topic: 'comments' as const }))));
  return { anchor: `comment-${saved.id}` };
}

/** An alert in the header's bell (music.ar-va.com/api/notifications). */
export interface Alert { id: number; verb: string; title: string; url: string; created_at: number; body: string; author_id: number; name: string; photo_url: string | null; unread: boolean }

export async function listAlerts(user: User): Promise<Alert[]> {
  const { results } = await (await db()).prepare(NOTIFICATIONS_SQL).bind(user.id)
    .all<{ id: number; kind: NoticeKind; title: string; url: string; created_at: number; body: string; author_id: number; name: string; photo_url: string | null }>();
  return results.map(({ kind, body, ...r }) => ({
    ...r, verb: NOTICE_VERBS[kind] ?? NOTICE_VERBS.comment, body: body.length > 200 ? `${body.slice(0, 200)}…` : body, unread: r.created_at > (user.notifications_seen_at ?? 0),
  }));
}

export async function markAlertsSeen(user: User, upTo: unknown) {
  await (await db()).prepare('UPDATE users SET notifications_seen_at = ? WHERE id = ?').bind(seenUpTo(user.notifications_seen_at, upTo, now()), user.id).run();
}

/** The admin's comments, newest first, 50 at a time on shelves, records and blog posts ('shelves' / 'blog': one only). */
export async function commentsPage(show: 'all' | 'shelves' | 'blog', before: CommentCursor) {
  const cursor = { c: show === 'blog' ? 0 : before.c, p: show === 'shelves' ? 0 : before.p };
  const d = await db();
  const asked = [cursor.c && d.prepare(SITE_COMMENTS_SQL).bind(cursor.c), cursor.p && d.prepare(POST_COMMENTS_SQL).bind(cursor.p)];
  const answers = await d.batch(asked.filter((q): q is D1PreparedStatement => !!q));
  const rows = (q: unknown) => (q ? (answers.shift()!.results as Parameters<typeof toSiteComment>[0][]).map(toSiteComment) : []);
  const [onShelves, onBlog] = [rows(asked[0]), rows(asked[1])];
  return mergeCommentPages(onShelves, onBlog, cursor);
}

/** The admin stops someone commenting (or lets them again). Never the admin. */
export async function setCommentsOff(personId: number, off: boolean) {
  if (String(personId) === env.ADMIN_TELEGRAM_ID) return;
  await (await db()).prepare('UPDATE users SET comments_off_at = ? WHERE id = ?').bind(off ? now() : null, personId).run();
}

export async function listCommentsOff() {
  const { results } = await (await db()).prepare(COMMENTS_OFF_SQL).all<{ id: number; name: string; photo_url: string | null; comments_off_at: number }>();
  return results;
}

/** Deleting a comment also deletes its replies, and the bell's alerts about them. */
export async function deleteComment(t: Thread, commentId: number, user: User) {
  const { table, where, args } = threadSql(t);
  const d = await db();
  const comment = await d.prepare(`SELECT author_id FROM ${table} WHERE id = ? AND ${where}`).bind(commentId, ...args).first<{ author_id: number }>();
  if (!comment || !canDeleteComment(t, comment.author_id, user)) return;
  await d.batch([
    d.prepare(`DELETE FROM notifications WHERE source = ?2 AND comment_id IN (SELECT id FROM ${table} WHERE id = ?1 OR parent_id = ?1)`).bind(commentId, table),
    d.prepare(`DELETE FROM ${table} WHERE id = ?1 OR parent_id = ?1`).bind(commentId),
  ]);
}
