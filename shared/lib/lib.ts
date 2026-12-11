// Pure logic for the music site (no Cloudflare imports, so `node --test` can run it).

const enc = new TextEncoder();
const hex = (buf: ArrayBuffer) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
const b64 = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes));
const unb64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

export const sha256 = async (text: string) => hex(await crypto.subtle.digest('SHA-256', enc.encode(text)));
export const randomToken = () => b64(crypto.getRandomValues(new Uint8Array(24))).replace(/[+/=]/g, (c) => ({ '+': '-', '/': '_', '=': '' })[c]!);

function sameString(a: string, b: string) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

export interface TelegramUser {
  id: number;
  name: string;
  username: string | null;
  photoUrl: string | null;
}

// Fields the Telegram Login Widget signs; anything else in the URL is ignored.
const TELEGRAM_FIELDS = ['auth_date', 'first_name', 'id', 'last_name', 'photo_url', 'username'];

/** Checks a Telegram Login Widget redirect (https://core.telegram.org/widgets/login#checking-authorization). */
export async function verifyTelegramLogin(params: URLSearchParams, botToken: string, nowSeconds = Date.now() / 1000): Promise<TelegramUser | null> {
  const hash = params.get('hash');
  const id = Number(params.get('id'));
  const authDate = Number(params.get('auth_date'));
  if (!hash || !botToken || !Number.isSafeInteger(id) || !(nowSeconds - authDate < 86400)) return null;
  const dataCheck = TELEGRAM_FIELDS.filter((k) => params.has(k)).map((k) => `${k}=${params.get(k)}`).join('\n');
  const key = await crypto.subtle.importKey('raw', await crypto.subtle.digest('SHA-256', enc.encode(botToken)), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  if (!sameString(hex(await crypto.subtle.sign('HMAC', key, enc.encode(dataCheck))), hash)) return null;
  const name = [params.get('first_name'), params.get('last_name')].filter(Boolean).join(' ');
  const photo = params.get('photo_url');
  return { id, name: name || params.get('username') || 'Telegram user', username: params.get('username'), photoUrl: photo?.startsWith('https://') ? photo : null };
}

/**
 * Where a person's messages go until they choose one (accounts spec, step 3): the way the account first logged in
 * (email accounts have negative ids), else the other one if connected. Email only while its messages are on.
 */
export function messageChannel(userId: number, telegram: boolean, email: { messages: number } | null): 'telegram' | 'email' | null {
  const byEmail = email?.messages ? 'email' : null;
  if (userId < 0) return email ? byEmail : telegram ? 'telegram' : null;
  return telegram ? 'telegram' : byEmail;
}

export type Channel = 'telegram' | 'email';
/** The kinds of messages, each sent where the person chose (settings → Notifications; accounts spec, step 3). */
export type NoticeTopic = 'comments' | 'gifts' | 'invites' | 'admin';
export const NOTICE_TOPICS: { key: NoticeTopic; label: string; hint: string }[] = [
  { key: 'comments', label: 'Comments and replies', hint: 'On your shelf and records, and replies to yours' },
  { key: 'gifts', label: 'Gifts and reservations', hint: 'Records you reserve, reminders before the day, gifts you get' },
  { key: 'invites', label: 'Invites', hint: 'Your invite link when a shelf is ready for you' },
  { key: 'admin', label: 'Shelf requests', hint: 'People asking for a shelf (admin)' },
];

/**
 * Where one kind of message goes: the person's choice for it (`prefs`, users.notify JSON: topic → channels), else
 * where all their messages went before choosing (messageChannel); never to a way that isn't connected.
 */
export function channelsFor(userId: number, telegram: boolean, email: { messages: number } | null, prefs: string | null, topic: NoticeTopic): Channel[] {
  let chosen: unknown;
  try { chosen = prefs ? (JSON.parse(prefs) as Record<string, unknown>)[topic] : undefined; } catch {}
  const fallback = messageChannel(userId, telegram, email);
  const list = Array.isArray(chosen) ? chosen : fallback ? [fallback] : [];
  return (['email', 'telegram'] as const).filter((c) => list.includes(c) && (c === 'telegram' ? telegram : !!email));
}

const b64url = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const fromB64url = (s: string) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
const hmacHex = async (key: string, data: string) =>
  hex(await crypto.subtle.sign('HMAC', await crypto.subtle.importKey('raw', enc.encode(key), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']), enc.encode(data)));

/** A value only this site can have made (the Telegram connect steps' cookies): JSON with its time, then its HMAC. */
export async function signed(payload: Record<string, unknown>, key: string, nowSeconds = Math.floor(Date.now() / 1000)) {
  const body = b64url(enc.encode(JSON.stringify({ ...payload, iat: nowSeconds })));
  return `${body}.${await hmacHex(key, body)}`;
}

/** A `signed` value's payload while it's untouched and at most `maxAge` seconds old; otherwise null. */
export async function readSigned<T extends Record<string, unknown>>(value: string | undefined, key: string, maxAge: number, nowSeconds = Math.floor(Date.now() / 1000)) {
  const [body, sig, extra] = (value ?? '').split('.');
  if (!body || !sig || extra !== undefined || !key || !sameString(await hmacHex(key, body), sig)) return null;
  try {
    const data = JSON.parse(new TextDecoder().decode(fromB64url(body))) as T & { iat: number };
    return typeof data.iat === 'number' && nowSeconds - data.iat <= maxAge && data.iat <= nowSeconds + 60 ? data : null;
  } catch { return null; }
}

// RFC 3986 encoding, as OAuth 1.0 requires (encodeURIComponent leaves !'()* alone).
const pct = (v: string) => encodeURIComponent(v).replace(/[!'()*]/g, (c) => '%' + c.charCodeAt(0).toString(16).toUpperCase());

/**
 * OAuth 1.0a header signed with HMAC-SHA1 for one exact request. The browser sends it to Discogs (the server
 * can't: Cloudflare's shared address is over Discogs' per-address limit), so it must never contain a secret,
 * which rules out the PLAINTEXT method.
 */
export async function oauthHeader(
  method: string, url: string, consumer: { key: string; secret: string }, token?: { key: string; secret: string },
  extra: Record<string, string> = {}, now = Math.floor(Date.now() / 1000), nonce = randomToken(),
) {
  const u = new URL(url);
  const oauth: Record<string, string> = {
    oauth_consumer_key: consumer.key,
    oauth_nonce: nonce,
    oauth_signature_method: 'HMAC-SHA1',
    oauth_timestamp: String(now),
    oauth_version: '1.0',
    ...(token && { oauth_token: token.key }),
    ...extra,
  };
  const params = [...Object.entries(oauth), ...u.searchParams].map(([k, v]) => [pct(k), pct(v)]).sort(([a, x], [b, y]) => (a === b ? (x < y ? -1 : 1) : a < b ? -1 : 1));
  const base = [method.toUpperCase(), pct(`${u.protocol}//${u.host}${u.pathname}`), pct(params.map(([k, v]) => `${k}=${v}`).join('&'))].join('&');
  const key = await crypto.subtle.importKey('raw', enc.encode(`${pct(consumer.secret)}&${pct(token?.secret ?? '')}`), { name: 'HMAC', hash: 'SHA-1' }, false, ['sign']);
  oauth.oauth_signature = b64(new Uint8Array(await crypto.subtle.sign('HMAC', key, enc.encode(base))));
  return 'OAuth ' + Object.entries(oauth).map(([k, v]) => `${pct(k)}="${pct(v)}"`).join(', ');
}

/** Discogs URLs the server will sign for a collector: their own collection, identity, public release/master data and
 * the database search. The one write: adding a release to their own folder 1 (Uncategorized). */
export function signablePath(path: string, discogsUsername: string | null, method: 'GET' | 'POST' = 'GET') {
  const u = new URL(path, 'https://api.discogs.com');
  if (u.origin !== 'https://api.discogs.com') return null;
  const user = discogsUsername ? `/users/${encodeURIComponent(discogsUsername)}/` : null;
  const p = u.pathname;
  const mine = (re: RegExp) => user !== null && p.startsWith(user) && re.test(p.slice(user.length));
  const ok = method === 'POST'
    ? mine(/^collection\/folders\/1\/releases\/\d+$/)
    : p === '/oauth/identity' || p === '/database/search'
      || /^\/(releases|masters)\/\d+$/.test(p) || /^\/masters\/\d+\/versions$/.test(p)
      || mine(/^(collection\/fields|collection\/folders\/0\/releases|wants|collection\/releases\/\d+)$/);
  return ok ? u.href : null;
}

/** A typed or scanned barcode: 8 to 14 digits once spaces and dashes are gone. */
export function barcodeOf(text: string) {
  const digits = text.replace(/[\s-]/g, '');
  return /^\d{8,14}$/.test(digits) ? digits : null;
}

const discogsImage = (url: unknown) => typeof url === 'string' && url.startsWith('https://i.discogs.com/') ? url : null;

export interface AlbumRow { kind: 'master' | 'release'; id: number; title: string; artist: string; year: string; thumb: string | null }

/**
 * Discogs search results as albums, each once, at most `max`: the vinyl pressings found, in Discogs' order, each as its
 * album (master) or, with none, as itself; then the album results not listed yet. Discogs' album search with
 * format=Vinyl leaves out albums whose main release isn't vinyl (user 2026-12-10: "Travis Scott" listed only other
 * artists, "Astroworld" nothing), so the pressings lead. An album found through its pressings takes the album result's
 * details when there is one, else the pressings': the earliest year among them and the first cover.
 */
export function albumRows(masters: any[] | null | undefined, releases: any[] | null | undefined, max = 10): AlbumRow[] {
  const seen = new Set<string>();
  const rows: AlbumRow[] = [];
  const yearOf = (y: unknown) => (/^\d{4}$/.test(String(y ?? '')) ? String(y) : '');
  const add = (kind: AlbumRow['kind'], r: any) => {
    if (!Number.isInteger(r?.id) || seen.has(kind + r.id) || rows.length >= max) return;
    seen.add(kind + r.id);
    const full = String(r.title ?? '');
    const cut = full.indexOf(' - ');
    rows.push({
      kind, id: r.id, title: cut < 0 ? full : full.slice(cut + 3), artist: cut < 0 ? '' : cleanName(full.slice(0, cut)),
      year: yearOf(r.year), thumb: discogsImage(r.thumb),
    });
  };
  const albums = new Map<number, any>();
  for (const m of masters ?? []) if (!albums.has(m?.id)) albums.set(m?.id, m);
  const year = new Map<number, string>(), thumb = new Map<number, string>();
  for (const r of releases ?? []) {
    if (!r?.master_id) continue;
    const y = yearOf(r.year), had = year.get(r.master_id);
    if (y && (!had || y < had)) year.set(r.master_id, y);
    if (!thumb.has(r.master_id) && discogsImage(r.thumb)) thumb.set(r.master_id, r.thumb);
  }
  for (const r of releases ?? []) {
    if (!r?.master_id) add('release', r);
    else add('master', albums.get(r.master_id) ?? { ...r, id: r.master_id, year: year.get(r.master_id), thumb: thumb.get(r.master_id) });
  }
  for (const m of masters ?? []) add('master', m);
  return rows;
}

export interface Pressing { id: number; title: string; line: string; format: string; thumb: string | null }

/** A master's version or a release search result, as a pressing row: "1959 · US · Columbia · CL 1355". */
export function toPressing(v: any): Pressing {
  const year = String(v.released ?? v.year ?? '').slice(0, 4);
  const label = Array.isArray(v.label) ? v.label[0] : v.label;
  const format = Array.isArray(v.format) ? v.format.filter((f: string) => f !== 'Vinyl').join(', ') : String(v.format ?? '');
  return {
    id: v.id, title: String(v.title ?? ''),
    line: [/^\d{4}$/.test(year) && year !== '0000' ? year : '', v.country, label && cleanName(String(label)), v.catno]
      .filter((x) => x && String(x).toLowerCase() !== 'none').join(' · '),
    format, thumb: discogsImage(v.thumb),
  };
}

async function aesKey(secret: string) {
  return crypto.subtle.importKey('raw', await crypto.subtle.digest('SHA-256', enc.encode(secret)), 'AES-GCM', false, ['encrypt', 'decrypt']);
}

/** Encrypts a Discogs token for storage, so a database copy alone doesn't give access to anyone's Discogs account. */
export async function seal(text: string, secret: string) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const data = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await aesKey(secret), enc.encode(text));
  return `${b64(iv)}.${b64(new Uint8Array(data))}`;
}

export async function unseal(sealed: string, secret: string) {
  const [iv, data] = sealed.split('.');
  return new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(iv) }, await aesKey(secret), unb64(data)));
}

// ---- Invites ----

/** SQL that holds for an invite link that still works: not revoked, not expired, uses left. `?1` is the current time. */
export const activeLink = (t = '') => `${t}revoked_at IS NULL AND (${t}expires_at IS NULL OR ${t}expires_at > ?1) AND (${t}max_uses IS NULL OR ${t}uses < ${t}max_uses)`;

// ---- Discogs data ----

export interface Field { name: string; value: string }

export interface ShelfRecord {
  instanceId: number;
  releaseId: number;
  masterId: number;
  artist: string;
  title: string;
  year: number | null;
  cover: string | null;
  labels: string;
  format: string;
  genres: string[];
  styles: string[];
  added: string;
  rating: number;
  fields: Field[];
  /** CSS color of the disc when the pressing isn't plain black (from Discogs' free-text format note). */
  vinyl?: string | null;
}

export interface CollectionField { id: number; name: string; position: number; public: boolean }

// Discogs disambiguates artists with " (2)"; nobody wants to read that.
export const cleanName = (name: string) => name.replace(/ \(\d+\)$/, '');

const artistLine = (artists: any[] = []) =>
  artists.map((a, i) => cleanName(a.anv || a.name) + (i < artists.length - 1 ? (a.join && a.join !== ',' ? ` ${a.join} ` : ', ') : '')).join('');

/** One item of GET /users/{u}/collection/folders/0/releases → what the shelf shows. Only fields marked public in Discogs are kept. */
export function toShelfRecord(item: any, fields: CollectionField[]): ShelfRecord {
  const b = item.basic_information;
  // Collection items carry their custom fields here; wantlist items a plain text note (not shown: Discogs keeps it private).
  const byId = new Map((Array.isArray(item.notes) ? item.notes : []).map((n: any) => [n?.field_id, String(n?.value ?? '').trim()]));
  return {
    instanceId: item.instance_id,
    releaseId: item.id,
    masterId: b.master_id || 0,
    artist: artistLine(b.artists),
    // Shown on every collector's pages (shelves directory, login, invites): text where text belongs, whatever was sent.
    title: text(b.title, 300),
    year: b.year || null,
    // Collection data arrives through the collector's browser: only Discogs' own https image host is trusted.
    cover: typeof b.cover_image === 'string' && b.cover_image.startsWith('https://i.discogs.com/') ? b.cover_image : null,
    labels: [...new Set((b.labels ?? []).map((l: any) => cleanName(l.name)))].join(', '),
    format: (b.formats ?? []).map((f: any) => [f.qty > 1 ? `${f.qty}×${f.name}` : f.name, ...(f.descriptions ?? []), ...(f.text ? [f.text] : [])].join(', ')).join(' + '),
    vinyl: vinylColor((b.formats ?? []).map((f: any) => f.text ?? '').join(', ')),
    genres: words(b.genres),
    styles: words(b.styles),
    added: text(item.date_added, 40), // other collectors' Discogs records may come without one
    rating: item.rating || 0,
    fields: fields
      .filter((f) => f.public && byId.get(f.id))
      .sort((a, b) => a.position - b.position)
      .map((f) => ({ name: f.name, value: byId.get(f.id) as string })),
  };
}

export interface ReleaseDetail {
  released: string | null;
  originalYear: number | null;
  /** Release date of the master's main release ("2016-01-08"); missing on details cached before 2026-10-28. */
  firstReleased?: string | null;
  /** Discogs photos of this release (primary first), for the record page's gallery. */
  images?: string[];
  country: string | null;
  tracklist: { position: string; title: string; duration: string; heading: boolean }[];
  uri: string;
}

// Text from an upload, whatever was sent: the browser brings these details, and they're shown to every collector who
// owns the release, so a number or an object where text belongs must not break their pages.
const text = (v: unknown, max: number) => (typeof v === 'string' ? v.slice(0, max) : typeof v === 'number' ? String(v) : '');
const year = (v: unknown) => (Number.isSafeInteger(v) && (v as number) > 0 ? (v as number) : null);
const words = (v: unknown) => (Array.isArray(v) ? v : []).filter((x): x is string => typeof x === 'string').map((x) => x.slice(0, 100)).slice(0, 50);

/** GET /releases/{id} (+ the master's year) → what the record page shows. */
export function toReleaseDetail(release: any, masterYear: number | null, firstReleased: string | null = null): ReleaseDetail {
  return {
    released: text(release.released, 20) || null,
    originalYear: year(masterYear) ?? year(release.year),
    firstReleased: typeof firstReleased === 'string' && /^\d{4}(-\d{2}){0,2}$/.test(firstReleased) ? firstReleased : null,
    country: text(release.country, 100) || null,
    tracklist: (Array.isArray(release.tracklist) ? release.tracklist : []).slice(0, 300)
      .map((t: any) => ({ position: text(t?.position, 20), title: text(t?.title, 300), duration: text(t?.duration, 20), heading: t?.type_ === 'heading' })),
    uri: typeof release.uri === 'string' && release.uri.startsWith('https://www.discogs.com/') ? release.uri : `https://www.discogs.com/release/${Number(release.id)}`,
    images: (Array.isArray(release.images) ? release.images : []).map((i: any) => i?.uri).filter((u: unknown): u is string => typeof u === 'string' && u.startsWith('https://i.discogs.com/')).slice(0, 12),
  };
}

/** Discogs dates come as "2026", "2026-07" or "2026-07-24" (sometimes with -00 parts). Shown with three-letter months,
 *  "Oct 22, 2012" (user, 2026-11-21; was "October"), like every date on the sites. */
// A date formatter is slow to make, and toLocaleDateString makes one on every call (150 comments took 4 ms of CPU,
// stress test 2026-12-05): one per style, kept.
const formats = new Map<string, Intl.DateTimeFormat>();
export function dateFormat(opts: Intl.DateTimeFormatOptions) {
  const key = JSON.stringify(opts);
  let f = formats.get(key);
  if (!f) formats.set(key, (f = new Intl.DateTimeFormat('en-US', opts)));
  return f;
}

export function formatReleased(value: string | null) {
  if (!value) return null;
  const [y, m, d] = value.split('-').map(Number);
  if (!m) return String(y);
  const opts: Intl.DateTimeFormatOptions = d ? { year: 'numeric', month: 'short', day: 'numeric', timeZone: 'UTC' } : { year: 'numeric', month: 'short', timeZone: 'UTC' };
  return dateFormat(opts).format(new Date(Date.UTC(y, m - 1, d || 1)));
}

/**
 * Telegram's own login window, for pages off the bot's domain (music.ar-va.com: Telegram's button there says "Bot
 * domain invalid", checked 2026-10-31). It runs as ar-va.com and comes back to ar-va.com/auth/done, which logs the
 * person in for both sites; `next` is where to go after (the page that opened it, which notices the login itself).
 */
export const telegramAuthUrl = (botId: string, siteOrigin: string, next: string) =>
  `https://oauth.telegram.org/auth?bot_id=${encodeURIComponent(botId)}&origin=${encodeURIComponent(siteOrigin)}&request_access=write` +
  `&return_to=${encodeURIComponent(`${siteOrigin}/auth/done?next=${encodeURIComponent(next)}`)}`;

/** The site both hosts share: "ar-va.com" for music.ar-va.com and ar-va.com (locally "localhost"). */
export const siteDomain = (hostname: string) => hostname.replace(/^music\./, '');

/** Post-login destination: a path on this host, or a page on the site or one of its subdomains. */
export function safeReturnPath(target: string | null | undefined, hostname: string) {
  if (!target) return '/';
  // No whitespace: browsers delete tabs and line breaks from addresses, so "/\t/evil.com" would turn into "//evil.com".
  if (/^\/(?![/\\])[^\s]*$/.test(target)) return target;
  try {
    const u = new URL(target);
    const site = siteDomain(hostname);
    if (/^https?:$/.test(u.protocol) && (u.hostname === site || u.hostname.endsWith(`.${site}`))) return u.href;
  } catch {}
  return '/';
}

/** The login page lives on the main site (ar-va.com/login); `back` is where to return, by default the current page. */
export const loginHref = (url: URL, back = url.origin + url.pathname + url.search) =>
  `${url.protocol}//${siteDomain(url.host)}/login?return=${encodeURIComponent(back)}`;

// ---- Vinyl colour ----

const COLORS: [RegExp, string][] = [
  [/\b(forest|bottle|dark) green\b/, '#1f5f3a'], [/\bgreen\b/, '#2f9e5b'], [/\b(sky|light) blue\b/, '#6bb3e8'], [/\bnavy\b/, '#1e2f6b'], [/\bblue\b/, '#2f5fd0'],
  [/\bred\b|\bcrimson\b|\bburgundy\b/, '#c62f34'], [/\bpink\b|\brose\b/, '#ec74a8'], [/\bpurple\b|\bviolet\b|\bmagenta\b/, '#7f4bc4'],
  [/\borange\b/, '#ec7a2c'], [/\byellow\b|\bmustard\b/, '#efc531'], [/\bgold\b/, '#c9a43c'], [/\bsilver\b|\bgr[ae]y\b/, '#a3a3ad'],
  [/\bbrown\b|\bcoffee\b/, '#7a4e2d'], [/\bwhite\b|\bbone\b|\bcream\b|\bmilky\b/, '#ece9e2'],
];

/**
 * The disc colour from Discogs' format note ("Red [Opaque Apple], 10th Anniversary Edition", "Pink Translucent").
 * Parts about labels, sleeves or covers are skipped ("Blue Sunset Labels" is the label, not the vinyl).
 * Null means plain black. Clear/translucent pressings come back semi-transparent.
 */
export function vinylColor(text: string): string | null {
  for (const part of text.toLowerCase().split(',')) {
    if (/label|sleeve|cover|jacket|insert|print|obi|sticker|booklet/.test(part)) continue;
    const clear = /\b(clear|transparent|translucent|crystal)\b/.test(part);
    const hit = COLORS.find(([re]) => re.test(part));
    if (hit) return clear ? `${hit[1]}a6` : hit[1];
    if (clear) return CLEAR_VINYL;
  }
  return null;
}

/** The edit page's disc colours (the ones Discogs notes map to); black is the CSS default disc. */
export const CLEAR_VINYL = '#d8dde673';
export const VINYL_SWATCHES: [string, string][] = [
  ['Black', '#131316'], ['White', '#ece9e2'], ['Silver', '#a3a3ad'], ['Red', '#c62f34'], ['Pink', '#ec74a8'],
  ['Purple', '#7f4bc4'], ['Navy', '#1e2f6b'], ['Blue', '#2f5fd0'], ['Sky blue', '#6bb3e8'], ['Forest green', '#1f5f3a'],
  ['Green', '#2f9e5b'], ['Yellow', '#efc531'], ['Gold', '#c9a43c'], ['Orange', '#ec7a2c'], ['Brown', '#7a4e2d'], ['Clear', CLEAR_VINYL],
];
/** A disc colour in words: "Red", "Red, see-through", "a custom colour". */
export function vinylName(hex: string) {
  const name = VINYL_SWATCHES.find(([, h]) => h === (hex === CLEAR_VINYL ? hex : hex.slice(0, 7)))?.[0] ?? 'a custom colour';
  return hex.length === 9 && hex !== CLEAR_VINYL ? `${name}, see-through` : name;
}
/** A disc colour safe for a `style` attribute: #rrggbb, or #rrggbbaa for a see-through pressing. */
export const safeVinyl = (value: string | null | undefined) => (value && /^#[0-9a-f]{6}([0-9a-f]{2})?$/i.test(value) ? value.toLowerCase() : null);
/** The edit form's pick: a swatch or the custom colour, made see-through when ticked (Clear already is). */
export function vinylPick(swatch: string, custom: string, seeThrough: boolean) {
  const base = safeVinyl(swatch === 'custom' ? custom : swatch);
  if (!base) return '';
  return seeThrough && base.length === 7 ? `${base}a6` : base;
}

// ---- Owner edits (overrides of the Discogs data) ----

export type Overrides = Record<string, string>;
export type Service = 'spotify' | 'apple' | 'youtube';
export interface Track { position: string; title: string; duration: string; heading: boolean; links?: Partial<Record<Service, string>> }

/** One track per line, "A1 | Title | 4:52 | <links>"; a line starting with "## " is a heading (e.g. "## Side B"). */
export const tracklistToText = (tracks: Track[]) =>
  tracks.map((t) => (t.heading
    ? `## ${t.title}`
    : [t.position, t.title, t.duration, Object.values(t.links ?? {}).join(' ')].filter((x, i) => x || i === 1).join(' | '))).join('\n');

export function textToTracklist(text: string): Track[] {
  return text.split('\n').map((l) => l.trim()).filter(Boolean).map((l) => {
    if (l.startsWith('## ')) return { position: '', title: l.slice(3).trim(), duration: '', heading: true };
    const parts = l.split('|').map((p) => p.trim());
    // Trailing parts that are links: each kept only if it's a page on one of the services.
    const links: Track['links'] = {};
    while (parts.length > 1 && /^https?:\/\//.test(parts.at(-1)!)) {
      for (const url of parts.pop()!.split(/\s+/)) {
        for (const s of ['spotify', 'apple', 'youtube'] as const) {
          const ok = safeStreamingUrl(url, s);
          if (ok) links[s] = ok;
        }
      }
    }
    const extra = Object.keys(links).length ? { links } : {};
    if (parts.length === 1) return { position: '', title: parts[0], duration: '', heading: false, ...extra };
    if (parts.length === 2) return /^\d{1,2}:\d{2}(:\d{2})?$/.test(parts[1])
      ? { position: '', title: parts[0], duration: parts[1], heading: false, ...extra }
      : { position: parts[0], title: parts[1], duration: '', heading: false, ...extra };
    return { position: parts[0], title: parts.slice(1, -1).join(' | '), duration: parts.at(-1)!, heading: false, ...extra };
  });
}

/** Total running time ("42 min", "1 h 12 min") when every track has a length like 4:52 or 1:02:10; else null. */
export function runtime(tracks: Track[]): string | null {
  const songs = tracks.filter((t) => !t.heading);
  if (!songs.length) return null;
  let seconds = 0;
  for (const t of songs) {
    const parts = t.duration.trim().split(':');
    if (parts.length < 2 || parts.length > 3 || parts.some((p) => !/^\d+$/.test(p))) return null;
    seconds += parts.reduce((sum, p) => sum * 60 + Number(p), 0);
  }
  const minutes = Math.round(seconds / 60);
  return minutes >= 60 ? `${Math.floor(minutes / 60)} h ${minutes % 60} min` : `${minutes} min`;
}

/**
 * Drag-and-drop renumbering for the edit page: positions like A1, B2 are numbered again in their new order within
 * each side letter; plain numbers 1, 2, 3 run straight through. Other positions (CD1-3, empty) stay as typed.
 */
export function renumber(positions: string[]): string[] {
  const counts = new Map<string, number>();
  const plain = positions.filter((p) => /^\d+$/.test(p)).length;
  let n = 0;
  return positions.map((p) => {
    const side = p.match(/^([A-Za-z]{1,2})\d+$/);
    if (side) {
      const k = (counts.get(side[1]) ?? 0) + 1;
      counts.set(side[1], k);
      return `${side[1]}${k}`;
    }
    return /^\d+$/.test(p) && plain ? String(++n) : p;
  });
}

/**
 * Vinyl positions (A1, A2, B1…) → a heading per side: "Side A", or "Disc 1, Side A" when there are more than two
 * sides; the position shows just the track number. Tracklists with their own headings, or positions that
 * aren't letter + number (CDs, "1", "2"), are left as they are.
 */
export function withSideHeadings(tracks: Track[]): Track[] {
  const songs = tracks.filter((t) => !t.heading);
  if (tracks.some((t) => t.heading) || !songs.every((t) => /^[A-Z]\d*[a-z]?$/i.test(t.position))) return tracks;
  const sides = new Set(songs.map((t) => t.position[0].toUpperCase()));
  if (sides.size < 2) return tracks;
  const discs = [...sides].some((s) => s > 'B');
  const out: Track[] = [];
  let current = '';
  for (const t of tracks) {
    const side = t.position[0].toUpperCase();
    if (side !== current) {
      current = side;
      const i = side.charCodeAt(0) - 65;
      out.push({ position: '', title: discs ? `Disc ${Math.floor(i / 2) + 1}, Side ${side}` : `Side ${side}`, duration: '', heading: true });
    }
    out.push({ ...t, position: t.position.slice(1) });
  }
  return out;
}

// ---- Names and photos (accounts steps 4 and 5): here so tests can run them (audit 2026-12-05) ----

/** A Telegram account's login (bound: id, name, @username, photo, now): its name and photo from Telegram unless the
 *  person chose their own (name_set, photo_source), its @username; Telegram's photo is always kept (telegram_photo). */
export const TELEGRAM_LOGIN_SQL = `INSERT INTO users (id, name, username, photo_url, telegram_photo, created_at) VALUES (?1, ?2, ?3, ?4, ?4, ?5)
  ON CONFLICT (id) DO UPDATE SET name = IIF(name_set = 1, name, ?2), username = ?3, telegram_photo = ?4,
    photo_url = IIF(photo_source IS NULL, ?4, photo_url) RETURNING *`;
/** Telegram on an account whose id isn't Telegram's (an email-first one), at login or when connected (bound: @username,
 *  photo, account id): the @username, and the photo unless the person chose their own. */
export const TELEGRAM_LINKED_SQL = `UPDATE users SET username = ?1, telegram_photo = ?2, photo_url = IIF(photo_source IS NULL, ?2, photo_url)
  WHERE id = ?3 RETURNING *`;
/** Telegram removed from an account (bound: its id): its photo goes with it; an uploaded one stays. */
export const TELEGRAM_REMOVED_SQL = 'UPDATE users SET telegram_photo = NULL, photo_url = IIF(photo_source IS NULL, NULL, photo_url) WHERE id = ?';
/**
 * Settings → photo (bound: account id, 'upload' | 'none' | 'telegram', the upload's URL or null). Following Telegram
 * (source null), the photo shown is Telegram's, kept aside as telegram_photo (accounts from before step 5 have it only
 * as photo_url), so 'telegram' can bring it back.
 */
export const PHOTO_SQL = `UPDATE users SET telegram_photo = IIF(photo_source IS NULL, COALESCE(telegram_photo, photo_url), telegram_photo),
  photo_url = CASE ?2 WHEN 'upload' THEN ?3 WHEN 'none' THEN NULL ELSE IIF(photo_source IS NULL, photo_url, telegram_photo) END,
  photo_source = CASE ?2 WHEN 'telegram' THEN NULL ELSE ?2 END WHERE id = ?1`;

// ---- Syncing ----

/**
 * What a sync has to write (audit 2026-12-05: replacing every row on any change cost a 2,000-record shelf about 12,000 of
 * the free plan's 100,000 daily writes): the rows that are new or different (`put`), and the keys no longer there (`gone`).
 */
export function rowChanges<K>(stored: Map<K, string>, next: Map<K, string>) {
  return {
    put: [...next].filter(([key, data]) => stored.get(key) !== data),
    gone: [...stored.keys()].filter((key) => !next.has(key)),
  };
}

// ---- Gifts on wishlists ----

/** Days a gift keeps a Discogs want off its wishlist (audit 2026-12-05). */
export const GIFT_HIDDEN_DAYS = 30;
/**
 * SQL: a reservation (its columns prefixed with `r`, like 'r.') that's a gift still hiding its item. A wish made on the
 * site: for good (wanting it again is a new wish, a new item). A Discogs want: for GIFT_HIDDEN_DAYS; after that, a
 * release still or again on the wantlist shows again (by its key it stayed hidden forever, even when wanted again).
 */
export const giftHides = (r = '') => `(${r}gifted_at IS NOT NULL AND (${r}item LIKE 'c:%' OR ${r}gifted_at > unixepoch() - ${GIFT_HIDDEN_DAYS * 86400}))`;

// ---- Shelf addresses (music.ar-va.com/<name>): safety rules (2026-10-31) ----

// The site's own pages and words it may use some day: never a shelf address.
const RESERVED = new Set(('settings login logout auth invite invites api avatars music edit admin about blog records record shelf shelves new '
  + 'export brand favicon static assets help support contact terms privacy legal search explore discover home index www mail email '
  + 'root system null undefined me you user users account accounts profile join signup register request requests feed rss sitemap '
  + 'robots status health test demo').split(' '));
/** One of the site's own addresses (settings, api, avatars…): a shelf there would be hidden behind that page. */
export const isReservedAddress = (name: string) => RESERVED.has(name.toLowerCase());
// Authority and brand words: only the admin may use them, so nobody looks official or like a service's own shelf.
// Short ones count only as a whole word between dashes ("team-x" no, "steamboat" yes).
const AUTHORITY = ['admin', 'administrator', 'moderator', 'official', 'support', 'telegram', 'discogs', 'spotify', 'youtube'];
const AUTHORITY_WORDS = ['mod', 'mods', 'staff', 'team', 'arva', 'apple', 'owner', 'verified'];
// Slurs, hate and explicit words, checked with digits read as letters (n1gg3r) and dashes removed. Short or
// ambiguous ones only as whole words, so ordinary names that contain them pass (raccoon, cocktail, grapefruit, torpedo).
const BLOCKED = ['nigger', 'nigga', 'faggot', 'retard', 'tranny', 'wetback', 'kike', 'chink', 'beaner', 'nazi', 'hitler', 'siegheil',
  'kkk', 'whitepower', 'fuck', 'shit', 'cunt', 'whore', 'slut', 'bitch', 'rapist', 'porn', 'pussy', 'paedo', 'molest', 'incest'];
const BLOCKED_WORDS = ['fag', 'fags', 'dyke', 'spic', 'gook', 'coon', 'paki', 'dick', 'cock', 'cum', 'sex', 'xxx', 'anal', 'nude', 'nudes',
  'rape', 'pedo', 'pedos', '1488'];
const unleet = (s: string) => s.replace(/[0134578@$]/g, (c) => ({ '0': 'o', '1': 'i', '3': 'e', '4': 'a', '5': 's', '7': 't', '8': 'b', '@': 'a', $: 's' })[c]!);

/**
 * A shelf address someone typed: the cleaned name, or why it can't be used. 3–30 of a–z, 0–9 and single dashes,
 * starting and ending with a letter or digit, at least one letter; not a reserved word; for everyone but the admin,
 * no authority or brand word; for everyone, nothing offensive. (Look-alikes of other shelves: setShelfName.)
 */
export function checkShelfName(value: string, admin = false): { name: string } | { error: string } {
  const v = value.trim().toLowerCase();
  if (!/^[a-z0-9](?:[a-z0-9-]{1,28}[a-z0-9])$/.test(v) || v.includes('--')) {
    return { error: 'Use 3–30 letters, numbers and single dashes, starting and ending with a letter or number.' };
  }
  if (!/[a-z]/.test(v)) return { error: 'Use at least one letter (numbers alone look like record links).' };
  if (RESERVED.has(v)) return { error: `“${v}” is one of the site’s own addresses. Please pick another.` };
  const words = v.split('-');
  const joined = unleet(v.replace(/-/g, ''));
  const loose = words.map(unleet);
  if (BLOCKED.some((w) => joined.includes(w)) || BLOCKED_WORDS.some((w) => words.includes(w) || loose.includes(w))) {
    return { error: 'That address isn’t allowed here. Please pick another.' };
  }
  if (!admin && (AUTHORITY.some((w) => joined.includes(w)) || AUTHORITY_WORDS.some((w) => words.includes(w) || loose.includes(w)))) {
    return { error: 'Words like “admin”, “official”, “support” or a service’s name can’t be used, so nobody is mistaken for the site or a service.' };
  }
  return { name: v };
}

/** How an address is compared with others for look-alikes: no dashes, underscores or dots ("a-r-a-b-o-r" = "arabor"). */
export const nameKey = (s: string) => s.toLowerCase().replace(/[-_.]/g, '');

/** Only Spotify / Apple Music / YouTube (Music) pages are accepted as album links. */
export function safeStreamingUrl(value: string, service: 'spotify' | 'apple' | 'youtube') {
  try {
    const u = new URL(value.trim());
    const hosts = { spotify: ['open.spotify.com'], apple: ['music.apple.com'], youtube: ['music.youtube.com', 'www.youtube.com', 'youtube.com', 'youtu.be'] }[service];
    return u.protocol === 'https:' && hosts.includes(u.hostname) ? u.href : null;
  } catch {
    return null;
  }
}

/** Search pages on each service, used when the owner hasn't pasted an exact album link. */
export const streamingSearch = (query: string, kind: 'album' | 'track' = 'album') => ({
  spotify: `https://open.spotify.com/search/${encodeURIComponent(query)}/${kind === 'album' ? 'albums' : 'tracks'}`,
  apple: `https://music.apple.com/search?term=${encodeURIComponent(query)}`,
  youtube: `https://music.youtube.com/search?q=${encodeURIComponent(query)}`,
});

/** Every editable value as Discogs gives it (the owner's edits override these, key by key). */
export function recordDefaults(r: ShelfRecord, d: ReleaseDetail | null, m: Match | null = null): Overrides {
  return {
    artist: r.artist,
    title: r.title,
    released: d?.firstReleased ?? (d?.originalYear ? String(d.originalYear) : ''),
    vinylRelease: d?.released ?? (r.year ? String(r.year) : ''),
    genre: r.genres.join(', '),
    style: (r.styles ?? []).join(', '),
    label: r.labels,
    format: r.format,
    country: d?.country ?? '',
    tracklist: tracklistToText(withMatchLinks(d?.tracklist ?? [], m)),
    spotify: m?.spotify?.url ?? '',
    apple: m?.apple?.url ?? '',
    youtube: m?.youtube?.url ?? '',
    // Track titles the owner marked as favourites, one per line (matched by title, so reordering keeps them).
    favorites: '',
    cover: r.cover ?? '',
    added: r.added.slice(0, 10),
    // The owner's note about this record, shown under the album (at most NOTE_MAX characters).
    note: '',
    vinyl: r.vinyl ?? VINYL_SWATCHES[0][1],
    ...Object.fromEntries(r.fields.map((f) => [`field:${f.name}`, f.value])),
  };
}

/** What visitors see: the owner's edit where there is one, else Discogs. Edits of keys Discogs no longer has are dropped. */
export const recordValues = (defaults: Overrides, overrides: Overrides): Overrides =>
  ({ ...defaults, ...Object.fromEntries(Object.entries(overrides).filter(([k]) => k in defaults)) });

/** A date shown as Discogs writes it ("2016-01-08" → "January 8, 2016"), anything else as typed. */
export const displayDate = (value: string) => (/^\d{4}(-\d{2}){0,2}$/.test(value) ? formatReleased(value) : value) || null;

/** The shelf's view of a record: edited artist/title/genres and the first release year for the "Released" filter. */
export function shelfView(r: ShelfRecord, d: ReleaseDetail | null, overrides: Overrides, m: Match | null = null) {
  const v = recordValues(recordDefaults(r, d, m), overrides);
  return {
    ...r,
    cover: safeCoverUrl(v.cover) ?? r.cover,
    // The owner's own "Added on" date wins over Discogs' (sorting, the Added filter, "Added to the shelf").
    added: safeDay(v.added) ?? r.added,
    vinyl: safeVinyl(v.vinyl) ?? r.vinyl,
    artist: v.artist,
    title: v.title,
    // Discogs genres can contain commas ("Folk, World, & Country"): only an owner-typed genre is split on them.
    genres: 'genre' in overrides ? v.genre.split(',').map((g) => g.trim()).filter(Boolean) : r.genres,
    releasedYear: Number(v.released.match(/\b(1[89]|20)\d{2}\b/)?.[0]) || null,
    released: v.released,
    trackCount: textToTracklist(v.tracklist).filter((t) => !t.heading).length,
    runtime: runtime(textToTracklist(v.tracklist)),
    links: { spotify: v.spotify, apple: v.apple, youtube: v.youtube },
  };
}

/** How long until `at` (seconds), rounded up: "7 days", "5 hours", "25 minutes". For invite links. */
export function timeLeft(at: number, nowSec = Date.now() / 1000) {
  const s = Math.max(0, at - nowSec);
  const [n, unit] = s >= 86400 ? [Math.ceil(s / 86400), 'day'] : s >= 3600 ? [Math.ceil(s / 3600), 'hour'] : [Math.max(1, Math.ceil(s / 60)), 'minute'];
  return `${n} ${unit}${n === 1 ? '' : 's'}`;
}

/** The owner's notes, on a shelf and on each record: at most this many characters, no more than one empty line in a row. */
export const NOTE_MAX = 280;
export const cleanNote = (text: string) => text.replace(/\r\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim().slice(0, NOTE_MAX) || null;

/**
 * When a record's "Added on" date is missing, for the owner to fill in on the album page: Discogs gave none, or its day
 * is shared by this many of the shelf's records (a bulk-entry day: when they went into Discogs, not when they were
 * bought). Settled once the owner picks a day or confirms Discogs' (`addedChecked`).
 */
export const BULK_DAY = 5;
export const addedNeedsDate = (discogsAdded: string, overrides: Overrides, sameDay: number) =>
  !overrides.added && !overrides.addedChecked && (!discogsAdded || sameDay >= BULK_DAY);

/** A date the owner typed for "Added on": a real YYYY-MM-DD day, or null. */
export const safeDay = (value: string | null | undefined) =>
  value && /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(`${value}T00:00:00Z`)) && new Date(`${value}T00:00:00Z`).toISOString().startsWith(value) ? value : null;

/** CSV for spreadsheets: quoted where needed, a BOM so Excel reads UTF-8, and cells that would start a formula
 *  (=, +, -, @) made plain text with a leading apostrophe. */
export function toCsv(rows: string[][]) {
  const cell = (v: string) => {
    const s = /^[=+\-@\t\r]/.test(v) ? `'${v}` : v;
    return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return '\uFEFF' + rows.map((r) => r.map(cell).join(',')).join('\r\n') + '\r\n';
}

// ---- Comments: links and Telegram notifications ----

/** Splits comment text into plain text and http(s) links, so links can be rendered clickable (text stays escaped). */
export function linkify(text: string): ({ text: string } | { url: string })[] {
  const parts: ({ text: string } | { url: string })[] = [];
  let last = 0;
  for (const m of text.matchAll(/https?:\/\/[^\s<>"']+[^\s<>"'.,;:!?)\]]/g)) {
    if (m.index! > last) parts.push({ text: text.slice(last, m.index) });
    parts.push({ url: m[0] });
    last = m.index! + m[0].length;
  }
  if (last < text.length) parts.push({ text: text.slice(last) });
  return parts;
}

export const escapeHtml = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);

/**
 * Telegram messages for a new comment: the person replied to hears "replied to your comment", the owner of the
 * place (shelf owner, or the admin for the blog) hears "commented on". Nobody hears about their own comment.
 */
export function commentNotices(c: { authorId: number; authorName: string; ownerId: number | null; parentAuthorId: number | null; title: string; body: string; url: string }) {
  const excerpt = c.body.length > 300 ? `${c.body.slice(0, 300)}…` : c.body;
  const notice = (userId: number, kind: NoticeKind) => ({ userId, kind,
    text: `<b>${escapeHtml(c.authorName)}</b> ${NOTICE_VERBS[kind]} <b>${escapeHtml(c.title)}</b>:\n\n${escapeHtml(excerpt)}\n\n<a href="${escapeHtml(c.url)}">Open the comment</a>` });
  const out: { userId: number; text: string; kind: NoticeKind }[] = [];
  if (c.parentAuthorId && c.parentAuthorId !== c.authorId) out.push(notice(c.parentAuthorId, 'reply'));
  if (c.ownerId && c.ownerId !== c.authorId && c.ownerId !== c.parentAuthorId) out.push(notice(c.ownerId, c.parentAuthorId ? 'place-reply' : 'comment'));
  return out;
}

// ---- Email accounts (log in with a code; messages by email) ----

/** An email address in one form (trimmed, lower-case), or null when it can't be one. */
export function normalizeEmail(s: unknown) {
  if (typeof s !== 'string') return null;
  const e = s.trim().toLowerCase();
  return e.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@.]+$/.test(e) ? e : null;
}

/** A 6-digit login code, every code equally likely (draws past the last whole million are thrown away). */
export function newLoginCode() {
  const n = new Uint32Array(1);
  do crypto.getRandomValues(n); while (n[0] >= 4_294_000_000);
  return String(n[0] % 1_000_000).padStart(6, '0');
}

export const LOGIN_CODES_PER_WINDOW = 3;
export const LOGIN_CODE_WINDOW = 900;
/**
 * Wrong codes an address may get in a day, whatever codes they were for (audit 2026-12-05: counted per code, each new
 * code reset them, so one address could take about 1,440 guesses a day; now 300 a month, a 0.03 % chance). A right
 * code or a used login link clears them (the row goes).
 */
export const LOGIN_TRIES_PER_DAY = 10;
/**
 * What a request for a login email gets, from LOGIN_CODE_SQL's answer: nothing past 3 in 15 minutes ('wait'); past the
 * day's wrong codes the login link only, which can't be guessed (audit 2026-12-10: no email at all then let anyone who
 * typed 10 wrong codes lock the owner out for a day, every day).
 */
export const loginSend = (row: { sends: number; tries: number }) =>
  row.sends > LOGIN_CODES_PER_WINDOW ? 'wait' : row.tries >= LOGIN_TRIES_PER_DAY ? 'link' : 'code';
/**
 * Stores a new login code and login link for an address (bound: email, code hash, expires at, now, link hash, and the
 * account a code to connect the address is for, else NULL) and returns how many codes it got
 * in the current 15-minute window, and the wrong tries of the day so far. Past 3, the stored code stays as it was and the
 * caller sends nothing (nor when the day's tries are used up). One
 * statement on the primary: parallel requests, or a read from a replica that hasn't seen the last one, can't slip past.
 */
const FRESH = `window_at <= ?4 - ${LOGIN_CODE_WINDOW}`;
const NEW_DAY = `tries_at <= ?4 - 86400`;
const SENDS = `(${FRESH} OR sends < ${LOGIN_CODES_PER_WINDOW})`;
export const LOGIN_CODE_SQL = `INSERT INTO email_codes (email, code_hash, expires_at, tries, window_at, sends, link_hash, connect_user, tries_at)
  VALUES (?1, ?2, ?3, 0, ?4, 1, ?5, ?6, ?4)
  ON CONFLICT (email) DO UPDATE SET
    code_hash = CASE WHEN ${SENDS} THEN ?2 ELSE code_hash END,
    link_hash = CASE WHEN ${SENDS} THEN ?5 ELSE link_hash END,
    connect_user = CASE WHEN ${SENDS} THEN ?6 ELSE connect_user END,
    expires_at = CASE WHEN ${SENDS} THEN ?3 ELSE expires_at END,
    tries = CASE WHEN ${NEW_DAY} THEN 0 ELSE tries END,
    tries_at = CASE WHEN ${NEW_DAY} THEN ?4 ELSE tries_at END,
    sends = CASE WHEN ${FRESH} THEN 1 ELSE sends + 1 END,
    window_at = CASE WHEN ${FRESH} THEN ?4 ELSE window_at END
  RETURNING sends, tries`;

/** A login code as stored: hashed with a server secret and the address, so a copy of the database (10^6 codes) can't
 *  be turned back into codes. */
export const loginCodeHash = (code: string, email: string, key: string) => sha256(`${key}\n${email}\n${code}`);

const unescapeHtml = (s: string) => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&');
// The brand's light tokens (brand/arva-tokens.css) as plain values: email apps can't read CSS variables. Plex fonts
// where the app loads web fonts (Apple Mail), its own sans-serif elsewhere (Gmail, Outlook). The logo is a PNG:
// Gmail and Outlook don't show SVG.
const MAIL = { paper: '#FDFDFB', line: '#D8DBE6', text: '#1F2335', slate: '#565F89', mist: '#F1F2F6', kikyo: '#4A45B5' };
const MAIL_FONT = `'IBM Plex Sans',-apple-system,'Segoe UI',sans-serif`;
const MAIL_LOGO = 'https://music.ar-va.com/brand/arva-horizontal-ink-kashiwa.png';

/** Paper page, the two-tone logo, the message in a white card with the line colour, then the Slate footer (if any). */
function emailFrame(body: string, footer: string | null) {
  return '<link href="https://fonts.googleapis.com/css2?family=IBM+Plex+Mono&family=IBM+Plex+Sans:wght@400;600&display=swap" rel="stylesheet">'
    + `<div style="background:${MAIL.paper};padding:32px 16px;font-family:${MAIL_FONT};color:${MAIL.text}"><div style="max-width:560px;margin:0 auto">`
    + `<img src="${MAIL_LOGO}" alt="ARVA" width="109" height="30" style="display:block;margin:0 4px 20px;border:0">`
    + `<div style="background:#FFFFFF;border:1px solid ${MAIL.line};border-radius:24px;padding:28px;font-size:17px;line-height:1.6">${body}</div>`
    + (footer ? `<p style="margin:20px 4px 0;color:${MAIL.slate};font-size:14px;line-height:1.5">${footer}</p>` : '')
    + '</div></div>';
}

/**
 * A message written for Telegram (its HTML: <b>, <i>, <a href>, <blockquote>, line breaks) as an email in the brand's
 * frame: subject = the first sentence, the cover photo, the link buttons as Kikyō buttons (bot-only buttons can't work
 * in email: every message also links to the page that has the same controls), and with `settingsUrl` a footer to turn
 * messages off.
 */
export function toEmail(m: { text: string; buttons?: ({ text: string; url: string } | { text: string; callback_data: string })[][]; photo?: string | null },
  settingsUrl: string | null = null) {
  const plain = (html: string) => unescapeHtml(html.replace(/<a href="([^"]*)">([^<]*)<\/a>/g, '$2: $1').replace(/<[^>]+>/g, ''));
  const first = plain(m.text).split('\n')[0].split(/: |\. /)[0].replace(/[.:]+$/, '').trim();
  const subject = first.length > 80 ? `${first.slice(0, 79)}…` : first;
  const links = (m.buttons ?? []).flat().filter((b): b is { text: string; url: string } => 'url' in b && /^https:\/\//.test(b.url));
  const button = (b: { text: string; url: string }) => `<a href="${escapeHtml(b.url)}" style="display:inline-block;margin:4px 6px 4px 0;padding:10px 18px;border-radius:999px;background:${MAIL.kikyo};color:#FFFFFF;text-decoration:none;font-size:16px;font-weight:600">${escapeHtml(b.text)}</a>`;
  const body = (m.photo?.startsWith('https://') ? `<img src="${escapeHtml(m.photo)}" alt="" width="240" style="display:block;width:240px;max-width:100%;border-radius:8px;margin-bottom:20px">` : '')
    + `<p style="margin:0">${m.text
      .replace(/<a href="([^"]*)">/g, `<a href="$1" style="color:${MAIL.kikyo};text-decoration:underline">`)
      .replace(/<blockquote[^>]*>/g, `<blockquote style="margin:8px 0;padding-left:12px;border-left:3px solid ${MAIL.line};color:${MAIL.slate}">`)
      .replace(/\n/g, '<br>')}</p>`
    + (links.length ? `<p style="margin:20px 0 0">${links.map(button).join(' ')}</p>` : '');
  const footer = settingsUrl && `You’re getting this because you have an account on music.ar-va.com. <a href="${escapeHtml(settingsUrl)}" style="color:${MAIL.slate}">Turn these emails off</a>.`;
  const text = [plain(m.text), links.map((b) => `${b.text}: ${b.url}`).join('\n'),
    settingsUrl && `You’re getting this because you have an account on music.ar-va.com. Turn these emails off: ${settingsUrl}`].filter(Boolean).join('\n\n');
  return { subject, html: emailFrame(body, footer), text };
}

/**
 * The login email: a Log in button (the link opens a page that asks for one press, so mail scanners opening links
 * can't use it up), then the code alone on a Mist box in Plex Mono for typing on another device, left-aligned with the
 * text (the brand's rule).
 */
export function loginCodeEmail(code: string | null, link: string) {
  const after = `${code ? 'Both work' : 'It works'} for 10 minutes. If you didn’t ask for this, ignore this email: nobody can log in without it.`;
  const body = '<p style="margin:0">Log in to ar-va.com with one tap:</p>'
    + `<p style="margin:16px 0 24px"><a href="${escapeHtml(link)}" style="display:inline-block;padding:12px 28px;border-radius:999px;background:${MAIL.kikyo};color:#FFFFFF;text-decoration:none;font-size:16px;font-weight:600">Log in</a></p>`
    + (code ? '<p style="margin:0">Or type this code:</p>'
      + `<p style="margin:12px 0 16px;padding:16px 20px;background:${MAIL.mist};border-radius:16px;font-family:'IBM Plex Mono',Menlo,monospace;font-size:32px;letter-spacing:0.25em;color:${MAIL.text}">${code}</p>` : '')
    + `<p style="margin:0">${after}</p>`;
  return {
    subject: code ? `${code} is your ar-va.com code` : 'Your ar-va.com login link',
    html: emailFrame(body, null),
    text: `Log in: ${link}\n\n${code ? `Or type this code: ${code}\n\n` : ''}${after}`,
  };
}

/**
 * The email with a code to add this address to an account (settings): the code only, no link, since it must be typed
 * in the browser that asked for it (logged in as that account).
 */
export function connectCodeEmail(code: string) {
  const intro = 'To add this address to your ARVA account, type this code in your settings:';
  const after = 'It works for 10 minutes. If you didn’t ask for this, ignore this email: nothing changes without the code.';
  const body = `<p style="margin:0">${intro}</p>`
    + `<p style="margin:12px 0 16px;padding:16px 20px;background:${MAIL.mist};border-radius:16px;font-family:'IBM Plex Mono',Menlo,monospace;font-size:32px;letter-spacing:0.25em;color:${MAIL.text}">${code}</p>`
    + `<p style="margin:0">${after}</p>`;
  return { subject: `${code} is your code to add this email`, html: emailFrame(body, null), text: `${intro} ${code}\n\n${after}` };
}

/** An address shown on the login link's page: enough to recognise it, not to read it over a shoulder. */
export const maskEmail = (email: string) => `${email.charAt(0)}•••${email.slice(email.indexOf('@'))}`;

/** The same notices are saved for the header's bell (shared/scripts/bell.ts), worded the same. */
export type NoticeKind = 'reply' | 'place-reply' | 'comment';
export const NOTICE_VERBS: Record<NoticeKind, string> = { reply: 'replied to your comment on', 'place-reply': 'replied to a comment on', comment: 'commented on' };

/**
 * One person's newest saved alerts (bound: their user id), read through to the comment itself: its current text and
 * author, and a deleted comment (or a reply deleted with it) drops out.
 */
export const NOTIFICATIONS_SQL = `SELECT n.id, n.kind, n.title, n.url, n.created_at, COALESCE(c.body, p.body) AS body, u.id AS author_id, u.name, u.photo_url
  FROM notifications n
  LEFT JOIN comments c ON n.source = 'comments' AND c.id = n.comment_id
  LEFT JOIN post_comments p ON n.source = 'post_comments' AND p.id = n.comment_id
  JOIN users u ON u.id = COALESCE(c.author_id, p.author_id)
  WHERE n.user_id = ? ORDER BY n.id DESC LIMIT 20`;

/** Shelf comments live in the comments table under instance_id 0 (Discogs collection instance ids start at 1). */
export const SHELF_THREAD = 0;

/**
 * The admin's comments page: 50 of each table at a time below a cursor (?1, an id), read newest id first so the
 * database stops at 50 (ids only grow, like the time they were posted). `shelf` is the shelf's address as shelfSlug
 * gives it ('' = none). The author's photo source and stop mark are for the page's actions.
 */
export const SITE_COMMENTS_SQL = `SELECT c.id, c.body, c.created_at, c.parent_id, c.shelf_id, c.instance_id, c.author_id, a.name, a.photo_url,
    a.photo_source, a.comments_off_at, o.name AS owner,
    COALESCE(NULLIF(o.shelf_name, ''), NULLIF(o.discogs_username, ''), '') AS shelf,
    COALESCE(json_extract(ov.data, '$.title'), json_extract(r.data, '$.title')) AS record
  FROM comments c JOIN users a ON a.id = c.author_id LEFT JOIN users o ON o.id = c.shelf_id
  LEFT JOIN records r ON r.user_id = c.shelf_id AND r.instance_id = c.instance_id
  LEFT JOIN overrides ov ON ov.user_id = c.shelf_id AND ov.instance_id = c.instance_id
  WHERE c.id < ?1 ORDER BY c.id DESC LIMIT 50`;
export const POST_COMMENTS_SQL = `SELECT c.id, c.body, c.created_at, c.parent_id, c.slug AS post, c.author_id, a.name, a.photo_url,
    a.photo_source, a.comments_off_at
  FROM post_comments c JOIN users a ON a.id = c.author_id WHERE c.id < ?1 ORDER BY c.id DESC LIMIT 50`;
export const COMMENTS_PAGE = 50;

/** People the admin stopped from commenting, the latest first. */
export const COMMENTS_OFF_SQL = 'SELECT id, name, photo_url, comments_off_at FROM users WHERE comments_off_at IS NOT NULL ORDER BY comments_off_at DESC';
/** What a stopped person is told when they post or edit a comment, and sees instead of the comment box. */
export const COMMENTS_OFF = 'Commenting is turned off for your account.';

/**
 * A comment anywhere on the site, for the admin. `href` is null when its shelf has no address any more. `thread` is
 * where it lives (for deleting it), `uploaded` that its author's photo is one they uploaded, `off` that they're stopped.
 */
export interface SiteComment {
  id: number; body: string; created_at: number; reply: boolean; author_id: number; name: string; photo_url: string | null; place: string; href: string | null;
  source: 'comments' | 'post_comments'; thread: { shelfId: number; instanceId: number } | { slug: string }; uploaded: boolean; off: boolean;
}

export function toSiteComment(c: { id: number; body: string; created_at: number; parent_id: number | null; author_id: number; name: string; photo_url: string | null;
  photo_source?: string | null; comments_off_at?: number | null; shelf_id?: number; instance_id?: number; owner?: string | null; shelf?: string; record?: string | null; post?: string }): SiteComment {
  const base = {
    id: c.id, body: c.body, created_at: c.created_at, reply: !!c.parent_id, author_id: c.author_id, name: c.name, photo_url: c.photo_url,
    uploaded: c.photo_source === 'upload', off: c.comments_off_at != null,
  };
  if (c.post !== undefined) {
    return { ...base, source: 'post_comments', thread: { slug: c.post }, place: `the blog post ${c.post}`, href: `https://ar-va.com/blog/${encodeURIComponent(c.post)}#comment-${c.id}` };
  }
  const whose = (what: string) => (c.owner ? `${c.owner}’s ${what}` : 'a removed shelf');
  const onShelf = c.instance_id === SHELF_THREAD;
  const path = c.shelf ? `/${encodeURIComponent(c.shelf)}${onShelf ? '' : `/${c.instance_id}`}#comment-${c.id}` : null;
  return {
    ...base, source: 'comments', thread: { shelfId: c.shelf_id ?? 0, instanceId: c.instance_id ?? 0 },
    place: onShelf ? whose('records') : `${c.record ?? 'a removed record'}, ${whose('shelf')}`, href: path,
  };
}

/**
 * The admin page's counts in one read (?1: since, 30 days ago; ?2: the admin's id). Collectors as store's collectorSql
 * has them; requests: people who asked for a shelf and don't have one.
 */
export const ADMIN_COUNTS_SQL = `SELECT (SELECT COUNT(*) FROM users) AS people,
    (SELECT COUNT(*) FROM users WHERE created_at > ?1) AS new_people,
    (SELECT COUNT(*) FROM users WHERE is_collector = 1 OR id = ?2) AS collectors,
    (SELECT COUNT(*) FROM records) AS records,
    (SELECT COUNT(*) FROM comments WHERE created_at > ?1) + (SELECT COUNT(*) FROM post_comments WHERE created_at > ?1) AS comments,
    (SELECT MAX(t) FROM (SELECT MAX(created_at) AS t FROM comments UNION ALL SELECT MAX(created_at) FROM post_comments)) AS newest_comment,
    (SELECT COUNT(*) FROM users WHERE shelf_request_at IS NOT NULL AND is_collector = 0 AND id != ?2) AS requests,
    (SELECT COUNT(*) FROM users WHERE comments_off_at IS NOT NULL) AS stopped`;
export interface AdminCounts { people: number; new_people: number; collectors: number; records: number; comments: number; newest_comment: number | null; requests: number; stopped: number }

/** People who asked for a shelf (?1: the admin's id), the latest first, with their email if they log in with one. */
export const SHELF_REQUESTS_SQL = `SELECT u.id, u.name, u.username, u.photo_url, u.shelf_request_at, e.email
  FROM users u LEFT JOIN email_accounts e ON e.user_id = u.id
  WHERE u.shelf_request_at IS NOT NULL AND u.is_collector = 0 AND u.id != ?1 ORDER BY u.shelf_request_at DESC`;
export interface ShelfRequest { id: number; name: string; username: string | null; photo_url: string | null; shelf_request_at: number; email: string | null }

/** Where "Show older" carries on: the id each table continues below; 0 = that table has nothing more. */
export type CommentCursor = { c: number; p: number };

/**
 * One page of the admin's comments from both tables' pages (each newest id first, at most COMMENTS_PAGE): newest first,
 * at most COMMENTS_PAGE. A table that showed nothing keeps its cursor, else it continues below the smallest id shown; it's
 * finished when it returned less than a page and all of it was shown. null: both are finished.
 */
export function mergeCommentPages<T extends { source: 'comments' | 'post_comments'; id: number; created_at: number }>(
  shelves: T[], blog: T[], before: CommentCursor): { items: T[]; next: CommentCursor | null } {
  const items = [...shelves, ...blog].sort((a, b) => b.created_at - a.created_at || b.id - a.id).slice(0, COMMENTS_PAGE);
  const cursor = (rows: T[], source: T['source'], was: number) => {
    if (!was) return 0;
    const shown = items.filter((x) => x.source === source);
    if (shown.length === rows.length && rows.length < COMMENTS_PAGE) return 0;
    return shown.length ? Math.min(...shown.map((x) => x.id)) : was;
  };
  const next = { c: cursor(shelves, 'comments', before.c), p: cursor(blog, 'post_comments', before.p) };
  return { items, next: next.c || next.p ? next : null };
}

/**
 * When the bell was last seen, after opening it: up to the newest alert it showed (`upTo`, from the browser), so one
 * arriving after the page loaded stays new; never earlier than before, never later than now.
 */
export const seenUpTo = (previous: number | null, upTo: unknown, nowSec: number) =>
  Math.max(previous ?? 0, Math.min(Number(upTo) || nowSec, nowSec));

/** "just now", "5 min ago", "2 h ago", "1 day ago", "3 days ago". */
export function timeAgo(at: number, nowSec = Date.now() / 1000) {
  const min = Math.round((nowSec - at) / 60);
  if (min < 1) return 'just now';
  if (min < 60) return `${min} min ago`;
  if (min < 1440) return `${Math.round(min / 60)} h ago`;
  const days = Math.round(min / 1440);
  return `${days} ${days === 1 ? 'day' : 'days'} ago`;
}

// ---- Automatic matches on streaming services, and covers ----

/** A release found on the services: album link (+ Apple's artwork) and a link per track title. */
export interface Match {
  apple?: { url: string; artwork: string | null; tracks: { title: string; url: string }[] };
  spotify?: { url: string; tracks: { title: string; url: string }[] };
  /** Tracks from the artist's YouTube "Topic" channel with their plays, and the album's page from YouTube Music's own
   *  search (url; null = not found there, missing = not looked yet).
   *  null = looked, nothing found; missing = not looked yet (filled in later, see backfillYoutube). */
  youtube?: { url?: string | null; tracks: { title: string; url: string; views: number; duration?: string }[] } | null;
}

/** An ISO 8601 length from YouTube's API ("PT3M41S") as tracklists write it ("3:41", "1:02:03"); "" without a time. */
export function isoLength(iso: string) {
  const m = iso.match(/^PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/);
  if (!m || !(m[1] || m[2] || m[3])) return '';
  const [h, min, sec] = [m[1], m[2], m[3]].map((x) => Number(x ?? 0));
  const ss = String(sec).padStart(2, '0');
  return h ? `${h}:${String(min).padStart(2, '0')}:${ss}` : `${min}:${ss}`;
}

/** A length as tracklists write it ("3:41", "1:02:03"), or "" for anything else (YouTube Music's column is unofficial). */
export const trackLength = (s: string | undefined) => (s && /^\d{1,2}(:\d{2}){1,2}$/.test(s) ? s : '');

/**
 * Releases on user ?1's shelf (newest first, at most ?2) whose match has no YouTube yet, no album page there yet, or
 * tracks saved before their lengths were kept (2026-12-10); `youtube` = what the match has now (JSON, or null).
 */
export const YOUTUBE_BACKFILL_SQL = `SELECT DISTINCT m.release_id AS releaseId, json_extract(r.data, '$.artist') AS artist, json_extract(r.data, '$.title') AS title,
    json_extract(m.data, '$.youtube') AS youtube
  FROM matches m JOIN records r ON json_extract(r.data, '$.releaseId') = m.release_id AND r.user_id = ?1
  WHERE json_type(m.data, '$.youtube') IS NULL OR (json_type(m.data, '$.youtube') = 'object' AND json_type(m.data, '$.youtube.url') IS NULL)
    OR (json_type(m.data, '$.youtube.tracks[0]') = 'object' AND json_type(m.data, '$.youtube.tracks[0].duration') IS NULL)
  ORDER BY json_extract(r.data, '$.added') DESC LIMIT ?2`;

/**
 * A release's match (?1) is shared by every collector who has or wants it: `kept` is 1 when it stays, because it's
 * newer than ?2 (stale before then) and someone other than ?3 has or wants the release (audit 2026-12-10: one
 * collector's "Match again" changed, or emptied, another's links). Asked per user, so the shelves' indexes are used,
 * and only for a fresh match (in the result, not the WHERE, which SQLite would run for every automatic match too).
 */
export const MATCH_KEPT_SQL = `SELECT EXISTS (SELECT 1 FROM users u WHERE u.id != ?3
  AND (EXISTS (SELECT 1 FROM records WHERE user_id = u.id AND json_extract(data, '$.releaseId') = ?1)
    OR EXISTS (SELECT 1 FROM wants WHERE user_id = u.id AND release_id = ?1))) AS kept
  FROM matches WHERE release_id = ?1 AND matched_at > ?2`;

/** For comparing names across catalogues: no accents, case, punctuation or "(Deluxe…)"-style suffixes. */
export const normalizeName = (s: string) => s.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase()
  .replace(/[‘’'`]/g, '').replace(/\s*[([](deluxe|remaster|expanded|anniversary|edition|bonus|explicit|clean)[^)\]]*[)\]]/g, '')
  .replace(/[^\p{L}\p{N}]+/gu, ' ').trim()
  // "Alfredo II" on Discogs is "Alfredo 2" on Apple Music.
  .replace(/(?<=\s|^)(ii|iii|iv|vi|vii|viii|ix)(?=\s|$)/g, (n) => String(['ii', 'iii', 'iv', '', 'vi', 'vii', 'viii', 'ix'].indexOf(n) + 2));

// Artists compared without the words joining them: "Denzel Curry X Kenny Beats" on Discogs is "Denzel Curry & Kenny
// Beats" on Apple Music ("&" already drops out as punctuation).
export const artistKey = (s: string) => normalizeName(s).replace(/(?<=\s|^)(x|and|feat|ft|with)(?=\s|$)/g, ' ').replace(/\s+/g, ' ').trim();

/** The first of several credited artists: "Louis Armstrong And Eddie Condon" → "Louis Armstrong". */
export const firstArtist = (s: string) => s.split(/\s+(?:x|&|and|feat\.?|ft\.?|with|vs\.?)\s+|\s*[,•/]\s*/i)[0].trim();

/**
 * The catalogue album that is this record: the artist must match, then an exact title beats a longer
 * edition ("… (Deluxe)"), which beats a shorter one; null when nothing fits well enough to link to.
 */
export function pickAlbum<T extends { title: string; artist: string }>(candidates: T[], artist: string, title: string): T | null {
  const a = artistKey(artist), t = normalizeName(title);
  const score = (c: T) => {
    const ca = artistKey(c.artist), ct = normalizeName(c.title);
    if (!(ca === a || ca.includes(a) || a.includes(ca))) return 0;
    return ct === t ? 3 : ct.startsWith(t) ? 2 : t.startsWith(ct) && ct.length > 3 ? 1 : 0;
  };
  let best: T | null = null, top = 0;
  for (const c of candidates) {
    const s = score(c);
    if (s > top || (s === top && s > 0 && best && c.title.length < best.title.length)) { best = c; top = s; }
  }
  return best;
}

/** A track's identity for marks (popular, favourite): its normalized title, or the title itself for "★"-like ones. */
export const titleKey = (title: string) => normalizeName(title) || title.trim();

/**
 * The entry in a service's track list with this title: the same name, else one that starts like it. Titles of
 * symbols only ("★") normalize to nothing: those match only exactly, or they would start every title.
 */
function byTitle<T extends { title: string }>(list: T[] | undefined, title: string) {
  const n = normalizeName(title);
  if (!n) return list?.find((x) => x.title.trim() === title.trim());
  return list?.find((x) => normalizeName(x.title) === n) ?? list?.find((x) => { const xn = normalizeName(x.title); return !!xn && (xn.startsWith(n) || n.startsWith(xn)); });
}

/** Discogs tracks with the matched services' links added by title (a link the owner typed is kept). */
export function withMatchLinks(tracks: Track[], m: Match | null): Track[] {
  if (!m) return tracks;
  return tracks.map((t) => {
    if (t.heading) return t;
    const yt = byTitle(m.youtube?.tracks, t.title);
    const found = { apple: byTitle(m.apple?.tracks, t.title)?.url, spotify: byTitle(m.spotify?.tracks, t.title)?.url, youtube: yt?.url };
    const links = { ...Object.fromEntries(Object.entries(found).filter(([, v]) => v)), ...t.links };
    // Discogs' length first, else the YouTube track's (the one the player plays).
    const duration = t.duration || yt?.duration || '';
    return Object.keys(links).length ? { ...t, links, duration } : { ...t, duration };
  });
}

/**
 * The album's most played tracks on YouTube (normalized titles), with their plays: at most 3, and only tracks
 * clearly ahead of the rest (at least twice the plays of the album's middle track), so an evenly played album gets none.
 */
export function popularTracks(tracks: Track[], m: Match | null) {
  const songs = tracks.filter((t) => !t.heading)
    .map((t) => ({ key: titleKey(t.title), views: byTitle(m?.youtube?.tracks, t.title)?.views ?? null }))
    .filter((s): s is { key: string; views: number } => s.views !== null);
  if (songs.length < 3) return new Map<string, number>();
  const middle = songs.map((s) => s.views).sort((a, b) => a - b)[Math.floor(songs.length / 2)];
  return new Map(songs.filter((s) => s.views > 0 && s.views >= 2 * middle).sort((a, b) => b.views - a.views).slice(0, 3).map((s) => [s.key, s.views]));
}

/** YouTube Music's "72M plays", "1.2K plays", "950 plays" → a number (0 when there's none). */
export const playCount = (text: string) => {
  const m = text.match(/([\d.,]+)\s*([KMB]?)\s*plays?\b/i);
  return m ? Math.round(parseFloat(m[1].replace(/,/g, '')) * ({ '': 1, K: 1e3, M: 1e6, B: 1e9 } as Record<string, number>)[m[2].toUpperCase()]) : 0;
};

/** Each record's own wear (user, 2026-11-21: smudges varied per record, some more, some less, in different places):
 *  CSS custom properties for the disc (global.css), picked from the record's id so it never changes. About a quarter
 *  are clean, the rest have light or a little more smudging, cropped from a different part of the pattern; some carry
 *  a fingerprint somewhere on the grooves. */
export function vinylWear(id: number): string {
  let x = (id * 2654435761) >>> 0 || 1;
  const rnd = () => { x ^= x << 13; x >>>= 0; x ^= x >>> 17; x ^= x << 5; x >>>= 0; return x / 2 ** 32; };
  const pick = rnd();
  const smudges = pick < 0.25 ? 'none' : pick < 0.7 ? 'var(--smudges-light)' : 'var(--smudges-more)';
  const pct = (v: number) => `${Math.round(v * 100)}%`;
  const out = [`--smudges: ${smudges}`, `--sx: ${pct(rnd())}`, `--sy: ${pct(rnd())}`, `--sheen: ${Math.round(rnd() * 360)}deg`];
  if (rnd() < 0.55) {
    // somewhere on the grooves: 30–60 % of the way out from the centre, any angle
    const a = rnd() * 2 * Math.PI, r = 0.15 + rnd() * 0.15;
    out.push(`--fp-at: ${pct(0.5 + r * Math.cos(a))} ${pct(0.5 + r * Math.sin(a))}`, `--fp-a: ${(0.02 + rnd() * 0.02).toFixed(3)}`);
  }
  return out.join('; ');
}

/** The video id in a YouTube or YouTube Music track link (watch?v=…, youtu.be/…), or null. */
export const youtubeId = (url: string | undefined) =>
  url?.match(/^https:\/\/(?:(?:www|music|m)\.youtube\.com\/watch\?(?:.*&)?v=|youtu\.be\/)([\w-]{11})(?![\w-])/)?.[1] ?? null;

/** "4.5M", "820K", "950": plays, short. */
export const shortCount = (n: number) => (n >= 1e6 ? `${+(n / 1e6).toFixed(1)}M` : n >= 1e3 ? `${Math.round(n / 1e3)}K` : String(n));

/**
 * A person's picture (accounts step 5, 2026-12-05): their photo (uploaded here or from Telegram; https only, and
 * http://localhost for local runs), else the ARVA leaf on one of four brand colours, picked by account so people in a
 * list stay apart. Avatar.astro, the header's script and the bell use it.
 */
const LEAVES = ['kashiwa', 'kikyo', 'bengara', 'black'];
/** A photo address that may be shown (the header's inline script gets this rule's source, so there's one rule). */
export const PHOTO_RULE = /^(https:\/\/|http:\/\/localhost[:/])/;
export const avatarSrc = (photo: string | null | undefined, id: number) =>
  photo && PHOTO_RULE.test(photo) ? photo : `/brand/avatars/arva-avatar-leaf-${LEAVES[Math.abs(id) % 4]}-white.svg`;

/** Cover images come only from Discogs or Apple's artwork servers. */
export function safeCoverUrl(value: string | null | undefined) {
  if (!value) return null;
  try {
    const u = new URL(value);
    // Discogs, Apple Music; Spotify and YouTube Music covers come with wishlist albums added from their links.
    const hosts = ['i.discogs.com', 'i.scdn.co', 'lh3.googleusercontent.com', 'yt3.googleusercontent.com', 'i.ytimg.com'];
    return u.protocol === 'https:' && (hosts.includes(u.hostname) || /^is\d+-ssl\.mzstatic\.com$/.test(u.hostname)) ? u.href : null;
  } catch {
    return null;
  }
}

/** The record page's gallery: the main cover first (the owner's pick, else Discogs'), then Discogs' photos. */
export function gallery(main: string | null, discogsCover: string | null, images: string[] = []) {
  const rest = main && main !== discogsCover ? images : images.slice(1);
  return [...new Set([main, ...rest].filter((u): u is string => !!u))];
}

// A sticky list toolbar that has let go (the shelf ended) fades out over 24 px of scrolling, so it never slides into the
// header (user 2026-12-10). `left`: how far it has moved up past its sticky top; under half a pixel counts as stuck.
export const toolbarOpacity = (left: number) => (left > 0.5 ? Math.max(0, 1 - left / 24) : 1);
