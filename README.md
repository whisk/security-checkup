# Personal Security Checkup

A static bilingual (Russian / English) personal security checkup checklist built from YAML + Markdown into standalone HTML/CSS/JS.

## Features

- **Bilingual (`ru` default, `en` secondary)** with instant client-side switching and URL parameter support (`?lang=ru|en`).
- **Two-page tailored flow**: pick your devices and services on `/` (`index.html`), then work through your personalized checklist on `/checklist.html` with cross-device step filtering, Checkup-vs-Manual step forks, and dynamic time estimates.
- **3-state progress & chapter bar**: mark items *Done* or *Skip*, track progress via segmented TOC mini-bars and a sticky YouTube-style chapter progress bar, stored locally in `localStorage` with zero backend or external tracking.
- **Light & dark themes**: adapts automatically to `prefers-color-scheme`, using inline `currentColor` UI icons and CSS-only dark-mode handling for unmodified brand icons.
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

- `content/ru/site.yaml`, `content/en/site.yaml` — UI strings, picker groups/defaults, phases, callouts, intro, scam rules, and footer copy.
- `content/ru/sections/`, `content/en/sections/` — Individual checklist sections (`NN-<id>.yaml`).
- `src/` — HTML templates (`picker.html`, `checklist.html`), stylesheet, client-side script, and icon assets:
  - `src/icons/ui/` — Open-source UI & device SVG icons (Lucide, ISC), inlined into the SVG sprite for `currentColor`.
  - `src/icons/services/` — Unmodified authentic service/brand icons (SVG, or transparent PNG when SVG is unavailable), copied to `dist/icons/`.
  - `src/icons/manifest.json` & `src/icons/SOURCES.md` — Icon provenance, licenses, and CSS display hints (`darkMode`, `rounded`).
- `scripts/build.mjs` — Content validator and static site generator.
- `docs/design-notes.md` — UX flow, progress bar, step fork, and `localStorage` architecture notes.
- `docs/service-check.md` — Playbook for adding or auditing services and apps.
- `dist/` — Generated output (`index.html`, `checklist.html`, `styles.css`, `app.js`, and `icons/`; git-ignored).

## Icons & attribution

UI and device icons are sourced from [Lucide](https://lucide.dev/) (ISC license). Service icons are unmodified brand marks used for nominative identification in this non-commercial checklist; all trademarks remain the property of their respective owners. See [`src/icons/SOURCES.md`](src/icons/SOURCES.md) for the full source URL and license list.
