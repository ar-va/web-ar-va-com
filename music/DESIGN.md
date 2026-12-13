---
name: music.ar-va.com
description: Vinyl collections, straight from their owners’ Discogs.
colors:
  kikyo: "#4a45b5"
  kikyo-hover: "#3d3891"
  kikyo-night: "#979cf7"
  kikyo-night-hover: "#b7bdff"
  kikyo-tint: "#e4e8ff"
  kikyo-tint-hover: "#cbd1ff"
  kikyo-tint-text: "#3d3891"
  kashiwa: "#15683f"
  kashiwa-night: "#5fcf8f"
  bengara: "#a3442b"
  bengara-night: "#e57f57"
  bengara-tint: "#f7e6df"
  bengara-tint-night: "#4a2b22"
  paper: "#fdfdfb"
  white: "#ffffff"
  mist: "#f1f2f6"
  line: "#d8dbe6"
  ink: "#1f2335"
  slate: "#565f89"
  slate-quiet: "#6c7398"
  slate-quiet-night: "#9ca3c4"
  graphite: "#414868"
  night: "#15161c"
  storm: "#1e2029"
  line-night: "#333645"
  moonlight: "#c6cbe4"
  moonlight-soft: "#d8dbe6"
  well: "rgb(31 35 53 / 0.06)"
  well-hover: "rgb(31 35 53 / 0.1)"
  well-night: "rgb(255 255 255 / 0.08)"
  warning: "#8a5d10"
  warning-night: "#e0af68"
  error: "#c0394b"
  error-night: "#f7768e"
typography:
  display:
    fontFamily: "Brygada 1918, Georgia, serif"
    fontSize: "3rem"
    fontWeight: 600
    lineHeight: 1.05
  headline:
    fontFamily: "Brygada 1918, Georgia, serif"
    fontSize: "1.875rem"
    fontWeight: 600
    lineHeight: 1.25
  title:
    fontFamily: "Brygada 1918, Georgia, serif"
    fontSize: "1.125rem"
    fontWeight: 600
    lineHeight: 1.4
  body:
    fontFamily: "IBM Plex Sans, system-ui, sans-serif"
    fontSize: "1rem"
    fontWeight: 400
    lineHeight: 1.5
  compact:
    fontFamily: "IBM Plex Sans, system-ui, sans-serif"
    fontSize: "0.9375rem"
    fontWeight: 400
    lineHeight: 1.625
  label:
    fontFamily: "IBM Plex Sans, system-ui, sans-serif"
    fontSize: "0.875rem"
    fontWeight: 500
    lineHeight: 1.25
  meta:
    fontFamily: "IBM Plex Sans, system-ui, sans-serif"
    fontSize: "0.75rem"
    fontWeight: 400
    lineHeight: 1.33
  badge:
    fontFamily: "IBM Plex Sans, system-ui, sans-serif"
    fontSize: "0.6875rem"
    fontWeight: 600
    lineHeight: 1.82
  numeric:
    fontFamily: "IBM Plex Mono, ui-monospace, monospace"
    fontSize: "0.875rem"
    fontWeight: 400
    lineHeight: 1.25
rounded:
  pill: "9999px"
  field: "0.5rem"
  row: "0.75rem"
  popover: "1rem"
  thumb: "0.375rem"
  card: "1.5rem"
spacing:
  hair: "4px"
  tight: "8px"
  snug: "12px"
  base: "16px"
  frame: "24px"
  loose: "32px"
components:
  button-primary:
    backgroundColor: "{colors.kikyo}"
    textColor: "{colors.white}"
    typography: "{typography.label}"
    rounded: "{rounded.pill}"
    height: "2.5rem"
    padding: "0 1.5rem"
  button-primary-hover:
    backgroundColor: "{colors.kikyo-hover}"
  button-primary-small:
    backgroundColor: "{colors.kikyo}"
    textColor: "{colors.white}"
    rounded: "{rounded.pill}"
    height: "2rem"
    padding: "0 1.25rem"
  control:
    backgroundColor: "{colors.well}"
    textColor: "{colors.graphite}"
    typography: "{typography.label}"
    rounded: "{rounded.pill}"
    height: "2rem"
    padding: "0 1.09rem"
  control-hover:
    backgroundColor: "{colors.well-hover}"
  control-on:
    backgroundColor: "{colors.kikyo-tint}"
    textColor: "{colors.kikyo-tint-text}"
  control-on-hover:
    backgroundColor: "{colors.kikyo-tint-hover}"
  chip:
    typography: "{typography.label}"
    rounded: "{rounded.pill}"
    height: "1.5rem"
    padding: "0 0.8rem"
  chip-notice:
    backgroundColor: "{colors.bengara-tint}"
    textColor: "{colors.bengara}"
    rounded: "{rounded.pill}"
  card:
    backgroundColor: "{colors.white}"
    rounded: "{rounded.card}"
    padding: "24px"
  toast:
    backgroundColor: "rgb(21 22 28 / 0.5)"
    textColor: "{colors.white}"
    rounded: "{rounded.card}"
    height: "2.875rem"
---

# Design System: music.ar-va.com

## Overview

**Creative North Star: "The Collector's Shelf"**

The site is a shelf in someone's room. The records are the only loud thing on it: their covers carry all the colour, and they sit on a lit ledge with a real contact shadow, a little cardboard grain and a slice of vinyl that slides out when you reach for one. Everything around them is quiet: paper-white or night-blue surfaces, one violet for what can be pressed, and text set in the brand's three families. A visitor should notice the collection first and the interface second.

The interface is a well-made tool rather than a showcase. Controls are small rounded pills in a faint grey well, set the same way on every page, so once you have used one toolbar you can use them all. Depth is kept for what floats over the page (the header's frost, the toolbar, menus, the player, toasts) and for the records themselves; everything that sits in the page is flat, with hairline borders.

Motion is short and physical: a pressed control gives a little, a record's cover moves from the shelf onto its own page, and the vinyl rolls out. All of it stops with reduced motion, and nothing moves when you act from the keyboard.

This file records the music site as built. The brand's rules for every site, including its colours, type and voice, are in `brand/ARVA-brand-rules.md`; this file agrees with them and adds what is particular to music.

**Key Characteristics:**
- The covers are the colour; the interface stays neutral around them.
- One accent, Kikyō violet, means "you can press this".
- Every control is a pill with measured edges, in a grey well.
- Floating parts are frosted glass; everything else is flat.
- Light and dark themes carry the same feeling, Paper by day and Night after dark.

## Colors

A cool, nearly colourless ground with three named colours, each doing one job and used sparingly.

### Primary
- **Kikyō** (#4a45b5; in the dark theme #979cf7): primary buttons, links, picked filters, the "Reserve" chip, focus rings, the playing track. The only colour that fills shapes. Hover deepens it (#3d3891), or lightens it in the dark theme (#b7bdff).
- **Kikyō Tint** (#e4e8ff with #3d3891 text; in the dark theme Kikyō 500 mixed 45 % into Storm, with #cbd1ff text): the "on" state of a control, an open menu's button, a picked filter, the reserve box.

### Secondary
- **Kashiwa** (#15683f; in the dark theme #5fcf8f): belonging. The artist above an album title, the owner's note and signature, the shelf's "just now". Text-sized only, never on a button or link.

### Tertiary
- **Bengara** (#a3442b; in the dark theme #e57f57): notice. The "Latest" label, the most-played flame, the favourite-track heart, the "Anonymous" chip. A mark or a tinted pill on **Bengara Tint** (#f7e6df; in the dark theme #4a2b22), never a button.

### Neutral
- **Paper** (#fdfdfb): the page in the light theme.
- **White** (#ffffff): cards, inputs and settings lists on Paper.
- **Mist** (#f1f2f6): the shelf ledge's top and quiet bands.
- **Line** (#d8dbe6; in the dark theme #333645): every 1 px border and divider, and in the dark theme the edge of every face (avatar), so a dark one doesn't vanish on Night.
- **Ink** (#1f2335): headings and body text in the light theme.
- **Graphite** (#414868): the words on a control.
- **Slate** (#565f89) and **Slate Quiet** (#6c7398; in the dark theme #9ca3c4): meta lines, captions, the leaf between facts. On a tint (the owner's note, a sleeve without a cover) meta text takes Slate, which keeps 4.5:1 there.
- **Night** (#15161c) and **Storm** (#1e2029): the page and its cards in the dark theme.
- **Moonlight** (#c6cbe4): body text in the dark theme; headings go to white.
- **Well** (rgb(31 35 53 / 0.06), hover 0.1; in the dark theme white at 0.08 and 0.13): the grey every control sits in.

### Status
- **Warning** (#8a5d10; in the dark theme #e0af68): warning messages and their icons.
- **Error** (#c0394b; in the dark theme #f7768e): error messages, and a destructive action (Delete, Remove, Log out) in a menu or on hover.

### Named Rules

**The One Job Rule.** Pressable is Kikyō, a person or their voice is Kashiwa, worth a second look is Bengara; anything else stays neutral.

**The Covers Are the Colour Rule.** No coloured backgrounds, gradients or decorations compete with the album art; the interface takes its colour only from the three named colours.

**The Rare Notice Rule.** Bengara appears once as a label in a view, and a list shows at most a few of its marks (three flames at most).

## Typography

**Display Font:** Brygada 1918 (with Georgia), a book serif with a slightly old-fashioned warmth, for titles only.
**Body Font:** IBM Plex Sans (with system-ui), for everything read or operated.
**Label/Mono Font:** IBM Plex Mono (with ui-monospace), for numbers that line up: track positions and lengths.

Brygada is set on `h1`–`h4` in the base layer, so a heading that is only there for structure switches to Plex Sans with `font-sans`. All three families cover Cyrillic.

### Hierarchy
- **Display** (600, 3rem on desktop and 1.875rem on phones, line-height 1.05): the album or record title on its own page.
- **Headline** (600, 1.5–1.875rem, line-height 1.25): page titles such as a shelf or wishlist owner's name, settings pages.
- **Title** (600, 1.125rem): section and card titles ("Tracklist", "Comments", dialog titles).
- **Body** (400, 1rem, line-height 1.5): notes, comments, descriptions; paragraphs stay within a 48rem reading column.
- **Compact** (0.9375rem): the owner's note on a record (400, line-height 1.625) and the player's track title (600), a step between Body and Label where the space is tight.
- **Label** (500, 0.875rem): controls, chips, artist names, small grey group labels.
- **Meta** (400, 0.75rem): dates, counts, the footer's small print.
- **Badge** (600, 0.6875rem, line-height 1.25rem): the number in a count badge, a 20 px pill (the Filter button's active filters).
- **Numeric** (Plex Mono 400, 0.875rem): A1, 4:52.

### Named Rules

**The No Brygada Controls Rule.** A button, toggle or menu item is never set in Brygada, even inside a heading.

**The Sentence Case Rule.** Headings, buttons and labels are in sentence case; there are no all-caps labels.

## Layout

One frame for every page, the header and the footer: 1024 px wide at most (`max-w-5xl`), centred, with 24 px side padding. Reading pages (album, edit, settings, invite) keep their text to a 48rem column inside that frame; lists and grids use the whole width, so a shelf shows five records a row on desktop.

Spacing follows a 4 px grid, mostly 4, 8, 12, 16, 24 and 32 px; siblings are spaced with `gap`, not margins. The page breaks at 640 px: below it toolbar controls grow to 2.5rem and sit together on one row, search fills the rest of the bar, and the header becomes one glass pill once you scroll. Text never runs under the header: anchor jumps stop 1.5rem below it.

## Elevation & Depth

Flat by default, lifted only for what floats over the page and for the records themselves.

Flat surfaces (cards, settings lists, inputs, the reserve box) have a 1 px Line border or a well fill and no shadow. Floating parts use one frosted glass: Paper at 85 % inside a nearly clear 1 px rim, `backdrop-filter: blur(18px) saturate(2.8)`, and four stacked soft shadows, so the rim takes on the colours of the covers scrolling under it. Over photos and covers the glass is the dark kind.

### Shadow Vocabulary
- **Glass, light** (`0 0.5px 0.6px rgb(31 35 53 / 0.06), 0 1.8px 2.3px -0.5px rgb(31 35 53 / 0.07), 0 4.2px 5.3px -1.1px rgb(31 35 53 / 0.09), 0 9.7px 12.1px -1.6px rgb(31 35 53 / 0.1)`): toolbar, menus, the player, the header pill on phones.
- **Glass, dark** (the same four steps in black at 0.15, 0.18, 0.22 and 0.25): the same parts in the dark theme.
- **Glass over photos** (`0 8px 24px -10px rgb(0 0 0 / 0.6)`): toasts, the photo viewer's controls, the play button over a cover.
- **Sleeve on the ledge** (`0 5px 6px -3px rgb(0 0 0 / 0.35), 8px -2px 16px -8px rgb(0 0 0 / 0.35)`): a contact shadow on the ledge and a soft one on the wall.
- **Dragged row** (`0 10px 24px -8px rgb(0 0 0 / 0.25)`): a tracklist row being dragged on the edit page.
- **Volume capsule** (`0 10px 20px -12px rgb(0 0 0 / 0.4)`): the player's volume capsule while it stands above the card.

### Named Rules

**The Float or Flat Rule.** A part either floats over the page and is glass, or sits in it and is flat; nothing in between gets a shadow.

## Shapes

Round-ended pills for everything you operate, generously rounded cards around them. Controls, primary buttons, chips, the search field and toasts are full pills (9999px). Their edges are measured: each states its height, the room its words should look like they have and its icon size, and the padding is computed so words and icons sit the same distance from the round end on every pill. Cards, dialogs and the player are rounded at 1.5rem, menus and popovers at 1rem, list rows at 0.75rem, inputs at 0.5rem in the record editor and 0.75rem in settings. Large covers keep square corners, like a real sleeve; small cover thumbnails in lists and search results round to 6px. Borders are 1 px Line.

### Named Rules

**The Measured Edge Rule.** A pill is retuned only through its own height, padding and icon size (`[--h:…]`, `[--pad:…]`, `[--icon:…]`), never with fixed height or padding utilities, so the round-end sums still hold.

## Components

### Buttons
Quiet and certain: one solid Kikyō pill per view, everything else a grey control.
- **Primary** (`.btn-primary`): Kikyō fill, white words (Night words on the dark theme's lighter Kikyō), 600 weight at 0.875rem, 2.5rem tall; `.btn-sm` is 2rem, used inside a form next to a Cancel control. Hover deepens the fill; press scales it to 0.97; focus shows a 2 px Kikyō 500 outline with a 2 px offset; disabled drops to half opacity, and a sending form swaps the label ("Saving…").
- **Control** (`.ctl`): Graphite words at 500 weight on the Well, 2rem tall (2.5rem in phone toolbars). Hover darkens the well; pressed or open (`aria-pressed`, `aria-expanded`) switches to Kikyō Tint with dark Kikyō words; disabled turns grey with a not-allowed cursor. Edit carries a pencil and Remove an ×, the same drawing everywhere.
- **Tap area:** on touch screens every pill you press, and every small button or link marked `.tap`, catches taps in at least 44 × 44 px through an invisible area centred on it; `.tap-y` grows it up and down only, for buttons close side by side (the player's, the view switch, the footer icons). A visible link keeps its own taps: links in comments sit above the areas. With a mouse, the visible target is the target.

### Chips
Short labels as pills, 1.5rem tall by default.
- **Notice** (Bengara on Bengara Tint): "Latest", the "Anonymous" chip with its crossed-out eye.
- **Action chip** ("Reserve"): Kikyō fill with a gift icon, 2rem tall; pressed it scales to 0.97 like a button.
- Tapping a chip that explains something opens a toast instead of a tooltip.

### Cards
White (Storm in the dark theme), a 1 px Line border, 1.5rem corners, 20–28 px padding, no shadow. A clickable card turns its border Kikyō 300 on hover.

### Inputs
White or Paper fields with a 1 px Line border, 0.5rem corners in the record editor and 0.75rem in settings; the toolbar search is a well-grey pill with a magnifier concentric with its left end and a 2 px Kikyō ring on focus. Placeholders describe the field, never a sample value.

### Navigation
The header is transparent at the top of the page and frosts once you scroll; there is no line under it. Toolbars stick under it as a glass pill holding filters, Sort, the view switch and search; they fade out where the list ends.

### Toasts
A dark glass pill at the bottom centre, white 0.875rem words and a round close button. It stacks above any other toast, never covers the control that opened it, can be swiped away, and is read out to screen readers.

### Signature: the record on its shelf
A square cover with cardboard grain and the room's light from the top right, standing on a lit ledge. On hover or keyboard focus a slice of vinyl slides out to the side and small notes drift up after a 250 ms rest; opening it, the cover moves into place on the album page and the record rolls out.

On a not-found page the record was never pressed: a plain paper sleeve (Mist; Line in the dark theme) whose die-cut hole shows a blank label stamped with its artist, 404, and dead notes drifting out in place of notes (× heads, and one time in three a 404 whose 0 is a whole note), at the notes' size and on their path.

## Do's and Don'ts

### Do:
- **Do** keep Kikyō (#4a45b5 / #979cf7) for what can be pressed, and one solid primary button per view.
- **Do** build every control from `.ctl`, `.btn-primary` or `.chip`, and retune it only through `--h`, `--pad` and `--icon`.
- **Do** give a button an icon only when its symbol is widely known (+ to add, pencil to edit, × to remove, copy, gift to reserve, a clockwise arrow to do again, the undo arrow to revert, Telegram's plane), always from its one component in `shared/components/*Icon.astro`, before the label. Save, Cancel, Continue, Log in and one-off actions stay text only.
- **Do** separate flat surfaces with a 1 px Line border (#d8dbe6 / #333645) instead of a shadow.
- **Do** use the frosted glass only for parts that float over the page: header, toolbar, menus, player, toasts.
- **Do** put hand-written hover styles inside `@media (hover: hover) and (pointer: fine)`, and turn every animation off with reduced motion.
- **Do** check both themes; text on a Kikyō fill uses white in light and Night (#15161c) in dark.
- **Do** give anything pressable a tap area of at least 44 × 44 px on touch screens: pills have it, and a small button or link gets `.tap` (or `.tap-y` beside a close neighbour).

### Don't:
- **Don't** put Kashiwa or Bengara on buttons, links or errors, or set two of the three named colours side by side as equal choices.
- **Don't** add gradients, coloured backgrounds or decorative leaves that compete with the covers; the only leaf is the logo's, between facts.
- **Don't** set controls, small labels or paragraphs in Brygada 1918, or use any family besides Brygada 1918, IBM Plex Sans and IBM Plex Mono.
- **Don't** use pure black (#000) as a colour, emoji, or all-caps labels.
- **Don't** animate an action taken from the keyboard, or let a toast cover the next thing to press.
