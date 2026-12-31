# Test Strategy: Wedding Invitation Web App

| Item | Value |
| --- | --- |
| Document | Test strategy (applies to all releases) |
| Version | 0.9 |
| Date | 2026-12-29 |
| Status | Draft: waiting for owner review |
| Related docs | [requirements.md](requirements.md), [architecture.md](architecture.md), [test-plan-v1.md](test-plan-v1.md), [traceability.md](traceability.md), [../tests/manual/README.md](../tests/manual/README.md) |

---

## 1. Purpose and principles

This document explains **how** the app is tested on every change and every release. The release-specific details (scope, dates, device list, entry/exit criteria) are in the test plan for each release, starting with [test-plan-v1.md](test-plan-v1.md).

Principles:

1. **Security and privacy first.** The app holds family members' names and phone numbers. Data isolation between couples (RLS) and public-link safety are tested on every change, not only before release.
2. **Every acceptance criterion is tested.** Each `FR-xx-ACn` and `NFR-xx` has at least one test, manual or automated, recorded in [traceability.md](traceability.md).
3. **Test early and cheap.** Most checks are fast unit and API tests; fewer, slower browser journeys sit on top (the "test pyramid", section 3).
4. **Tests are part of the change.** Code, automated tests and manual test cases are written and reviewed in the same pull request.
5. **Never weaken a failing test.** A failing test is fixed at the cause. Tests are not skipped, deleted or loosened to get a green build.
6. **Tests never touch live.** Automated tests run only against the local stack or the `invite-test` Supabase project.
7. **Real devices matter.** WhatsApp, the share sheet, the contact picker and Sinhala/Tamil rendering are checked on real phones, because emulators can't fully reproduce them.

## 2. Roles

| Role | Who | Responsibilities |
| --- | --- | --- |
| Owner / QA lead | Project owner (Senior QA engineer) | Approves requirements and test plans; reviews every pull request; runs manual and real-device tests; triages defects; decides release go/no-go. |
| Developer + automation | Claude | Writes code, unit/API/E2E/access/visual tests and draft manual test cases; fixes defects; keeps traceability up to date. |
| Native-language reviewers | Sinhala and Tamil speakers (friends/family) | Review translations and card name rendering before release. |
| UAT users | 2–3 real couples or family members | Try the app end to end before launch (see test plan). |

## 3. Test levels

```text
               ▲  fewer, slower, more realistic
               │
     ┌──────────────────────┐
     │  Manual & exploratory │  real phones, WhatsApp, screen readers, UAT
     ├──────────────────────┤
     │   E2E (Playwright UI) │  user journeys in the browser
     ├──────────────────────┤
     │  API + access-control │  Data API and Edge Functions, user A vs user B
     ├──────────────────────┤
     │      Unit tests       │  single functions: phone parsing, CSV, text fitting
     └──────────────────────┘
               │  more, faster, cheaper
               ▼
```

| Level | What it checks | Tool | Where it lives | Selenium/Java comparison |
| --- | --- | --- | --- | --- |
| **Unit** | One function on its own, e.g. phone normalisation (`077 123 4567` → `+94771234567`), CSV/vCard parsing, name auto-shrink maths, greeting wording, CSV-injection escaping, token format | **Vitest** (frontend), **Deno test** (Edge Functions) | Next to the code: `src/**/*.test.ts`, `supabase/functions/**/*_test.ts`. Unit tests that read test files from disk (e.g. real `.xlsx` files) live in `tests/unit/`, because the app's code settings leave out Node's file tools; the files are in `tests/fixtures/files/` | Like JUnit tests for a utility class |
| **API / integration** | Data API and Edge Functions called directly (no browser): valid and invalid input, status codes, response shape, rate limits, CAPTCHA failure, wrong tokens | **Playwright** `request` fixture | `tests/api/` | Like RestAssured tests |
| **Access-control** | User A cannot select, insert, update or delete user B's rows in every table and storage bucket; `anon` can't read any table; cross-account linking is blocked | **Playwright** `request` with two logged-in users | `tests/access/` | Like API security tests run as two different users |
| **E2E (UI)** | Full journeys in a real browser engine: sign up → create event → import guests → generate cards → WhatsApp queue → RSVP → headcount | **Playwright** with Page Object Model | `tests/e2e/`, page objects in `tests/pages/` | Like Selenium WebDriver + TestNG with POM, but with built-in auto-waiting |
| **Visual** | Screenshots compared to approved baselines: card output (si/ta/en names), RSVP page, key screens per language | **Playwright** `toHaveScreenshot()` | `tests/visual/` | Like Applitools/AShot screenshot comparisons |
| **Accessibility** | WCAG 2.2 AA automated rules on every page | **axe** via `@axe-core/playwright` | Inside E2E tests + `tests/e2e/a11y.spec.ts` | Like axe-selenium-java |
| **Manual / exploratory / UAT** | Real-device behaviour, look and feel, language quality, usability | Manual test cases | `tests/manual/<feature>.md` | Same as manual testing on any project |

## 4. Test types

| Type | Approach | Tool(s) | Level(s) | Requirements |
| --- | --- | --- | --- | --- |
| **Functional** | Every acceptance criterion: happy path, edge cases, negative cases | Vitest, Playwright, manual | All | FR-01 to FR-34 |
| **Access control / data isolation** | For **every table and policy**: A vs B for select/insert/update/delete; storage paths; `anon` blocked; composite foreign keys block linking to B's rows | Playwright `tests/access/` | API | NFR-01 |
| **Public-link security** | Wrong, made-up, expired, revoked and deleted tokens all return the same 404 with no data; tokens ≥ 22 URL-safe characters and random; link preview never contains guest name | Playwright `tests/api/`, Vitest | API, unit | FR-17, FR-29, NFR-03 |
| **Abuse protection** | Exceed rate limits → 429 with friendly message; missing/failed CAPTCHA → rejected (using Turnstile's official test keys that always pass or always fail) | Playwright `tests/api/` | API | NFR-05 |
| **Upload security** | Wrong types, renamed files (`.exe` → `.jpg`), oversized files, other user's bucket path | Playwright `tests/api/`, `tests/e2e/` | API, E2E | NFR-06, FR-14, FR-18 |
| **Web security** | Security headers (CSP, HSTS, Referrer-Policy, X-Content-Type-Options); XSS attempts in names (`<script>`, `<img onerror>`) shown as text; CSV-injection escaping | Playwright, Vitest; OWASP ZAP baseline scan (nightly, against preview) | API, E2E | NFR-07, FR-34 AC4 |
| **Secrets and logging** | No secrets in the repo or frontend bundle; logs contain no names, phones, emails or tokens | gitleaks (CI); bundle scan script; log review in API tests | CI, API | NFR-02, NFR-04 |
| **Dependency security** | Known vulnerabilities in packages | Dependabot, `npm audit --audit-level=high` | CI | NFR-07 |
| **Static code quality** | Bugs, code smells, security hotspots, duplication, coverage | ESLint, TypeScript, SonarQube Cloud | CI | NFR-15 |
| **Privacy and retention** | Account deletion removes all rows and files; retention job deletes data after 180 days (time simulated in test project); "Remove my details" erases guest data | Playwright `tests/api/`, Deno test | API | FR-04, NFR-04 |
| **Visual** | Baselines per language (si, ta, en) and per device project; dynamic content (dates, tokens) masked | Playwright | E2E | FR-21, FR-22, NFR-10 |
| **Localisation** | All UI strings exist in si/ta/en (missing-key check in unit tests); Sinhala/Tamil names in cards, exports, emails; date formats; `lang` attribute; native-speaker review | Vitest, Playwright, manual | Unit, E2E, manual | NFR-10, FR-21 |
| **Accessibility** | axe 0 serious/critical on every page; keyboard-only journeys; manual TalkBack and VoiceOver checks on RSVP and main flows; 200% zoom | axe, Playwright, manual | E2E, manual | NFR-12 |
| **Performance (web)** | RSVP page and dashboard load budgets (LCP, page weight, INP) | Lighthouse CI (mobile profile, throttled 4G) | CI on preview | NFR-08 |
| **Performance (big lists)** | 1,000-line import preview, a tap in it, and the guest list filter with 1,000 and 2,000 guests, timed on an **imitated mid-range phone**: Chrome's CPU slowdown, calibrated before each timing so a fixed workload takes as long as on the phone (steady results on busy machines, risk K-54); filter times use the middle of 5 rounds after a warm-up. Desktop Chrome project only. **Manual on a real mid-range Android** (TC-IMPORT-005) | Playwright `tests/e2e/import-speed.spec.ts`, manual | E2E, manual | FR-13-AC3, NFR-08, NFR-09 |
| **Performance (card generation)** | 300 and 500 guests: time and no crash | Playwright timing test on desktop; **manual on a real mid-range Android** | E2E, manual | FR-23 AC4, NFR-08 |
| **Load** | 200 RSVP submissions per minute on `invite-test` without errors | k6 (one-off before launch and after big backend changes) | API | NFR-09 |
| **Compatibility** | Browser/device matrix from the test plan | Playwright projects (Desktop Chrome, Pixel, iPhone; plus Firefox and WebKit desktop nightly); real devices manually | E2E, manual | NFR-14 |
| **PWA** | Manifest valid, installable, offline message shown | Playwright (offline mode), Lighthouse, manual install | E2E, manual | NFR-11 |
| **Email** | Content, attachments, Reply-To, language, removal note; delivery to Gmail/Outlook inboxes (not spam) | Stub email server in CI; Resend test addresses on `invite-test`; manual inbox checks | API, manual | FR-27 |
| **Exploratory** | Time-boxed sessions per feature with a charter (e.g. "Try to break import with messy real-world lists") | Manual, notes in the feature's manual test file | Manual | All |
| **UAT** | Real couples/family try the whole flow with made-up guest lists | Manual | Manual | All |

## 5. Manual vs automated

**Automate** when the check is repeatable, needed on every change (regression), and the result can be judged by code.

**Keep manual** when a real device, a real third-party app or human judgement is needed:

| Kept manual | Why |
| --- | --- |
| WhatsApp `wa.me` opening the right chat with the right text (Android and iPhone, WhatsApp and WhatsApp Business) | Playwright can't drive the WhatsApp app. *Automated part:* the generated `wa.me` URL is checked exactly. |
| Share sheet with card image (Web Share API) | Native OS dialog. *Automated part:* share data passed to `navigator.share` is checked with a stub. |
| Android contact picker | Native OS dialog. *Automated part:* the handling of picked contacts is tested with a stub. |
| PWA install on Android and iPhone | Browser install prompts are native. |
| WhatsApp link preview appearance | Done by WhatsApp's servers. *Automated part:* preview tags checked by API test. |
| Sinhala/Tamil rendering quality on cards | Needs a native reader to confirm letters are correct. *Automated part:* visual regression once a baseline is approved. |
| Screen reader use (TalkBack, VoiceOver) | Human judgement of spoken output. |
| Email in real inboxes (spam folder, look in Gmail app/Outlook) | Third-party mail clients. |
| PDF card zoom and print quality | Human judgement. |
| Card generation on a real mid-range phone | Real memory and CPU limits. |
| Exploratory testing and UAT | Human curiosity and usability. |

Rule: if a manual test finds a bug that could be caught automatically, an automated test is added with the fix.

## 6. Test environments

| Environment | App | Backend | Used for | Data |
| --- | --- | --- | --- | --- |
| **Local** | `vite dev` on laptop | Local Supabase stack (Supabase CLI + Docker), local Edge Functions, local email catcher | Developer runs; unit/API/access/E2E before commit | Created and deleted per test |
| **CI (pull request)** | Built app served in the CI runner | **Fresh** local Supabase stack started in GitHub Actions, migrations applied from scratch | Full automated suite on every pull request. Starting from empty also proves the migrations work. | Created and deleted per test |
| **Preview** | Cloudflare Pages preview URL for the pull request | `invite-test` Supabase project | Logged-out preview checks in CI (`tests/preview/`, gate 14), Lighthouse CI, manual and real-device testing, nightly ZAP scan. **No automated logins:** `invite-test` has the real CAPTCHA, which stops scripts by design, so logged-in journeys run on the CI copy (local stack) and by hand on previews | Test users and synthetic data only |
| **Production** | Main domain | `invite-live` | **No automated tests.** After a release: manual read-only checks (pages load, version number, security headers). No test data created. | Real couples' data |

**Guard against touching live:** the Playwright config and test fixtures check the Supabase URL before any test runs. If it isn't the local stack or the `invite-test` project, the run stops immediately with an error. CI never has `invite-live` credentials.

**Third-party services in tests:**

| Service | Local / CI | `invite-test` |
| --- | --- | --- |
| Google login | Not used in automation (email login used instead); Google sign-in checked manually on preview | Separate Google OAuth app for test |
| Turnstile CAPTCHA | Official Cloudflare test keys (always pass / always fail) | **Real** keys (widget `guests-webapp (invite-test)`); preview checks prove a fake token is refused |
| Resend email | Stub HTTP server that records requests | Login emails: Resend's free test sender as Supabase's SMTP (delivers only to the owner's address). Invitation emails (F6): Resend test recipient addresses (e.g. `delivered@resend.dev`, `bounced@resend.dev`) |

## 7. Test data

- **Synthetic data only.** Real guest lists or real phone numbers are never used in tests, screenshots or bug reports.
- **Each test creates and deletes its own data** through the API in fixtures (setup/teardown), never depending on another test or on leftover data. Like TestNG `@BeforeMethod` / `@AfterMethod`, but as Playwright fixtures.
- **Two permanent test users per environment**, *User A* and *User B*, are created by a setup script for access-control tests. Their passwords live in GitHub Actions secrets and local `.env.test` (git-ignored).
- A nightly cleanup job deletes leftover test data older than 24 hours in `invite-test` (every test record is tagged with a run id).
- **Standard data sets** (in `tests/fixtures/data/`):

| Data set | Examples |
| --- | --- |
| Sinhala names | `සුනිල් පෙරේරා`, `නිමාලි ජයසූරිය`, names with *yansaya* and *rakaransaya*: `ශ්‍රී ප්‍රියන්ත`, `ක්‍රිෂාන්` |
| Tamil names | `சுரேஷ் குமார்`, `கார்த்திகேயன் சிவராஜா` |
| English and mixed | `Kasun Perera`, `Dr. A. B. C. Wickramasinghe-Bandaranayake` (long), `Nimali & Kasun` |
| Phone numbers | `0771234567`, `077 123 4567`, `+94771234567`, `94771234567`, `771234567` (Excel lost the 0), `0112345678` (landline), `+447911123456` (UK), invalid: `07712`, `abc`, `+94 77 123 45678`. **These may be real people's numbers: never actually send WhatsApp messages or SMS to them** (see the WhatsApp safety rule in [test-plan-v1.md](test-plan-v1.md) section 8.5). |
| Emails | Valid, invalid (`kasun@`, `@mail.com`), Resend test addresses |
| Hostile input | `<script>alert(1)</script>`, `=HYPERLINK("http://x")`, `'; drop table guests; --`, 101-character name, emoji |
| Files | Valid JPG/PNG/PDF templates (small, large, multi-page PDF), oversized 11 MB file, `.exe` renamed to `.jpg`, CSV in UTF-8 and UTF-8 BOM, XLSX with numeric phones, vCard 2.1/3.0/4.0 with multiple numbers and photos |
| Volume | Generator for 500 and 1,000 guests with mixed scripts and 5% duplicate numbers |

## 8. Automated test conventions

Full rules are in `CLAUDE.md`; summary:

- **Page Object Model** in `tests/pages/` (one class per screen).
- **Fixtures** in `tests/fixtures/` for logged-in User A and User B, and for test data creation and cleanup.
- **Locators:** `getByRole`, `getByLabel`, `getByTestId` only. No CSS or XPath selectors.
- **No `waitForTimeout`** (no fixed sleeps). Use Playwright's auto-waiting and `expect(...)` assertions that retry. Like using `WebDriverWait` everywhere, but built in.
- **Faking a server answer** (`page.route`, e.g. "the server fails"): the test must also set `test.use({ serviceWorkers: 'block' })`. The app's service worker (PWA) handles network calls, and in WebKit (the iPhone project) Playwright can't intercept calls that go through it, so the real server would answer. Found in F1b, where the fake failure was ignored on iPhone and the test account was really deleted.
- **Faking a redirect** ("the server sends the browser to another address"): WebKit can't fake a `302` answer with `route.fulfill`. Answer with a small stand-in page whose script calls `location.replace(...)` instead. Used in F1c to imitate Supabase sending the browser back from Google (`tests/e2e/google-login.spec.ts`).
- **Time limits:** a test that must log in through the screen more than once may call `test.slow()` (3x the time limit). That is not the `@slow` tag, which moves a test to the nightly run.
- **Playwright projects:** Desktop Chrome, Pixel (Android emulation), iPhone (WebKit emulation) on every pull request. Desktop Firefox and WebKit run in the nightly build.
- **Test titles start with the requirement ID** so reports map to requirements, and use tags for suites:

```ts
test('FR-12-AC1 warns about duplicate when phone formats differ @regression', async ({ guestsPage }) => {
  // ...
});
```

| Tag | Meaning | When it runs |
| --- | --- | --- |
| `@smoke` | Critical paths, fast (< 5 min) | Every pull request (CI copy). Previews get the logged-out checks in `tests/preview/` instead (gate 14) |
| `@regression` | Full functional suite | Every pull request |
| `@security` | Access, token, rate-limit, upload, header tests | Every pull request |
| `@a11y` | axe and keyboard checks | Every pull request |
| `@visual` | Screenshot comparisons | Every pull request (Chromium); nightly (all engines) |
| `@slow` | 500-guest generation, long imports | Nightly |

- **Retries:** 0 locally; 1 in CI only to *detect* flaky tests. A test that passes only on retry is marked flaky in the report and gets a defect ticket. It must be fixed (not skipped) before the next release.
- **Evidence:** Playwright HTML report, plus traces, screenshots and videos kept **on failure**, uploaded as CI artifacts for 14 days. They contain synthetic data only.
- **Visual baselines** are updated only in a pull request that says why, and the owner approves the new images.

## 9. Defect process

### 9.1 Where and how

- All defects are **GitHub Issues** using the *Bug report* template, labelled `bug`.
- **Security issues** (data leak, auth bypass, token weakness, exposed secret) are reported as a **private GitHub security advisory**, not a public issue, and labelled `security` once fixed.
- **No personal data in bug reports.** Use test data; blur or crop screenshots that show real names or numbers.

Bug report fields:

| Field | Content |
| --- | --- |
| Title | Short, specific: "Import: Excel phone 771234567 rejected as invalid" |
| Requirement / test case | `FR-14-AC3`, `TC-IMPORT-007` |
| Environment | Local / Preview URL / Production; browser and device; app version |
| Steps to reproduce | Numbered |
| Test data | Exact values used |
| Expected result | From the requirement |
| Actual result | What happened; screenshot, video or Playwright trace |
| Severity | S1–S4 (below) |
| Priority | P1–P4 (set by owner at triage) |

### 9.2 Severity

| Severity | Meaning | Examples |
| --- | --- | --- |
| **S1 Critical** | Data leak, security hole, data loss, or the main flow is blocked with no workaround | User A sees B's guests; wrong token shows data; RSVP can't be submitted; account deletion leaves data |
| **S2 Major** | A Must requirement fails; workaround is hard | Sinhala name renders broken on cards; headcount totals wrong; WhatsApp link has wrong number |
| **S3 Minor** | A requirement partly fails; easy workaround | Tamil translation missing on one button; ZIP file names lose characters |
| **S4 Trivial** | Cosmetic | Alignment off by a few pixels; typo |

**Priority** (P1 fix now → P4 fix when convenient) is set by the owner. Any S1 is automatically P1 and blocks release.

### 9.3 Lifecycle

```mermaid
stateDiagram-v2
    [*] --> New
    New --> Triaged: owner sets severity/priority
    New --> Rejected: not a bug / duplicate / cannot reproduce
    Triaged --> InProgress: fix started on bug/<issue>-name branch
    InProgress --> InReview: pull request opened (with regression test)
    InReview --> ReadyForRetest: merged and deployed to preview/test
    ReadyForRetest --> Closed: owner verifies fix
    ReadyForRetest --> Reopened: still failing
    Reopened --> InProgress
    Rejected --> [*]
    Closed --> [*]
```

Rules:
- Every fix adds or updates an **automated test that failed before the fix and passes after it**, unless the bug is only reproducible manually (then a manual test case is added).
- The fix's pull request links the issue (`Fixes #34`).
- Defects found in production get a root-cause note in the issue: why did tests miss it, and what was added.

## 10. CI quality gates

### 10.1 Pull request pipeline (GitHub Actions)

Every pull request to `main` must pass **all** gates. `main` is protected: no direct pushes, owner approval required, all checks green.

| # | Gate | Tool | Pass condition |
| --- | --- | --- | --- |
| 1 | Install | `npm ci` | Lockfile installs cleanly |
| 2 | Secret scan | gitleaks | No secrets found in the changes |
| 3 | Lint and format | ESLint, Prettier | 0 errors |
| 4 | Type-check | `tsc --noEmit` | 0 errors |
| 5 | Unit tests | Vitest, Deno test | All pass; translation keys complete for si/ta/en |
| 6 | Build | `vite build` | Succeeds; frontend bundle scan finds no secret-key patterns |
| 7 | Database checks | Fresh local Supabase + migrations | Migrations apply from scratch; **every `public` table has RLS enabled** (SQL check); **every table has a matching file in `tests/access/`** (script); `anon` has no rights on any table; **every table is linked to its owner's login with `on delete cascade`**, so deleting an account removes its rows (FR-04-AC2); **`anon` may not call any database function in `public`** (`scripts/check-db-gates.mjs`, gates A-E) |
| 8 | Access-control tests | Playwright `tests/access/` | All pass |
| 9 | API tests | Playwright `tests/api/` | All pass |
| 10 | E2E + a11y tests | Playwright `tests/e2e/` on Desktop Chrome, Pixel, iPhone | All pass; axe 0 serious/critical |
| 11 | Visual tests | Playwright `tests/visual/` | No unapproved differences |
| 12 | Dependency audit | `npm audit --audit-level=high` + Dependabot alerts | No new High/Critical vulnerabilities |
| 13 | Code quality | SonarQube Cloud quality gate | No new bugs or vulnerabilities; security hotspots reviewed; coverage on new code ≥ 80%; duplication on new code ≤ 3%. Coverage counts **logic files** (unit tests via `npm run test:coverage`); screens and files that only call Supabase are covered by Playwright and left out of the number (list and reasons: `config/coverage-scope.ts`). CI job "SonarQube Cloud scan"; required for merging after 3 green runs |
| 14 | Preview checks | Playwright `tests/preview/` (project `Preview`) against the pull request's Cloudflare preview + `invite-test`, after CI has seen that the preview serves this commit (`version.json`). Logged out only, no admin key: real security headers, public pages with the real CAPTCHA in si/ta/en, CAPTCHA enforced (missing or fake token refused), visitors can't read tables | All pass. Required for merging after 3 green runs |
| 15 | Performance budget | Lighthouse CI on preview (mobile) | RSVP page LCP ≤ 2.5 s, page weight ≤ 300 KB (excl. card), Performance score ≥ 90, Accessibility score ≥ 95 |
| 16 | Traceability check | Script | Every test title with a requirement ID matches an ID in `requirements.md`; new `tests/manual/*.md` cases are listed in `traceability.md` |

### 10.2 Nightly pipeline (against preview + `invite-test`)

- Full Playwright suite on all projects, including Desktop Firefox and WebKit.
- `@slow` tests (500-guest generation, 1,000-row import).
- OWASP ZAP baseline scan.
- Cleanup of leftover test data.
- Results are posted as a GitHub Actions summary; failures open an issue automatically.

### 10.3 Release gate

A release to production needs: all gates green on `main`, the release's test plan exit criteria met (see [test-plan-v1.md](test-plan-v1.md)), manual real-device checks done, and the owner's written go decision in the release issue.

## 11. Reporting and metrics

| Metric | Source | Target |
| --- | --- | --- |
| Requirements coverage (ACs with at least one passing test) | [traceability.md](traceability.md) | 100% of Must ACs before release |
| Automated pass rate on `main` | GitHub Actions | 100% (any failure is fixed first) |
| Flaky tests | Playwright report (passed on retry) | 0 open at release |
| Open defects by severity | GitHub Issues | 0 S1, 0 S2 at release |
| Coverage on new code (logic files, see gate 13) | SonarQube Cloud | ≥ 80% |
| Escaped defects (found in production) | Issues labelled `escaped` | Tracked; each gets a root-cause note |

## 12. Change log

| Version | Date | Change |
| --- | --- | --- |
| 0.1 | 2026-12-08 | First draft for owner review. |
| 0.2 | 2026-12-08 | Owner approved test-only tools added to the stack: gitleaks, Lighthouse CI, OWASP ZAP, k6, Vitest, Deno test. Added warning that test phone numbers may be real. |
| 0.3 | 2026-12-16 | Issue #1 Part 1b (owner decision): `invite-test` uses the real CAPTCHA, so automated tests can't log in there. Gate 14 becomes logged-out **preview checks** (`tests/preview/`) with no admin key in CI; logged-in journeys stay on the CI copy and are checked by hand on previews. Preview environment, Turnstile and Resend rows updated. Every browser test now also fails on a security-policy (CSP) violation, because the local copy sends the same headers as Cloudflare. |
| 0.4 | 2026-12-17 | Issue #1 Part 1b (owner decision): gate 13 SonarQube Cloud scan added to CI. The 80% coverage rule counts logic files only (unit tests); screens and Supabase-calling files are covered by Playwright and left out of the number. Required for merging after 3 green runs. |
| 0.5 | 2026-12-18 | Issue #2 (F1b delete account): gate 7 also fails when a table isn't deleted together with its owner's login (gate D). Edge Function unit tests (Deno, `npm run test:functions`) run in CI gate 5; their coverage goes to SonarQube like the app's (logic files only: each function's `index.ts` wiring is covered by Playwright). The CI copy of Supabase now runs the Edge Functions. Section 8: tests that fake a server answer block the service worker; `test.slow()` for multi-login tests. |
| 0.6 | 2026-12-22 | Issue #2 (F1c Google login): section 8 adds how to fake a redirect in WebKit (stand-in page with a script). Google login stays out of automation (section 3): browser tests stop at Supabase's sign-in address and imitate the way back. |
| 0.7 | 2026-12-22 | Issue #4 (F3a guest list): gate 7 also fails when `anon` may call a database function (gate E). |
| 0.8 | 2026-12-29 | Issue #5 (F4a paste import): new section 4 row "Performance (big lists)": timed tests on an imitated mid-range phone with a calibrated CPU slowdown. |
| 0.9 | 2026-12-30 | Issue #5 (F4b file import): section 3 Unit row: unit tests that read test files from disk live in `tests/unit/` (files in `tests/fixtures/files/`). |
