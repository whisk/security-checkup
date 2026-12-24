# Similar Projects, Checklists & Reference Directories

Last verified: `2026-12-24`

Landscape of existing personal digital security checklists, per-service walkthrough tools, regional guides, and upstream authentication directories, along with how they relate to this project.

---

## Summary Comparison

| Resource | Languages | Primary Audience | Approach | Main Difference vs. This Project |
| :--- | :--- | :--- | :--- | :--- |
| **[Consumer Reports Security Planner](https://securityplanner.org/)** | `en`, `es` | Everyday consumers | Questionnaire → single-page prioritized checklist | Broader topic cards rather than exact per-app UI click paths; no UK/RU service coverage |
| **[Digital Defense (`personal-security-checklist`)](https://digital-defense.io/)** | `en` (+ community translations) | Tech-savvy & privacy-focused users | Open-source YAML → 300+ checkable tips with threat filters | Heavy opsec/privacy scope (DNS, routers, Linux, Tor) rather than consumer account-recovery steps |
| **[UK NCSC Cyber Aware](https://www.ncsc.gov.uk/collection/top-tips-for-staying-secure-online)** | `en` | UK individuals & families | Questionnaire → tailored action plan | Focuses on 6 high-level habits rather than service-by-service walkthroughs |
| **[Kaspersky Privacy Checker](https://privacy.kaspersky.com/)** | `ru`, `en`, multi | Everyday & power users | Pick OS/apps + strictness tier → step-by-step UI settings | Focuses mainly on data-collection/privacy toggles in a heavy multi-page UI |
| **[Block Party](https://www.blockpartyapp.com/)** | `en` | Social media users | Commercial browser extension + guided privacy checklists | Paid/account-based; focused on social profile exposure and anti-harassment |
| **[Gosuslugi Кибербезопасность (КиберЗОЖ)](https://www.gosuslugi.ru/cybersecurity)** | `ru` | Russian consumers | Static articles, memos, and quizzes | Educational pages rather than a unified interactive multi-service checklist |
| **[2FA Directory](https://2fa.directory/) & [Passkeys Directory](https://passkeys.directory/)** | `en` | Reference / all users | Open-source YAML catalogs of auth support per site | Feature-support indexes rather than end-user setup checklists |

---

## 1. Interactive Personalized Checklists

- **[Consumer Reports Security Planner](https://securityplanner.org/)** *(originally developed with Citizen Lab)*
  - **What it does:** Free, ad-free, no-account web tool that asks which devices you own and what risks you worry about, then builds a plain-language, single-page action plan with local checkboxes.
  - **Relevance:** Closest philosophical match for calm, jargon-free guidance aimed at non-technical users.

- **[Digital Defense](https://digital-defense.io/)** ([GitHub: `Lissy93/personal-security-checklist`](https://github.com/Lissy93/personal-security-checklist))
  - **What it does:** Widely starred open-source checklist driven by YAML (`personal-security-checklist.yml`) with `localStorage` completion tracking, progress charts, and threat-model filtering.
  - **Relevance:** Similar static/YAML + `localStorage` architecture, though aimed at technical users hardening their full digital footprint rather than everyday consumer services.

- **[UK NCSC — Top Tips for Staying Secure Online / Cyber Aware](https://www.ncsc.gov.uk/collection/top-tips-for-staying-secure-online)**
  - **What it does:** Official UK National Cyber Security Centre consumer guidance and interactive action plan built around six core habits (strong separate email password, three random words, password managers, 2FA, automatic updates, backups).
  - **Relevance:** Useful baseline reference for UK-aligned plain-English framing (alongside the UK `159` banking fraud hotline).

---

## 2. Per-Service UI Walkthroughs & Checkups

- **[Kaspersky Privacy Checker](https://privacy.kaspersky.com/)**
  - **What it does:** Bilingual (`ru`/`en` and others) directory of step-by-step configuration guides across operating systems (`iOS`, `iPadOS`, `Android`, `macOS`, `Windows`) and consumer apps (`Google`, `Apple`, `Telegram`, `WhatsApp`, `VK`, `Yandex`, `Instagram`, `Facebook`, `LinkedIn`, etc.), segmented into relaxed/medium/strict profiles.
  - **Relevance:** Useful secondary cross-check for Russian and English menu labels across overlapping services, though always verify paths against official vendor help docs per [service-check.md](service-check.md).

- **[Block Party](https://www.blockpartyapp.com/)**
  - **What it does:** Commercial tool (browser extension + guided checklists) that automates and tracks privacy, security, and anti-harassment settings across major social platforms (`Google`, `Meta`, `LinkedIn`, `X`, `Venmo`, etc.).

- **[Data Detox Kit](https://datadetoxkit.org/)** *(by Tactical Tech)*
  - **What it does:** Bite-sized, non-technical consumer walkthroughs covering smartphone permissions, account cleanup, browser hygiene, and digital wellbeing across multiple languages.

- **[Watch Your Hack](https://watchyourhack.com/)**
  - **What it does:** Beginner-friendly personal cybersecurity manual translating core defenses (password managers, 2FA, updates, phishing resistance, backups) into short consumer checklists.

- **Built-in Platform Security Checkups**
  - **[Google Security Checkup](https://myaccount.google.com/security-checkup)** — Reviews signed-in devices, recent security activity, 2-Step Verification, recovery methods, and third-party OAuth access.
  - **[Apple Safety Check & Personal Safety User Guide](https://support.apple.com/guide/personal-safety/welcome/web)** — Built into `iOS 16+` (`Settings → Privacy & Security → Safety Check`) to quickly review and revoke sharing, devices, and emergency access.
  - **Meta Security & Privacy Checkup** — In-app guided flows inside Facebook/Instagram Accounts Center for reviewing password, 2FA, login alerts, and connected devices.

---

## 3. Russian-Language & Civil-Society Guides

- **[Gosuslugi — Кибербезопасность — это просто! (КиберЗОЖ)](https://www.gosuslugi.ru/cybersecurity)**
  - **What it does:** Official Russian consumer portal covering common phone/messenger scam scripts, password and 2FA basics, and Gosuslugi protections (such as credit and SIM self-bans).

- **[Теплица социальных технологий (Teplitsa)](https://te-st.org/)**
  - **What it does:** Publishes Russian-language digital security tutorials, messenger/account hardening guides, and a Russian adaptation/review of *Personal Security Checklist*.

- **[Первый отдел (First Department)](https://dept.one/)** & **[SafetyGuide](https://safetyguide.help/)**
  - **What they do:** Practical Russian-language checklists and guides on securing `Telegram`, `Google`, `Apple`, and mobile/desktop devices—primarily oriented toward high-risk civil-society, legal, and device-inspection threat models rather than mass-market financial fraud.

- **[EFF Surveillance Self-Defense (SSD)](https://ssd.eff.org/)**, **[Security in a Box](https://securityinabox.org/)** *(Front Line Defenders / Tactical Tech)*, and **[Digital First Aid Kit](https://digitalfirstaid.org/)** *(RaReNet / CiviCERT)*
  - **What they do:** Multilingual civil-society toolguides, threat-modeling primers, and interactive emergency incident-triage decision trees (e.g., compromised accounts, lost devices, harassment).

---

## 4. Upstream Auth Capability Directories

Useful supplementary references when adding or auditing sections (see [service-check.md](service-check.md)):

- **[2FA Directory](https://2fa.directory/)** ([GitHub: `2factorauth/twofactorauth`](https://github.com/2factorauth/twofactorauth))
  - Community-maintained open-source index tracking which consumer services support SMS, TOTP apps, email, push, or hardware U2F/FIDO2 2FA, with links to official setup documentation.
- **[Passkeys Directory](https://passkeys.directory/)** ([GitHub: `2factorauth/passkeys`](https://github.com/2factorauth/passkeys))
  - Companion open-source catalog tracking WebAuthn / passkey support and official documentation across websites and apps.

---

## Where This Project Fits

Most existing resources optimize for either **broad, app-agnostic habits** (*Security Planner*, *NCSC Cyber Aware*) or **comprehensive technical hardening** (*Digital Defense*, activist opsec guides). This checklist fills a narrower gap:

1. **Device & service picker + exact UI paths:** Everyday users pick only the devices and apps they actually use and get concrete menu paths and deep links rather than generic *"enable 2FA"* advice.
2. **Account-takeover & scam resilience over ad-privacy tweaks:** Prioritizes recovery email/phone loops, stale phone numbers, passkey storage pitfalls, active-session eviction, and regional fraud locks (e.g., Gosuslugi self-bans, UK `159`).
3. **Bilingual `ru` / `en` cross-border scope:** Covers Global (`Google`, `Apple`, `Meta`, `WhatsApp`, `Telegram`, `LinkedIn`, `PayPal`, `Amazon`), UK (`Revolut`, `Monzo`), and Russian (`Gosuslugi`, `Yandex`, `VK`, `Ozon`, `Wildberries`) ecosystems in a single static, zero-tracking page.
