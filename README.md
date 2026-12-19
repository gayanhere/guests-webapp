# Wedding Invitations (Sri Lanka)

A web app (PWA) where couples import guests, generate a personalised e-card per guest, send through a guided WhatsApp queue, email or share button, and track RSVPs for the hotel headcount. Sinhala, Tamil and English.

**Start here:** the project documents are in [docs/](docs/) and the rules for working on the project are in [CLAUDE.md](CLAUDE.md). For a jargon-free overview read [docs/plain-guide.md](docs/plain-guide.md); open risks and reminders are in [docs/risks.md](docs/risks.md).

## What you need on your computer

| Tool | Why | Check it's installed |
| --- | --- | --- |
| Node.js 24 or newer (project uses 26, see `.nvmrc`) | Runs the build tools and tests | `node --version` |
| Git | Version control | `git --version` |
| Docker Desktop | Runs a private copy of Supabase on your computer | `docker --version` |
| Deno 2 (project uses 2.9.9, see `.dvmrc`). Install: `winget install DenoLand.Deno` | Runs the Edge Functions' unit tests (`npm run test:functions`) | `deno --version` |

## First-time setup

```bash
# 1. Install the project's libraries (into node_modules/, which Git ignores)
npm ci

# 2. Download Playwright's test browsers (Chromium and WebKit)
npx playwright install chromium webkit

# 3. Start Docker Desktop, then start the local Supabase (first time: a few minutes of downloads).
#    This also writes the git-ignored settings files .env.local (app) and .env.test (tests).
npm run db:start
```

## Local Supabase (database, login, fake inbox)

The app talks to a **private copy of Supabase running in Docker on your computer**. Nothing here touches the cloud projects.

| Command | What it does |
| --- | --- |
| `npm run db:start` | Starts the local Supabase and writes `.env.local` and `.env.test` |
| `npm run db:env` | Only re-writes `.env.local` and `.env.test` (Supabase already running) |
| `npm run db:reset` | Wipes the local database and rebuilds it from `supabase/migrations/` |
| `npm run db:stop` | Stops the local Supabase (data is kept for next time) |
| `npm run db:check` | Database safety checks: RLS on every table, an access test for every table, no rights for not-logged-in visitors |

| Address | What it is |
| --- | --- |
| http://127.0.0.1:54323 | **Supabase Studio**: look inside the database (tables, users) |
| http://127.0.0.1:54324 | **Mailpit**: the fake inbox. Every email the app "sends" lands here; no real email is sent |
| http://127.0.0.1:54321 | The Supabase API the app talks to |

The CAPTCHA uses Cloudflare's public **test keys** locally: the box says "Testing only" and always passes.

## Everyday commands

| Command | What it does |
| --- | --- |
| `npm run dev` | Starts the app on your computer at http://localhost:5173 and reloads it as code changes. Add `-- --host` to open it from a phone on the same Wi-Fi. |
| `npm run build` | Packs the app into `dist/`, exactly as it would go live |
| `npm run preview` | Serves the built app from `dist/` at http://localhost:4173 |
| `npm run lint` | Checks the code for likely bugs and project-rule breaks (ESLint) |
| `npm run format` | Tidies the code formatting (Prettier). `format:check` only checks |
| `npm run typecheck` | Checks TypeScript types |
| `npm run test:unit` | Runs the unit tests (Vitest, files ending in `.test.ts`) |
| `npm run test:functions` | Edge Function unit tests and type-check (Deno, files ending in `_test.ts` in `supabase/functions/`) |
| `npm run test:coverage` | Unit tests plus a coverage report: which lines of the logic files they ran. Open `coverage/index.html` to click through it |
| `npm run test:e2e` | Runs the Playwright tests (files ending in `.spec.ts`): API and access-control tests once, screen tests on Desktop Chrome, Pixel and iPhone. Needs the local Supabase running |
| `npm test` | Unit tests, then Playwright tests |
| `npm run check` | Lint + format check + type-check + unit tests + Edge Function tests (quick check before committing) |
| `npx playwright show-report` | Opens the last Playwright HTML report |
| `npx playwright test --ui` | Opens Playwright's visual test runner (good for watching tests step by step) |
| `npm run icons` | Re-creates the app icons from the design in `scripts/generate-icons.mjs` |

## Cloud test setup and preview links

- **Every pull request gets its own test address** from Cloudflare Pages: `https://<branch>.guests-webapp.pages.dev` (e.g. branch `chore/1-cloud-setup` → `chore-1-cloud-setup.guests-webapp.pages.dev`). Open it on a phone to test. It uses the `invite-test` Supabase project (synthetic data only) and the **real** CAPTCHA.
- `https://guests-webapp.pages.dev` (no branch in front) is the future **live** address. Its automatic updates stay off until go-live, and tests refuse to run against it.
- **Emails on preview links** (sign-up confirmation, password reset) only reach the owner's own Resend address. See the scope notes in [tests/manual/accounts.md](tests/manual/accounts.md).
- **Preview checks:** CI job "Preview checks" waits until the preview shows the pull request's newest commit (`/version.json`), then runs [tests/preview/](tests/preview/): security headers, public pages with the real CAPTCHA, CAPTCHA enforced, visitors can't read tables. No login (the real CAPTCHA stops scripts) and no admin key. To run them yourself against a preview (all values are public; the publishable key is in Supabase → invite-test → Project Settings → API Keys):

```bash
BASE_URL=https://<branch>.guests-webapp.pages.dev \
SUPABASE_URL=https://<invite-test id>.supabase.co \
SUPABASE_PUBLISHABLE_KEY=<publishable key> \
INVITE_TEST_PROJECT_REF=<invite-test id> \
npm run test:preview
```

- **Security headers** for every page are in [public/_headers](public/_headers). `npm run preview` (used by all Playwright tests) sends the same headers, and every browser test fails if the browser blocks something because of them.
- **SonarQube Cloud** scans every pull request and `main` (CI job "SonarQube Cloud scan", settings in [sonar-project.properties](sonar-project.properties)) and posts pass/fail on the pull request: no new bugs or vulnerabilities, security hotspots reviewed, at least 80% of new logic code tested, at most 3% copy-paste. Which files count towards the 80%, and why: [config/coverage-scope.ts](config/coverage-scope.ts).

## Settings and secrets

- The list of settings is in [.env.example](.env.example) (names only, no values).
- Put real values in `.env.local` (app) or `.env.test` (tests). Both are git-ignored.
- **Secret keys never go in these files or in the code.** They live only in Supabase Edge Function secrets and GitHub Actions secrets. See [docs/architecture.md](docs/architecture.md) section 8.

## Safety guard

Playwright refuses to start if the app or database address could be **live**. Tests only run against this computer, a Cloudflare preview link, or the `invite-test` Supabase project. See [tests/fixtures/safe-targets.ts](tests/fixtures/safe-targets.ts).

## Folder map

| Folder | Contents |
| --- | --- |
| `docs/` | Requirements, architecture, test strategy, test plan, traceability, plain-language guide, risks and reminders |
| `src/` | The app (React + TypeScript). `router.tsx` lists every page and its address |
| `src/features/` | One folder per feature, e.g. `accounts/` (sign up, log in, password reset), `events/` |
| `src/components/` | Shared building blocks: page frame, language switch, form field, CAPTCHA box |
| `src/lib/` | Shared helpers: Supabase connection, login state, form rules, translations setup |
| `src/locales/` | All on-screen text in `en.json`, `si.json`, `ta.json` |
| `public/` | Files served as-is (icons, `_headers` security headers) |
| `tests/e2e/`, `tests/api/`, `tests/access/`, `tests/visual/` | Playwright tests |
| `tests/preview/` | Preview checks: run only against a Cloudflare preview link (project `Preview`) |
| `tests/pages/` | Page Objects |
| `tests/fixtures/` | Shared test helpers and the safety guard |
| `tests/config/` | Unit tests that lock in security settings (`supabase/config.jsonc`, `public/_headers`) the preview address rule and the coverage file list |
| `config/` | Helpers for tool settings: reading the security headers, working out preview addresses, which files count for test coverage |
| `tests/manual/` | Manual test cases |
| `supabase/` | Local Supabase settings (`config.jsonc`), database migrations, email templates |
| `supabase/functions/` | Edge Functions (server code, Deno): one folder each, e.g. `delete-account/`; shared helpers in `_shared/`; unit tests end in `_test.ts` |
| `scripts/` | Helper scripts (local Supabase, database safety checks, icons, waiting for a preview in CI) |
| `.github/` | CI pipeline and Dependabot settings |
