# Padangkita Calendar Builder

Client-side calendar builder tool on a WordPress landing page, like a
mini Canva for printed calendars. Visitors customize the calendar on
the front page itself and export it; nothing they change is stored.

## Use

1. Install and activate the plugin.
2. Create a Page, choose the **Calendar Landing Page** template, publish.
3. Write indexable copy in the page editor if you want: it renders as an
   SEO text section below the builder.
4. Optional: Settings > Calendar Builder chooses the **Supported
   Country**, **Supported Language**, **Supported Years**, and
   **Default Options**: country, language, template, title, subtitle,
   and footer. Defaults are active on first landing load and on new
   designs; landing choices are kept in the page address hash
   (template, year, country, language, holiday notes, toggles, and
   changed title, subtitle, or footer), so a copied or shared link
   opens the same calendar, and a saved editor design is kept.
   With only one supported country the country select is hidden
   and that country is
   used. Automatic country is labeled with the detected country name,
   or the fallback country name when detection is unavailable. The default title is the site title unless overridden; the
   default subtitle and footer are blank unless set. Supported Years is this year only, this year plus N
   years ahead (1-10, default +1), or a custom from-year to to-year
   range.
5. Optional: **Ads and Custom Code** in the same settings accepts
   trusted HTML or JavaScript, such as a Google AdSense unit, for
   the calendar landing page and for the All templates popup. Use a
   separate ad unit for each slot. Landing code prints below the
   options panel and before the article content. Popup code stays
   inert until the popup first opens from the landing page, so the
   unit is requested at real size instead of inside a hidden popup.
   Neither slot runs in the editor. Only users who can post
   unfiltered HTML can change the code. Check your ad network
   policy before placing ads in a popup.

## Front-page builder

Full-canvas stage with Canva-style chrome: a left icon rail
(Templates, Elements, Text, Uploads, Background, Settings) opening
side panels, a slim top bar (title and design size left; undo/redo,
History, Preview, one Export button right), a compact contextual
toolbar above the canvas with essential edit controls only, and a
bottom-right zoom slider with percent and fit. There is no bottom
bar: layer order, duplicate, copy/paste, and delete live in the
dark right-click context menu (icons plus shortcut hints) and on
keyboard shortcuts. Typography controls live in the Settings side
panel. The topbar collapses to a floating handle and remembers its
state. Zoom with the slider, Ctrl+wheel, or pinch; drag empty stage for marquee selection;
pan with Space, middle button, or plain wheel. Preview hides all chrome for a clean
full-screen calendar (Esc exits). Hovering or focusing the landing
or editor preview shows a full page button opening the same
read-only preview with the page pager inside. The landing sidebar
is compact collapsible sections (Options, Templates) with small
download buttons, option toggles (holiday label on date, off by
default so dates carry only a marker, and kept across template
picks when switched on, with cells and label type fitted so the
name always renders; holiday list; legend;
Hijri month; weton), and a gear popover editing title, subtitle,
and footer text. The legend follows the picked language and
country, joint leave appears only for Indonesia, and today has no
legend row. The landing sidebar hides completely while the editor
or full page preview is open. A branded preloader covers the
stage until the saved design, holidays, and fonts are ready. Live
canvas redraw on every change:

- Layout: single month, month with side panel, two / three / six
  months, twelve months grid, twelve months poster, descending.
- **Templates** button opens a picker with a template list and a
  large live preview (Year Grid, Modular Grid, Black Poster, Red Split,
  Bold Numerals, Hero Photo). Six printed-calendar presets, each with
  its own composition: giant year numeral, editorial rules, dark
  poster, pastel disc, emerald side panel, photo-split landscape.
  The header runs full width edge to edge by default. Applying one
  sets layout, font, colors, typography, and design style; keep
  customizing after. Multi-select and grouped elements align
  left/center/right/top/middle/bottom to the selection or the page.
  The design itself is square-cornered: no border radius on the
  header, cells, holiday markers, images, or background.
- Right-click any element for its context menu (edit, duplicate,
  layer order, delete). Ctrl/Cmd+0 fits the view, Ctrl/Cmd+plus and
  Ctrl/Cmd+minus zoom, Ctrl/Cmd+1 is 100%.
- Year (limited to the admin Supported Years; shown months clamp so
  they never pass the last supported year), start month, months
  shown, size, week start.
- Font picker (gear settings, and per text element in its toolbar):
  system presets, 24 curated Google Fonts across sans, serif,
  display, handwriting, and mono (each previewed in its own face,
  loaded lazily), and **Upload custom font** (WOFF2/WOFF/TTF/OTF up
  to 5 MB, drag-drop popup). Custom fonts register through the
  FontFace API, are stored as blobs in IndexedDB with the design
  and history, can be deleted from the picker, and are never
  uploaded to the server. The chosen font is awaited before canvas
  redraw and before PNG/PDF export; if it cannot load
  (offline or blocked) the tool falls back to a system stack with a
  notice. Privacy: Google Fonts files are loaded from Google
  servers only when a visitor picks (or previews) one.
- Country: automatic (Cloudflare `/cdn-cgi/trace` + `CF-IPCountry`,
  resolved only within supported countries) or fixed, plus no-holidays.
  Holidays load through `admin-ajax.php?action=pdkt-calendar-ajax`
  with `country` and `year` parameters. Years outside Supported
  Years are rejected; an allowed year without an official pack
  returns no marks and the tool shows its decree-not-issued note.
- Language switcher for the calendar only (month/day names, legend,
  and holiday list heading): English (default), Indonesian, Spanish,
  French, German, Portuguese, Dutch, Japanese, Korean, Chinese,
  Hindi, and Malay. Left-to-right languages only. Custom day names.
- Header title/subtitle/footer, header image upload, header background.
- Background color and image upload. Uploads are read locally in the
  browser (FileReader) and never sent to the server.
- Colors: text, accent, default day, Friday, Saturday (not red by
  default), Sunday, holiday, joint leave.
- Toggles for holidays, holiday list, header, today mark. Reset button.
- Typography: size, line height, letter spacing, and bold per role
  (title, subtitle, month title, weekday names, day numbers,
  holiday label, holiday list, footer, added text), in settings,
  the element toolbar, and the right-click menu.
- Design size: width x height in px with presets (A4/A3 portrait
  and landscape, square 1080, story 1080x1920, custom), aspect
  lock, shown in the topbar and export sidebar.

One Export button opens a Canva-style export sidebar: preview
thumbnail, format PNG/PDF, scale 1x/2x/3x, transparent
background toggle for PNG, quality, page size and orientation for
PDF, design size fields, and a Download button with loading
state that blocks double clicks. There is no print option; print
the exported PNG or PDF instead. Export renders only the calendar
canvas, never the full page, so no browser URL or header appears.
Today is bold accent text only, never circled.

## Canvas editor

The calendar is an element composition (background, header image,
title, subtitle, calendar grid, holiday list, footer, plus added
text/image/shape/line elements and calendar widgets). Click an
element to select it, Shift-click or drag a marquee for
multi-selection, Ctrl/Cmd+A selects all, Ctrl/Cmd+G groups and
Ctrl/Cmd+Shift+G ungroups. Drag moves the selection (snapping to
sheet edges and center; Alt disables snap), corner handles resize
the selection, the round handle rotates it, arrow keys nudge, and
Delete removes added elements and hides core ones. The contextual
toolbar edits text, font, color, image fit, layout model, align,
distribute, opacity, rotation, lock, and clamp-to-sheet. Elements
outside the sheet get a red outline and warning badge; text wraps
and clips inside its box. Default and template compositions fit
the sheet completely, and a saved core composition from another
sheet size is repaired instead of clipped. Add text / Add image place
new elements; image upload opens a popup with drag-drop and
preview. Large images are compressed in the browser first
(downscale to 1920px, WebP/JPEG 0.85, PNG kept for transparency)
with original vs compressed sizes shown.

The design autosaves purely on the visitor side in IndexedDB
(settings, element positions, compressed image blobs) and restores
on the next visit. Undo/redo (Ctrl+Z / Ctrl+Shift+Z) works in
memory, and History stores up to 20 snapshots with thumbnails in
IndexedDB for restore/delete. Nothing is stored on the server.
Reset asks for confirmation and deletes the saved design. Without
IndexedDB the design lives for the visit only and the tool says so.

## SEO and theme behaviour

- `wp_head()` / `wp_footer()` run normally: SEO plugin meta, canonical
  and schema, and Site Kit scripts inject as usual.
- The theme header and footer wrap the landing page like any other
  page, with theme assets kept; only the opened editor is a
  fullscreen overlay without them.
- H1 is the page title, document title stays clean, semantic
  landmarks, canvas has `role="img"` and an aria-label, and a
  a server-rendered month grid fallback gives search engines and
  no-JS visitors real text. The landing page itself is title,
  editor button, preview, template gallery, and article content.

## Holiday data

Official government sources only, decree/source recorded in each
`data/holidays-<country>-<year>.php` file: Indonesia (SKB 3 Menteri
2026, 2027), US federal (opm.gov 2026, 2027), UK England and Wales
(gov.uk 2026, 2027), Canada federal (canada.ca 2026; 2027 not yet
published officially), Australia national (fairwork.gov.au 2026,
2027), Spain nationwide-common (boe.es 2026, 2027), France
metropolitan (service-public.gouv.fr 2026, 2027), Germany
nationwide (balm.bund.de / berlin.de 2026, 2027), Portugal
(diariodarepublica.pt 2026, 2027), Netherlands (business.gov.nl
2026, 2027), Japan (cao.go.jp 2026, 2027), South Korea
(kasa.go.kr / korea.kr 2026, 2027), China statutory (gov.cn 2026,
2027), India central government Delhi (DoPT 2026, 2027), and
Malaysia federal (kabinet.gov.my 2026, 2027). Adding a country or
year is one new data file. Settings > Calendar Builder > Holiday
Management fetches a country and year pack, then lets the admin edit
holiday names, dates, and types, add or remove holidays, and edit the
name translation for each calendar language. Edits are stored as
overrides in `pkcal_holiday_overrides`; official packs stay untouched
and Restore official holidays removes the edits for the selected
country, year, and language.

## Translations

Text domain `padangkita-calendar-page`, template in
`languages/padangkita-calendar-page.pot`, Indonesian translation
shipped (`.po` + `.mo`).

## Updates

WordPress updates come from the public GitHub repository
`ArrayIterator/padangkita-calendar-page`, following the TrayDigita
Stack method: the `Update URI` header points at GitHub, the latest
GitHub release zip is offered through the plugin update transient
and plugin information screen, and the main branch archive is the
fallback until a release exists. Releases are tag-only: bump the
version, rename `assets/css/calendar-v<version>.css` to match, push
`main`, then create and push the tag `v<version>`. The tag must match
the plugin header version, `PKCAL_VERSION`, and the CSS filename, or
the release workflow fails without publishing. Pushing `main` alone
never publishes a release. The test site also autopulls
`main`; updating through WordPress replaces the plugin folder, and
the next autopull re-creates its git checkout.

## Development

- `php tests/harness.php` - WordPress-stub harness.
- `node tests/canvas.test.js` - trace parsing and layout geometry.
- `php tests/preview.php` - regenerates standalone `preview.html`.
