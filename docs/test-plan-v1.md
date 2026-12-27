# Test Plan: Release v1.0

| Item | Value |
| --- | --- |
| Document | Test plan for release v1.0 |
| Version | 0.3 |
| Date | 2026-12-26 |
| Status | Reviewed by owner (approval table in section 12 still to be signed) |
| Related docs | [requirements.md](requirements.md), [architecture.md](architecture.md), [test-strategy.md](test-strategy.md), [traceability.md](traceability.md), [../tests/manual/README.md](../tests/manual/README.md) |

---

## 1. Purpose

This plan describes how release **v1.0** is tested: what is in and out of scope, when testing starts and ends, the main risks, and the devices and browsers used. General rules (test levels, tools, environments, defect process, CI gates) are in [test-strategy.md](test-strategy.md) and are not repeated here.

## 2. Scope

### 2.1 Features in scope

All v1 functional requirements **FR-01 to FR-34** and non-functional requirements **NFR-01 to NFR-15** from [requirements.md](requirements.md).

| Feature | Requirements | Manual test file | Test case prefix | Main risks to focus on |
| --- | --- | --- | --- | --- |
| F1 Accounts | FR-01 to FR-04 | `tests/manual/accounts.md` | `TC-ACCOUNT-` | Session left behind after logout; account deletion leaving data or files; email enumeration on login/reset |
| F2 Events | FR-05 to FR-07 | `tests/manual/events.md` | `TC-EVENT-` | Event delete removing guests by mistake; edits not reflected on RSVP pages; unsafe map links |
| F3 Guests | FR-08 to FR-12 | `tests/manual/guests.md` | `TC-GUEST-` | Phone normalisation errors (`07X`, `+94`, Excel-stripped zero, overseas); duplicate merge losing data; household main-contact rules; greeting override overwritten by bulk action |
| F4 Import | FR-13 to FR-17 | `tests/manual/import.md` | `TC-IMPORT-` | Broken Sinhala/Tamil text from file encoding; bad file types; contributors seeing the couple's list; spam via add-guests link |
| F5 Cards | FR-18 to FR-24 | `tests/manual/cards.md` | `TC-CARD-` | Wrong Sinhala/Tamil letter shaping; long names overflowing; preview ≠ output; phone crashes with 500 guests; ZIP file names |
| F6 Sending | FR-25 to FR-28 | `tests/manual/sending.md` | `TC-SEND-` | Wrong number or text in `wa.me` link; queue losing its place; emails in spam; "Opened" counted from link-preview bots |
| F7 RSVP | FR-29 to FR-32 | `tests/manual/rsvp.md` | `TC-RSVP-` | Token guessing or leaks; seeing other guests' data; guest name in link preview; deadline not enforced; calendar time zone wrong |
| F8 Headcount | FR-33 to FR-34 | `tests/manual/headcount.md` | `TC-HEADCOUNT-` | Totals not matching individual replies; households double-counted; CSV injection; Sinhala/Tamil broken in Excel |
| Security and privacy | NFR-01 to NFR-07 | `tests/manual/security.md` | `TC-SEC-` | Cross-account data access; secrets in bundle; missing rate limits/CAPTCHA; upload abuse; retention job deleting the wrong data |
| Performance | NFR-08, NFR-09 | `tests/manual/performance.md` | `TC-PERF-` | Slow RSVP page on 4G; card generation crash on low-end phones |
| Languages | NFR-10 | `tests/manual/languages.md` | `TC-I18N-` | Missing translations; wrong date formats; poor translation quality |
| Mobile, PWA, compatibility | NFR-11, NFR-14 | `tests/manual/mobile-pwa.md` | `TC-PWA-`, `TC-COMPAT-` | Layout breaking at 360 px; install not offered; iPhone Safari differences |
| Accessibility | NFR-12 | `tests/manual/accessibility.md` | `TC-A11Y-` | Keyboard traps in the card designer; unlabelled form fields; poor contrast on card-themed pages |
| Reliability, testability | NFR-13, NFR-15 | `tests/manual/reliability.md` | `TC-REL-` | Data lost when connection drops mid-save |

### 2.2 Test types in scope

Functional, access control, public-link security, abuse protection, upload security, web security headers, secrets and logging, dependency audit, privacy and retention, visual, localisation, accessibility, web performance, card-generation performance, one-off load test, compatibility, PWA, email, exploratory, and UAT, as defined in [test-strategy.md](test-strategy.md) section 4.

## 3. Out of scope

| Item | Reason |
| --- | --- |
| SMS, seating plans, QR check-in, gift log, other event types, payments | Not in v1 (requirements section 7). |
| Native Android/iOS store apps | v1 is a PWA only. |
| WhatsApp Business API | Not used (security rule 8). |
| Testing inside third-party systems: Google sign-in pages, WhatsApp app internals, Resend's delivery network, Supabase and Cloudflare platforms | Owned by those providers. We test **our use** of them (correct links, correct API calls, correct handling of their responses). |
| Browsers and OS versions outside the matrix (section 8), e.g. Internet Explorer, iOS 15 and older, Android 9 and older | Below supported versions (NFR-14). |
| Languages other than Sinhala, Tamil and English | Not in v1. |
| Load above NFR-09 targets (200 RSVPs per minute) | Beyond expected v1 traffic. |
| External penetration test by a security firm | Not budgeted for v1. **Recommended** before large-scale marketing (risk R-01). |
| Print shops printing the PDF cards | Out of our control; PDF zoom and on-screen quality are checked instead. |

## 4. Approach summary

1. **Per feature (in build order F1 → F8):** each feature is built on its own branch with unit, API, access-control, E2E and visual tests plus manual test cases in the same pull request. The owner reviews the code, the manual cases and the green automated checks, then merges. **Owner decision 2026-12-26:** from F3b on, manual cases are **written** per pull request but **run** together in the system test cycle (step 2), not before each merge. (The F1 and F2 cases, and TC-GUEST-002, 007 and 011, were run per pull request before this decision.) Risk R-16.
2. **System test cycle:** once all features are merged, a full regression is run: the automated suite on all Playwright projects plus the manual test cases on Tier 1 devices (all *High* cases, and enough of the rest to meet X-02), with end-to-end scenarios across features (section 4.1). For features merged after 2026-12-26 this is the **first** run of their manual cases, so time for fixing what it finds is planned here.
3. **Hardening:** security checks (full access-control suite, ZAP scan, header check, bundle secret scan, token tests), load test with k6, performance on real devices, accessibility (manual screen reader passes), native-speaker language review.
4. **UAT:** 2–3 real couples or family members use the preview deployment with **made-up** guest lists of 50–100 guests for at least 3 days, following a short guide. Feedback is logged as issues.
5. **Release:** exit criteria (section 6) checked, owner signs off, deploy to production, manual read-only checks on production.

### 4.1 End-to-end scenarios for the system test cycle

| ID | Scenario | Requirements touched |
| --- | --- | --- |
| E2E-01 | Couple signs up with email, creates wedding and homecoming, imports 150 guests from XLSX (Sinhala/Tamil/English, 10 duplicates), groups households, sets greetings, uploads a PNG card, generates cards, sends 20 via WhatsApp queue and 10 via email, 15 guests RSVP, headcount exported. | FR-02, 05, 08–12, 14, 18–28, 29–34 |
| E2E-02 | Couple signs up with Google, uses a 3-page PDF card, Tamil event language, generates 300 cards on a real mid-range Android phone, downloads ZIP. | FR-01, 18–24, NFR-08 |
| E2E-03 | Two family contributors add 80 guests through two add-guests links (with overlapping numbers); couple reviews, merges and approves; one link is revoked and then tested. | FR-12, 17 |
| E2E-04 | Guest invited to both events opens RSVP on iPhone, replies yes to the wedding and no to the homecoming, adds to calendar, changes answer, then the deadline passes and the form locks. | FR-29–32 |
| E2E-05 | Couple deletes the account; old RSVP and add-guests links show "no longer valid"; storage files are gone; confirmation email received. | FR-04, NFR-04 |
| E2E-06 | User A tries to reach User B's events, guests, cards and files by changing ids in URLs and API calls. | NFR-01, NFR-06 |

## 5. Entry criteria

### 5.1 To start testing a feature (per pull request)

- Requirements for the feature are reviewed and approved (no open questions affecting it).
- The pull request builds, and all CI gates in [test-strategy.md](test-strategy.md) section 10.1 are green.
- Manual test cases for the feature exist in `tests/manual/<feature>.md` and are listed in [traceability.md](traceability.md).
- The preview deployment is available and points to `invite-test`.
- Required test data and test accounts exist (section 9).

### 5.2 To start the system test cycle

- All v1 features (F1–F8) are merged to `main`.
- No open S1 defects; open S2 defects are known and listed.
- Full automated suite green on `main`.
- Tier 1 real devices available and charged, with WhatsApp installed.

### 5.3 To start UAT

- System test cycle complete with no open S1/S2 defects.
- All three languages translated (native-speaker review may still be in progress).
- UAT guide and feedback form ready; UAT users told to use made-up guest data only.

## 6. Exit criteria (release v1.0 can ship when)

| # | Criterion |
| --- | --- |
| X-01 | 100% of **Must** acceptance criteria have at least one test that has been executed, and all of those tests pass ([traceability.md](traceability.md) shows no gaps). |
| X-02 | 100% of **High** priority manual test cases executed on all Tier 1 devices; ≥ 95% of all manual test cases executed; all executed cases passed or have an accepted defect. |
| X-03 | **0 open S1 and 0 open S2 defects.** Open S3/S4 defects are listed in the release notes with the owner's acceptance. |
| X-04 | Every table and storage bucket has passing access-control tests (A vs B, all four operations). Every public endpoint has a passing wrong-token test. |
| X-05 | No High/Critical dependency vulnerabilities; gitleaks clean; ZAP baseline scan has no High findings; security headers present on production build. |
| X-06 | SonarQube Cloud quality gate passed on `main`. |
| X-07 | Performance targets from NFR-08 met on the reference mid-range Android phone; k6 load test meets NFR-09. |
| X-08 | axe: 0 serious/critical issues on all pages; manual TalkBack and VoiceOver passes on the RSVP page and main couple flow done with no blocking issues. |
| X-09 | Native Sinhala and Tamil speakers have approved the translations and the card name rendering samples. |
| X-10 | 0 open flaky tests. |
| X-11 | UAT completed; all UAT issues triaged; no S1/S2 open. |
| X-12 | Privacy policy page published; retention job tested on `invite-test` (time-simulated); account deletion tested end to end. |
| X-13 | `invite-live` configured and reviewed: RLS on all tables, Turnstile live keys, Resend domain verified (SPF/DKIM/DMARC), backups on, Auth rate limits and CAPTCHA on. |
| X-14 | Owner's written go decision recorded in the release issue. |

### 6.1 Suspension and resumption

Testing on a build is **suspended** when:
- an S1 defect blocks a main flow (login, guest list, card generation or RSVP), or
- the preview environment or `invite-test` is unavailable or misconfigured (e.g. points to the wrong project), or
- more than 20% of automated tests fail for one root cause.

Testing **resumes** when the blocking issue is fixed and verified, and the affected tests are re-run from the start of the affected feature.

## 7. Risks

Likelihood (L) and Impact (I): High / Medium / Low.

| ID | Risk | L | I | Mitigation |
| --- | --- | --- | --- | --- |
| R-01 | **Data leak between couples** through a missing or wrong RLS policy, or an Edge Function bug using the service role | M | H | RLS + access tests required for every table (CI gates 7–8); composite foreign keys; public functions query by token only; security review of every auth/RLS/Edge Function change; consider an external penetration test before large-scale launch. |
| R-02 | **Sinhala/Tamil names rendered wrongly** on cards (broken vowel signs/conjuncts) on some browsers | M | H | Bundled Noto fonts; canvas rendering (AD-02); visual baselines per language; manual check on Tier 1 devices; native-speaker sign-off (X-09). |
| R-03 | **WhatsApp behaviour varies** (Android vs iPhone, WhatsApp vs WhatsApp Business, number formats) | H | M | Manual tests on Tier 1 phones using the owner's own number and one helper's number; WhatsApp Business checked only if a helper has it (residual risk accepted); automated checks of exact `wa.me` URLs; clear fallback to share button. |
| R-15 | **A test message reaches a real stranger** because a made-up test number belongs to someone | M | M | WhatsApp safety rule (section 8.5): press Send only for the owner's or helper's number; automated tests never open WhatsApp. |
| R-04 | **Card generation crashes** on low-end Android with 300–500 guests | M | H | One card at a time with memory release and resume; real-device tests on the low-end reference phone; guidance to use a computer for large lists. |
| R-05 | **Emails land in spam** | M | M | SPF/DKIM/DMARC; plain content; manual inbox checks in Gmail and Outlook; WhatsApp remains the main channel. |
| R-06 | **Abuse of public pages** (spam RSVPs, add-guests flooding, token guessing) | M | M | Rate limits + Turnstile; ≥ 128-bit tokens; API tests for limits and wrong tokens; load test. |
| R-07 | **Personal data in logs, error reports, screenshots or bug reports** | M | H | Logging rules; Sentry scrubbing; synthetic test data only; log-content checks in API tests; bug report rule (no real data). |
| R-08 | **Phone number edge cases** (Excel-stripped zero, spaces, landlines, overseas relatives) cause missed duplicates or wrong WhatsApp numbers | H | M | libphonenumber-js; extensive unit test data set; import preview showing problems before save. |
| R-09 | **Tests accidentally run against live** | L | H | URL guard in Playwright config; no live credentials in CI; separate Supabase projects. |
| R-10 | **Emulation gives false confidence** (Playwright's iPhone project uses WebKit, not real Safari) | H | M | Real-device manual testing on Tier 1 iPhone and Android before release (X-02). |
| R-11 | **Free-tier limits hit** during testing or launch (storage, email, function calls) | M | M | Monitor usage dashboards; cleanup job for test data; plan upgrade before launch. |
| R-12 | **Owner is the only manual tester** (limited time, single point of failure) | H | M | Prioritise High cases; automate everything automatable; UAT users add coverage; risk-based ordering in this plan. |
| R-13 | **Translation quality** too literal or culturally wrong for wedding wording | M | M | Native-speaker review of all wedding wording and greetings (X-09). |
| R-16 | **Problems that only manual tests find are found late** (owner decision 2026-12-26: from F3b on, manual cases run in the system test cycle instead of before each merge), e.g. a real-phone layout or wording problem copied into later features | M | M | Every acceptance criterion that can be automated is (Playwright on Desktop Chrome, Pixel and iPhone, axe in si/ta/en); Claude checks new screens at 360 px with screenshots before handing over; manual cases are still written and reviewed with each feature, so the cycle has a ready list; time for fixes is planned in the system test cycle; any feature can still get an early manual run if the owner wants one. |
| R-14 | **Third-party changes** (WhatsApp `wa.me` rules, browser API changes such as Web Share or Contact Picker) | L | M | Nightly runs on latest browsers; feature detection with fallbacks; real-device checks each release. |

## 8. Device and browser matrix

Chosen for the Sri Lankan market, where most users are on **Android**, often mid-range or budget Samsung and Xiaomi/Redmi phones, with a smaller share on iPhone. Guests open RSVP links mostly from WhatsApp on their phones; couples may also use a computer for imports and card design.

**Tier 1** = full manual regression (all High cases) + automation. **Tier 2** = smoke test (main flows) each release. **Automated** = Playwright projects in CI.

### 8.1 Automated (Playwright projects)

| Project | Engine | Viewport | When |
| --- | --- | --- | --- |
| Desktop Chrome | Chromium | 1366 × 768 | Every pull request |
| Pixel (Android emulation) | Chromium | Pixel 7 (412 × 915) | Every pull request |
| iPhone (iOS emulation) | WebKit | iPhone 13 (390 × 844) | Every pull request |
| Desktop Firefox | Firefox | 1366 × 768 | Nightly |
| Desktop WebKit | WebKit | 1366 × 768 | Nightly |
| Small Android (custom) | Chromium | 360 × 800 | Nightly (layout and `@visual` checks for the smallest supported width) |

### 8.2 Real devices (manual)

| Tier | Device (or equivalent) | OS | Browser(s) | Why |
| --- | --- | --- | --- | --- |
| 1 | Mid-range Samsung (Galaxy A15/A25 class) **reference phone for NFR-08** | Android 14+ | Chrome, Samsung Internet | Most common phone type in Sri Lanka; performance reference |
| 1 | Budget Xiaomi/Redmi (Redmi A-series or Note class, 3–4 GB RAM) | Android 13+ | Chrome | Low-memory card generation; common budget phone |
| 1 | iPhone (iPhone 11 or newer) | Latest iOS | Safari | iPhone users; Safari differences; VoiceOver |
| 2 | Older iPhone | iOS 16 (oldest supported) | Safari | Minimum supported version (NFR-14) |
| 2 | Any Android | Android 10–12 | Chrome | Older Android still in use |
| 2 | iPhone | Latest iOS | Chrome for iOS | Uses Safari's engine underneath but different UI |
| 1 | Windows laptop | Windows 10/11 | Chrome, Edge | Couples doing imports and card design on a computer |
| 2 | Windows laptop | Windows 10/11 | Firefox | Supported browser |
| 2 | Mac | Latest macOS | Safari | Supported browser |
| 2 | Tablet (Android or iPad) | Latest | Default browser | Layout at tablet size |

### 8.3 Feature-to-platform checks

Some features depend on what the phone or browser supports. Expected behaviour per platform:

| Feature | Chrome Android | Samsung Internet | Safari iPhone | Desktop Chrome/Edge | Desktop Firefox | Desktop Safari |
| --- | --- | --- | --- | --- | --- | --- |
| Contact picker (FR-16) | ✅ Shown and works | ⚠️ Hidden if unsupported; `.vcf` suggested | ⚠️ Hidden; `.vcf` suggested | ⚠️ Hidden | ⚠️ Hidden | ⚠️ Hidden |
| Share card image (FR-26) | ✅ File share | ✅ File share (verify) | ✅ File share | ⚠️ Varies by OS: file share or fallback | ⚠️ Fallback (text/link or download) | ✅ / ⚠️ Verify |
| `wa.me` WhatsApp link (FR-25) | ✅ Opens app | ✅ Opens app | ✅ Opens app | ✅ Opens WhatsApp Desktop/Web page | ✅ Same | ✅ Same |
| PWA install (NFR-11) | ✅ Install prompt | ✅ Add to Home | ✅ Share → Add to Home Screen | ✅ Install icon | ⚠️ Not supported (app still works in browser) | ✅ Add to Dock |
| `.ics` calendar (FR-32) | ✅ Download/open | ✅ | ✅ Opens Calendar | ✅ | ✅ | ✅ |
| Screen reader (NFR-12) | TalkBack (Tier 1) | n/a | VoiceOver (Tier 1) | NVDA (Tier 2) | n/a | n/a |

✅ = expected to work and must be tested. ⚠️ = limited support: test that the **fallback** works and nothing breaks.

### 8.4 Network conditions

| Condition | How | Used for |
| --- | --- | --- |
| Good Wi-Fi | Normal | Functional testing |
| 4G (throttled) | Lighthouse CI profile; Chrome DevTools throttling on real device | NFR-08 performance |
| Slow 3G / flaky | DevTools throttling | Error handling, save retries (NFR-13) |
| Offline | Airplane mode / Playwright `setOffline` | Offline message (NFR-11) |

### 8.5 Messaging and email clients

| Client | Platforms | Checks |
| --- | --- | --- |
| WhatsApp | Android, iPhone | `wa.me` opens correct chat with correct text; link preview shows title and couple names, no guest name |
| WhatsApp Business *(optional, Tier 2)* | Android | Same as above; check which app opens when both are installed. Only if a helper with WhatsApp Business is available. |

> **WhatsApp safety rule for manual testing:** made-up test numbers (e.g. `0771234567`) may belong to **real people**. In WhatsApp, press **Send** only when the chat is the owner's own number ("Message yourself") or the agreed helper's number. For any other test guest, check that WhatsApp opened the right number and text, then go back **without sending**.
| Gmail (app and web) | Android, web | Email arrives in Inbox (not Spam), Sinhala/Tamil text correct, card visible, links work |
| Outlook (app and web) | Android/iPhone, web | Same as Gmail |
| Viber / Messenger (via share sheet) | Android | Card image and text shared correctly (Tier 2) |

## 9. Test accounts and resources needed (owner to prepare)

Exact setup steps will be given when each one is needed. **Never paste passwords or keys into chat**; they go into GitHub Actions secrets or local git-ignored `.env.test` files.

| Resource | Purpose |
| --- | --- |
| Separate Google account for testing | Google sign-in on preview (manual) |
| Two email inboxes: one Gmail, one Outlook | Email delivery and sign-up confirmation checks |
| Owner's own phone with WhatsApp | Sending tests to the owner's **own number** (WhatsApp opens the "Message yourself" chat) |
| One helper who agrees to receive test messages (e.g. spouse, friend), with WhatsApp | Seeing what a guest receives: message text, RSVP link, link preview, shared card image |
| *(Optional)* A helper who already uses WhatsApp Business | "Which app opens" check when both apps are installed (Tier 2) |
| Tier 1 devices from section 8.2 | Real-device testing |
| Sinhala and Tamil native-speaker reviewers | Translation and card rendering sign-off |
| 2–3 UAT users | User acceptance testing |

## 10. Deliverables

| Deliverable | Location |
| --- | --- |
| Manual test cases | `tests/manual/<feature>.md` |
| Automated tests | `tests/e2e/`, `tests/api/`, `tests/access/`, `tests/visual/`, unit tests next to code |
| Traceability matrix | [traceability.md](traceability.md) |
| CI test reports | GitHub Actions artifacts (Playwright HTML report, Lighthouse, ZAP, SonarQube) |
| Defect reports | GitHub Issues (security issues as private advisories) |
| Test summary report | Section in the release issue: what was tested, results against exit criteria, open defects, known limitations, go/no-go |

## 11. Schedule

Dates are set by the owner when development starts. Phases run in this order:

| Phase | Ends when |
| --- | --- |
| Feature testing F1 → F8 (per pull request) | Each feature merged with its automated tests green and its manual cases written and reviewed (from F3b on they are run in the system test cycle, owner decision 2026-12-26) |
| System test cycle | All E2E scenarios (section 4.1) and the manual cases on Tier 1 done (X-02); entry criteria for UAT met |
| Hardening (security, performance, accessibility, language review) | X-04 to X-10 met |
| UAT (minimum 3 days) | X-11 met |
| Release readiness review | All exit criteria met; owner go decision (X-14) |

## 12. Approval

| Role | Name | Decision | Date |
| --- | --- | --- | --- |
| Owner / QA lead | | | |

## 13. Change log

| Version | Date | Change |
| --- | --- | --- |
| 0.1 | 2026-12-08 | First draft for owner review. |
| 0.2 | 2026-12-08 | Owner review: device list OK. Test SIMs not practical: WhatsApp tests use owner's own number + one helper; WhatsApp Business optional; WhatsApp safety rule and risk R-15 added. |
| 0.3 | 2026-12-26 | Owner decision (issue #4, F3b): from F3b on, manual test cases are written and reviewed with each feature but run together in the system test cycle, not before each merge. Sections 4 and 11 updated; risk R-16 added. |
