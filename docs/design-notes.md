# Design Notes

Architecture, UX flow, and content conventions for the bilingual (`ru` / `en`) information security checklist.

---

## 1. Two-Page Flow (`/` → `/checklist.html`)

The static build generates two standalone HTML pages sharing `styles.css`, `app.js`, and `localStorage`:

1. **`dist/index.html` (`/`, built from `src/picker.html`)** — Always displays the **Device & Service Selection Menu** so visiting `/` lets users review or change their setup directly.
   - **Row 1 — Devices:** `iPhone`, `iPad`, `Android`, `Mac` (kept separate from services). On a fresh visit with no saved state, User-Agent detection pre-selects the visitor's current device alongside core defaults (`Google`, `WhatsApp`). Toggling a device **on** auto-selects its paired ecosystem services (`iPhone`/`iPad`/`Mac` → `Apple`, `Safari`; `Android` → `Google`, `Chrome`) without locking the user out of unchecking anything.
   - **Row 2 — Service Cards:** Six category cards (*Universal accounts*, *Messengers & social*, *Finance & shopping*, *Browsers & passwords*, *United Kingdom*, *Russia*) rendered as a horizontal scroll-snap gallery on mobile/tablet and a 3-column grid on desktop (`>= 860px`).
   - Clicking **"Показать чек-лист (N)"** / **"Show checklist (N)"** persists `selected` + `setupDone: true` and navigates to `./checklist.html`.
   - Incoming `/#anchor` deep links on `/` automatically forward to `./checklist.html#anchor`.

2. **`dist/checklist.html` (built from `src/checklist.html`)** — Renders the tailored checklist:
   - Regional services picked from the *UK* or *Russia* cards merge into their functional phases (*Main accounts*, *Messaging & social*, *Money & shopping*, *Browsers & passwords*, *Devices*).
   - `passwords` (*Password Checkup + Paper codes sheet*) has `always_included: true` and is included in every checklist.
   - Empty phases are hidden, visible phases are numbered dynamically (`1.`, `2.`, …), and time estimates sum the visible sections' `minutes`.
   - **"Изменить сервисы и устройства"** / **"Edit services & devices"** links back to `./`.

---

## 2. Cross-Device Sections & Device Filtering

- **Separate `iphone` and `ipad` sections:** Owners of both devices get independent cards and step tracking (`20-iphone.yaml` includes iPhone-only *Stolen Device Protection*; `21-ipad.yaml` covers iPadOS).
- **Single cross-device service cards with step-level `devices: [...]`:** Cross-device browsers and accounts (`Chrome`, `Safari`, `Apple`) appear once rather than per device, and individual steps filter by the user's selected devices (e.g., Chrome extensions only when `mac` is selected; Chrome iOS autofill only when `iphone` or `ipad` is selected; Apple *Safety Check* only when `iphone` is selected).
- **Empty-card safeguard:** If a user explicitly selects a service (such as `Safari`) without selecting any matching device, all branch-eligible steps remain visible so a picked card never renders empty.

---

## 3. Three-State Steps & Progress Displays

Every active step (including steps marked with the informational `optional` badge) has three states: **`empty`**, **`done`**, or **`skipped`**.

- **Step controls:** Bottom pill buttons (`[✓ Выполнено]` / `[✓ Done]` and `[× Пропустить]` / `[× Skip]`) sit after the step's menu path and external link in natural reading order. Tapping an active pill resets the step to `empty`. Completed and skipped steps softly dim (`.step-content { opacity: 0.6 }`) while staying readable.
- **Sticky chapter progress bar (`#progress-bar`):**
  - Sticks to `top: 0` below `#toc` as a single `6px` full-width horizontal bar (expanding gently on hover, like YouTube chapters).
  - Divided into proportional service chapters (`flex: <stepCount> 1 0`, `3px` chapter gaps, `1px` step seams) with full `22px` vertical hit targets: neutral track (`empty`), accent blue (`done`), and muted diagonal stripes (`skipped`).
  - Clicking any slice opens its section card if closed, scrolls smoothly below the sticky bar (`scroll-margin-top: 112px`), and highlights the target step with a pale-yellow backdrop that smoothly fades out over `2.4s`.
  - A persistent single-line meta row underneath shows the status glyph (`✓` / `×` / `○`) + `Service: Step title` (updating on hover, focus, click, and scroll) on the left, and `Completed X · Skipped Y · Remaining Z` on the right.
- **TOC progress (`#toc`):**
  - Each TOC row shows a right-aligned `76×6px` segmented mini-bar using the exact same 3-state visual language (no text fractions), with an aligned `✓` appearing beside the bar once `remaining === 0`.
  - Clicking a TOC row smooth-scrolls to the section without writing `#section` into the URL bar (avoiding unwanted scroll-snapping on page reload, while direct incoming `#section` / `#step` URLs still work).
- **Section card headers (`<summary>`):** Display a simple tabular `{done} / {total}` fraction, highlighted in accent blue once `remaining === 0`.

---

## 4. Checkup-vs-Manual Step Forks

Services with built-in guided checkups (`Google`, `Apple` on iPhone, `Meta`, `WhatsApp`) let users either complete the vendor's checkup or expand manual step-by-step items for the settings that checkup covers, while keeping uncovered items (such as paper backup codes or recovery contacts) as shared steps after the fork.

- **YAML configuration:**
  - Forked steps declare `branch: checkup` (default) or `branch: manual` contiguously inside `steps:`; steps without `branch` are shared.
  - Sections may configure `fork: { to_manual, default_name }` in `ru` and `en` YAML (`to_manual` falls back to `site.yaml`'s `ui.actions.manual_instead`; Meta customizes it to mention checking both Facebook and Instagram).
  - The return button formats `site.yaml`'s `ui.actions.back_to` (`"← Вернуться к {name}"` / `"← Back to {name}"`) using `fork.default_name` or the `checkup` step's exact title.
- **Runtime behavior & transition:**
  - Clicking the manual/back switch shows a `0.45s` inline button spinner and dims the outgoing steps before swapping branches, updating the progress bar slices and TOC mini-bar in-flight, scrolling to the revealed block, and applying the `2.4s` pale-yellow fade-out highlight across **all** newly revealed steps in that branch.
  - If all `checkup` steps are filtered out by `devices` (e.g., `Apple` when `iPhone` is not selected), the section automatically falls back to `manual` and hides the return button.
  - Any `done`/`skipped` marks inside an inactive branch remain preserved in `localStorage` across branch toggles, while only the active branch counts toward progress.

---

## 5. Step Naming Convention

- **Verb-free noun/feature titles:** Never prefix step titles with imperative verbs (*"Проверьте…"*, *"Включите…"*, *"Check…"*, *"Turn on…"*). Name each step after the setting or feature itself, without repeating the service name.
- **Bilingual feature names:** When a feature carries an official English UI name (`Security Checkup`, `Safety Check`, `Privacy Checkup`, `2-Step Verification`, `Passkey`, `Stolen Device Protection`, `FileVault`, etc.), format Russian titles as `English Name (русский перевод)` and English titles as `English Name`.

---

## 6. `localStorage` Schema (`family-check-v1`)

```json
{
  "lang": "ru",
  "setupDone": true,
  "selected": { "iphone": true, "google": true, "apple": true },
  "steps": { "g-check": "done", "g-codes": "skipped" },
  "forks": { "meta": "manual" }
}
```

- Legacy states (`done: { first: {...}, again: {...} }`, flat `done: { id: true }`, and `skip: { secId: true }`) migrate automatically on load so existing progress is never lost.
- **"Сбросить отметки"** / **"Clear ticks"** (two-click confirm) clears `steps` and `forks` while keeping `selected` and `setupDone`.
