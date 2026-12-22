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
   Country**, **Supported Language**, and **Supported Years** the
   tool offers. Supported Years is this year only, this year plus N
   years ahead (1-10, default +1), or a custom from-year to to-year
   range. That is the only admin setting.

## Front-page builder

Full-canvas stage with a simple floating top toolbar (Templates,
Upload, Add text/image, undo/redo, zoom out / percent / in / fit,
Preview, History, gear settings, Print/PNG/PDF). The topbar
collapses to a floating handle and remembers its state. Zoom with
buttons, Ctrl+wheel, or pinch; pan by dragging the stage or plain
wheel. Preview hides all chrome for a clean full-screen calendar
(Esc exits). A branded preloader covers the stage until the saved
design, holidays, and fonts are ready. Settings live behind the
gear button in a slide-over panel; live canvas redraw on every
change:

- Layout: single month, month with side panel, two / three / six
  months, twelve months grid, twelve months poster, descending.
- **Templates** button opens a picker with a template list and a
  large live preview (Wooden Desk, Grand Mosque Poster, White
  Gallery, Corporate Archive, Dawn Rice Field, Coastal Panel,
  Elegant Night, Nusantara Brick, Mono Studio). Applying one sets
  layout, font, colors, and design style; keep customizing after.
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
  redraw and before PNG/PDF/print export; if it cannot load
  (offline or blocked) the tool falls back to a system stack with a
  notice. Privacy: Google Fonts files are loaded from Google
  servers only when a visitor picks (or previews) one.
- Country: automatic (Cloudflare `/cdn-cgi/trace` + `CF-IPCountry`,
  resolved only within supported countries) or fixed, plus no-holidays.
  Holidays load through `admin-ajax.php?action=pdkt-calendar-ajax`
  with `country` and `year` parameters. Years outside Supported
  Years are rejected; an allowed year without an official pack
  returns no marks and the tool shows its decree-not-issued note.
- Language switcher for the calendar only (month/day names and canvas
  labels); base language follows the site locale. Custom day names.
- Header title/subtitle/footer, header image upload, header background.
- Background color and image upload. Uploads are read locally in the
  browser (FileReader) and never sent to the server.
- Colors: text, accent, default day, Friday, Saturday (not red by
  default), Sunday, holiday, joint leave.
- Toggles for holidays, holiday list, header, today mark. Reset button.

Export buttons render only the calendar canvas, never the full page,
so no browser URL or header appears: Print, Export PNG (2x), Export
PDF (A4 fit, jsPDF bundled and lazy-loaded on click). Today is bold
accent text only, never circled.

## Canvas editor

The calendar is an element composition (background, header image,
title, subtitle, calendar grid, holiday list, footer, plus added
text/image elements). Click an element on the canvas to select it,
drag to move, corner handles resize (Shift keeps image aspect),
arrow keys nudge, Delete removes added elements and hides core
ones. The contextual toolbar edits text, font size, color, bold,
alignment, image fit, and layout model. Add text / Add image place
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
- Only theme assets are dequeued on the landing template, including
  combined assets a theme generates under `uploads/<theme-slug>/`.
  Core and other plugin assets stay.
- H1 is the page title, document title stays clean, semantic
  landmarks, canvas has `role="img"` and an aria-label, and a
  server-rendered holiday list plus month grid fallback give search
  engines and no-JS visitors real text.

## Holiday data

Official government sources only, decree/source recorded in each
`data/holidays-<country>-<year>.php` file: Indonesia (SKB 3 Menteri
2026, 2027), US federal (opm.gov 2026, 2027), UK England and Wales
(gov.uk 2026, 2027), Canada federal (canada.ca 2026; 2027 not yet
published officially), Australia national (fairwork.gov.au 2026,
2027). Adding a country or year is one new data file.

## Translations

Text domain `padangkita-calendar-page`, template in
`languages/padangkita-calendar-page.pot`, Indonesian translation
shipped (`.po` + `.mo`).

## Development

- `php tests/harness.php` - WordPress-stub harness.
- `node tests/canvas.test.js` - trace parsing and layout geometry.
- `php tests/preview.php` - regenerates standalone `preview.html`.
