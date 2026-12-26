# Risks and things not to forget

| Item | Value |
| --- | --- |
| Document | Living list of open risks, pending decisions and reminders |
| Version | 0.7 |
| Date | 2026-12-26 |
| Status | Draft: waiting for owner review |
| Related docs | [plain-guide.md](plain-guide.md), [test-plan-v1.md](test-plan-v1.md) section 7 (testing risks R-01 to R-15), [architecture.md](architecture.md) section 10 (technical risks) |

**What this page is for:** one place for the things that are easy to forget between features: decisions still owed, work promised for a later feature, known weak spots, and setup that must be repeated for the live project. The long-term risk tables stay in the test plan and the architecture; this page links to them instead of copying them.

**How to keep it useful:**
1. Add a row when something is postponed ("we'll do that in F5"), when a decision is pending, or when we accept a risk.
2. When an item is done, set **Status** to `Closed` with the date and the PR. **Never delete a row**, so we can see what was decided and why.
3. Check this page at the start of every feature, and before go-live (section 4).

Status values: `Open` (needs action), `Decision needed` (waiting for the owner), `Accepted` (we live with it, on purpose), `Closed`.

---

## 1. Decisions waiting for the owner

| ID | What | Why it matters | Options / next step | Status |
| --- | --- | --- | --- | --- |
| K-01 | **Login throttling (FR-02-AC5):** the requirement says "block after 5 failed logins in 15 minutes for that email". Supabase can only limit attempts per internet address (IP), not per email, on our plan | Someone could slowly guess one person's password from many addresses | Owner decision 2026-12-22: accept the per-address limit + CAPTCHA; FR-02-AC5 reworded (requirements 0.4). Check the real limit with TC-ACCOUNT-008 | Closed 2026-12-22 (F1c, PR for #2) |
| K-02 | **Second flaky test:** the password-reset browser test failed once because the local email step took 7-8 seconds | A flaky test hides real failures | Proposed: longer wait only on email steps; needs a bug ticket | Decision needed |
| K-46 | **Two small screen choices made in F3b step 2 (greetings and Select mode)**, not spelled out in the requirements: (1) in Select mode, a ticked guest that the "Show" filter hides is **left out** of the change; (2) a guest with their own greeting gets a **"Use the automatic greeting"** button on their form, which removes the marker | (1) Stops a change reaching guests the couple can't see on the screen. (2) Without it, the only way to remove an own greeting would be a bulk change | Owner confirms both, or asks for a change; then add a note under FR-10 / FR-11 in requirements.md. Owner decision 2026-12-26: both confirmed; notes added (requirements 0.7) | Closed 2026-12-26 (F3b, PR for #4) |
| K-47 | **Four screen choices made in F3b step 3 (households)**, not spelled out in the requirements: (1) on the guest list a household is sorted **among the guests by its name** (e.g. "Perera family" between "Nimal" and "Ruwan"), with the main contact first inside it; (2) **adding** a guest to an existing household is done on that guest's Edit page (the "Household" list), or by making a new household from ticked guests; "Edit household" can only take members **out**; (3) a main contact's household is **locked** on their guest form (shown as text with an "Edit household" link) instead of the save failing; (4) "Make a household" starts with **no main contact chosen**, so the couple must pick one | (1) The household is found where its name says. (2) Keeps "Edit household" short even with 2,000 guests; adding several guests to an existing household at once is not offered yet. (3) Explains the rule before the couple tries. (4) Avoids picking the wrong person by accident | Owner confirms all four, or asks for a change (e.g. households listed first, or an "Add to household…" button in Select mode); then add a note under FR-09 in requirements.md. Owner decision 2026-12-26: all four confirmed; note added (requirements 0.7) | Closed 2026-12-26 (F3b, PR for #4) |
| K-03 | **Repository ruleset:** add "Preview checks" and "SonarCloud Code Analysis" as required checks and allow **Squash** merges only | Without it, a pull request could be merged with these checks red | Owner sets it in GitHub → Settings → Rules; Claude can confirm it from the public API | Open (not yet confirmed) |

## 2. Work promised for later features

| ID | What | Promised for | Why it matters | Status |
| --- | --- | --- | --- | --- |
| K-10 | **Delete account must also delete uploaded files** (card designs, finished cards) before deleting the login, and still be all-or-nothing (FR-04-AC2, AC5) | F5 Cards | Otherwise a deleted couple's files would stay in storage | Open |
| K-11 | **Old guest and family links must say "This link is no longer valid"** after an account is deleted (FR-04-AC3), tested by end-to-end scenario E2E-05 | F4 (family links), F7 (RSVP links) | Guests must not see anything of a deleted account | Open |
| K-12 | **"Your account was deleted" confirmation email** (FR-04-AC4) | F6 Sending (with the email queue; owner decision 2026-12-17) | Required by the requirement; reassures the couple | Open |
| K-13 | **Own email domain:** invite-test sends through Resend's free test sender, which delivers **only to the owner's own email** | F6 Sending | Real couples and guests can't get emails until a domain with SPF/DKIM/DMARC is set up | Open |
| K-14 | **Make the app smaller to download** (about 236 KB compressed at F1b; **276 KB** after F3a, of which the phone-number library is roughly 25-30 KB): load each page's code only when needed (the phone library is needed only on the guest form) | Before F7 RSVP | The RSVP page must open fast on slow phones (NFR-08) | Open |
| K-15 | **Flaky CAPTCHA in automated iPhone tests:** Cloudflare's CAPTCHA script sometimes takes 25+ seconds to load in WebKit, so a login test times out (seen again 2026-12-19) | Bug ticket `bug/<n>-turnstile-flaky` (agreed 2026-12-11), not yet raised | Flaky tests waste time and hide real failures | Open |
| K-16 | **Automatic deletion 180 days after the last event**, with a reminder email 14 days before (NFR-04) | After F6 (needs email) | Privacy promise to couples | Open |
| K-18 | **Unticking an event on a guest deletes that invitation.** In F3a it holds only the tag, but from F6/F7 it will also hold the send history and the RSVP reply, which would be deleted with it | F7 RSVP: warn before unticking an event for a guest who was already sent a card or has replied (similar to FR-06-AC2) | A couple could lose a guest's reply by a mis-tap | Open |
| K-19 | **The guest list shows every guest at once** (no search or paging on screen). Fine for a few hundred; with 2,000 guests a mid-range phone may be slow (NFR-08: search/filter within 300 ms for 1,000 guests) | F4 Import (big lists become easy to make): measure on the reference phone; add search and/or show the list in parts if needed | Couples with big lists could find the page slow | Open |
| K-17 | **Google accounts start with English as their saved language.** Email sign-up saves the app's language with the account; Google sign-in can't pass it on, so the profile says `en` | F6 Sending (when emails use the saved language): save the language on the first Google login, or add a language choice in Settings | A Sinhala- or Tamil-speaking couple would get English emails | Open |

## 3. Known weak spots we have accepted (or are watching)

| ID | What | Why it's OK for now / what we do | Status |
| --- | --- | --- | --- |
| K-20 | **Delete account asks for the typed word only, not the password again.** Someone holding an unlocked, logged-in phone could delete the account | Owner decision 2026-12-17: keeps it simple; the word must be typed exactly | Accepted |
| K-21 | **Other devices find out about a deletion only when the app checks:** at start-up or when the user switches back to the app. Until then an open screen may still show the old page | The data is already deleted on the server, so nothing more can be read or saved. Tested automatically and in TC-ACCOUNT-014 | Accepted |
| K-22 | **Backups keep deleted data for up to 7 days** (Supabase's standard backup period on the planned plan) | Stated in the requirements (NFR-04) and on the "account deleted" page. Check the real backup period of the plan chosen for live | Accepted (check before go-live) |
| K-23 | **The allowed-websites list of our server functions (CORS) can't be tested locally.** The local Supabase answers "anyone may call" by itself | Checked against invite-test by an automatic preview check (`tests/preview/delete-account.spec.ts`): our preview is allowed, other websites get no permission | Closed 2026-12-19 (F1b, PR for #2) |
| K-24 | **Supabase login signing keys:** if they are ever rotated on a cloud project, Supabase's own check in front of our functions may refuse real users | Before any rotation, switch that check off for the functions (our own check inside stays). See architecture section 10 | Accepted (remember before rotating) |
| K-25 | **Changes to server functions are not live until deployed**, separately from the website | Deploy to invite-test with the owner's OK after each function change (`npx supabase functions deploy <name>`); deploying to live is a release step. `delete-account` version 1 deployed to invite-test 2026-12-19 | Open (process) |
| K-26 | **The Sinhala and Tamil wording is a draft** written without a native speaker | Native-speaker review of all screens and emails before release (exit criterion X-09; test-plan risk R-13) | Open |
| K-27 | **Moderate security warnings in build-only tools** (glob/minimatch inside the PWA plugin). There is no fix yet that doesn't break things | They never reach users' browsers; CI blocks only high and critical warnings. Dependabot may fix it later | Accepted |
| K-28 | **Dependabot pull request #15 (TypeScript 7) fails** | Don't merge it until the tools support TypeScript 7 | Open |
| K-29 | **Cloudflare now calls Pages "legacy"** (new features go to Workers first) | Pages kept for v1; move only if Cloudflare announces an end date (architecture section 10) | Accepted |
| K-30 | **Automated tests that fake a server failure** are ignored on the iPhone setup unless the app's service worker is switched off (found in F1b: a test account was really deleted) | Rule added to test-strategy section 8: such tests use `serviceWorkers: 'block'` | Closed 2026-12-19 (F1b) |
| K-31 | **The first call to a server function can be slow** (the function runner starts a fresh copy: up to ~17 s locally while all tests run at once). A browser test waiting the default 5 s failed once on Pixel (2026-12-19) | Tests wait up to 20 s only where they wait for the delete function's answer. Watch the time on invite-test/live too: if a real user waits long on "Deleting…", consider a "this can take a few seconds" hint | Open (watch) |
| K-32 | **Google sign-in from the installed app (home-screen icon), especially on iPhone,** may come back in Safari/Chrome instead of the installed app, so the person is logged in in the browser but not in the app | Checked by hand: TC-ACCOUNT-021. 2026-12-22: passed on the owner's first phone (the login finished inside the installed app). Still to check on the other Tier 1 phones; if it ever happens, decide what to tell couples (for example "log in before adding the app to the home screen") | Open (watch) |
| K-33 | **Google's sign-in screen shows the Supabase address** (`ffqzxfqrnmdgvcpuviwi.supabase.co` on invite-test) instead of our app's name, which can look odd to couples | Fine for testing. Before go-live decide: Supabase's paid custom-domain add-on (e.g. `auth.<our-domain>`), or accept it | Accepted for testing (decide before go-live) |
| K-34 | **Supabase's CAPTCHA doesn't apply to Google sign-in** | Google runs its own abuse checks on its sign-in screen; our CAPTCHA still protects email sign-up, login and reset | Accepted |
| K-35 | **A never-confirmed password stops working after "Continue with Google" with the same email.** Supabase removes an unconfirmed email-and-password login when the same address signs in with Google, because it can't tell whether the real owner or a stranger set that password (protects against account takeover; TC-ACCOUNT-019). A **confirmed** password keeps working (TC-ACCOUNT-018) | Rare, and the person can still log in with Google, or set a new password with "Forgot password". Not a bug: don't "fix" it | Accepted |
| K-36 | **Supabase still accepts the older sign-in style ("implicit") when a crafted link asks for it.** Then the browser lands on our site with live login passes after `#` in the address (seen in TC-ACCOUNT-023). Our app always uses the safer PKCE style and ignores passes in the address | The passes only ever go to our own addresses (allowed list), and the part after `#` is never sent to any server. They can end up in the browser history of the person who opened the crafted link. Supabase has no switch to turn the old style off; re-check if one appears | Accepted |
| K-37 | **Phone numbers are shown in the standard form** (`+94771234567`), not the `077 123 4567` way couples write them | The standard form is what's stored and checked for duplicates; it's unambiguous for overseas numbers. Watch the reaction in UAT; a friendlier display could be added later without changing what's stored | Accepted (watch in UAT) |
| K-38 | **invite-test has an extra database rule that our migrations don't create:** an automatic "switch on RLS for every new table" trigger (`ensure_rls`, function `public.rls_auto_enable`), probably from the "automatic RLS" option ticked when the project was made. Visitors (`anon`) have the right to run that function, so our gate E would flag it if it ever checked the cloud. Found 2026-12-24 while checking the F3a migration on invite-test | Harmless: it is an event-trigger function, which only the database itself can run (on creating a table); it can't be called through the API. It is also a small difference between the cloud and local copies. Decide for `invite-live` (K-41): create the project the same way, or leave the option off; either is safe because every migration switches RLS on itself (gate A) | Accepted (decide for live) |
| K-48 | **Manual tests run at the end of v1, not before each merge** (owner decision 2026-12-26, from F3b on). Problems only a person sees (real phones, wording, screen readers) are found later and may have been copied into later features | Every acceptance criterion that can be automated is (browser tests on Desktop Chrome, Pixel and iPhone; accessibility scans in si/ta/en); Claude checks new screens at 360 px with screenshots before handing over; manual cases are still written with each feature, so the system test cycle has a ready list, and time for fixes is planned there (test plan section 4, risk R-16). Any feature can still get an early manual run on request | Accepted |

## 4. Before go-live: repeat on the live project

The live Supabase project (`invite-live`) doesn't exist yet. When it's created, these must be done again and checked. Most are in test case **TC-ACCOUNT-011**:

| ID | What | Status |
| --- | --- | --- |
| K-40 | Create `invite-live` in **Singapore** (invite-test is in Seoul, owner's choice 2026-12-16; live must be close to Sri Lanka) | Open |
| K-41 | Copy the login settings exactly: confirm email **on**, confirm phone **on** (otherwise sign-up reveals which emails have accounts), password at least 8 characters, link expiry 1 hour or less, real CAPTCHA keys, our email templates. **Not** the local test values (raised limits, localhost addresses, test CAPTCHA key) | Open |
| K-42 | Push the database migrations, deploy every Edge Function, set the allowed redirect addresses, and set the real Cloudflare Turnstile and Resend keys (in dashboards only, never in chat or code) | Open |
| K-43 | Check the free-tier limits (storage, function calls, emails) and plan the upgrade before launch (test-plan risk R-11) | Open |
| K-44 | Run the manual cases that need real phones and the cloud, including the ones not run yet: TC-ACCOUNT-008, TC-ACCOUNT-009 on Android, TC-ACCOUNT-013 to 023, TC-EVENT-008, TC-EVENT-009, TC-GUEST-010, TC-GUEST-011 | Open |
| K-45 | **Google sign-in for live:** a separate Google Cloud OAuth client for `invite-live` (redirect URI `https://<live-ref>.supabase.co/auth/v1/callback`), its Client ID and secret in the live Supabase dashboard, and the live `/auth/callback` address on the allowed list. **Publish** the Google app (out of "Testing", where only listed testers can log in) and complete Google's brand check: app name, logo, home page and privacy-policy links. Allow time: Google's check can take days | Open |

## 5. Process reminders

- **Squash and merge uses the commit message, not the pull request title**, when a pull request has a single commit. Type the agreed message (for example `feat: delete account (#2)`) in the merge box.
- **`npm run db:reset` wipes the local accounts.** Claude warns before running it. After a reset, log out in the browser and sign up again.
- **Local Docker glitch:** if tests suddenly fail with "connection reset", quit Docker Desktop fully, run `wsl --shutdown`, start Docker, then `npm run db:start`.
- **Function runner not started:** after Docker restarts, `npm run db:start` may say "Stopped services: [supabase_edge_runtime_guests_webapp]". Then every delete-account test fails with `503`. Fix: `docker start supabase_edge_runtime_guests_webapp` (or `npx supabase stop`, then `npm run db:start`; neither wipes data). Seen 2026-12-22.
- **After linking the CLI to invite-test,** the local start may try a program version that only exists in the cloud. Fix: delete `supabase/.temp/rest-version` (a git-ignored cache note) and start again.
- **New database changes (migrations) must reach invite-test before the preview checks can pass.** The preview website uses invite-test, so a branch with a new table shows errors there until Claude applies the migration (`npx supabase db push`, with the owner's OK each time). First needed for F3a (guests and invitations).
- **`npx supabase db push` now targets the LOCAL database** with this CLI version. For invite-test it is `npx supabase db push --remote` (dry run first with `--dry-run`). Seen 2026-12-24.
- **A trigger that runs while an account is deleted needs `security definer`** (architecture 4.3). Supabase's login service removes the user's rows and has no rights on our tables, so an ordinary trigger makes "Delete my account" fail. The FR-04-AC2 test caught this in F3b (households); keep every table with such a trigger in that test.
- **Never paste keys or passwords into chat.** They go in the Supabase / Cloudflare dashboards, GitHub secrets or the git-ignored `.env` files.

## 6. Change log

| Version | Date | Change |
| --- | --- | --- |
| 0.1 | 2026-12-19 | First version, written during F1b (delete account) at the owner's request: decisions owed, work promised for later features, accepted weak spots, go-live checklist, process reminders. |
| 0.2 | 2026-12-22 | F1c (Google login): K-01 closed (owner decision); added K-17 (saved language of Google accounts), K-32 to K-34 (installed app on iPhone, Supabase address on Google's screen, no CAPTCHA on Google sign-in) and go-live item K-45 (Google app for live); K-44 lists the new manual cases; process reminder about the function runner not starting; K-35 (unconfirmed password removed after Google sign-in, by design), K-36 (older sign-in style still accepted for crafted links). |
| 0.3 | 2026-12-22 | F3a (guest list): K-14 updated with the new download size; added K-18 (unticking an event will delete a guest's reply once replies exist), K-19 (big guest lists on slow phones) and K-37 (phone numbers shown in the standard form); K-44 lists TC-GUEST-010 and 011; process reminder that new migrations must reach invite-test before the preview checks pass. |
| 0.4 | 2026-12-24 | F3b step 1 (households, greetings, bulk changes): added K-38 (invite-test's extra automatic-RLS trigger, harmless); process reminders on `db push --remote` and on triggers that run during account deletion. |
| 0.5 | 2026-12-26 | F3b step 2 (greetings and Select mode on screen): added K-46 (two screen choices waiting for the owner's OK). |
| 0.6 | 2026-12-26 | F3b step 3 (household screens): added K-47 (four screen choices waiting for the owner's OK) and K-48 (owner decision: manual tests run in the system test cycle, accepted risk). |
| 0.7 | 2026-12-26 | K-46 and K-47 closed: owner confirmed all the screen choices; notes added to requirements 0.7. |
