# Personal Security Checkup

A static bilingual (Russian / English) personal security checkup checklist built from YAML + Markdown into standalone HTML/CSS/JS.

## Features

- **Bilingual (`ru` default, `en` secondary)** with instant client-side switching and URL parameter support (`?lang=ru|en`, `?mode=first|again`).
- **Two modes**: full initial setup (*First setup*) and a shorter 6-month review (*Repeat check*).
- **Local progress tracking**: checkboxes and skipped sections are stored in `localStorage` with zero backend or external tracking.
- **Schema & parity validation**: ensures Russian and English sections stay aligned and falls back gracefully when English strings are missing.

## Quick start

Requires Node.js (v18+) and Python 3 (optional, for the local preview server).

```bash
npm install
npm run check   # validate YAML schema, parity, and verification dates
npm run build   # generate static site into dist/
npm run serve   # build and serve dist/ on http://localhost:8000
```

Equivalent `make` targets (`install`, `check`, `build`, `serve`, `clean`) are also available.

## Repository layout

- `content/ru/site.yaml`, `content/en/site.yaml` — UI strings, phases, callouts, intro, scam rules, and footer copy.
- `content/ru/sections/`, `content/en/sections/` — Individual checklist sections (`NN-<id>.yaml`).
- `src/` — HTML template, stylesheet, and client-side script.
- `scripts/build.mjs` — Content validator and static site generator.
- `docs/service-check.md` — Playbook for adding or auditing services and apps.
- `dist/` — Generated output (git-ignored).
