# ARVA brand rules for AI tools

Give this file to any AI that designs or codes for ARVA. Treat every rule as a requirement. If a request conflicts with a rule, follow the rule and say so.

Use with: `arva-tokens.css` (all colours, fonts, spacing) and the SVG files in `logo/`.

Online at https://brand.ar-va.com (this file: https://brand.ar-va.com/ARVA-brand-rules.md, an index for AI tools: https://brand.ar-va.com/llms.txt).

---

## 1. Who ARVA is

ARVA is Artur's brand, and it speaks as Artur, in the first person: "I make", "my products", never "we".

**Software built for your business.** I'm Artur. I build web tools for the work that still happens in spreadsheets, group chats and software made for somebody else, and I make each one to stay useful for years. I build my own products and take on projects for other people. I do all of the work myself: I study each job until I know it as well as the people who do it, compare the ways it could be solved, and build from what I learned. ARVA is new and claims no history.

How I work, in any field:

1. Look for the jobs a trade still does by hand, or forces a general-purpose tool to do, and start with the person who does that work every day.
2. Put the effort into the parts nobody sees, so the part people use can stay plain. On music.ar-va.com a record turns at a true 33⅓ rpm; Vincent's tests run about a thousand generated themes through every contrast check.
3. Where software could make a choice for the people using it, leave the choice with them. Vincent hands over settings to apply yourself; anon publishes a message only when its writer asks.

Built so far, as evidence for the above: **music.ar-va.com** (a Discogs collection shown as a shelf of covers), **vincent.ar-va.com** (a light and dark Nextcloud theme from your colours), **anon.ar-va.com** (writing to me without giving your name), and **Solaris** (in progress: one system for a tattoo studio).

My sign is a *kashiwa* leaf, from a Japanese oak that keeps its dry leaves all winter and drops them only when the new ones open. The leaf is drawn from 18 circles nobody sees, the way my products keep their engineering out of sight. Who I am and what I make: https://ar-va.com. How the leaf is drawn: https://brand.ar-va.com/story.

- **Personality:** calm, precise, warm, unhurried, confident without being loud.
- **The design should feel like** a well-engineered tool: quiet surfaces, exact details, three colours used sparingly, each with one job.
- **It should never feel like** a startup template, a nature or eco brand, a luxury fashion house, or a heritage brand claiming a past it doesn't have.

### Voice

| Quality | Means | Doesn't mean | A line from the sites |
|---|---|---|---|
| Plain | Short sentences, concrete nouns | Childish or chatty | "Tell me anything" |
| Exact | Numbers and mechanisms a reader can check | A spec sheet | "Nine circles for the lobes, nine for the notches and one straight line." |
| Warm | Talks to one person about their own thing | Cute, or emoji | "Records are better shared" |
| Unhurried | Confident without selling | Vague or slow | "What was missing, made well" |

- No hype ("revolutionary", "game-changing", "unleash", "seamless"). Replace a vague word with the fact behind it.
- **The work first, the products as proof.** Describe how I work in terms a reader from any field recognises, so they can picture a tool for their own trade; name the products briefly, as evidence.
- **First person singular.** ARVA speaks as Artur: "I make", "my products", "tell me". Never "we", and never ARVA in the third person in copy (product names, file names and these rules are the exception). First name only: no surname anywhere.
- Speak as the person who builds the thing: the problem, how it works, and why it will hold up. Never claim age, tradition or heritage for ARVA itself.
- State what is true without hedging, and leave out what isn't known. A claim about another product must be checkable.
- Avoid the patterns that make copy read as generated: "it's not X, it's Y", lists of three by reflex, a one-line closer that repeats the point.
- No exclamation marks, no emoji.

---

## 2. Logo

Files are in `logo/`. Never redraw or retype the logo; always use the files. **The wordmark** (since 2026-11-20) is "ARVA" in Brygada 1918 Medium (500), letter-spaced 0.23 em, outlined to paths (no font needed), its capitals centred on the leaf; it ties the logo to the sites' titles. It was a wide geometric sans in the style of Archivo before. **Logo colours follow the palette:** the ink files use `--text` (light) and the washi files use `--text` (dark); they change only when the brand palette changes, and then every file changes together (see the changelog). Never recolour a single file for one page.

| File | Use |
|---|---|
| `arva-horizontal-ink.svg` | Default: site header, light theme |
| `arva-horizontal-washi.svg` | Site header and footer, dark theme |
| `arva-stacked-ink.svg` / `-washi.svg` | Square spaces: splash, social, about page |
| `arva-mark-ink.svg` / `-washi.svg` | Mark alone, 32 px and larger |
| `arva-mark-small-ink.svg` / `-washi.svg` | Mark alone, below 32 px (simplified, no midrib) |
| `arva-mark-kashiwa.svg` | The leaf alone in Kashiwa `--kashiwa`, on light grounds: the brand's own pages and presentations |
| `arva-wordmark-ink.svg` | Wordmark alone, only where the mark already appears nearby |
| `arva-horizontal-ink-kashiwa.svg` / `-washi-kashiwa.svg` | **Default on screen** (site header): Kashiwa leaf, wordmark in `--text` |
| `arva-stacked-ink-kashiwa.svg` / `-washi-kashiwa.svg` | Square spaces on screen, two-tone |
| `arva-mark-small-ink-kashiwa.svg` / `-washi-kashiwa.svg` | Leaf alone below 32 px on screen (phone header) |
| `arva-horizontal-ink-kashiwa.png` (in `shared/public/brand/`, 218 × 60, transparent) | Emails: the two-tone logo shown at 109 × 30 (Gmail and Outlook don't show SVG) |
| `favicon.svg` | Browser favicon: the Kashiwa leaf, switching to mint on dark tabs |
| `../avatars/arva-avatar-{leaf,full,wordmark}-{paper,night}.svg` / `.png`, and `../avatars/arva-avatar-{leaf,full}-{kashiwa,kikyo,bengara,black}-white` / `…-{white,paper}-black` (`.svg` / `.png`) | Profile pictures (1:1, 1024 px PNG), sized to keep the clear space and survive a circle crop. **The leaf is the default profile picture** (the name is unreadable at the usual 32–48 px); `full` (stacked logo) and `wordmark` only where the picture shows at 128 px or more. Two-tone: `paper` (Kashiwa leaf and Ink name on Paper) and `night` (mint leaf and Moonlight name on Night), as the `-kashiwa` logo files. One-colour (since 2026-11-28, owner's request): a white logo on Kashiwa, Kikyō, Bengara or black (Night #15161C), and a black logo (Night) on white or Paper; name = ground, then logo colour. Profile pictures are the one place the three colours may fill a whole ground: they name ARVA, they are not interface. White on each colour reads at 6.1:1 or more |

Rules:
- Header logo height is 24–32 px on desktop and 22–26 px on mobile. The sites use 30 px and 26 px (2026-11-20; 24 px left the letter-spaced wordmark too small).
- Clear space on every side must be at least the width of the leaf's tip lobe (about ¼ of the mark's height).
- Swap ink and washi files with the theme. Never place the ink logo on a dark background or the washi logo on a light one.
- Never use Kikyō on the logo.
- **Two-tone:** on screen the leaf may be `--kashiwa` while the wordmark stays `--text` (the `-kashiwa` files). This is the one place Kashiwa may sit on an interactive element (the logo as a home link). Use the one-colour ink / washi files wherever only one colour is possible.
- Never rotate, outline, add shadows to, add gradients to, stretch, or animate-distort the logo. The 45° lean is part of the mark.
- Never put the leaf in a circle, a badge, or a frame.

---

## 3. Colour

Use **only** the CSS variables from `arva-tokens.css`. Do not write hex values in components. Every colour has a light and a dark value, and the variable switches automatically.

| Token | Light | Dark | Role |
|---|---|---|---|
| `--bg` | #FDFDFB Paper | #15161C Night | Page background |
| `--surface` | #FFFFFF White | #1E2029 Storm | Cards, inputs, menus, modals |
| `--sunken` | #F1F2F6 Mist | #262935 | Alternating section bands, code blocks, wells, table stripes, popovers on dark |
| `--line` | #D8DBE6 | #333645 | All borders and dividers (1px) |
| `--text` | #1F2335 Ink | #C6CBE4 Moonlight | Headings and body text |
| `--text-2` | #565F89 Slate | #9CA3C4 | Captions, meta, placeholders, secondary text |
| `--kikyo` | #4A45B5 Kikyō | #979CF7 Kikyō (dark) | Primary buttons, links, focus rings, active nav |
| `--kikyo-hover` | #3D3891 | #B7BDFF | Hover state of Kikyō |
| `--on-kikyo` | #FFFFFF | #15161C | Text and icons placed on a Kikyō fill |
| `--kikyo-tint` | #E4E8FF | #3F3F75 | Tags, selected rows, info banners, text selection |
| `--kashiwa` | #15683F Kashiwa | #5FCF8F Kashiwa (dark) | Belong: the leaf, people, the owner's voice (see below) |
| `--bengara` | #A3442B Bengara | #E57F57 Bengara (dark) | Notice: Latest, New, the most played flame, the favourite heart (see below) |
| `--bengara-tint` | #F7E6DF | #4A2B22 | Quiet ground behind a Bengara label (Bengara text on it 5.1:1 light, 4.5:1 dark) |
| `--success` | #2F7D3A | #9ECE6A | Success messages and icons |
| `--warning` | #8A5D10 | #E0AF68 | Warning messages and icons |
| `--error` | #C0394B | #F7768E | Error messages, invalid field borders |

Every text colour above meets WCAG AA (4.5:1 or better) on `--bg`, `--surface` and `--sunken` in its theme (checked 2026-10-29).

The dark theme is based on **Tokyo Night**, toned down: less blue and a touch darker (night background, storm surfaces, moonlight text); the light theme is almost white with a slight hint of paper. Kashiwa is the leaf: a deep oak green chosen to sit opposite Kikyō.

**Service icons.** Third-party service icons (Spotify, Apple Music, YouTube Music) use `--kikyo`, not their brand colours, so they sit inside the palette; hover `--kikyo-hover`. Third-party sign-in buttons (Telegram) use the site's primary button style, with the service's icon in the button's text colour.

### Kikyō, Kashiwa and Bengara

ARVA has three named colours, each with **one job**. If a colour doesn't mean its job on an element, the element stays neutral (`--text`, `--text-2`, `--line`).

| | **Kikyō** (bellflower violet) | **Kashiwa** (oak-leaf green) | **Bengara** (earth red) |
|---|---|---|---|
| Job | **Act**: you can press, follow or choose this | **Belong**: who made, owns or is speaking | **Notice**: worth a second look, no click needed |
| Story | The blue-violet of the Japanese bellflower, a court colour since the Heian era | The oak leaf in the sign, which keeps its leaves through winter until the new ones are ready | The iron-oxide red earth on the old lattices of Kyoto's teahouse districts |
| Tokens | `--kikyo` #4A45B5 / #979CF7, `--kikyo-hover`, `--on-kikyo`, `--kikyo-tint` | `--kashiwa` #15683F / #5FCF8F | `--bengara` #A3442B / #E57F57, `--bengara-tint` |
| Use it for | Primary buttons, links, streaming buttons, the Telegram link, picked filters, the current view, open menus (its tint), count badges, focus rings | The leaf in the logo and the site name beside it, the artist above an album title, the owner's note (its rule and signature), the shelf's "just now" | The "Latest" label (shelves, blog), anon's "New" marker, the most played flame, the owner's favourite-track heart |
| Form | The only one that fills shapes | Text-sized, or the leaf | Small marks or a tinted pill |
| Share of a screen | up to about 8% | about 4% | 1–2% |
| Never | On text that can't be pressed, as a large background or decoration | On buttons or links, next to a success message | On buttons, links or errors; more than one label per view or a few marks in a list (three flames at most) |

**Proportions on any screen:** about 58% `--bg` and `--surface`, 28% `--text`, then Kikyō, Kashiwa and Bengara in that order of loudness.

Rules of thumb:
1. **One test.** Pressable: Kikyō. Names a person or their voice: Kashiwa. Worth a second look: Bengara. None of these: neutral.
2. **One loud, two quiet.** Only Kikyō fills shapes; Kashiwa stays text-sized; Bengara stays a mark or a tinted pill.
3. **Never two as equals.** Never two of the three as same-sized choices side by side (a Kikyō and a Bengara button in one row). A Bengara mark next to Kikyō text is fine: they say different things. Never two on one element; an owner's toggle that shows a Bengara mark (the favourite heart) keeps a Kikyō hover and focus ring.
4. **Bengara is rare on purpose.** If everything is new, nothing is. A screen with nothing to notice (settings) has no Bengara.
5. **Status stays separate.** `--success`, `--warning`, `--error` appear only in messages, except that `--error` also marks a destructive action (Delete, Remove, Log out) in a menu or on hover. Kashiwa never next to success (close in dark), Bengara never next to an error.
   *Exception (owner's choice, 2026-10-30):* the shelf's freshness in settings ("Last updated … just now") is Kashiwa, a quiet "alive" mark rather than a success message.
6. **Both themes, same feeling.** Dark values are lighter versions of the same hue. Text on a Kikyō fill always uses `--on-kikyo`; never white on the dark-theme Kikyō.

Other colour rules:
- Don't introduce other blues, purples, greens or brand colours. **Green only as Kashiwa**, never a bright grass or eco green.
- **No gradients**, except for the subtle overlays on photos described in section 7.
- Pure black (#000) is never used. In the light theme, white is reserved for `--surface` and `--on-kikyo`; the page itself is Paper (#FDFDFB).
- Use `--sunken` (Mist) to alternate full-width sections in the light theme.
- Shadows: avoid them on anything that sits in the page; separate surfaces with `--line` borders. Parts that float over the page (the header once you scroll, sticky toolbars, menus, the music player, toasts) are frosted glass: the page colour at 85% inside a nearly clear 1px rim, `backdrop-filter: blur(18px) saturate(2.8)`, and a soft layered shadow (`.glass` in `shared/styles/global.css`). Over photos and covers the glass is the dark kind.
- In code the Tailwind scales are `kikyo-50`…`kikyo-950` (600 light, 400 dark), `kashiwa` / `kashiwa-light`, `bengara` / `bengara-light` / `bengara-tint` / `bengara-tint-dark`, `warning` / `warning-light`, `error` / `error-light` (`shared/styles/global.css`). In the dark theme `zinc-500`, the secondary text grey, is `--text-2`'s #9CA3C4.

### Theme switching
- Support both themes using `[data-theme="light"|"dark"]` on `<html>`. If no attribute is set, follow `prefers-color-scheme`.
- The theme toggle is a small icon button in the header (sun/moon line icons). Remember the choice in `localStorage`.
- Swap logo files and any images that have a light or dark version when the theme changes.

---

## 4. Typography

| Role | Font | Weight | Size / line height | Notes |
|---|---|---|---|---|
| H1 | Brygada 1918 | 600 | 56 / 1.05 (40 on mobile) | letter-spacing −0.01em |
| H2 | Brygada 1918 | 600 | 36 / 1.15 (28 on mobile) | |
| H3 | Brygada 1918 | 600 | 24 / 1.25 | |
| Body, long reading (articles, blog posts) | IBM Plex Sans | 400 | 18 / 1.6 | Medium (500) for emphasis, never bold body text |
| Interface text (notes, comments, descriptions in apps) | IBM Plex Sans | 400 | 16 / 1.5 | |
| Small / meta | IBM Plex Sans | 400 | 14 / 1.4 (12 for the smallest print) | colour `--text-2` |
| Button, control, chip | IBM Plex Sans | 600 primary, 500 others | 14 / 1.25 | |
| Label (artist, site name, status) | IBM Plex Sans | 500 | 14–18, sentence case | |
| Code, specs, numbers in tables | IBM Plex Mono | 400 | 14–15 | |
| Japanese text | IBM Plex Sans JP | same as IBM Plex Sans | | |

Rules:
- Use only these three families. Never Inter, Roboto, Arial, Montserrat, Poppins, or another serif.
- All three cover Cyrillic, so Russian titles and text render in the brand fonts. Check Cyrillic before adding any font.
- Brygada 1918 is for titles only, never paragraphs or controls. The wordmark is Brygada too, but as drawn shapes in the logo files: never retype "ARVA" in live text as a logo.
- Brygada's small letters are shorter than Plex Sans' (x-height 0.47 vs 0.52 of the size), so a title looks smaller than text at the same size: never set the two side by side at one size.
- Sentence case everywhere: headings, buttons and labels. No all-caps labels, and no label above a heading that only repeats it.
- Paragraphs are at most 68 characters wide (`--measure`). Use `text-wrap: balance` on headings and `pretty` on paragraphs.
- Left-align text. Centre it only for short hero lines or empty states.

### Which font when

Decide by what the text **does**, not by which HTML tag it sits in.

| Font | Use it for | Examples on ar-va.com |
|---|---|---|
| **Brygada 1918** (600) | Titles a reader scans for: page titles, section titles, card and item titles, album and post titles | "Artur — ARVA", "Selected work", "Tracklist", "Comments", "Chet Baker Sings", edit-page card titles |
| **IBM Plex Sans** | Everything read or operated: body text, meta lines, links, navigation, buttons and controls, form fields, and small grey labels that name a group | "Filter", "Sort", "Spotify", "Show details", "Latest", "Added", "Genres", "Date published", "Added to the shelf…" |
| **IBM Plex Sans** (500, sentence case) | Labels that carry information: the artist above an album title (Kashiwa), "Side A", "New", "Edited" | "Miles Davis", "Side A" |
| **IBM Plex Mono** (400, normal case) | Numbers that line up in columns, codes | Track positions (A1) and lengths (4:52), code |

Rules of thumb:
1. **A control is never in Brygada**, even when it sits inside a heading for structure. Buttons, toggles and menu items are IBM Plex Sans.
2. **Small grey labels are IBM Plex Sans**, even when they are headings in the markup (`font-sans`). Brygada below about 18 px competes with real titles.
3. **A label carries information or it goes.** Sentence case, IBM Plex Sans; no eyebrow that repeats the heading under it.
4. **Mono normal case only for aligned numbers and code.** Dates in running text stay IBM Plex Sans.
5. **One family per element.** Don't mix Brygada and IBM Plex Sans inside a single button or line.

On the site, Brygada is applied to `h1`–`h4` in the CSS base layer, so an element that is a heading only for structure can switch to IBM Plex Sans with `font-sans`; Plex Mono only where a class asks for it (`font-mono`), for aligned numbers and codes.

---

## 5. Layout and spacing

- Spacing scale (px): 4, 8, 12, 16, 24, 32, 48, 64, 96, 128. Use only these values.
- Content max width is 1024 px, with 24 px side padding at every width. Every page, the header and the footer use this one frame, so pages never change width as you move between them. Reading pages keep their text to 48rem (768 px) inside it; lists and grids use the whole frame.
- Section vertical padding is 96–128 px on desktop and 64 px on mobile.
- Lean toward generous whitespace. One idea per section.
- Use CSS grid and flex with `gap`; avoid margin-based spacing between siblings.
- Radius: fully round ends (pills) for buttons, controls, chips, search fields and toasts; 24 px for cards, dialogs and the music player; 16 px for menus and popovers; 12 px for list rows; 8 px for inputs in forms (12 px in settings); 6 px for small cover thumbnails. Large album covers keep square corners, like a real sleeve.
- A pill is sized only through its height, the room its words need and its icon size (`--h`, `--pad`, `--icon` in `shared/styles/global.css`), so words and icons sit the same distance from the round end on every pill.
- Borders are 1px `--line`, inputs included.

---

## 6. Components

**Buttons**
- Primary: `--kikyo` fill, `--on-kikyo` label, a pill 40 px tall (32 px inside a form, next to a Cancel control). Hover: `--kikyo-hover`. Pressed, it scales to 0.97. Use one primary button per view.
- Control (every other button, toolbar button and toggle): a pill 32 px tall (40 px in phone toolbars) in a faint grey well (`--well`), `--text` label at 500. Hover darkens the well. Pressed or open (a toggle that's on, an open menu, a picked filter): `--kikyo-tint` fill with Kikyō text (`kikyo-700`, or `kikyo-200` in the dark theme). An Edit button has a pencil icon and a Remove button an ×, the same drawing everywhere.
- Text link button: `--kikyo` text, no trailing arrow (arrows only where they mean a direction: ← back, ↓ further down the page, Older →).
- No icon-only buttons without an `aria-label`. Minimum tap area 44 × 44 px on touch screens: a pill or small button that looks smaller catches taps in an invisible area centred on it (`.tap`, or `.tap-y` up and down only for buttons close side by side; `shared/styles/global.css`). A visible link or button always keeps its own taps: an invisible area never takes them. With a mouse, the visible size is the target.

**Links:** `--kikyo`, underlined in body copy with a 3px offset. Hover changes the colour to `--text`. Navigation links are `--text` with no underline; the active item gets `--kikyo` text.

**Focus:** a 2px `--kikyo` outline with a 2px offset, on every interactive element. Never remove it.

**Inputs:** `--surface` fill, 1px `--line` border, 8 px radius (12 px in settings). A search field in a toolbar is a grey-well pill with the magnifier at its round end. Focus turns the border to `--kikyo`; an invalid field gets an `--error` border with a message underneath in `--error` at 14 px.

**Cards:** `--surface` fill, 1px `--line` border, 24 px radius, 20–28 px padding, no shadow. Hover (only if the card is clickable) changes the border to a light Kikyō (`kikyo-300`).

**Chips (tags, badges):** pills 24 px tall, 14 px IBM Plex Sans 500, sentence case. A Bengara chip ("Latest") is `--bengara` text on `--bengara-tint`. A chip that explains something opens a toast when tapped.

**Header:** logo on the left, nav links in the middle, the account and theme on the right. It stays at the top while you scroll, with no line under it: clear at the very top of the page, frosted glass once you scroll. On phones it becomes one glass pill once you scroll.

**Footer:** on `--surface` (light) or `--bg` (dark), separated by a `--line` top border, with the washi or ink horizontal logo as appropriate. Links in `--text-2`, hovering to `--text`.

---

## 7. Imagery and icons

- Images show real work: the product in use, screens in context, the people it serves and the places it's used in. Use natural light and warm, slightly muted grading. No stock-photo smiles, no glowing abstract tech.
- Images sit in 12 px radius frames or run full-bleed. To place text over a photo, add a `--bg`-coloured overlay at 70% or more opacity.
- Icons are line icons with a 1.5px stroke, round joins, 20 or 24 px, coloured `--text` or `--text-2`. Lucide is a good match. Never use filled multicolour icons or emoji.
- Don't add decorative leaves, leaf patterns, or nature illustrations. The logo is the only leaf, with one exception (2026-11-20): the logo's small leaf, in the secondary text grey (`zinc-500`, like "Added to the shelf") at 0.7em, divides separate facts in a line (between "1959", "Jazz" and "5 tracks" on album pages). One leaf per gap, never a row of leaves on its own.
- If an image is missing, use a `--sunken` placeholder box with a short caption describing what goes there. Never invent images with SVG.

---

## 8. Motion

- Transitions take 150–250 ms with `var(--ease)`. Fade or move by 8–16 px at most.
- No bounce, parallax, spinning, or autoplaying carousels.
- Respect `prefers-reduced-motion`: turn off non-essential motion.

---

## 9. Never

- Bright grass or eco greens (the only green is `--kashiwa`), rainbow, or neon colours, or gradient backgrounds.
- Any font other than Brygada 1918, IBM Plex Sans, IBM Plex Mono, and Plex Sans JP.
- The logo redrawn, in a circle, in Kikyō, or recoloured outside a palette change.
- Kashiwa on interactive elements.
- White text on the dark-theme Kikyō.
- Glass on anything that sits in the page (only floating parts are frosted), heavy shadows, cards with a coloured left border.
- Emoji, exclamation marks, or hype words in copy.
- Filler content, invented statistics, or fake testimonials. Leave a clearly marked placeholder instead.

---

## 10. Before you finish, check

1. Every colour comes from a token, and both themes have been checked.
2. Logo files are swapped correctly for the theme.
3. There is one primary button per view, Kikyō covers about 8% of the screen or less, and Bengara appears at most once as a label.
4. Long reading text is 18 px IBM Plex Sans, interface text 14–16 px, and headings are Brygada 1918 600.
5. Every interactive element has a visible focus state and, on touch screens, a tap area of at least 44 px.
6. Text contrast is at least 4.5:1, which the tokens guarantee if used as specified.

---

## Changelog

- **2026-12-16 (slogan):** the slogan is now **"Software built for your business"**: "Digital craft, evermore"
  needed reading into before a visitor knew what ARVA offers. ar-va.com's landing page is now that line, two sentences, a
  contact button and a short list of what I've built (owner's reference: emilkowal.ski). The leaf keeps its story,
  without "evermore".
- **2026-12-11 (contrast and error):** the sites now use the palette's `--error` (#C0394B, dark #F7768E) instead of
  Tailwind's red, for error messages and destructive actions, which rule 5 now names. In the dark theme the secondary
  text grey is `--text-2`'s #9CA3C4 everywhere (it was #6C7398, 3.9:1 on Night, on most meta lines). Every avatar has a
  1 px `--line` edge in the dark theme. No token values changed.
- **2026-12-10 (tap area):** the 44 × 44 px rule is for touch screens, and a target may look smaller: on a touch screen every pill you press (`.ctl`, `.btn-primary`, a clickable `.chip`) and the small buttons and links marked `.tap` / `.tap-y` (track play, listen icons, player, view switch, comment actions, header log in, footer icons, breadcrumbs) catch taps in an invisible area at least 44 px tall.
- **2026-12-10 (rules follow the sites):** sections 3–6, 9 and 10 now describe the sites as built, after the owner's choices since 2026-10-28: pill buttons, controls and chips (was 8 px corners, "no pill buttons"); frosted glass on parts that float over the page (was "no glassmorphism", "no blur"); one 1024 px frame with 24 px padding (was 1200 px); 18 px for long reading and 14–16 px for interface text (was 18 px body everywhere); a header with no line that frosts on scroll (was 72 px with a bottom border); 24 px card corners and 1px input borders. `arva-tokens.css` follows.
- **2026-11-26 (avatars):** 12 of the 18 avatars removed (`ink`, `kashiwa`, `kikyo`, `kikyo-light` grounds): Kikyō and
  Kashiwa as large grounds broke their one-job rules (and turned the leaf white), and the Ink ground paired light-theme
  Ink with the dark-theme mint and a paper-white name no logo uses. Paper and night stay, matching the two-tone logo
  files; the leaf avatar is now the default profile picture.
- **2026-11-28 (colour avatars):** 12 one-colour avatars at the owner's request: white logo on Kashiwa, Kikyō, Bengara and
  black, black logo on white and Paper (leaf and full logo, SVG + 1024 px PNG). An exception to the colour roles: a profile
  picture may use one of the three colours as its whole ground. The dark-theme leaf colour is under review (sage, deep
  Kashiwa, a warm night or one colour were shown); nothing changed yet.
- **2026-11-28 (projects for others):** ARVA also takes on projects for other people, and Artur does all the work himself
  (no outside hires). Section 1 says so; ar-va.com ends on an invitation to describe a job.
- **2026-11-28 (general first):** the owner asked for copy about how I work and what could be built in any field, with
  the products as short evidence rather than the subject. Section 1 and a voice rule follow; ar-va.com's landing page
  leads with "How I work" and lists the products under "Built so far".
- **2026-11-28 (slogan):** the slogan is **"Digital craft, evermore"** (the owner's, from their "Evermore Digital
  Craftsmanship"). Section 1 rewritten again against the copywriting rules: no lists of three by reflex, no sayings, no
  tidy closers, claims only about what exists.
- **2026-11-28 (own words):** section 1 rewritten in fresh lines: the owner's explanations of the products had been
  reused almost word for word, and they were a brief, not copy. "What was missing, made well" is retired; the new
  slogan is still being chosen.
- **2026-11-28 (first person):** the owner chose the first person: ARVA speaks as Artur ("I make", "my products"),
  never "we" or the third person in copy. Section 1, the voice rules, the story page and the design-language intro follow.
- **2026-11-28 (who ARVA is, voice):** section 1 rewritten after a review with the copywriting, copy-editing and
  humanizer skills (fewer stock patterns, the products described by what they do), and the voice is a table of four
  qualities with real lines from the sites (it was a draft). The positioning behind it is in the repo's
  `.agents/product-marketing.md`.
- **2026-11-26 (what ARVA is):** the owner corrected the brand's story. ARVA is new and claims no history; it builds
  its own software, not print or craft objects: "What was missing, made well", with four habits and music, Vincent,
  anon and Solaris as the work. The leaf stands for an aim (work that outlasts trends), not a line of generations.
  Section 1, the voice, the Kashiwa-mark and one-colour logo uses, the colour stories and the imagery rule follow;
  facts checked, and Bengara's story corrected (the red of the lattices in Kyoto's teahouse districts; ordinary
  shopfronts were left unpainted). https://brand.ar-va.com/story explains the leaf and its construction. Older
  entries keep the words of their day.
- **2026-11-27 (emails):** the site's emails (login codes, comment and reservation messages) use the brand: paper page,
  the two-tone logo as a PNG, the message in a white card with `--line`, IBM Plex Sans (the email app's own sans-serif
  where it doesn't load web fonts), Ink text, Slate footer and quotes, Kikyō links and buttons, the login code in IBM
  Plex Mono on Mist, left-aligned like the text. Light values only (email apps can't read the tokens). No emoji in
  messages (the gift message's 🎁 removed).
- **2026-11-21 (facts separator):** the small leaf between facts is the secondary text grey (`zinc-500`), no longer
  Kashiwa: in green it was the loudest thing in the line and competed with the artist's name above it.
- **2026-11-20 (logo names):** the two-tone and green logo files named after Kashiwa: `-moss.svg` →
  `-kashiwa.svg` (`arva-mark-moss.svg` → `arva-mark-kashiwa.svg`). Files unchanged otherwise.
- **2026-11-20 (avatar names):** avatar files named after the brand colours: `-moss` → `-kashiwa`, `-indigo` →
  `-kikyo`, `-periwinkle` → `-kikyo-light`. Files unchanged otherwise.

- **2026-11-20 (logo):** the wordmark redrawn in Brygada 1918 500, letter-spaced 0.23 em ("Open capitals", chosen by the
  owner from three options), outlined with opentype.js from Google Fonts' static Medium; the leaf unchanged. All
  horizontal, stacked and wordmark files and the full / wordmark avatars (SVG + PNG) regenerated; the indigo and
  periwinkle avatar grounds moved to Kikyō (#4A45B5 / #979CF7). The horizontal logo is 109 px wide at its 30 px header height.

- **2026-11-20 (colour names and roles):** the three colours are named Kikyō (act), Kashiwa (belong) and Bengara
  (notice), with one job each ("Kikyō, Kashiwa and Bengara" in section 3; replaces "Purple or Moss"). Tokens renamed
  (`--accent` → `--kikyo`, `--moss` → `--kashiwa`, `--brick` → `--bengara`; Tailwind `blue-violet` / `moss` / `brick` →
  `kikyo` / `kashiwa` / `bengara`). On the sites: the favourite heart and the most played flame are Bengara, the owner's
  note has a Kashiwa rule and signature. Older entries below keep the names of their day.
- **2026-11-20 (colours, leaf, titles):** from the refreshed ARVA design system: accent deepened (#4A45B5 / #979CF7,
  hover #3D3891), Moss deeper and bolder (#15683F / #5FCF8F, logo and favicon files follow), Brick added as the third
  main colour (#A3442B / #E57F57, tint #F7E6DF / #4A2B22) for "Latest" and "New", the logo's small leaf replaces the
  thin rule between facts, and titles are Brygada 1918 600.

- **2026-11-20 (fonts):** the owner chose the "Archive" pairing, Brygada 1918 (titles, 500) with IBM Plex Sans (text),
  after comparing pairings on real pages (IBM Plex Sans was tried for text the same day and dropped). Reasons: a serif for
  status and craft, and full Cyrillic in both (Archivo had none, so Russian titles fell back to a system font).
  Replaces Archivo; IBM Plex Sans and Plex Mono stay.

- **2026-11-20 (labels, separators, arrows):** after a review against common "generated page" tells, the owner asked
  to drop three patterns: all-caps tracked mono eyebrows (labels that repeat a heading are gone; the rest are Plex
  Sans 500 in sentence case, the artist and site name in Moss), "A · B · C" meta strings (now words, commas, or a
  thin vertical rule between facts), and "→" on link text (kept only where it means a direction). Plex Mono stays for aligned numbers and codes.

- **2026-10-30:** Moss allowed for the shelf's freshness in settings ("just now"), an exception to "Moss is not
  success" chosen by the owner.
- **2026-10-30:** avatars: 18 square profile pictures in `brand/avatars/` (SVG + 1024 px PNG), generated from the
  logo paths in the palette.
- **2026-10-29:** colours refreshed. The first warm neutrals (Paper White, Washi, Bark, Night Ink) and the russet
  heritage colour read as burnt and brownish; the dark theme now follows Tokyo Night, the light theme is a cool
  paper, and the secondary is Moss (teal-green) instead of russet. Accent unchanged.
- **2026-10-29 (logo):** logo files follow the v3 palette: ink #1F1C26 → #1F2335, washi #F4F0E8 → #C0CAF5 (the
  dark-theme text), russet mark → Moss #1F7A66 (`arva-mark-moss.svg`). File names keep "ink" / "washi" for the
  light / dark versions. Their embedded Content Credentials (C2PA) were removed: they certified the old colours.
  `favicon.svg` now switches ink → washi on dark browser tabs itself.
- **2026-10-29 (later):** light page lightened to #FDFDFB (almost white, a hint of paper; sunken #F1F2F6); Moss moved
  from teal to leaf-green: #237A50 light, #8BD8A9 dark (was #1F7A66 / #73DACA); `arva-mark-moss.svg` follows.
- **2026-10-29 (two-tone logo):** new `-moss` logo files: the leaf in Moss (#237A50 light, #8BD8A9 dark), the
  wordmark in `--text`. They are the default on screen; the favicon is the Moss leaf. One-colour files stay for print.
- **2026-10-29 (services):** service colours added (streaming icons); the header's Telegram "Log in" became a primary
  button (accent fill, `--on-accent` label, icon in the label colour) instead of black/white with Telegram blue.
- **2026-10-29 (dark toned down):** the Tokyo Night base read too blue: bg #1A1B26 → #15161C, surface #24283B →
  #1E2029, sunken #292E42 → #262935, line #3B4261 → #333645, text #C0CAF5 → #C6CBE4, text-2 #9AA5CE → #9CA3C4. The washi
  logo files follow the new dark `--text`.
- **2026-10-29 (service icons):** the per-service colours were dropped again; service icons use the accent.
- **2026-10-29 (purple or Moss):** added the "Purple or Moss" section: purple for action and state, Moss for
  identity and labels, neutral for the rest.
- **2026-10-29 (one on-state colour):** selected pills, open toggles, switch knobs and count badges all use the
  same "on" colour (`--accent-tint`-style tint with accent text); solid `--accent` fill is kept for primary buttons.
- **2026-10-29 (brighter on-state):** dark `--accent-tint` #2F3058 → #3F3F75; the old tint had the grey controls'
  brightness, so selected and unselected pills looked alike.
- **2026-10-29 (fonts):** added "Which font when"; small label headings and the Filter button were in Archivo by
  accident (heading tags) and are now Plex Sans.
- **Site note (ar-va.com):** the owner chose "identity only" for the site: logo, fonts and colours follow these
  rules, while the site keeps its frosted-glass pill header and toolbars, pill-shaped controls, and the music
  shelf's vinyl animations, which sections 5, 6, 8 and 9 would otherwise rule out.
