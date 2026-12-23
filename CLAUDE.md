# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Commands

```bash
npm run build      # Production build → dist/
npm run watch      # Development build with file watching
npm start          # Dev server on http://localhost:3000 with live reload
npm run images     # Regenerate AVIF/WebP variants + image-manifest.json (runs automatically
                   # via the prebuild/prewatch/prestart hooks)
npm run og-image   # Rebuild public/og-image.jpg, the social share image (manual — see below)
npm run lint       # ESLint + Stylelint + Prettier check, no build needed
npm run format     # Apply Prettier formatting (JS, SCSS, JSON, YAML — not .md/.ejs)
npm test           # All checks below, against an existing build — run `npm run build` first
npm run check:dist # Invariants of the built HTML in dist/ (scripts/check-dist.js)
npm run check:html # html-validate on dist/*.html (.htmlvalidate.cjs)
npm run test:browser # Playwright tests in tests/ against dist/ (first run: npx playwright install chromium)
```

### Checks

The `Check` workflow runs these on every pull request; `deploy.yml` runs them before
publishing, so a failing check blocks the deploy.

- **`lint:js`** — ESLint (`eslint.config.js`), warnings fail too. In `src/js/` it enforces the
  JSDoc convention below (a `@file` overview and JSDoc on every function, arrow function, class
  and method) and a global `"use strict"`; tests may use browser globals inside
  `page.evaluate()`.
- **`lint:css`** — Stylelint (`stylelint.config.js`), correctness rules only. Raw `min-width` /
  `max-width` media queries are rejected outside `viewports.scss`; use the mixins.
- **`lint:format`** — Prettier (`.prettierrc.json`) in check mode. Run `npm run format` rather
  than formatting by hand. Markdown and EJS are excluded (`.prettierignore`).

- **`check:dist`** inspects the built pages for the things that break silently: every internal
  link, asset and `#fragment` resolves (404.html is resolved from a nested URL, since GitHub
  Pages serves it at any depth — so its URLs must be root-absolute), the hero preloads match the
  AVIF entries of the `image-set()`, every page but 404 has canonical/`og:url` matching its
  filename and an absolute `og:image`, 404 is `noindex`, the JSON-LD parses, `_headers` still
  sets `noindex`, plus `lang="de"`, `alt` on every `<img>` and no duplicate ids.
- **`check:html`** validates the built pages against the HTML content model and html-validate's
  a11y rules — e.g. no `<div>` inside `<h1>`/`<label>` (use `<span>`), and every landmark
  distinguishable by its `aria-label`.
- **`test:browser`** runs Playwright (`playwright.config.js`) against the production build, served
  GitHub-Pages-style by `scripts/serve-dist.js` (unknown paths answer with `404.html`), in a
  desktop and a mobile project with reduced motion. `tests/a11y.spec.js` runs axe (WCAG 2.1 AA)
  on every page, and the open hamburger menu.
  `offer-pages.spec.js`, `navigation.spec.js`, `gallery.spec.js` and `testimonials.spec.js` cover
  the two offer pages and the behaviour of the JS modules; the menu and gallery specs only run in the mobile project, where the
  hamburger menu exists and every gallery overflows.

To verify a change visually, start the dev server (`npm start`) and drive
http://localhost:3000 with Claude in Chrome.

## Architecture

This is a static website for **Aqualign Swim & Ice** (aqualign.de), built with Webpack. Pushing to `main` triggers a GitHub Actions workflow that builds, copies `CNAME` alongside `dist/`, and deploys to GitHub Pages via the `gh-pages` branch.

**Preview deployments** are built by Cloudflare Pages (project `ice-swimming`, build command
`npm run build`, output `dist`) and served at `<branch>.ice-swimming.pages.dev`. Only branches
matching `feature/*`, `fix/*` or `claude/*` are built — **a branch named anything else silently
gets no preview**. The include-list also keeps Cloudflare off `gh-pages`, which holds built
output with no `package.json` and would fail every build.

`main` builds on Cloudflare too, at `ice-swimming.pages.dev` — but that is only a mirror; the
live site is the GitHub Pages deploy above. So *no* Cloudflare deployment should ever be indexed,
which is why the root `_headers` file (copied into `dist/` by `CopyPlugin`) marks everything
`X-Robots-Tag: noindex` unconditionally. GitHub Pages ignores `_headers`, so production stays
crawlable.

⚠️ **If `aqualign.de` is ever moved to Cloudflare Pages, delete `_headers` in the same change** —
otherwise the noindex header follows the custom domain and silently deindexes the live site.

All user-facing content is **German** (`<html lang="de">`); keep new copy, `alt` text, and ARIA labels in German.
The code itself is **English** — JS identifiers and comments (including the logic inside `.ejs`
templates), SCSS class names and code file names. German belongs only in what is rendered — and in the names of
the pages in `src/html/`, which are their URLs.

### Build pipeline

- **Entry**: `src/js/main.js` — imports `src/css/_index.scss` and the behavioural JS modules.
- **HTML**: Each `.ejs` file in `src/html/` becomes a standalone page via `HtmlWebpackPlugin`, rendered by `ejs.renderFile` directly in `webpack.config.js` (there is no custom loader). Partials live in `src/html/partials/` and are pulled in with EJS `<%- include('./partials/_nav') %>`; `root` is set to `src/html`.
- **Template helpers** — both injected as `templateParameters` and always used with `<%- %>` (unescaped):
  - `md('../content/foo.md')` → renders a Markdown file to HTML (`src/utils/markdown.js`, path relative to `src/utils/`). The fragment passes through EJS first, so `picture()` works inside it (e.g. the testimonial portraits in `stimmen.md`).
  - `picture('name.jpg', { alt, sizes, loading, className })` → builds a responsive `<picture>` (AVIF `<source>` + WebP `<img srcset>`) from the manifest (`src/utils/images.js`). Throws at build time if the image has no generated variants. The `<picture>` is `display: contents`, so CSS and `gallery.js` address the `<img>` directly. `sizes` must match the CSS layout, or browsers fetch the wrong variant: `.image-aside` is `(min-width: 801px) 350px, (min-width: 601px) 250px, 100vw`. A `.gallery` is full-width below 601px; above it, its images share the row but never shrink below their width at `max-height: 70vh`, so their `sizes` depend on aspect ratio and image count (see the two offer partials) — update them if those rules change.
- **Assets**: `CopyPlugin` copies only the `public/` assets actually referenced in `src/` (scanned at build time via regex on `.ejs/.js/.ts/.scss/.css/.html`) into `dist/public/`.
- **CSS**: SCSS compiled via `sass-loader` and extracted by `mini-css-extract-plugin` into `bundle.[contenthash].css`, linked render-blocking in `<head>` — never inject it from the deferred JS bundle (`style-loader`): on a slow connection the page would first paint unstyled, the logo at full size. `css-loader`'s `url.filter` deliberately skips URLs starting with `/public/` so the hero backgrounds resolve at runtime instead of being bundled.
- **Fonts**: as in the print documents in `aqualign-docs`: Source Sans 3 (400, 400 italic, 700) for running text, Didact Gothic — the typeface of the logo wordmark — for headings and the header (`--font-body` / `--font-display` in `global.scss`). Self-hosted from `fonts/` as `woff2` subsets (latin, latin-ext) via the `face()` mixin in `src/css/fonts.scss`; no Google Fonts request. Didact Gothic has one weight only, so headings stay `font-weight: normal`. `fonts/DidactGothic-Regular.ttf` is only for `generate-og-image.js` (fontconfig cannot read woff2).

**Watch-mode caveat**: `.md` and `.ejs` files are read at render time (by `md()` and `ejs.renderFile`), not imported through the webpack module graph, so editing one *alone* does **not** trigger a rebuild under `npm start` / `npm run watch` — the dev server keeps serving the previous HTML and the change looks like it silently failed. Touch a tracked file (any `.scss` or `.js`) or restart the server. `npm run build` is always correct; when the browser and `dist/` disagree, trust `dist/`.

### Images

`scripts/generate-images.js` (Sharp) runs before every webpack invocation:

1. Scans `src/` for any JPG basename mentioned in a text file — this catches both `picture('portrait.jpg')` in EJS and `url("/public/hero-eisbaden.jpg")` in SCSS.
2. Emits `dist/public/<name>-<width>.{avif,webp}` for widths `[480, 768, 1024, 1440, 1920]` smaller than the source, plus a full-size `dist/public/<name>.{avif,webp}`. The hero `image-set()` in `header.scss` lists AVIF → WebP → JPG, and `partials/_hero-preload.ejs` (included in every page's `<head>`) preloads the hero AVIFs (an offer page only its own) — the browser would otherwise only discover them once the stylesheet has been applied. If a hero image is renamed or its format changes, update the preload URLs to match the `image-set()` exactly, or the image is downloaded twice (`check:dist` fails if they drift apart).
3. Writes `image-manifest.json` (gitignored, generated — never edit by hand) which `picture()` reads. AVIF encoding is slow (a cold run takes minutes), so an image is only re-encoded when its source size/mtime, the encoder settings, or one of its outputs changed; the manifest records all three. Because `dist/` is never wiped by webpack, the generator deletes outputs no longer in the manifest so renamed/removed images don't leave stale files behind. To force a full rebuild, delete `image-manifest.json`.

**To add an image**: drop the JPG in `public/`, reference it by basename from an `.ejs`, `.md` or `.scss`, and rebuild. No config change needed. Unreferenced images in `public/` are skipped entirely.

**Share image**: `public/og-image.jpg` (1200×630) is built by `scripts/generate-og-image.js` — the hero photo, the logo rasterised from `Logo.svg`, the wordmark (outlined paths read from `partials/_wordmark.ejs`) and the subtitle, composited by Sharp. It is committed and regenerated **manually** via `npm run og-image`, deliberately not wired into the prebuild hooks: the subtitle is rendered through fontconfig, and a CI runner's font set differs from a developer machine, so building it there would silently substitute a fallback for Didact Gothic. `generate-images.js` skips it by name, since a fixed-size social asset needs no responsive variants. Social crawlers do not render SVG, so the logo cannot be used as `og:image` directly.

### Metadata

**Page metadata** lives in `src/html/partials/_meta.ejs`, included with `path`, `ogTitle` and `description`. It emits the description, canonical, Open Graph and Twitter-card tags together, so every page stays consistent. `og:image` and `og:url` must be absolute — crawlers do not resolve relative paths. `404.ejs` is the exception: it hand-rolls its own `<head>` with `robots: noindex`.

The two offer pages additionally carry a JSON-LD block (`Person`, `WebSite` and the page's `Service`) from `partials/_json-ld.ejs` — keep it in sync when service descriptions or the Über-mich copy change.

### The two offer pages

The site has two offers, each a complete page of its own: **Schwimmtraining** (`/schwimmtraining`,
deep-blue palette) and **Eisbaden** (`/eiswasser`, like its label on the switch; ice-blue palette). Both palettes are taken from
the logo. GitHub Pages serves `/eiswasser` from `eiswasser.html`; the dev server and
`serve-dist.js` imitate that.

- `/` (`index.ejs`) only redirects, by inline script: to the offer named in the hash (`/#eisbaden` — how the offers were addressed until December 2026, keep it), else the one last visited in this session, else Schwimmtraining. GitHub Pages has no server-side redirects. Its canonical is `/schwimmtraining`; its Open Graph tags are what link previews of the bare domain show
- `offer-switch.js` switches **in place**: it fetches the other page in advance, and a click on any link to it swaps the `<section>` and the page-specific `<head>` tags, toggles `body.cold` and calls `history.pushState`. A real page load flickers. Without JS, or if the fetch failed, the links just work as links — so both pages must stay complete, and must not contain each other's content
- After a swap it dispatches `offershown` on the section, on which `gallery.js` and `testimonials.js` enhance the new content. A module that touches offer content has to listen for it as well
- Everything in the header that differs between the offers must be kept in step in `show()`; page-specific `<head>` tags must match `HEAD_SELECTOR`
- The last offer is kept in `sessionStorage` (`aqualign-mode`). The content pages take on its palette and hero through `partials/_stored-offer.ejs`, inline so it applies before the first paint. The privacy policy describes this entry — keep the two consistent
- `tokens.scss` defines the default palette on `body` and the Eisbaden one on `body.cold`
- The two hero backgrounds are stacked as `header::before` (Eisbaden) and `header::after` (Schwimmtraining), cross-faded by opacity — likewise the snowflake in the logo
- The switch in the hero (`partials/_hero-header.ejs`) is a `<nav>` with one link per offer, styled as a toggle. The slider between them links to the other page, hidden from keyboard and screen readers because it repeats the labels
- Every switch by link scrolls to the top, since the content is swapped wholesale; on back/forward the browser restores the position
- The page contents live in `partials/schwimmtraining.ejs` and `partials/eiswasser.ejs` (no `_` prefix, unlike the site-chrome partials) — edit those, not the pages
- The heading "Aqualign Swim & Ice" is the logo wordmark from the brand lockups in `aqualign-docs/logos/` (`*_C-welle.svg`), inlined as SVG by `partials/_wordmark.ejs` and recoloured by `.wordmark` in `header.scss` (name in `--main-color`, tagline and waves in `--medium-color`) — the lockups themselves are navy for print on white. The text is carried by an `.sr-only` span beside it. The compact header of the content pages uses the horizontal A lockup instead (`partials/_wordmark-horizontal.ejs`, icon beside the wordmark)

### Conventions

- **Accessibility is load-bearing** — preserve it when editing markup: skip link, `.sr-only` helper, `aria-expanded` syncing, `aria-current` on the switch, the `#offer-announcement` live region, the nav focus trap and Escape handler in `navigation.js`, `:focus-visible` outlines, and the `prefers-reduced-motion` block in `global.scss`.
- **JS modules** are side-effect scripts (no exports; wired up by `require()` in `main.js`) with `"use strict"` and JSDoc on every file, function, and field. Match that density.
- **Two modules rewrite the DOM at runtime**, so the markup stays plain: `gallery.js` wraps every `.gallery` in a `.gallery-wrapper` and injects a `.gallery-dots` row of `.gallery-dot` buttons (hidden when the gallery doesn't overflow); `footer.js` tags the first `.content-footer ul` item of each wrapped row with `row-start` via a `ResizeObserver`. Don't author those classes by hand.
- **SCSS**: use the mobile-first `@include xsmall/small/medium/large` mixins from `viewports.scss` (401/451/601/801 px) (`@use 'viewports' as *;`) rather than raw media queries. New stylesheets must be registered in `_index.scss`.
- **Layout classes** for content: `.image-aside` (optionally `.right`) for text wrapped beside an image, `.gallery` for a horizontally scroll-snapping row of images, `.cta` for a call-to-action button, `.offer-crosslink` for the link over to the other offer.
- **Content** lives as Markdown fragments in `src/content/`, grouped per section (`eisbaden/`, `schwimmtraining/`) — prefer editing those over inlining prose into `.ejs`.
- **Availability** of the Schwimmtraining lives in `content/schwimmtraining/verfuegbarkeit.md`, rendered
  twice: as a notice at the top of the section and under "Ort & Buchung".
- **Workshops** (Eisbaden section): dates live in `src/utils/workshops.js`, passed to the templates as
  `workshops` (past dates already dropped); without an upcoming weekend, neither the panel nor
  "Ort & Buchung" offers the hotel booking. Inclusions live in `partials/_workshop-schedule.ejs`,
  the dark "Nächste Termine" panel at the top (how to add a date is in the comment of `workshops.js`). The
  single-day workshop is described twice — in that panel's "Lieber nur einen Tag?" box and in
  `content/eisbaden/buchung-tages-workshop.md` under "Ort & Buchung" at the bottom of the
  section — so when the copy changes, make clear which of the two is meant and keep them consistent.

### Pages

Pages have German addresses without extension (`/ueber-mich`), which GitHub Pages serves from the
`.html` file of that name — so the `.ejs` file name *is* the URL and is German too. Always link them
root-absolute and without `.html` (`check:dist` enforces it). When a page that has been live is
renamed, add the old name to `src/utils/redirects.js`: the build then writes a redirecting page at the
old address.

| File | Output | Notes |
|------|--------|-------|
| `index.ejs` | `index.html` | Redirects to one of the two offer pages |
| `schwimmtraining.ejs` | `schwimmtraining.html` | Techniktraining Schwimmen: full-height hero header with the switch, JSON-LD structured data |
| `eiswasser.ejs` | `eiswasser.html` | Workshops Eisbaden & Eisschwimmen: same structure, `cold` palette |
| `ueber-mich.ejs` | `ueber-mich.html` | "Über mich" — Franziska Partheymüller |
| `ueber-aqualign.ejs` | `ueber-aqualign.html` | "Über Aqualign" — what the name means |
| `impressum.ejs` | `impressum.html` | Legal imprint (Impressum) |
| `datenschutz.ejs` | `datenschutz.html` | Privacy policy (Datenschutzerklärung), linked from the footer — update it when hosting, the mail provider, browser storage or third-party requests change |
| `404.ejs` | `404.html` | Not-found page served by GitHub Pages; own `<head>`, no `_meta` |

All pages except `index.ejs` and the two offer pages use the `_compact-header` partial. Adding a page is just dropping an `.ejs` into `src/html/` — `webpack.config.js` picks up every file in that directory automatically.
