# Agent Guide

Bilingual (`ru` default, `en` secondary) personal security checkup built from YAML + Markdown into static HTML in `dist/`.

## Repository layout

- `content/ru/site.yaml`, `content/en/site.yaml` — UI strings, `picker` groups/defaults, `phases`, `callouts`, intro, scam rules, and footer copy.
- `content/ru/sections/NN-<id>.yaml`, `content/en/sections/NN-<id>.yaml` — Individual checklist sections (one collapsible card per file). Filename sort order determines section order within each phase (and TOC order follows phase order).
- `src/` — Static template, CSS, client-side state (`template.html`, `styles.css`, `app.js`), and bundled SVG icons (`src/icons/<id>.svg`).
- `scripts/build.mjs` — Validator and HTML generator.
- `dist/` — Built output (regenerated via `npm run build`; do not hand-edit).

## Content & schema rules

- **Russian (`ru`) is the default and source of truth.** Structural fields (`phase`, `kind`, `always_included`, `picker_group`, `minutes`, `icon`, `start_here`, `optional`, `callout`, `devices`, `link.url`) live in `content/ru/sections/*.yaml`; `en` inherits them unless overridden with a different `link.url` (conflicting structural flags in `en` fail the build).
- **File parity is required.** Every section file in `content/ru/sections/` must have a matching filename in `content/en/sections/` (missing `en` files fail the build).
- **Fallback behavior.** Missing paragraphs, lines, fields, or steps inside an existing `en` file fall back to `ru` with a build warning (exit code `0`).
- **Preserve IDs.** Client progress is stored in `localStorage` by section `id` and step `id`. Never rename existing section or step IDs when renumbering files. Use a unique short prefix for each new section's step IDs.
- **Verification dates.** Each `ru` and `en` section YAML may include an optional `last_verified: YYYY-MM-DD` field (validated by `scripts/build.mjs`, not rendered to HTML).
- **Quoting in YAML.** Wrap strings containing `: ` in double quotes (or use `|-`) to avoid YAML parse errors.

## Commands

- `npm run check` — Validate YAML schema, parity, and `last_verified` dates without writing `dist/`.
- `npm run build` — Validate and rebuild `dist/`.
- Always run `npm run check && npm run build` after any content or build change.

## Workflows

- **Adding a new service/app or auditing existing services/apps:** follow [docs/service-check.md](docs/service-check.md).
