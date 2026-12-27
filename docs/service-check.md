# Service Authoring & Verification Playbook

Use this playbook when:
1. **Adding a new service or app** to the checklist.
2. **Auditing existing services/apps** for factual accuracy and security feature freshness.

Stay focused on factual accuracy, schema correctness, and build verification. Do not rewrite copy for style or tone unless specifically asked.

---

## Mode 1: Adding a new service or app (direct draft & build)

1. **Check current structure**
   - Read `content/ru/site.yaml` to see the current `phases`, `callouts`, and existing section filenames in `content/ru/sections/`.
   - If the target phase or scope (which features to cover) is ambiguous, ask the user before writing files.

2. **Research official documentation**
   - Use web search against official help centers / documentation to verify:
     - Current high-value security controls (e.g. 2FA / TOTP, passkeys, active sessions/devices, recovery phone/email, trusted contacts, app lock / anti-theft, saved cards / automatic payments).
     - Exact current UI navigation paths.
     - Direct official links (`https://...`).
   - You can cross-check 2FA and passkey support in community directories such as [2FA Directory](https://2fa.directory/) and [Passkeys Directory](https://passkeys.directory/) (see [similar-projects.md](similar-projects.md) for more external references), but always confirm exact menu paths and URLs against official vendor documentation.
   - Run an HTTP check (`curl -sSIL --max-time 10 -o /dev/null -w '%{http_code} %{url_effective}\n' <url>`) on every `link.url` you plan to include.
   - **Never invent or guess menu paths** when official docs are unclear or unavailable. Omit uncertain paths or note them in your final summary for manual confirmation.

3. **Create the section files**
   - Choose the next appropriate filename `NN-<id>.yaml` (if renumbering existing files to keep TOC order aligned with phases, **never** change existing `id` or step `id` values).
   - Pick a unique step `id` prefix that does not collide with any existing step `id`.
   - Write the full Russian section in `content/ru/sections/NN-<id>.yaml` with `last_verified: YYYY-MM-DD` (today's date), `phase`, `picker_group` (or `kind: device` / `always_included: true`), `minutes`, optional step-level `devices: [...]`, and optional `branch: checkup | manual` + `fork: { to_manual, default_name }` when offering a built-in Checkup vs. manual steps (see [design-notes.md](design-notes.md)). Use verb-free noun/feature titles on all steps.
   - **Icons (never hand-draw):**
     - Place authentic, unmodified service/brand icons in `src/icons/services/<id>.svg` (preferred; must include a `viewBox` so it scales cleanly) or `src/icons/services/<id>.png` (transparent background, if SVG is unavailable). Keep open UI/device icons separately in `src/icons/ui/<id>.svg` (e.g. Lucide, ISC).
     - Source priority: official site / brand kit / upstream repo (checking license/terms) → openly licensed catalogs/packs usable for non-commercial projects (e.g. Wikimedia Commons, Simple Icons, 2FA Directory, `svgl`, `browser-logos`, Trace Logo's) → if no authentic icon is available, skip cleanly (set `icon: none` or omit the file; the build skips missing icons without failing).
     - Do **not** edit downloaded service icon files. Configure dark-mode contrast or corner rounding purely in `src/icons/manifest.json` (`darkMode: "invert"` for monochrome black marks, `darkMode: "backdrop"` for dark+color marks, `rounded: true` for full-bleed square tiles), and document the exact source URL, license/terms, and retrieval date in both `src/icons/manifest.json` and `src/icons/SOURCES.md`.
   - For English (`content/en/sections/NN-<id>.yaml`):
     - **Default:** create a minimal stub file containing only `id: <id>` (omitting `last_verified`), relying on `scripts/build.mjs`'s `ru` fallback with build warnings.
     - **If full English translation is requested:** write the full English section and set `last_verified: YYYY-MM-DD` after verifying English UI labels.

4. **Validate & build**
   - Run `npm run check && npm run build`.
   - Confirm `0` errors (expected fallback warnings only if EN was intentionally left as a stub; `0` warnings if full EN was written).
   - Report what was added, the build result, and any auth-gated or in-app paths that need a quick manual eyeball check.

---

## Mode 2: Auditing existing services/apps (report-first, no edits until approved)

**Important:** Do **not** modify any files — including `last_verified` dates — until the user reviews the report and approves which updates to apply.

### Step 1: Determine scope

Scope can be any combination of:
- **Targets:** all sections, a specific phase from `content/ru/site.yaml`, specific section `id`s, or the stalest/unverified sections based on `last_verified`.
- **Languages:** `ru`, `en`, or both (default: both languages for the targeted sections).

Read the targeted YAML files in `content/ru/sections/` and `content/en/sections/`, noting each file's `last_verified` date (or `unverified` if omitted).

### Step 2: Check all `link.url` entries over HTTP

Batch-check all URLs in scope using `curl` (follow redirects, capture final status code and final URL, reasonable timeout such as 10s). Classify each URL:
- **OK:** `2xx`, or `3xx` redirecting cleanly to the expected official login/account page on the same official domain.
- **Broken / Wrong:** `404`, `410`, DNS/TLS failure, redirect to an unrelated/deprecated page, or wrong domain.
- **Needs manual check:** `403`, `429`, bot-challenge, geo-block, or login wall where destination validity cannot be confirmed over HTTP.

### Step 3: Verify factual accuracy & feature freshness via official docs

For each service/app in scope, search official help documentation and check:
1. **Factual accuracy**
   - Have any referenced menu paths changed in current app/OS/web versions (for each audited language)?
   - Have any features been renamed, moved, or deprecated (e.g. SMS 2FA restrictions, renamed settings screens)?
   - Are any linked URLs outdated even if they still redirect?
2. **Security feature freshness**
   - Has the service added a notable high-value protection not yet covered (e.g. passkeys, authenticator app / TOTP, trusted contacts, anti-theft / street mode, hardware key support)?
   - Flag genuinely valuable additions; skip minor or niche enterprise settings.

**Rule on uncertainty:** Never guess or fabricate a menu path or setting name. If official documentation conflicts or does not cover an in-app-only screen, place it under **Needs manual check**.

### Step 4: Present the structured audit report

Present findings grouped by section (or summary table + per-section details), using these three buckets:

1. **Verified issues** — Confirmed broken/dead links, removed features, or changed UI paths. Every item **must** include an official documentation URL (or HTTP status result) as source.
2. **Suggested additions** — Newly available high-value security features worth adding. Every item **must** include an official documentation URL as source.
3. **Needs manual check** — Auth-gated links, bot-blocked/region-locked URLs, or in-app menus that could not be verified definitively from public docs.

Include a brief list of **Clean sections** (audited with no issues found) and ask the user which changes to apply and whether to update `last_verified` on all audited sections.

### Step 5: Apply approved updates & rebuild

Only after the user approves:
1. Apply the approved content updates to the relevant `content/ru/sections/*.yaml` and/or `content/en/sections/*.yaml` files.
2. Set or update `last_verified: YYYY-MM-DD` (today's date) in each audited file for the audited language(s) — including clean sections — **except** do not set `last_verified` on minimal stub `en` files that are still untranslated.
3. Run `npm run check && npm run build` and verify there are `0` errors (and no unexpected warnings).
4. Summarize the exact files updated and verification dates bumped.
