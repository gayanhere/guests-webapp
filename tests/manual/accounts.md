# Manual test cases: Accounts (F1)

Requirements: FR-01 to FR-04 · Feature code: ACCOUNT

## Scope notes

- **This file covers all of F1 (issue #2): email sign-up, login, password reset, log out, deleting the account (F1a, F1b) and "Continue with Google" (F1c)** (FR-01 to FR-04, plus NFR-05 and NFR-12 for these screens). FR-04-AC3 (old guest links say "no longer valid") and AC4 (confirmation email) are tested when those links (F4/F7) and the email queue (F6) exist.
- **Deleting accounts:** always use an account made just for that test. Never delete your own main test account.
- **Already automated** (Playwright, emulated Desktop Chrome, Pixel and iPhone): the main flows: sign up, then confirm, then log in; same message for wrong password and unknown email; log out and Back; reset link works once; broken links; CAPTCHA token required; access control on `profiles`. See [traceability.md](../../docs/traceability.md). The cases below cover what automation can't judge: how emails look, other browsers, real browser restarts, keyboard and screen reader, and settings on the cloud projects.
- **How to run locally (laptop):**
  1. Start Docker Desktop.
  2. In the project folder run `npm run db:start` (first time takes a few minutes).
  3. Run `npm run dev` and open **http://localhost:5173**.
  4. Emails never go to a real inbox: open the fake inbox **Mailpit** at **http://127.0.0.1:54324**. Every email sent to any address appears there.
  5. Look inside the database with **Supabase Studio** at **http://127.0.0.1:54323** (Authentication → Users).
- **Real phones:** the local Supabase only runs on the laptop, and email links point to `localhost`, so phone testing of accounts waits for the invite-test project and Cloudflare preview links (issue #1 Part 1b). Cases that need it are marked *Blocked* until then.
- **CAPTCHA:** locally the CAPTCHA uses Cloudflare's **test keys**: the box shows "Testing only, always pass" and never asks a question. Real CAPTCHA behaviour can only be checked on invite-test with real keys.
- **Test emails:** always use made-up `@example.test` addresses (they can never belong to a real person). Choose a new password for each run (10+ characters); never reuse a real password.
- **Exception: emails on invite-test (preview links).** invite-test sends its emails through **Resend's free test sender** (`onboarding@resend.dev`), which delivers **only to the email address the owner signed up to Resend with**. On preview links, sign up with **that** address; `@example.test` addresses get no email there. One address = one account: to repeat a sign-up test, first delete that user in the Supabase dashboard (invite-test → **Authentication → Users**). (Decision 2026-12-16; an own sending domain comes with F6.)
- **Google sign-in (TC-ACCOUNT-016 to 023)** works only on preview links (invite-test). It is off on the local Supabase, and automated tests never log in to Google. Use your **separate test Google account** (it is on the Google app's test-user list; your main account couldn't be added, 2026-12-22). Cases 018 and 019 need an email-and-password account with the same address: create it in the Supabase dashboard (**Authentication → Users → Add user → Create new user**), because invite-test can only email your Resend address.
- Sinhala and Tamil wording is **draft** until native-speaker review (exit criterion X-09).

## Test cases

### TC-ACCOUNT-001: Confirmation email reads correctly in Sinhala, Tamil and English

| Field | Value |
| --- | --- |
| Requirement | FR-02-AC1, NFR-10 |
| Ticket | [#2](https://github.com/gayanhere/guests-webapp/issues/2) |
| Priority | High |
| Type | Language |
| Devices | Laptop, Chrome (local setup) |
| Automated by | `tests/e2e/signup-login.spec.ts` (partial: checks the Sinhala heading text is present, not how the email looks) |

**Preconditions**
- Local setup running (see scope notes). Not logged in.

**Test data**
- `si-test-001@example.test`, `ta-test-001@example.test`, `en-test-001@example.test` (use new numbers on each run)

**Steps**
1. Open http://localhost:5173, tap **සිංහල**, then **ගිණුමක් සාදන්න** (Create an account).
2. Enter `si-test-001@example.test` and a new password, then tap **ගිණුම සාදන්න**.
3. Open Mailpit and open the newest email to `si-test-001@example.test`.
4. Repeat steps 1–3 with **தமிழ்** and `ta-test-001@example.test`.
5. Repeat steps 1–3 with **English** and `en-test-001@example.test`.

**Expected result**
- After step 2: the "Check your email" page, in Sinhala, showing `si-test-001@example.test`.
- After step 3: the subject shows all three languages. The body (heading, text, button) is **only in Sinhala**, letters are joined correctly with no "□" boxes, and the button is maroon with white text.
- After steps 4 and 5: same for Tamil and English.
- No email contains any internal note or template code (no `{{`, no comment text).

**Actual result**
-

**Status:** Not run · **Last run:** – · – · – · –

### TC-ACCOUNT-002: Confirmation link opened in a different browser still confirms the account

| Field | Value |
| --- | --- |
| Requirement | FR-02-AC1 |
| Ticket | [#2](https://github.com/gayanhere/guests-webapp/issues/2) |
| Priority | Medium |
| Type | Edge case |
| Devices | Laptop: sign up in Chrome, open the link in Edge or Firefox |
| Automated by | none (automated tests open the link in the same browser) |

**Preconditions**
- Local setup running. Two browsers installed.

**Test data**
- `cross-browser-001@example.test`

**Steps**
1. In **Chrome**, sign up with `cross-browser-001@example.test` and a new password.
2. Open Mailpit, open the email, right-click the **Confirm email** button and copy the link.
3. Paste the link into **Edge** (or Firefox) and open it.
4. In **Chrome**, open http://localhost:5173/login and log in with the same email and password.

**Expected result**
- After step 3: Edge shows **My events** with the green notice "Your email is confirmed. Welcome!".
- After step 4: Chrome logs in and shows **My events** (the account is confirmed everywhere).

**Actual result**
-

**Status:** Not run · **Last run:** – · – · – · –

### TC-ACCOUNT-003: Password reset email reads correctly in each language and the link works

| Field | Value |
| --- | --- |
| Requirement | FR-02-AC4, NFR-10 |
| Ticket | [#2](https://github.com/gayanhere/guests-webapp/issues/2) |
| Priority | High |
| Type | Happy path, Language |
| Devices | Laptop, Chrome (local setup) |
| Automated by | `tests/e2e/password-reset.spec.ts` (partial: English flow; not how the email looks) |

**Preconditions**
- The three confirmed accounts from TC-ACCOUNT-001 exist (each signed up in its own language).
- Logged out.

**Test data**
- `si-test-001@example.test` (Sinhala), `ta-test-001@example.test` (Tamil), `en-test-001@example.test` (English)

**Steps**
1. Open http://localhost:5173/login and tap **Forgot your password?**.
2. Enter `si-test-001@example.test` and tap **Send reset link**.
3. Open the newest email for that address in Mailpit.
4. Tap **the button in the email**, enter a new password twice, and tap **Save new password**.
5. Repeat steps 1–4 for the Tamil and English accounts.

**Expected result**
- After step 2: green message "If an account exists for si-test-001@example.test, we've sent a reset link…".
- After step 3: the email body is in **the language chosen at sign-up** (Sinhala here), correctly rendered, and says the link works once within 1 hour.
- After step 4: **My events** with the notice "Your password has been changed." Logging in again with the new password works.

**Actual result**
-

**Status:** Not run · **Last run:** – · – · – · –

### TC-ACCOUNT-004: Reset link older than 1 hour shows "This link doesn't work"

| Field | Value |
| --- | --- |
| Requirement | FR-02-AC4 |
| Ticket | [#2](https://github.com/gayanhere/guests-webapp/issues/2) |
| Priority | Medium |
| Type | Negative |
| Devices | Laptop, Chrome (local setup) |
| Automated by | `tests/config/supabase-config.test.ts` (partial: checks the 1-hour setting; nobody waits an hour in an automated test) |

**Preconditions**
- A confirmed account, e.g. `en-test-001@example.test`. Logged out.

**Steps**
1. Request a reset link for the account (login page → **Forgot your password?**).
2. Wait **61 minutes** without opening the email.
3. Open the newest email in Mailpit and tap its button.

**Expected result**
- After step 3: "This link doesn't work. It may have expired or already been used." with a **Request a new reset link** link. No password form, and nobody is logged in.

**Actual result**
-

**Status:** Not run · **Last run:** – · – · – · –

### TC-ACCOUNT-005: Sign up, log in and reset with the keyboard only and a screen reader

| Field | Value |
| --- | --- |
| Requirement | NFR-12, FR-02-AC1, FR-02-AC2 |
| Ticket | [#2](https://github.com/gayanhere/guests-webapp/issues/2) |
| Priority | Medium |
| Type | Accessibility |
| Devices | Laptop, Chrome + NVDA (Windows) |
| Automated by | `tests/e2e/auth-a11y.spec.ts` (partial: axe rules and error links; not real keyboard or screen-reader use) |

**Preconditions**
- Local setup running. NVDA started. Not logged in.

**Test data**
- `keyboard-001@example.test`, and a 5-character password `abcde` for the error check

**Steps**
1. Open http://localhost:5173/signup. Using **only Tab, Shift+Tab, Enter and typing**, enter `keyboard-001@example.test` and `abcde` and press Enter on **Create account**.
2. Listen to what NVDA says, then Tab to the password field.
3. Fix the password (10+ characters) and submit.
4. Confirm via Mailpit, then log out and log in again using only the keyboard.

**Expected result**
- After step 1: a blue focus outline is always visible; the order is: language buttons, Email, Password, Create account, links.
- After step 2: NVDA reads the password label, the hint "At least 8 characters." and the error "Use at least 8 characters."
- After steps 3–4: every step is possible without a mouse; NVDA announces the "Check your email" page heading and the dashboard.

**Actual result**
-

**Status:** Not run · **Last run:** – · – · – · –

### TC-ACCOUNT-006: Log out on a shared computer, close the browser, reopen the app

| Field | Value |
| --- | --- |
| Requirement | FR-03-AC1, FR-03-AC2 |
| Ticket | [#2](https://github.com/gayanhere/guests-webapp/issues/2) |
| Priority | High |
| Type | Security |
| Devices | Laptop Chrome now; Tier 1 phones when invite-test exists |
| Automated by | `tests/e2e/logout.spec.ts` (partial: same tab, no real browser restart) |

**Preconditions**
- A confirmed account, e.g. `en-test-001@example.test`.

**Steps**
1. Log in and open **My events**.
2. Tap **Log out**.
3. Press the browser **Back** button twice.
4. Close the browser completely, open it again and type http://localhost:5173/dashboard.
5. Open the browser history (Ctrl+H) and open the most recent **My events** entry.

**Expected result**
- After step 2: the **Log in** page.
- After steps 3, 4 and 5: the **Log in** (or welcome) page every time. The account's email and "My events" are **never** shown, not even for a moment.

**Actual result**
-

**Status:** Not run · **Last run:** – · – · – · –

### TC-ACCOUNT-007: Signing up with an email that already has an account looks the same as a new sign-up

| Field | Value |
| --- | --- |
| Requirement | FR-02-AC3 |
| Ticket | [#2](https://github.com/gayanhere/guests-webapp/issues/2) |
| Priority | Medium |
| Type | Security |
| Devices | Laptop, Chrome (local setup) |
| Automated by | `tests/api/auth.spec.ts` (full at API level). Kept manual to see the screen a person sees |

**Preconditions**
- A confirmed account `en-test-001@example.test` exists. Not logged in.

**Steps**
1. Open http://localhost:5173/signup and sign up with `en-test-001@example.test` and a **different** new password.
2. Open Mailpit.
3. Log in with the account's **original** password.

**Expected result**
- After step 1: the same "Check your email" page as for a brand-new address (no "already registered" message).
- After step 2: no new email was sent to `en-test-001@example.test`.
- After step 3: login works (the original password was not changed).

**Actual result**
-

**Status:** Not run · **Last run:** – · – · – · –

### TC-ACCOUNT-008: Too many failed logins show "Too many attempts" (cloud project)

| Field | Value |
| --- | --- |
| Requirement | FR-02-AC5, NFR-05 |
| Ticket | [#2](https://github.com/gayanhere/guests-webapp/issues/2) |
| Priority | High |
| Type | Security |
| Devices | Laptop Chrome against invite-test |
| Automated by | none (local limits are raised on purpose so automated tests can run) |

**Preconditions**
- invite-test project and a Cloudflare preview link exist (issue #1 Part 1b). Its rate limits are set as in TC-ACCOUNT-011.
- A confirmed test account on invite-test.

**Steps**
1. Open the preview link's login page.
2. Log in with the right email and a **wrong** password, and repeat until the message changes (count the attempts, up to 40).
3. Now enter the **right** password.
4. Wait for the limit period (5 minutes) and log in with the right password.

**Expected result**
- After step 2: first "Email or password is incorrect.", then "Too many attempts. Please wait a few minutes and try again." Never a crash or a blank page. Write down after how many attempts it changed.
- After step 3: still "Too many attempts".
- After step 4: login works.
- **How the limit works (FR-02-AC5, reworded 2026-12-22):** Supabase counts attempts **per internet address (IP)**, not per email: by default 30 sign-in requests per 5 minutes on the cloud projects. Expect the message after about 30 attempts. Write down the real number.

**Actual result**
-

**Status:** Not run (invite-test available since #1 Part 1b) · **Last run:** – · – · – · –

### TC-ACCOUNT-009: CAPTCHA stays invisible for a normal user on real phones (cloud project)

| Field | Value |
| --- | --- |
| Requirement | NFR-05 |
| Ticket | [#2](https://github.com/gayanhere/guests-webapp/issues/2) |
| Priority | High |
| Type | Real device |
| Devices | Tier 1 all |
| Automated by | none (needs real Turnstile keys and real phones) |

**Preconditions**
- invite-test and a preview link exist, with **real** Turnstile keys (issue #1 Part 1b).

**Steps**
1. On each phone, open the preview link and go to **Create an account**.
2. Wait 5 seconds, then look at the area above the button.
3. Sign up with the owner's Resend address (invite-test only delivers there; see Scope notes). If that account already exists, delete it first in invite-test → Authentication → Users.

**Expected result**
- After step 2: at most a small "Verifying… / Success" box. No puzzle, and the button becomes active by itself.
- After step 3: the "Check your email" page.

**Actual result**
- iPhone, Safari: no puzzle; the button became active by itself; sign-up reached "Check your email". As expected.
- Android Tier 1 phones (Samsung, Redmi): not run yet; due in the system test cycle (all High cases on all Tier 1 devices, X-02).

**Status:** Pass (iPhone only) · **Last run:** 2026-12-17 · https://chore-1-cloud-setup.guests-webapp.pages.dev · iPhone, Safari · Owner

### TC-ACCOUNT-010: Email screens fit a 360 px phone screen in all three languages

| Field | Value |
| --- | --- |
| Requirement | NFR-11, NFR-10 |
| Ticket | [#2](https://github.com/gayanhere/guests-webapp/issues/2) |
| Priority | Medium |
| Type | Real device, Language |
| Devices | Tier 1 all (Chrome DevTools at 360 × 740 until invite-test exists) |
| Automated by | `tests/e2e/*.spec.ts` (partial: Pixel/iPhone emulation finds the elements, but nobody judges the layout) |

**Preconditions**
- App open on the device (or Chrome DevTools device mode at 360 × 740).

**Steps**
1. In **Tamil** (usually the longest words), open: welcome page, **Create an account**, **Log in**, **Forgot your password?**.
2. On each, type a wrong email and tap the main button to show the error texts.
3. Repeat in Sinhala and English.

**Expected result**
- No sideways scrolling; no text cut off or overlapping; buttons and links are easy to tap (at least fingertip size); error texts wrap neatly under their field.

**Actual result**
-

**Status:** Not run · **Last run:** – · – · – · –

### TC-ACCOUNT-011: Cloud project security settings match the local settings

| Field | Value |
| --- | --- |
| Requirement | NFR-05, FR-02-AC1, FR-02-AC3, FR-02-AC4, FR-02-AC5 |
| Ticket | [#2](https://github.com/gayanhere/guests-webapp/issues/2) |
| Priority | High |
| Type | Security |
| Devices | Supabase dashboard (invite-test, then invite-live before go-live) |
| Automated by | `tests/config/supabase-config.test.ts` (local settings only; the cloud dashboard is checked by hand) |

**Preconditions**
- invite-test (and later invite-live) exist. Logged in to the Supabase dashboard.

**Steps**
1. Open **Authentication → Sign In / Providers → Email**.
2. Open **Authentication → Sign In / Providers → Phone**.
3. Open **Authentication → Attack Protection**.
4. Open **Authentication → Rate Limits**.
5. Open **Authentication → URL Configuration**.
6. Open **Authentication → Emails → Templates**.
7. Open **Authentication → Multi-Factor**.
8. Open **Authentication → Emails → SMTP Settings**.
9. On a preview link, sign up (invite-test: with the owner's Resend address, see Scope notes), then open the email that arrives. Repeat with **Forgot your password?**.

**Expected result**
- After step 1: Confirm email **on**; minimum password length **8**; email OTP length **6**; email OTP expiration **3600** seconds or less.
- After step 2: Phone provider **off**, and **Confirm phone on** (needed so sign-up doesn't reveal existing accounts).
- After step 3: CAPTCHA **on**, provider **Turnstile**, real secret key saved (never shown in any file or chat).
- After step 4: sign-in/sign-up and token verification limits at the **defaults** (not the raised local values of 1000).
- After step 5: Site URL and redirect URLs list only the app's own addresses, each ending in `/auth/confirm`.
- After step 6: "Confirm signup" and "Reset password" use the texts from `supabase/templates/` (three languages) and the subjects from `supabase/config.jsonc`, character for character. (The dashboard **Preview** shows the template commands and all three languages as plain text: that's normal.)
- After step 7: TOTP (app authenticator) **Disabled** (the app has no such feature).
- After step 8: custom SMTP **on** (Supabase's built-in sender only allows its default emails, whose links our `/auth/confirm` page can't use). invite-test: host `smtp.resend.com`, port `465`, user `resend`, sender `onboarding@resend.dev`, password = a Resend "sending access" key (entered only here, never shown in any file or chat). invite-live: the own sending domain from F6.
- After step 9: each email shows **only** the language chosen at sign-up, no `{{ }}` text and no note; the button opens the app's `/auth/confirm` page and works (account confirmed, or "choose a new password" page).
- Quick check of steps 1-8 without clicking: `npx supabase config diff` (read-only) after `npx supabase link`. Differences that are **expected**: rate limits, email frequency, site/redirect URLs and CAPTCHA secret (local values are test-only), SMTP (local uses Mailpit), pooler and storage vector settings. Template **bodies** are not compared by the tool: step 9 covers them.

**Actual result**
- invite-test, steps 1-8 (2026-12-16): set by the owner in the dashboard; `npx supabase config diff` showed only the expected differences listed above. As expected.
- invite-test, step 9 (2026-12-17): the sign-up email arrived through Resend in the chosen language only, no `{{ }}` text; its button confirmed the account and log-in worked. The reset email likewise; its button opened the "choose a new password" page and the new password worked. As expected.
- invite-live: not run yet (project not created; due before go-live).

**Status:** Pass (invite-test) · **Last run:** 2026-12-17 · https://chore-1-cloud-setup.guests-webapp.pages.dev · iPhone, Safari · Owner

### TC-ACCOUNT-012: A fake CAPTCHA token is refused (cloud project)

| Field | Value |
| --- | --- |
| Requirement | NFR-05 |
| Ticket | [#2](https://github.com/gayanhere/guests-webapp/issues/2) |
| Priority | High |
| Type | Security |
| Devices | Laptop |
| Automated by | `tests/preview/public-api.spec.ts` (partial, since #1 Part 1b: on every pull request, sign up, log in and reset with a missing or fake token are refused on invite-test). Kept manual for the look of the refusal on a real page. Locally impossible: Cloudflare's test secret accepts any token by design |

**Preconditions**
- invite-test exists with a **real** Turnstile secret. A confirmed test account on invite-test.
- The invite-test project URL and its **publishable** key (public; Supabase dashboard → Project Settings → API Keys).

**Steps**
1. On the preview link, log in normally: confirm it works.
2. In a terminal, send a login request with the made-up CAPTCHA token `XXXX.DUMMY.TOKEN.XXXX` (Claude will provide the exact command when invite-test exists; it contains no secret keys).

**Expected result**
- After step 1: logged in.
- After step 2: the answer is an error with `captcha_failed`, and no access token.

**Actual result**
- Step 1: logged in normally on the preview link (iPhone, Safari). As expected.
- Step 2: done by the automated preview check `tests/preview/public-api.spec.ts` (green on pull request #16): log in, sign up and reset with the fake token, and with no token, all answered 400 `captcha_failed`, no access token. As expected.

**Status:** Pass · **Last run:** 2026-12-17 · https://chore-1-cloud-setup.guests-webapp.pages.dev · iPhone, Safari (step 1); CI (step 2) · Owner

### TC-ACCOUNT-013: Delete my account: typed confirmation, then everything is gone

| Field | Value |
| --- | --- |
| Requirement | FR-04-AC1, FR-04-AC2 |
| Ticket | [#2](https://github.com/gayanhere/guests-webapp/issues/2) |
| Priority | High |
| Type | Functional, Security |
| Devices | Laptop Chrome (local); Tier 1 phones on the preview link (the function is on invite-test since 2026-12-19) |
| Automated by | `tests/e2e/delete-account.spec.ts`, `tests/api/delete-account.spec.ts` (partial: emulated devices, local Supabase). Kept manual for real phone keyboards (capital letters, auto-correct) and to look inside the database yourself |

**Preconditions**
- Local app running (see "How to run locally" above).
- A confirmed account made for this test only, e.g. `delete-test-013@example.test` (it will be deleted).
- One event in it, e.g. title `සඳුනි & කසුන් Wedding`, date 2027-02-20, venue `Galle Face Hotel`.
- **On a phone (preview link):** sign-up emails on invite-test reach only your own Resend email address (see "Exception" above), so the test account uses that address. Deleting it frees the address for the next sign-up. In step 8 use the Supabase dashboard (invite-test → **Authentication → Users**, and **Table Editor → events**) instead of Studio.

**Steps**
1. Log in. On **My events**, tap **Settings** (under "Logged in as").
2. Check the page shows **Account: delete-test-013@example.test**.
3. Type `delete` (small letters) in the box. Look at the red button.
4. Clear the box and type `DELETE`. Look at the button again.
5. Tap **Delete my account**.
6. Press the browser **Back** button twice.
7. Go to the **Log in** page and log in with the same email and password.
8. In Supabase Studio (http://127.0.0.1:54323): **Authentication → Users**: search for the email. Then **Table Editor → events**: look for the event title.

**Test data**
- Email `delete-test-013@example.test`; event title `සඳුනි & කසුන් Wedding`; confirmation words `delete`, then `DELETE`.

**Expected result**
- Step 3: the button stays greyed out and can't be tapped.
- Step 4: the button becomes red and can be tapped. On a phone, the keyboard starts in capital letters and doesn't "correct" the word.
- Step 5: the button shows "Deleting…", then the page **Your account has been deleted**. It says backup copies are erased within 7 days. No email address or event is shown.
- Step 6: never **My events** or the event title, not even for a moment.
- Step 7: "Email or password is incorrect."
- Step 8: no user with that email, and no row with that event title.

**Actual result**
-

**Status:** Not run · **Last run:** – · – · – · –

### TC-ACCOUNT-014: Another device that is still logged in finds out the account was deleted

| Field | Value |
| --- | --- |
| Requirement | FR-04-AC2 |
| Ticket | [#2](https://github.com/gayanhere/guests-webapp/issues/2) |
| Priority | High |
| Type | Security |
| Devices | Laptop: Chrome + Edge (local); laptop + a Tier 1 phone on the preview link |
| Automated by | `tests/e2e/delete-account.spec.ts` (partial: a second emulated browser; "switching back to the tab" is simulated). Kept manual for real phones: switching apps, locking and unlocking the screen |

**Preconditions**
- A confirmed account made for this test only, e.g. `delete-test-014@example.test`, with one event.
- Two browsers: "device 1" (e.g. Chrome) and "device 2" (e.g. Edge, or a phone on the preview link).

**Steps**
1. Log in with the same account on device 1 and device 2. Both show **My events** with the event.
2. On device 2, switch to another app or tab (on a phone: open WhatsApp, or lock the screen).
3. On device 1: **Settings** → type `DELETE` → **Delete my account**.
4. On device 2, come back to the app's tab (unlock the phone, or switch back from WhatsApp).
5. On device 2, if it still shows **My events**, reload the page.

**Test data**
- Email `delete-test-014@example.test`; event title `நிலானி & ராஜ் Homecoming`.

**Expected result**
- Step 3: device 1 shows **Your account has been deleted**.
- Step 4: within a few seconds, device 2 shows **Your account has been deleted** by itself. Step 5 should not be needed. Note it in "Actual result" if it was.
- After step 4 or 5, tapping **Settings** or creating an event on device 2 is impossible; device 2 is logged out.

**Actual result**
-

**Status:** Not run · **Last run:** – · – · – · –

### TC-ACCOUNT-015: Settings and "account deleted" pages in Sinhala and Tamil, on a 360 px phone, with a screen reader

| Field | Value |
| --- | --- |
| Requirement | FR-04-AC1, NFR-10, NFR-11, NFR-12 |
| Ticket | [#2](https://github.com/gayanhere/guests-webapp/issues/2) |
| Priority | Medium |
| Type | Localisation, Accessibility |
| Devices | Laptop Chrome with device toolbar at 360 px; NVDA (Windows) or VoiceOver (iPhone) |
| Automated by | `tests/e2e/delete-account.spec.ts` (partial: axe scans in si, ta, en, also with the error message showing). Kept manual for wording, layout and how a screen reader reads it |

**Preconditions**
- A confirmed account, e.g. `si-test-015@example.test`. This test does **not** delete it.

**Steps**
1. Log in, switch to **සිංහල**, open **Settings** (සැකසුම්). Set the window to 360 px wide (Chrome device toolbar).
2. Read the page. Check nothing is cut off or overlaps and the red button fits.
3. Switch to **தமிழ்** and repeat step 2.
4. Open http://localhost:5173/account-deleted in Sinhala, then Tamil, and repeat step 2. (The page can be opened directly: it shows no data.)
5. In English, with the screen reader on, move through the Settings page with **Tab** only.

**Test data**
- Languages si, ta; width 360 px.

**Expected result**
- Steps 2-4: all text is in the chosen language except the word `DELETE`, which the text tells you to type in English capital letters. The instructions make sense to a native speaker (note any odd wording).
- Step 5: the screen reader reads the box label "To confirm, type DELETE" and its hint. The greyed-out button is skipped until `DELETE` is typed, then it is read as "Delete my account, button".

**Actual result**
-

**Status:** Not run · **Last run:** – · – · – · –

### TC-ACCOUNT-016: First "Continue with Google" creates the account and opens My events

| Field | Value |
| --- | --- |
| Requirement | FR-01-AC1, FR-01-AC2 |
| Ticket | [#2](https://github.com/gayanhere/guests-webapp/issues/2) |
| Priority | High |
| Type | Functional |
| Devices | Tier 1 phones (Android Chrome, iPhone Safari) and laptop Chrome, on the preview link |
| Automated by | `tests/e2e/google-login.spec.ts`, `tests/preview/google-login.spec.ts` (partial: the button starts the right sign-in, and invite-test passes it on to Google; automation never logs in to Google) |

**Preconditions**
- Google sign-in is switched on for invite-test (done 2026-12-22).
- Your **test Google account** has never been used with the app (in the Supabase dashboard, invite-test → **Authentication → Users**: no user with that email; delete it if there is one).
- Not logged in to the app.

**Steps**
1. Open the preview link's **Sign-up** page. Tap **Continue with Google**.
2. On Google's screen, choose your test Google account and approve.
3. Look at the page you land on.
4. In the Supabase dashboard, open **Authentication → Users** and find the email.
5. In the app, tap **Log out**. On the **Log in** page, tap **Continue with Google** and choose the same account again.

**Test data**
- Your test Google account (its address is not written here; it's in your own notes).

**Expected result**
- Step 1: the button briefly shows "Opening Google…", then Google's screen opens **in the same tab** and asks which account to use.
- Step 3: **My events** (empty list), with "Logged in as" showing the Google email. No confirmation email is needed: Google has already checked the address.
- Step 4: one user with that email; its provider is **Google**.
- Step 5: Google asks which account again (it doesn't silently pick one), then **My events**. No second user appears in the dashboard.

**Actual result**
- Owner reported a pass (2026-12-22): first Google login created the account (provider Google) and opened My events; logging in again asked which account and created no second user. As expected.

**Status:** Pass · **Last run:** 2026-12-22 · https://feature-2-google-login.guests-webapp.pages.dev · device not recorded · Owner

### TC-ACCOUNT-017: Cancelling on Google's screen leaves you logged out, with a friendly message

| Field | Value |
| --- | --- |
| Requirement | FR-01-AC3 |
| Ticket | [#2](https://github.com/gayanhere/guests-webapp/issues/2) |
| Priority | High |
| Type | Functional, Negative |
| Devices | Tier 1 phones on the preview link |
| Automated by | `tests/e2e/google-login.spec.ts` (partial: simulates the "cancelled" return address; Google's own Cancel button is checked here) |

**Preconditions**
- Google sign-in is switched on for invite-test. Not logged in to the app.

**Steps**
1. On the **Log in** page, tap **Continue with Google**.
2. On Google's account chooser, tap **Cancel** (or close it with the phone's Back button, depending on what Google shows).
3. Look at the page.
4. Tap the browser's **Back** button.
5. Type the preview address followed by `/dashboard` and open it.

**Test data**
- None.

**Expected result**
- Step 3: the **Log in** page with "Google sign-in was cancelled. You're still logged out." No error page, no English error text from Google.
- Step 4: no "My events" page and no blank or broken page.
- Step 5: the **Log in** page (still logged out).
- If Google's screen has no Cancel button and the phone's Back button returns to our Login page **without** the message, that is fine too: write down what you saw.

**Actual result**
- Owner reported a pass (2026-12-22): cancelling on Google's screen returned to Log in with the friendly message, still logged out. As expected.

**Status:** Pass · **Last run:** 2026-12-22 · https://feature-2-google-login.guests-webapp.pages.dev · device not recorded · Owner

### TC-ACCOUNT-018: Google account with the same email as an existing email account opens that same account

| Field | Value |
| --- | --- |
| Requirement | FR-01-AC1, FR-01-AC2, NFR-01 |
| Ticket | [#2](https://github.com/gayanhere/guests-webapp/issues/2) |
| Priority | High |
| Type | Functional, Security |
| Devices | Laptop Chrome or one phone, on the preview link |
| Automated by | none (needs a real Google login) |

**Preconditions**
- Google sign-in is switched on for invite-test.
- No user yet with your test Google account's email (delete it in the Supabase dashboard if needed).

**Steps**
1. In the Supabase dashboard (invite-test): **Authentication → Users → Add user → Create new user**. Email: your test Google account's address; password: a new one; tick **Auto Confirm User**. Then on the preview link, log in with that email and password.
2. Create an event, e.g. title `நிலா & அருண் Wedding`, date 2027-03-14, venue `Jetwing Jaffna`. Log out.
3. On the **Log in** page, tap **Continue with Google** and choose the Google account with the **same email**.
4. Look at **My events**.
5. In the Supabase dashboard, **Authentication → Users**: count the users with that email and look at the providers.
6. Log out, then log in with **email and password** again.
7. Clean up: in the app, **Settings → Delete my account** (type `DELETE`).

**Test data**
- Your test Google account's email; a new password (10+ characters); event title `நிலா & அருண் Wedding`.

**Expected result**
- Step 4: the event `நிலா & அருண் Wedding` is there: it's the **same** account, not a new empty one.
- Step 5: **one** user with two providers (email and Google).
- Step 6: the password still works.
- Step 7: the account is deleted (both ways of logging in stop working).

**Actual result**
- Owner reported a pass (2026-12-22). Done with the existing confirmed email account from TC-ACCOUNT-011 (step 1 skipped). After "Continue with Google" the same account opened with its event; the password kept working. As expected.

**Status:** Pass · **Last run:** 2026-12-22 · https://feature-2-google-login.guests-webapp.pages.dev · device not recorded · Owner

### TC-ACCOUNT-019: Someone who signed up with your email but never confirmed it can't get into your Google account

| Field | Value |
| --- | --- |
| Requirement | FR-01-AC2, NFR-01 |
| Ticket | [#2](https://github.com/gayanhere/guests-webapp/issues/2) |
| Priority | High |
| Type | Security |
| Devices | Laptop Chrome, on the preview link |
| Automated by | none (needs a real Google login) |

**Why this test:** an attacker could sign up with **your** email and **their** password before you ever use the app, and never confirm it. Supabase's rule: when you later sign in with Google, the unconfirmed password login is **removed**, so the attacker's password stops working.

**Preconditions**
- Google sign-in is switched on for invite-test.
- No user yet with your test Google account's email (delete it in the Supabase dashboard if needed).

**Steps**
1. Play the attacker: in the Supabase dashboard (invite-test), **Authentication → Users → Add user → Create new user** with your test Google account's email and the password `Attacker-Pass-019`. **Untick Auto Confirm User.** (This is the same as an attacker signing up in the app and never confirming.) Check the new user shows as **waiting for verification**.
2. Play yourself: on the **preview link's** **Log in** page, tap **Continue with Google** and choose the Google account with that email.
3. In the Supabase dashboard, **Authentication → Users**: find the email and open the user. Look at the provider(s) and the status.
4. Back in the app, create an event, e.g. title `Private test 019`. Log out.
5. Play the attacker again: on the **Log in** page, log in with the email and `Attacker-Pass-019`.
6. Clean up: log in with Google, **Settings → Delete my account**.

**Test data**
- Your test Google account's email; password `Attacker-Pass-019` (made up for this test only).

**Expected result**
- Step 2: **My events** opens (you are logged in).
- Step 3: still **one** user with that email; its provider is **Google** (the email/password login is gone), and it no longer says "Waiting for verification".
- Step 5: "Email or password is incorrect." The attacker can't get in: this is the **PASS** result. (The password belongs to the attacker, not to you: you only ever used Google. A **confirmed** password would keep working, see TC-ACCOUNT-018; an unconfirmed one is removed on purpose, risks.md K-35.)
- **FAIL:** if step 5 lets the attacker in, they are inside **your** account and can see `Private test 019`. Stop: that is a **security bug** (severity Critical). Raise it before merging.

**Actual result**
- Owner reported a pass (2026-12-22). After "Continue with Google", the attacker's password `Attacker-Pass-019` was refused ("Email or password is incorrect"). As expected.

**Status:** Pass · **Last run:** 2026-12-22 · https://feature-2-google-login.guests-webapp.pages.dev · device not recorded · Owner

### TC-ACCOUNT-020: A Google-only account can be deleted

| Field | Value |
| --- | --- |
| Requirement | FR-01-AC2, FR-04-AC1, FR-04-AC2 |
| Ticket | [#2](https://github.com/gayanhere/guests-webapp/issues/2) |
| Priority | Medium |
| Type | Functional |
| Devices | One phone on the preview link |
| Automated by | none for Google accounts (`tests/e2e/delete-account.spec.ts` covers email accounts) |

**Preconditions**
- The test Google account from TC-ACCOUNT-016 exists in invite-test, with one event.

**Steps**
1. Log in with **Continue with Google** (test Google account).
2. Open **Settings**, type `DELETE`, tap **Delete my account**.
3. In the Supabase dashboard, look for the user and the event.
4. Tap **Continue with Google** again with the same account.

**Test data**
- Your test Google account.

**Expected result**
- Step 2: "Your account has been deleted". No password was asked for (the account has none).
- Step 3: no user, no event.
- Step 4: a **new, empty** account is created (the old events don't come back).

**Actual result**
- Owner reported a pass (2026-12-22): the Google-only account was deleted with the typed word only (no password asked); a new Google login afterwards started an empty account. As expected.

**Status:** Pass · **Last run:** 2026-12-22 · https://feature-2-google-login.guests-webapp.pages.dev · device not recorded · Owner

### TC-ACCOUNT-021: Continue with Google from the installed app (home-screen icon)

| Field | Value |
| --- | --- |
| Requirement | FR-01-AC1, NFR-11 |
| Ticket | [#2](https://github.com/gayanhere/guests-webapp/issues/2) |
| Priority | Medium |
| Type | Compatibility |
| Devices | iPhone Safari and Android Chrome, app added to the home screen from the preview link |
| Automated by | none |

**Why this test:** an installed web app that leaves for Google's screen can come back in the normal browser instead of the installed app, especially on iPhone. Then the person is logged in in Safari, but not in the app they started from.

**Preconditions**
- Google sign-in is switched on for invite-test. The preview link is added to the home screen (Safari: Share → **Add to Home Screen**; Chrome: ⋮ → **Add to Home screen** / **Install app**). Logged out inside the installed app.

**Steps**
1. Open the app from its home-screen icon. Tap **Log in**, then **Continue with Google**, and choose your test Google account.
2. Note where you end up: inside the installed app, or in Safari/Chrome.
3. Close everything and open the app again from its home-screen icon.

**Test data**
- Your test Google account.

**Expected result**
- Best case: step 2 ends on **My events inside the installed app**, and step 3 still shows **My events**.
- If step 2 ends in the normal browser instead, write down exactly what happened on each phone. This is a known risk (risks.md K-32), not a bug to fix in F1c; it decides what we tell couples (for example "log in before adding to the home screen").

**Actual result**
- Owner reported a pass (2026-12-22): Google sign-in started from the home-screen icon; after closing and reopening the app from its icon, it was still logged in as the same user, so the login finished inside the installed app (not in the normal browser). As expected. Phone model not recorded; other Tier 1 phones still to run.

**Status:** Pass (one phone) · **Last run:** 2026-12-22 · https://feature-2-google-login.guests-webapp.pages.dev · device not recorded · Owner

### TC-ACCOUNT-022: Google button and messages in Sinhala and Tamil, on a 360 px phone, with a screen reader

| Field | Value |
| --- | --- |
| Requirement | FR-01-AC3, NFR-10, NFR-11, NFR-12 |
| Ticket | [#2](https://github.com/gayanhere/guests-webapp/issues/2) |
| Priority | Medium |
| Type | Language, Accessibility |
| Devices | Laptop Chrome (local is enough: the button and messages don't need Google), screen reader NVDA or VoiceOver |
| Automated by | `tests/e2e/auth-a11y.spec.ts` (partial: axe scans of Login, Sign-up and the "cancelled" message in si/ta/en) |

**Preconditions**
- Local app running (see "How to run locally"). Not logged in.

**Steps**
1. Set the window to 360 px wide. Switch to **සිංහල** and open **Log in**, then **Sign-up**. Read the Google button and the "or" under it.
2. Open http://localhost:5173/auth/callback?error=access_denied (the address Google's Cancel sends you back to).
3. Repeat steps 1-2 in **தமிழ்**.
4. In English, with the screen reader on, Tab to the Google button.

**Test data**
- Languages si, ta; width 360 px.

**Expected result**
- Steps 1 and 3: the button shows Google's coloured "G" and the translated text, which isn't cut off. "Google" stays in English letters (it's Google's name).
- Step 2: the Login page with the "cancelled" message in that language, in a red box.
- Step 4: read as "Continue with Google, button" (the "G" picture isn't read out). After step 2, the message is read out as soon as the page opens.
- The wording makes sense to a native speaker (note any odd wording).

**Actual result**
- Claude, 2026-12-22, local app (Chromium emulated at 360 x 780, browser zoom 100%), Login, Sign-up and the "cancelled" return in si, ta and en:
  - Steps 1-3: no sideways scrolling and no cut-off text on any of the 9 screens; the Google button (44 px tall) shows the "G" and the full translated text; "or" / හෝ / அல்லது sits between the button and the email form; the "cancelled" message shows in a red box in the chosen language. As expected.
  - Step 4 (approximated with the browser's accessibility tree, not a real screen reader): the button is announced only by its text ("Continue with Google", "Google සමඟ ඉදිරියට යන්න", "Google மூலம் தொடரவும்"); the "G" picture is skipped; the message is an alert, so it is read out when the page opens. As expected.
  - **Still to do:** a real screen reader (NVDA or VoiceOver) pass, and the native-speaker wording review (exit criterion X-09, risk K-26).

**Status:** Pass (partial: real screen reader and native wording still to check) · **Last run:** 2026-12-22 · http://localhost:4173 (local) · Chromium emulated, 360 px · Claude

### TC-ACCOUNT-023: A crafted Google sign-in link can't send you to another website afterwards

| Field | Value |
| --- | --- |
| Requirement | FR-01-AC1, NFR-07 |
| Ticket | [#2](https://github.com/gayanhere/guests-webapp/issues/2) |
| Priority | High |
| Type | Security |
| Devices | Laptop Chrome |
| Automated by | `tests/config/supabase-config.test.ts` (partial: the local list of allowed return addresses). The cloud list can only be proven with a real Google login, so this case does it by hand |

**Why this test:** someone could send a couple a link that starts a real Google sign-in on our login service but asks to come back to **their** website, to steal the login code. Supabase must ignore return addresses that aren't on its allowed list.

**Preconditions**
- Google sign-in is switched on for invite-test. Not logged in on the preview link.

**Steps**
1. Paste this address into the browser's address bar and open it (all one line):
   `https://ffqzxfqrnmdgvcpuviwi.supabase.co/auth/v1/authorize?provider=google&redirect_to=https://example.com/auth/callback`
2. Choose your test Google account on Google's screen.
3. Look at the address you end up on.
4. Repeat steps 1-3 with `https://guests-webapp.pages.dev.example.com/auth/callback` in place of `https://example.com/auth/callback`.

**Test data**
- Return addresses `https://example.com/auth/callback` and `https://guests-webapp.pages.dev.example.com/auth/callback` (`example.com` is reserved for examples; nobody can own it).

**Expected result**
- Steps 3 and 4: you end up on **our** address (`https://guests-webapp.pages.dev/...`, the project's main address), **never** on `example.com` or `...pages.dev.example.com`. It doesn't matter whether that page shows you as logged in.
- If the browser lands on `example.com` (even with an error page), stop: that is a **security bug** (severity Critical). Write down only the part **before** `#` or `?`.
- **Never paste, share or screenshot the full address you land on.** This crafted link uses an older sign-in style that puts live login passes (`access_token`, `refresh_token`, `provider_token`) in the address. After the test, delete the test account (Settings → Delete my account) and remove the app's access at myaccount.google.com/permissions, so those passes die.

**Actual result**
- Owner, 2026-12-22: landed on `https://guests-webapp.pages.dev/` (our main address, Supabase's fallback), not on the foreign address. As expected. The landing address carried live login passes after `#`, and they were shared in a chat by mistake. They were revoked by deleting the test account and removing the Google app's access; the note under Expected result now warns about this. Our app ignores passes in the address (it reads logins only through `/auth/callback`), so they were never used.

**Status:** Pass · **Last run:** 2026-12-22 · https://feature-2-google-login.guests-webapp.pages.dev · laptop (browser not recorded) · Owner

## Execution log

| Cycle | Date | Build / URL | Tester | Device(s) | Run | Pass | Fail | Blocked | Notes |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| #1 Part 1b (cloud setup) | 2026-12-17 | https://chore-1-cloud-setup.guests-webapp.pages.dev (PR #16) | Owner | iPhone, Safari | 3 | 3 | 0 | 0 | TC-ACCOUNT-009 (iPhone only; Android still to run), 011 (invite-test), 012. TC-ACCOUNT-008 now runnable (was Blocked). |
| #2 F1c (Google login) | 2026-12-22 | https://feature-2-google-login.guests-webapp.pages.dev (branch `feature/2-google-login`) | Owner | not recorded | 7 | 7 | 0 | 0 | TC-ACCOUNT-016, 017, 018, 019 (security), 020, 021 (one phone), 023 (security). |
| #2 F1c (Google login) | 2026-12-22 | http://localhost:4173 (local build of `feature/2-google-login`) | Claude | Chromium emulated, 360 px | 1 | 1 (partial) | 0 | 0 | TC-ACCOUNT-022: layout and accessibility tree in si/ta/en; real screen reader and native-speaker wording still to check. |
