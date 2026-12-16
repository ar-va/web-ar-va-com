# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

**Primary: vinyl collectors who keep their collection in Discogs.** Artur first, and any collector who asks for a
shelf. A collector has just bought a record, or wants to show what they own, or wants to tell friends what they would
like next. Their job: keep a shelf that shows their real collection, add to it, look after a wishlist, and share both,
without opening Discogs to do it.

**Secondary: the people collectors share with.** Friends, family and other collectors who browse a shelf, listen to a
record through its streaming links, leave a comment, and reserve a record from a wishlist to give as a gift. Many only
browse; commenting and reserving need a login (Telegram, or a code by email).

## Product Purpose

music.ar-va.com shows a collector's Discogs collection as a shelf of covers, one page per record, with listening links,
the owner's notes and comments. It exists so records get talked about, and so a collector can do everything with their
collection here while Discogs stays the source in the background.

Success means:

- Records get talked about: visitors browse shelves, listen, and comment.
- Collectors stop opening Discogs: adding a record (barcode scan or search), browsing, wishlists and sharing all happen
  on the site; Discogs is updated by the site and read back by it.

## Positioning

Discogs is a database and a marketplace; this is the collector's own shelf. It reads straight from the owner's Discogs
account, so it shows what they really own, and adds to that account when they add a record here. Each record gets
matched Apple Music, Spotify and YouTube Music links and a page people can comment on. A wishlist lets friends reserve a
gift without the owner ever seeing what is reserved or by whom, until the giver presses "I gave it".

## Operating Context

- **Discogs:** the collection, wantlist and custom fields live there. Collectors connect with Discogs OAuth; the site
  copies the collection every half hour or on "Update from Discogs". The collector's browser calls Discogs and the
  server only signs those requests.
- **Phones first in practice:** adding records by barcode, browsing and the album player are used on phones,
  Android with Chromium-based browsers included, as well as on desktop.
- **Telegram and email:** login, plus messages about comments, reservations and gift reminders.
- **Streaming services:** Apple Music, Spotify and YouTube Music links per record; the album player plays through
  YouTube.
- **One login across ARVA's sites:** the login page lives on ar-va.com and is shared with music.ar-va.com.

## Capabilities and Constraints

- **Shelves:** a directory of shelves at `/`, one shelf per collector at `/<shelf>`, record pages at
  `/<shelf>/<collection instance id>` (the same release can be owned twice). Search, filters (years added, genres),
  sort, grid and list views.
- **Record pages:** cover with a turning record, tracklist, details, the owner's note, photos, listening links, an album
  player, comments. The owner can edit details; their edits override Discogs' data for their copy.
- **Adding a record:** from the owner's shelf, by searching Discogs (album, then pressing) or scanning the sleeve's
  barcode; the record goes into the owner's Discogs collection and onto the shelf at once. Vinyl only.
- **Wishlists:** from the Discogs wantlist or a list made on the site. Logged-in visitors reserve a record to give;
  the owner never sees reservations; reminders before the giving date.
- **Accounts:** Telegram or email login; collectors connect Discogs; roles for admin and collectors; invite links.
- **Shelves are open to any collector who asks** (user, 2026-12-10). Today a request goes through "Ask for a shelf" in
  settings; whether a request still needs Artur's approval as the site grows is undecided.
- **Technical:** Astro on Cloudflare Workers with D1; the repository is public; covers are linked from Discogs, not
  copied; only Discogs custom fields the owner marked public are shown.
- **Terms used on the site:** shelf, record, collector, Latest, wishlist, Most wanted, reserve, "I gave it",
  "Update from Discogs", "Add a record".

## Brand Commitments

- ARVA is Artur's brand and speaks as Artur in the first person, first name only: "I", never "we", no surname
  anywhere. Slogan: "Software built for your business."
- Voice: plain, exact, warm, unhurried. No hype, no exclamation marks, no emoji, no invented urgency or numbers, no
  reflexive lists of three. Curly apostrophes.
- The site's text speaks only about music.ar-va.com; other ARVA sites are named only where a text explains them.
- The brand rules and tokens are binding: `brand/ARVA-brand-rules.md`, `brand/arva-tokens.css`
  (https://brand.ar-va.com).

## Evidence on Hand

- Real collections: Artur's shelf and those of invited collectors, read live from Discogs, with real covers.
- The directory shows live counts of collectors and records; any number on the site comes from that data.
- No testimonials, press, user counts or reviews exist; none should be written.

## Product Principles

1. **Discogs stays the source.** A shelf is a copy of the owner's Discogs; anything added here goes to Discogs first,
   so nothing exists only on the site and disappears at the next update.
2. **Collectors first.** Whatever a collector would otherwise open Discogs for (adding, editing, the wantlist) should
   be doable from their shelf.
3. **Records are for talking about.** Listening and comments sit with each record, one tap from the cover.
4. **Gifts stay a surprise.** The owner never learns what is reserved or by whom until the giver says so.
5. **The choice stays with the person.** Only fields the owner made public are shown; the owner's own links and
   details override what the site found.

## Accessibility & Inclusion

- Text colours meet WCAG AA contrast in light and dark themes (brand rules).
- Animations are off with reduced motion; actions made from the keyboard aren't animated.
- Controls carry labels for screen readers; toasts are read out and never cover the next action.
