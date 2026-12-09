// Settings is a list with a page per part (2026-12-09). These helpers have no server imports: the overview's script
// and the tests use them too.

export type Channel = 'email' | 'telegram';

// Links sent before the split (emails, Telegram messages) point at the old page's sections. A browser never sends the
// part after # to the server, so the overview's script forwards them.
const OLD_HASHES: Record<string, string> = {
  shelf: '/settings/shelf', invites: '/settings/invites', gifts: '/settings/gifts', notifications: '/settings/notifications',
  'your-account': '/settings/account', profile: '/settings/profile',
};
const ADMIN_HASHES: Record<string, string> = { collectors: '/admin/collectors', comments: '/admin/comments' };

export function oldHashPath(hash: string, admin: boolean): string | null {
  const name = hash.replace(/^#/, '');
  return OLD_HASHES[name] ?? (admin ? ADMIN_HASHES[name] : undefined) ?? null;
}

// Old ?flags on /settings (the account menu's ?update, the login's ?request…) go to the page that now shows them.
const OLD_FLAGS: [string, string][] = [
  ...['update', 'welcome', 'request', 'connected', 'named', 'requested', 'asked'].map((f) => [f, 'shelf'] as [string, string]),
  ['invited', 'invites'], ['edit-invite', 'invites'], ['gifted', 'gifts'],
  ['telegram', 'account'], ['email', 'account'], ['last', 'account'], ['renamed', 'profile'], ['photo', 'profile'],
];

export function oldFlagsPath(search: string): string | null {
  const query = new URLSearchParams(search);
  const part = OLD_FLAGS.find(([flag]) => query.has(flag))?.[1];
  return part ? `/settings/${part}${search.startsWith('?') ? search : `?${search}`}` : null;
}

const both = (email: boolean, telegram: boolean) => (email && telegram ? 'Email and Telegram' : email ? 'Email' : telegram ? 'Telegram' : null);

/** The ways to log in, for the overview's row. */
export const loginSummary = (email: boolean, telegram: boolean) => both(email, telegram) ?? '';

/** Where messages go, all kinds together (each kind's channels), for the overview's row. */
export function notifySummary(channels: Channel[][]): string {
  const all = channels.flat();
  return both(all.includes('email'), all.includes('telegram')) ?? 'Off';
}

/** "1 link working", "3 links working", or the words for none. */
export const countLabel = (n: number, one: string, many: string, none: string) => (n === 0 ? none : `${n} ${n === 1 ? one : many}`);

/** The settings and admin pages' shared looks (the single page's, kept). */
export const ui = {
  card: 'rounded-3xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-night-surface p-6 sm:p-7',
  cardTitle: 'text-xl font-bold text-zinc-900 dark:text-white',
  lead: 'mt-1.5 text-zinc-600 dark:text-zinc-400 leading-relaxed',
  quiet: 'text-sm font-medium text-kikyo-600 dark:text-kikyo-400 hover:underline underline-offset-4',
  select: 'h-10 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-night-surface px-3 text-sm font-normal text-zinc-900 dark:text-white focus:outline-none focus:border-kikyo-500',
  field: 'h-10 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-night-surface px-3 font-normal text-zinc-900 dark:text-white focus:outline-none focus:border-kikyo-500',
  // The ⋯ menus' items (RowMenu), as the account menu's.
  menuItem: 'w-full flex items-center gap-2.5 min-h-9 px-2.5 py-1.5 rounded-xl text-left text-zinc-700 dark:text-zinc-200 hover:bg-(--well) focus-visible:outline-2 focus-visible:outline-kikyo-500 transition-colors',
  menuDanger: 'w-full flex items-center gap-2.5 min-h-9 px-2.5 py-1.5 rounded-xl text-left text-red-600 dark:text-red-400 hover:bg-red-500/10 focus-visible:outline-2 focus-visible:outline-red-500 transition-colors',
};
