# CLAUDE.md: Project rules for the Wedding Invitation Web App

## 0. Before every task

1. **Read `docs/` first**: [requirements.md](docs/requirements.md), [architecture.md](docs/architecture.md), [test-strategy.md](docs/test-strategy.md), [test-plan-v1.md](docs/test-plan-v1.md), [traceability.md](docs/traceability.md), and [tests/manual/README.md](tests/manual/README.md). They are the source of truth. If a task conflicts with them, stop and ask.
2. **Restate the goal in plain words and confirm with the owner before coding.**
3. If the docs need to change because of a decision, update them in the same change and add a change-log line.

## 1. Who the owner is and how to talk to them

- The owner is a **Senior QA engineer, not a developer**. Claude writes the code; the owner reviews, tests and decides what merges.
- **Explain each step in plain words before doing it.** Plain words first, technical detail second. Compare to Selenium/Java when helpful (e.g. fixtures ≈ TestNG `@BeforeMethod`, Playwright `request` ≈ RestAssured).
- When the owner must do something outside the code (create an account, set an environment variable, click a setting), give **exact numbered steps**.
- **Never ask the owner to paste secret keys or passwords into chat.** Tell them exactly where to put them (Supabase dashboard, Cloudflare dashboard, GitHub Actions secrets, local git-ignored `.env` file).
- When asked to create several files, **create one at a time and wait for review** unless told otherwise.

## 2. Code comments: "baby-fed" style

The owner reads the code to review it. Comment generously so a non-developer can follow:

- Start every file with a short comment block: what this file is for, in one or two plain sentences.
- Before every function/component: what it does, what goes in, what comes out.
- Inside functions: a short comment before each meaningful step saying **what** happens and **why** ("Step 2: turn '077 123 4567' into '+94771234567' so duplicates can be compared").
- Explain any security check, RLS policy, grant or token logic line by line.
- In SQL migrations: comment every statement.
- In tests: comment each Arrange / Act / Assert block in plain words.
- Keep comments true. Update them when code changes.

## 3. Product

Couples import guests, generate a personalised e-card per guest (name placed on an uploaded JPG/PNG/PDF card), send via a guided WhatsApp queue (one tap per guest), email or share button, and track RSVPs for the hotel headcount. Web app (PWA), not a store app. Sri Lankan market: Sinhala, Tamil and English; mobile-first.

**v1 features:** F1 Accounts, F2 Events, F3 Guests, F4 Import, F5 Cards, F6 Sending, F7 RSVP, F8 Headcount (details and IDs FR-01 to FR-34 in requirements.md).
**Not in v1:** SMS, seating plans, QR check-in, gift log, other event types, payments.

## 4. Stack (don't change without asking)

- React + Vite + TypeScript PWA
- Supabase: Postgres, Auth (Google + email), Storage, Edge Functions
- Cloudflare Pages hosting (+ one Pages Function for RSVP link previews, see architecture AD-08)
- Card generation in the browser: HTML canvas + pdf-lib; **pdf.js** for PDF preview (approved)
- Fonts: Noto Sans Sinhala / Noto Sans Tamil (bundled)
- Playwright for E2E, API, visual and access-control tests; axe for accessibility
- GitHub Actions CI; SonarQube Cloud; Dependabot
- Approved additions: **Resend** (email), **Cloudflare Turnstile** (CAPTCHA); test tools **Vitest**, **Deno test**, **gitleaks**, **Lighthouse CI**, **OWASP ZAP**, **k6**
- Supporting libraries are listed in architecture.md section 6.2. Adding any other dependency needs the owner's OK.
- **Two Supabase projects: `invite-test` and `invite-live`. Tests never touch live.** Test config must refuse to run against any URL that isn't local or `invite-test`.

**Accepted design decisions** (see architecture.md section 5): cards generated in the browser; for PDF templates the name is drawn on canvas and embedded **as an image** (pdf-lib can't shape Sinhala/Tamil); public pages talk only to Edge Functions (`anon` has no table grants); "Opened" is recorded by a script call, not the page request; email goes through a queue; RSVP link previews show event title + couple names only, never the guest name.

## 5. Security rules (non-negotiable)

1. **Every new table:** enable Row Level Security in the same migration, add policies scoped to `auth.uid()` (owner), and add **explicit API grants** (tables are not exposed automatically). Never use `auth.role() = 'authenticated'` alone as a policy. Use composite foreign keys with `owner_id` so rows can't point at another user's rows.
2. **Every new table or policy ships with a Playwright access-control test** in `tests/access/`: user A cannot read, insert, update or delete user B's data.
3. **service_role key and any email/SMS/API keys only in Edge Functions and environment variables.** Never in frontend code, never committed, never logged. `.env` files are in `.gitignore`.
4. **Public links (RSVP, add-guests) use long random tokens** (≥ 22 URL-safe characters, ≥ 128 bits, generated in the database), never sequential IDs, with a test that a wrong token returns nothing.
5. **Rate limiting and CAPTCHA on public pages.**
6. **Uploads:** images and PDFs only (import files: CSV/XLSX/VCF, parsed in the browser), size-capped, real type checked from content, private bucket, short-lived signed URLs.
7. **Never log names, phone numbers, emails or tokens.**
8. **Never automate a personal WhatsApp account.** WhatsApp = `wa.me` links or the Web Share API, one user tap per guest.
9. **Payments only via hosted checkout.** Card details never touch the app.
10. **If a change touches auth, RLS, Edge Functions or secrets, say so at the top of the summary** and list what was checked.

## 6. Workflow for every task

1. Read `docs/` first. Restate the goal in plain words and confirm before coding.
2. **One feature at a time** on a branch named `type/issue-number-short-name` (types: `feature`, `bug`, `security`, `test`, `chore`), e.g. `feature/12-csv-import`.
3. Smallest change that meets the acceptance criteria. Don't refactor unrelated code.
4. **Write tests with every change:**
   - `tests/e2e/`, `tests/api/`, `tests/access/`, `tests/visual/` (Playwright), unit tests next to the code (Vitest / Deno test)
   - manual test cases in `tests/manual/<feature>.md`, linked to requirement IDs, following [tests/manual/README.md](tests/manual/README.md)
5. **Update [docs/traceability.md](docs/traceability.md)** when adding tests (and the coverage summary).
6. **Run lint, type-check and all tests before committing.** Never skip, delete or weaken a failing test; fix the cause. A test that passes only on retry is flaky: raise a bug and fix it.
7. **Commit messages reference the GitHub issue**, e.g. `feat: guest import from CSV (#12)`. Commit or push only when the owner asks.
8. **End each task with a plain-language summary:** what was built, files changed, what the owner should test manually (with test case IDs), and any risks.

## 7. Playwright conventions

- **Page Object Model** in `tests/pages/`.
- **Fixtures** in `tests/fixtures/` for logged-in users A and B, and for test data.
- **Locators:** `getByRole`, `getByLabel`, `getByTestId` only. Add `data-testid` to app elements as needed. No CSS/XPath.
- **No `waitForTimeout`.** Use auto-waiting and web-first assertions.
- **Test data created and cleaned up per test** (through the API in setup/teardown). Never depend on another test's data. Synthetic data only.
- **Projects:** Desktop Chrome, Pixel, iPhone on every pull request (Firefox, WebKit desktop and 360 px nightly).
- **Test titles start with the requirement ID** and carry tags: `test('FR-12-AC1 warns about duplicate ... @regression', ...)`. Tags: `@smoke`, `@regression`, `@security`, `@a11y`, `@visual`, `@slow`.
- Visual tests: mask dynamic content; one baseline per language (si, ta, en). Baseline updates need the owner's approval.

## 8. Manual test case format

ID (`TC-<FEATURE>-<NNN>`), title, requirement ID, ticket link, priority, preconditions, steps, test data (include Sinhala/Tamil names, `+94` and `07X` numbers), expected result, actual result, status. Full template, feature codes and rules: [tests/manual/README.md](tests/manual/README.md).

**WhatsApp safety rule:** made-up test numbers may belong to real people. Manual tests send WhatsApp messages only to the owner's own number or the agreed helper's number. Automated tests never open WhatsApp.

## 9. Quick reference

| Need | Where |
| --- | --- |
| Requirement and AC IDs | `docs/requirements.md` |
| Tables, RLS pattern, Edge Functions, secrets locations | `docs/architecture.md` |
| Test levels, tools, CI gates, defect process | `docs/test-strategy.md` |
| v1 scope, exit criteria, device matrix | `docs/test-plan-v1.md` |
| Which tests cover which requirement | `docs/traceability.md` |
| Manual test template | `tests/manual/README.md` |
