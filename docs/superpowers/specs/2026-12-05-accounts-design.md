# Accounts: email first, Telegram second, one account either way

Date: 2026-12-05. Status: built (2026-12-05), steps 1–5.

## Why

Telegram was the main login so nobody had to manage passwords, but not everyone knows Telegram and bots. Email becomes
the main way in and Telegram the second. Either one, or both, belong to one account, and every account can do everything:
edit its profile, comment, get messages, keep a shelf and a wishlist.

## Decisions

- **No passwords.** Email login stays passwordless: the 6-digit code and the one-press login link that exist since
  2026-11-26/27. The code covers the case the link can't: a link opened from the Mail app logs in whichever browser
  opens it, the code is typed into the browser you're in. Passkeys may come later, not now.
- **Email and Telegram only.** No Apple or Google sign-in.
- **One account, two ways in.** Either method can be added to an account and removed again while the other remains.
- **Refuse, don't merge.** An email or Telegram account that already belongs to another account can't be connected; the
  page says so. Merging two accounts is not built.
- **Where messages go is a choice**, per kind of message: email, Telegram, both or neither, among what's connected.
- **Photos:** upload your own (stored in R2); otherwise the Telegram photo when Telegram is connected; otherwise the
  ARVA leaf avatar on a brand colour. No Gravatar (it puts a hash of the email address in the page and sends every
  visitor to a third party).

## What exists today

- `ar-va.com/login`: Telegram widget first, "Or use your email" under it. `POST /auth/email` sends a code and a login
  link (`requestLoginCode`; 3 per address per 15 min; 10 min; 5 tries; link one use, POST-confirmed on
  `/auth/link`); `finishEmailLogin` → `emailAccount` finds or makes the account; a new one goes to `/auth/name`.
  `/auth/telegram` checks the widget's signature, `saveTelegramUser` writes name and photo on every login.
- Accounts: `users.id` is the Telegram id for Telegram accounts (positive) and -1, -2, … for email accounts.
  `email_accounts (email PK, user_id UNIQUE, messages)`. The admin is `users.id = ADMIN_TELEGRAM_ID`.
- Messages: `notify()` sends to a negative id by email (if `messages`), to a positive id by Telegram.
- Places that branch on the account kind: `notify.ts` (by id sign), `store.ts` (`emailOf`, `setName`, new email id),
  `auth/name.astro`, wishlist pages (`byEmail`, the `nomsg` toast), `api/telegram.ts` (invite delivery, admin fallback),
  `settings.astro` (shelf request text with `tg://user`).

## Design

### 1. The login page (ar-va.com/login)

One card for logging in and signing up (no passwords, so no separate sign-up): the account is made the first time an
address is confirmed. Layout after the user's reference (a centred card, rounded fields, a full-width primary button,
a secondary button under "or"), in the site's own look (paper / night surfaces, Kikyō primary, `.ctl` / `.btn-primary`).

```text
            Log in or sign up
   [ Email address                     ]
   [         Continue with email       ]   ← .btn-primary, full width
   ─────────────────  or  ─────────────────
   [ ✈   Continue with Telegram        ]   ← secondary: well / outline, Telegram's plane
```

- Step 2 (after "Continue with email"): "Check your email", the address shown, a code field, "Log in", then "Send a new
  code" and "Use a different email". The email's own button still logs in with one press.
- "Continue with Telegram" opens Telegram's login (the widget's popup / redirect that exists now).
- New accounts: the name step, reworded to the brand voice: "What should I call you?" (not "we").
- Copy rules: ARVA speaks as "I"; this page talks only about logging in here (each site's text about itself);
  placeholders describe the field.

### 2. The header for logged-out visitors

"Log in" stays as text, without the Telegram plane. It opens a small menu, the same component and animation as the
account menu (`growFrom` / `shrinkTo`):

```text
 [   Log in or sign up   ]      ← .btn-primary, to /login?return=<this page>
 ─────────────────────────
 ◐ Theme        [🖥 ☀ ☾]
```

This also gives visitors back the theme choice that left the footer. anon's minimal header has no account link and
stays as it is.

### 3. One account, two ways in

**Data** (all additive, no account id changes, so comments, shelves, wishlists and the admin stay attached):

- New table `telegram_accounts (telegram_id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL UNIQUE)`, filled once from
  `users` where `id > 0` (`INSERT OR IGNORE … SELECT id, id FROM users WHERE id > 0`, in `COLUMNS`).
- `email_accounts` stays (email → user_id). A Telegram account's added address is a row there with a positive user_id.
- New accounts keep today's ids: Telegram-first = the Telegram id, email-first = the next negative number.

#### Logging in

- Telegram: look up `telegram_accounts` first; found → that account (which may be an email-first one). Not found → a
  new Telegram account as today (row in both tables), unless `users` already has that id: Telegram was removed from
  that account, so log in to nothing and say "This Telegram was removed from an account. Log in with that account's
  email and connect it again."
- Email: `email_accounts` as today; the account may be a Telegram-first one.

**Connecting** (settings → "Your account")

- Add email (any account without one): the address → a code sent to it (no link: it has to be typed in settings) →
  confirmed → `email_accounts` row. The code is stored for that account only (`email_codes.connect_user`), so it can't
  log anyone in, a login code can't add an address, and a forwarded email adds nothing. (Built 2026-12-05 as code only;
  a one-press link would have needed the same account check on another page for little gain.)
- Connect Telegram (any account without it): settings sets a short-lived connect token (HttpOnly cookie, 10 min, tied to
  the account) and sends the person to Telegram's login on ar-va.com (the widget only works on the bot's domain); back on
  `/auth/telegram`, the signed data is accepted for connecting only with that token and an `auth_date` newer than it,
  and a confirmation page shows which Telegram account (name, @username, photo) before "Connect". This stops a
  pre-signed link from attaching someone else's Telegram to your account (they could then log in as you).
- Already in use: "That email already belongs to another account. Log in with it, or use another address." (and the
  same for Telegram). Nothing changes.

**Disconnecting**: either one can be removed while the other stays; with only one left, there's no remove button.
Removing Telegram deletes the `telegram_accounts` row (the account keeps its id). Removing the email deletes the
`email_accounts` row. Logging out everywhere isn't part of this.

**Everything works for every account**: replace the id-sign checks listed above with lookups of what the account has
connected (`telegramOf(user)`, `emailOf(user)`), including invite delivery (by email when there's no Telegram, by
Telegram otherwise) and the admin's fallback message. The bot's button taps (`api/telegram.ts`) name the person by
their Telegram id: map it through `telegram_accounts` to the account, since that may be an email-first one.

### 4. Where messages go

Built per kind of message (the user's change: checkmarks for what goes to email and what to Telegram), not one
`notify_via` for everything.

- Kinds: comments and replies, gifts and reservations, invites (only people without a shelf see it), shelf requests
  (only the admin). `users.notify TEXT` holds JSON, kind → channels (`["email", "telegram"]`, one, or `[]`).
- No choice yet for a kind: where messages went before (the way the account started, else the other one; email only
  while `email_accounts.messages` is on). Only connected ways are used, so removing one stops its messages.
- Settings: a "Notifications" card, one row per kind, an Email and a Telegram column for what's connected, Save.
  Login codes always come by email. The old email on/off switch is gone.
- `notify()` takes each message's user id and kind, finds choices, chat and address in one query, and sends to every
  chosen channel. Every caller passes a kind.

### 5. Profile

- Name: editable by everyone in settings (`setName` without the email-only condition). Telegram logins stop overwriting
  it once it has been edited (`users.name_set INTEGER`). Built 2026-12-05: the field says who sees the name, and for a
  Telegram account whose name still comes from Telegram, that a change here sticks. A new email account's first name
  (the name step) counts as chosen too.
- Photo source: `users.photo_source TEXT` (`'upload' | 'telegram' | 'none'`). Telegram logins keep refreshing the
  Telegram photo only while the source is `'telegram'`. Settings: upload a photo, use the Telegram photo (when
  connected), or no photo. Built 2026-12-05 with null for "Telegram's" (every account before step 5 is that), plus
  `users.telegram_photo`, which every Telegram login updates, so "Use Telegram photo" works at once. Removing Telegram
  clears its photo. The field says "Display name" (user).

### 6. Photo uploads (R2)

- Bucket `ar-va-avatars`, private, bound to the music Worker (`AVATARS`), where settings lives. Served by that Worker at
  `music.ar-va.com/avatars/<key>` with `Cache-Control: public, max-age=31536000, immutable`, the stored content type,
  `X-Content-Type-Options: nosniff` and a `default-src 'none'` CSP. Each upload gets a new random key, so caching never
  shows an old photo; the previous object is deleted on replace or remove. `users.photo_url` holds the full URL, so
  ar-va.com's header and every other page use it as they use the Telegram one.
- In the browser: pick an image, drag and zoom it in a round frame, and it's drawn to a 256 × 256 canvas and exported as
  WebP (JPEG where the browser can't), so the server never processes images and no image service is needed.
- `POST /api/avatar` (music): logged in, at most 100 KB, the first bytes must be JPEG, PNG or WebP (never SVG, which can
  carry scripts). Remove: `DELETE` / a form post. The admin can remove anyone's photo from the Collectors list.
- Cost: within R2's free tier (10 GB-month, 1M writes, 10M reads; no egress charges). R2 has to be enabled on the
  account first (Cloudflare may ask for a payment method even within the free tier).

### 7. The default avatar

No uploaded or Telegram photo → the ARVA leaf avatar: white leaf on Kashiwa, Kikyō, Bengara or black, picked from the
account id (`[kashiwa, kikyo, bengara, black][|id| % 4]`), so people in a list stay distinguishable. The four SVGs are
copied from `brand/avatars/arva-avatar-leaf-*-white.svg` into `shared/public/brand/avatars/`. `Avatar.astro` gets the
id; the header's script uses the same rule (the `who` cookie gains the id, display only).

### 8. Privacy text

Settings' "What this site knows about you" lists what's connected (email, Telegram), the photo (uploaded, from Telegram
or none) and where messages go. Removing a method or the photo removes that data.

## Order of work (each can ship alone)

1. Login card and the logged-out header menu (existing flows, new order and look; the name step's wording).
2. `telegram_accounts`, login by either method into one account, connect / disconnect, refuse when in use, and the
   id-sign checks replaced.
3. Where messages go (per kind, `users.notify`, `notify()` by user id and kind, every caller).
4. Editable names for every account.
5. Photos: R2 upload and crop, photo source choice, the leaf default avatar.

## Checks (each step)

- Logging in by email (code and link) and by Telegram, new and existing accounts, with a pending invite.
- Connecting: the right flow connects; a pre-signed Telegram link or a forwarded email link connects nothing; an email
  or Telegram already used elsewhere is refused with no change; the last method can't be removed.
- Messages arrive by the chosen channel (local `EMAIL_LOG=1`, the bot to the admin), "Nowhere" sends nothing.
- Uploads: a big file, a non-image renamed `.jpg` and an SVG are refused; the photo shows on comments, the shelf and the
  header on both hosts; replace and remove delete the old object.
- The admin is still the admin after connecting an email; existing Telegram and email accounts log in as before.
- Clean-clone build of every site (shared code changes) and `npm test` (new lib functions get tests).

## Not in this

Passwords, passkeys, Apple / Google sign-in, Gravatar, merging accounts, logging out of every device.

## Open items

- ~~Enable R2 on the Cloudflare account (step 5).~~ It was on; bucket `ar-va-avatars` created 2026-12-05.
- Resend's free plan is 100 emails a day for codes and messages together; with email first, codes count more.
  Upgrade path is in `shared/lib/notify.ts`.
