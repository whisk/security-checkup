# Agent Guide

Bilingual (`ru` default, `en` secondary) personal security checkup built from YAML + Markdown into static HTML in `dist/`.

## Repository layout

- `content/ru/site.yaml`, `content/en/site.yaml` — UI strings, `picker` groups/defaults, `phases`, `callouts`, intro, scam rules, and footer copy.
- `content/ru/sections/NN-<id>.yaml`, `content/en/sections/NN-<id>.yaml` — Individual checklist sections (one collapsible card per file). Filename sort order determines section order within each phase (and TOC order follows phase order).
- `src/` — Static templates (`picker.html`, `checklist.html`), CSS (`styles.css`), client-side state (`app.js`), and icons split into `src/icons/ui/` (open UI/device SVGs inlined into the SVG sprite) and `src/icons/services/` (untouched authentic service SVG/PNG icons copied to `dist/icons/`), tracked in `src/icons/manifest.json` and `src/icons/SOURCES.md`.
- `scripts/build.mjs` — Validator and HTML generator.
- `dist/` — Built output (`index.html` picker page, `checklist.html` checklist page, `styles.css`, `app.js`, and `icons/`; regenerated via `npm run build`; do not hand-edit).

## Content & schema rules

- **Russian (`ru`) is the default and source of truth.** Structural fields (`phase`, `kind`, `always_included`, `picker_group`, `minutes`, `icon`, `optional`, `callout`, `branch`, `devices`, `link.url`) live in `content/ru/sections/*.yaml`; `en` inherits them unless overridden with a different `link.url` (conflicting structural flags in `en` fail the build). Forked sections may also define `fork: { to_manual, default_name }` (localized in `en`), with `back_to` in `site.yaml` formatting `"← Back to {name}"` from the default checkup step's title.
- **File parity is required.** Every section file in `content/ru/sections/` must have a matching filename in `content/en/sections/` (missing `en` files fail the build).
- **Fallback behavior.** Missing paragraphs, lines, fields, or steps inside an existing `en` file fall back to `ru` with a build warning (exit code `0`).
- **Preserve IDs.** Client progress is stored in `localStorage` by section `id` and step `id`. Never rename existing section or step IDs when renumbering files. Use a unique short prefix for each new section's step IDs.
- **Step titles.** Use verb-free noun/feature names across all steps (never start with *"Проверьте"*, *"Включите"*, *"Check"*, *"Turn on"*, and do not repeat the service name). For English-named product features, use `English Name (русский перевод)` in `ru` and `English Name` in `en` (e.g. `Security Checkup (проверка безопасности)` / `Security Checkup`).
- **Verification dates.** Each `ru` and `en` section YAML may include an optional `last_verified: YYYY-MM-DD` field (validated by `scripts/build.mjs`, not rendered to HTML).
- **Icons.** Never hand-draw icons. Keep open UI/device SVGs in `src/icons/ui/` (inlined into the SVG sprite for `currentColor`) and untouched original service/brand icons (SVG preferred with `viewBox`, or transparent PNG fallback) in `src/icons/services/` (copied verbatim to `dist/icons/` and rendered via `<img>`). Handle dark mode or corner rounding purely via CSS hints in `src/icons/manifest.json` (`darkMode: "invert" | "backdrop"`, `rounded: true`), record provenance/license in `src/icons/manifest.json` and `src/icons/SOURCES.md`, and skip (`icon: none` or omit the file) when no authentic icon is available.
- **Quoting in YAML.** Wrap strings containing `: ` in double quotes (or use `|-`) to avoid YAML parse errors.

## Commands

- `npm run check` — Validate YAML schema, parity, and `last_verified` dates without writing `dist/`.
- `npm run build` — Validate and rebuild `dist/`.
- Always run `npm run check && npm run build` after any content or build change.

## Workflows & Design

- **Architecture, two-page flow, 3-state progress bar, and fork UX:** see [docs/design-notes.md](docs/design-notes.md).
- **Adding a new service/app or auditing existing services/apps:** follow [docs/service-check.md](docs/service-check.md).
