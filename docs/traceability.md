# Traceability Matrix: Release v1.0

| Item | Value |
| --- | --- |
| Document | Requirements-to-tests traceability |
| Version | 0.20 |
| Date | 2026-12-31 |
| Status | Draft: waiting for owner review |
| Related docs | [requirements.md](requirements.md), [test-strategy.md](test-strategy.md), [test-plan-v1.md](test-plan-v1.md), [../tests/manual/README.md](../tests/manual/README.md) |

---

## 1. Purpose

This table links every acceptance criterion in [requirements.md](requirements.md) to the tests that check it:

- **Manual test cases** (`TC-<FEATURE>-<number>`) in `tests/manual/<feature>.md`
- **Automated tests** (Playwright, Vitest, Deno) by file path

It answers two questions:
1. **Is every requirement tested?** Any row with status `Not covered` is a gap.
2. **If a requirement changes, which tests must change?** Find the row and follow the links.

Release exit criterion **X-01** ([test-plan-v1.md](test-plan-v1.md)) needs every **Must** row to show `Pass`.

## 2. How to update this file

1. **When adding a test**, in the same pull request, add its ID or file path to the matching row(s). One test may cover several rows; one row may need several tests.
2. **Manual test cases:** list IDs separated by commas: `TC-GUEST-001, TC-GUEST-004`.
3. **Automated tests:** list the file path; the test title inside the file starts with the AC ID (e.g. `FR-12-AC1 ...`), so the exact test can be found by searching for the ID.
4. **Status:** update after each test run on `main` / each manual test cycle:

| Status | Meaning |
| --- | --- |
| `Not covered` | No test exists yet |
| `Planned` | Test written but not yet executed |
| `Pass` | All linked tests passed in the latest run |
| `Fail` | At least one linked test failed (add the defect issue number in Notes) |
| `Blocked` | Can't be executed (add the reason in Notes) |
| `Withdrawn` | Requirement withdrawn; row kept for history |

5. **Never delete a row.** If a requirement is withdrawn, set status `Withdrawn`.
6. **CI check (gate 16):** a script verifies that every requirement ID used in test titles exists here and in `requirements.md`, and that every manual case ID in `tests/manual/` appears in this file.

## 3. Row template

Copy this row when a new requirement or AC is added:

```markdown
| FR-xx-ACn | Short summary | Must | TC-FEATURE-nnn | tests/e2e/feature.spec.ts | Not covered | |
```

Example (illustrative only; these tests don't exist yet):

| Req ID | Summary | Pri | Manual test cases | Automated tests | Status | Notes |
| --- | --- | --- | --- | --- | --- | --- |
| FR-12-AC1 | Duplicate warning across phone formats | Must | | | Not covered | F3c (the standard phone form it relies on is in place since F3a) |

## 4. Coverage summary

Update when statuses change.

| Feature | Total rows | Not covered | Planned | Pass | Fail | Blocked |
| --- | --- | --- | --- | --- | --- | --- |
| F1 Accounts | 15 | 2 | 13 | 0 | 0 | 0 |
| F2 Events | 9 | 2 | 7 | 0 | 0 | 0 |
| F3 Guests | 24 | 4 | 20 | 0 | 0 | 0 |
| F4 Import | 27 | 8 | 19 | 0 | 0 | 0 |
| F5 Cards | 24 | 24 | 0 | 0 | 0 | 0 |
| F6 Sending | 18 | 18 | 0 | 0 | 0 | 0 |
| F7 RSVP | 16 | 16 | 0 | 0 | 0 | 0 |
| F8 Headcount | 8 | 8 | 0 | 0 | 0 | 0 |
| Non-functional | 15 | 3 | 12 | 0 | 0 | 0 |
| **Total** | **156** | **85** | **71** | **0** | **0** | **0** |

---

## 5. Functional requirements

### F1 Accounts

| Req ID | Summary | Pri | Manual test cases | Automated tests | Status | Notes |
| --- | --- | --- | --- | --- | --- | --- |
| FR-01-AC1 | Google login lands on dashboard | Must | TC-ACCOUNT-016, TC-ACCOUNT-018, TC-ACCOUNT-021, TC-ACCOUNT-023 | `src/lib/auth/oauth-return.test.ts`, `tests/e2e/google-login.spec.ts`, `tests/config/supabase-config.test.ts`, `tests/preview/google-login.spec.ts` | Planned | #2 F1c: automated up to the trip to Google (Google sign-in asked for, return page `/auth/callback`, secure PKCE code, account chooser; return address on the allowed list). Preview check: the deployed button goes to invite-test, and invite-test passes it on to Google with our client, asking only for email and name (Google switched on for invite-test 2026-12-22). The real Google login, and that a crafted link can't return to another website (TC-ACCOUNT-023), are manual on the preview: TC-ACCOUNT-016, 018, 021 (installed app, one phone) and 023 (crafted link lands on our own site) passed 2026-12-22 |
| FR-01-AC2 | First Google login creates account | Must | TC-ACCOUNT-016, TC-ACCOUNT-018, TC-ACCOUNT-019, TC-ACCOUNT-020 | `tests/e2e/google-login.spec.ts` | Planned | #2 F1c: the Sign-up page has the same button (automated). Account creation by Supabase, joining an existing account with the same email, and removal of an unconfirmed password login (pre-account takeover) are manual on the preview: TC-ACCOUNT-016, 018, 019 and 020 passed 2026-12-22 |
| FR-01-AC3 | Cancelled Google pop-up: still logged out, friendly message | Must | TC-ACCOUNT-017, TC-ACCOUNT-022 | `src/lib/auth/oauth-return.test.ts`, `tests/e2e/google-login.spec.ts`, `tests/e2e/auth-a11y.spec.ts` | Planned | #2 F1c: Google's screen opens in the same tab (requirements 0.4 note). Cancel, other errors, a made-up code and an empty return address all lead to Login with a translated message and no session; text from the link is never shown. Automated tests pass (local); TC-ACCOUNT-017 passed on the preview 2026-12-22; TC-ACCOUNT-022 partly passed (layout and accessibility tree in si/ta/en; real screen reader and native wording still to check) |
| FR-02-AC1 | Email sign-up needs confirmation; password ≥ 8 chars | Must | TC-ACCOUNT-001, TC-ACCOUNT-002, TC-ACCOUNT-005, TC-ACCOUNT-010, TC-ACCOUNT-011 | `src/lib/validation/auth.test.ts`, `src/lib/auth/errors.test.ts`, `tests/config/supabase-config.test.ts`, `tests/api/auth.spec.ts`, `tests/e2e/signup-login.spec.ts` | Planned | #2: automated tests pass (local Supabase). TC-ACCOUNT-011 passed on invite-test (2026-12-17); other manual cases not run |
| FR-02-AC2 | Confirmed user logs in with email | Must | TC-ACCOUNT-005 | `src/lib/validation/auth.test.ts`, `tests/e2e/signup-login.spec.ts`, `tests/e2e/logout.spec.ts` | Planned | #2: automated tests pass; manual not run |
| FR-02-AC3 | Wrong password: generic message, no email enumeration | Must | TC-ACCOUNT-007, TC-ACCOUNT-011 | `src/lib/auth/errors.test.ts`, `tests/config/supabase-config.test.ts`, `tests/api/auth.spec.ts`, `tests/e2e/signup-login.spec.ts`, `tests/e2e/password-reset.spec.ts` | Planned | #2: login, reset and sign-up give the same answer for known and unknown emails. Sign-up relies on "Confirm phone" being ON (also on cloud projects). Residual: Supabase's fake sign-up answer has an empty `identities` list, which a careful attacker could spot; slowed by CAPTCHA + rate limits |
| FR-02-AC4 | Password reset link expires in 1 h, single use | Must | TC-ACCOUNT-003, TC-ACCOUNT-004, TC-ACCOUNT-011 | `src/lib/validation/auth.test.ts`, `tests/config/supabase-config.test.ts`, `tests/e2e/password-reset.spec.ts` | Planned | #2: single use automated; 1-hour expiry locked in by the settings test and checked manually (TC-ACCOUNT-004) |
| FR-02-AC5 | Login slowed or blocked after many failures from one address, CAPTCHA on every attempt | Must | TC-ACCOUNT-008, TC-ACCOUNT-011 | `tests/api/auth.spec.ts`, `tests/preview/public-api.spec.ts` | Planned | Reworded 2026-12-22 (owner decision, requirements 0.4): Supabase's per-address limit (30 per 5 minutes by default) plus the CAPTCHA, which the automated tests prove is required. The limit itself is checked by hand on invite-test (TC-ACCOUNT-008, not run): local limits are raised so tests can run |
| FR-03-AC1 | Logout returns to login, session removed | Must | TC-ACCOUNT-006 | `tests/e2e/logout.spec.ts` | Planned | #2: automated tests pass; manual not run |
| FR-03-AC2 | Back button / saved URL after logout shows login | Must | TC-ACCOUNT-006 | `tests/e2e/logout.spec.ts` | Planned | #2: includes Back to an older dashboard page (back-forward cache) on Chrome, Pixel and iPhone emulation |
| FR-04-AC1 | Delete account needs typed confirmation | Must | TC-ACCOUNT-013, TC-ACCOUNT-015 | `supabase/functions/delete-account/handler_test.ts`, `tests/api/delete-account.spec.ts`, `tests/e2e/delete-account.spec.ts` | Planned | #2 F1b: the button works only after typing `DELETE` (same word in every language, owner decision 2026-12-17); the server also refuses any body other than exactly `{"confirm":"DELETE"}`. Automated tests pass (local); manual not run |
| FR-04-AC2 | All data, files and login deleted | Must | TC-ACCOUNT-013, TC-ACCOUNT-014 | `supabase/functions/delete-account/handler_test.ts`, `supabase/functions/_shared/admin-key_test.ts`, `supabase/functions/_shared/cors_test.ts`, `src/lib/auth/account-gone.test.ts`, `tests/config/supabase-config.test.ts`, `scripts/check-db-gates.mjs`, `tests/api/delete-account.spec.ts`, `tests/access/delete-account.spec.ts`, `tests/e2e/delete-account.spec.ts`, `tests/preview/delete-account.spec.ts` | Planned | #2 F1b: login and every row deleted together (gate D: every table cascades from the login; #4 F3b: also with a household, whose extra rules must not block the deletion); only the caller's own account; this browser and other logged-in devices are logged out. **Files:** none exist yet; the storage-deletion step is added with F5 (cards/templates). Deployed to invite-test 2026-12-19 (owner OK): the preview check proves logged-out callers are refused there |
| FR-04-AC3 | Old RSVP / add-guests links show "no longer valid" | Must | | | Not covered | Waits for the links themselves (F4 add-guests, F7 RSVP); E2E-05 in the test plan covers it then |
| FR-04-AC4 | Deletion confirmation email, no guest data | Must | | | Not covered | Built in F6 with the email queue (owner decision 2026-12-17) |
| FR-04-AC5 | Partial failure retried; no partial data accessible | Must | TC-ACCOUNT-013 | `supabase/functions/delete-account/handler_test.ts`, `tests/e2e/delete-account.spec.ts` | Planned | #2 F1b: up to 3 attempts on the server (unit tests with a failing fake); if all fail, the user sees a message and can try again (E2E). No partial state is possible today: the login and all rows go in one database transaction. The F5 storage step must keep "no partial data accessible" |

### F2 Events

| Req ID | Summary | Pri | Manual test cases | Automated tests | Status | Notes |
| --- | --- | --- | --- | --- | --- | --- |
| FR-05-AC1 | Create event with all fields | Must | TC-EVENT-001, TC-EVENT-006, TC-EVENT-008 | `src/lib/validation/events.test.ts`, `tests/api/events.spec.ts`, `tests/e2e/events.spec.ts` | Planned | #3: automated tests pass; manual not run (TC-EVENT-008 runnable since #1 Part 1b). Also checked: RSVP deadline not after the event; text length limits |
| FR-05-AC2 | Required fields validated | Must | TC-EVENT-002 | `src/lib/validation/events.test.ts`, `tests/api/events.spec.ts`, `tests/e2e/events.spec.ts` | Planned | #3: form and database both refuse missing type, title, date, venue name |
| FR-05-AC3 | Map link must be https | Must | TC-EVENT-001, TC-EVENT-002 | `src/lib/validation/events.test.ts`, `tests/api/events.spec.ts`, `tests/e2e/events.spec.ts` | Planned | #3: form and database refuse http, javascript:, links hiding the real site with @, spaces |
| FR-05-AC4 | Sinhala/Tamil title and venue saved and shown | Must | TC-EVENT-003 | `src/lib/validation/events.test.ts`, `tests/api/events.spec.ts`, `tests/e2e/events.spec.ts` | Planned | #3: stored and shown character for character; drawing quality checked manually |
| FR-06-AC1 | Edits shown in app and RSVP pages | Must | TC-EVENT-004, TC-EVENT-006, TC-EVENT-008 | `src/lib/validation/events.test.ts`, `tests/e2e/events.spec.ts` | Planned | Partial (#3): edits shown in the app. RSVP pages part waits for F7 |
| FR-06-AC2 | Warning when date/time changed after cards sent | Must | | | Not covered | Waits for F6 (needs sent cards). #4 F3a added invitations |
| FR-07-AC1 | Delete confirmation shows guest/RSVP counts | Must | TC-EVENT-005, TC-EVENT-006, TC-EVENT-008, TC-GUEST-007 | `tests/e2e/events.spec.ts`, `tests/e2e/events-a11y.spec.ts` | Planned | Partial (#3): confirmation dialog (Cancel, Escape, confirm). #4 F3a: the dialog says how many guests are invited and that they stay (one / several / none). RSVP count waits for F7 |
| FR-07-AC2 | Event data deleted; guests kept without tag | Must | TC-GUEST-007 | `tests/api/guests.spec.ts`, `tests/e2e/events.spec.ts` | Planned | Partial (#4 F3a): the event's invitations (tags) are deleted with it; its guests stay, without that event. RSVPs, cards and send history will be deleted the same way (F5 to F7) |
| FR-07-AC3 | Deleted event's RSVP links show "no longer valid" | Must | | | Not covered | Waits for F7 (RSVP pages) |

### F3 Guests

| Req ID | Summary | Pri | Manual test cases | Automated tests | Status | Notes |
| --- | --- | --- | --- | --- | --- | --- |
| FR-08-AC1 | Add guest with name and optional fields | Must | TC-GUEST-001, TC-GUEST-004, TC-GUEST-010 | `src/lib/validation/guests.test.ts`, `tests/api/guests.spec.ts`, `tests/e2e/guests.spec.ts` | Planned | #4 F3a: name required (form and database); phone, email and events optional. #4 F3b step 1: household and greeting saved with the guest (`save_guest`); the household box on the form comes in step 3 |
| FR-08-AC2 | Sinhala/Tamil/English names saved exactly | Must | TC-GUEST-003, TC-GUEST-010 | `src/lib/validation/guests.test.ts`, `tests/api/guests.spec.ts`, `tests/e2e/guests.spec.ts` | Planned | #4 F3a: stored and shown character for character, including joined Sinhala letters; drawing quality checked manually |
| FR-08-AC3 | Phone formats normalised to +94… | Must | TC-GUEST-001, TC-GUEST-002, TC-GUEST-010 | `src/lib/phone.test.ts`, `src/lib/validation/guests.test.ts`, `tests/api/guests.spec.ts`, `tests/e2e/guests.spec.ts` | Planned | #4 F3a: all four forms plus hyphens, brackets, dots, a lost leading 0 and 00; overseas numbers starting with + kept (spaces removed). The database stores only the standard form. Owner decision 2026-12-22: Sri Lankan numbers must be mobiles |
| FR-08-AC4 | Invalid phone rejected | Must | TC-GUEST-002 | `src/lib/phone.test.ts`, `src/lib/validation/guests.test.ts`, `tests/api/guests.spec.ts`, `tests/e2e/guests.spec.ts` | Planned | #4 F3a: wrong length, letters, landlines, unknown country codes refused with a clear message |
| FR-08-AC5 | Invalid email rejected | Must | TC-GUEST-004 | `src/lib/validation/guests.test.ts`, `tests/api/guests.spec.ts`, `tests/e2e/guests.spec.ts` | Planned | #4 F3a: form and database (shape, 254 characters) |
| FR-08-AC6 | Edit/delete guest; deleted guest's link stops working | Must | TC-GUEST-005 | `src/lib/validation/guests.test.ts`, `tests/api/guests.spec.ts`, `tests/api/households.spec.ts`, `tests/e2e/guests.spec.ts`, `tests/e2e/guests-greeting.spec.ts` | Planned | Partial (#4 F3a): edit (saved all-or-nothing), delete with confirmation (tags deleted too), saving a guest deleted elsewhere. #4 F3b: editing keeps the household and greeting (step 2: also on screen, with the "Own greeting" marker); a household's main contact can't be deleted while other members remain. The RSVP-link part waits for F7 |
| FR-08-AC7 | Name max 100 characters | Must | TC-GUEST-004 | `src/lib/validation/guests.test.ts`, `tests/api/guests.spec.ts`, `tests/e2e/guests.spec.ts` | Planned | #4 F3a: 100 accepted, 101 refused (form and database) |
| FR-09-AC1 | Group guests into household with main contact | Must | TC-GUEST-017, TC-GUEST-019 | `tests/api/households.spec.ts`, `tests/access/households.spec.ts`, `src/lib/validation/households.test.ts`, `src/features/households/household-rules.test.ts`, `tests/e2e/households.spec.ts` | Planned | #4 F3b step 1 (database): a household has a name (1-100 characters, Sinhala and Tamil kept exactly) and one main contact who is a member; created and changed in one all-or-nothing step (`save_household`). Step 3 (screens): "Make a household…" from ticked guests; name and main contact required; the list shows members together under the household's name, main contact first and marked; rename and delete (guests stay) |
| FR-09-AC2 | Only main contact in send queue | Must | | | Not covered | F6 (household set up in F3b) |
| FR-09-AC3 | Household counts from main contact's RSVP | Must | | | Not covered | F7 |
| FR-09-AC4 | Removing main contact forces new choice | Must | TC-GUEST-017, TC-GUEST-018 | `tests/api/households.spec.ts`, `tests/access/households.spec.ts`, `src/lib/validation/households.test.ts`, `src/features/households/household-rules.test.ts`, `tests/e2e/households.spec.ts` | Planned | #4 F3b step 1 (database): the main contact can't leave, move to another household or be deleted while other members remain; swapping and removing in one save works; deleting the only member deletes the household (owner decision 2026-12-24). Step 3 (screens): unticking the main contact on Edit household asks for a new one; the delete dialog refuses a main contact with other members and leads to the household; a main contact's household is locked on the guest form; deleting the only member says the household goes too |
| FR-09-AC5 | Guest in at most one household | Must | TC-GUEST-018 | `tests/api/households.spec.ts`, `tests/access/households.spec.ts`, `src/features/households/household-rules.test.ts`, `tests/e2e/households.spec.ts` | Planned | #4 F3b step 1 (database): one household column per guest; joining another household moves the guest; an emptied household is removed. Step 3 (screens): a ticked guest from another household is labelled "moves from …" and moves; the main contact of another household that keeps members is refused with a clear message |
| FR-10-AC1 | Tags control queue and headcount per event | Must | | | Not covered | #4 F3a stores the tags (`invitations`); the queue and headcount use them in F6 and F8 |
| FR-10-AC2 | Bulk tag add/remove | Must | TC-GUEST-013, TC-GUEST-015 | `tests/api/guest-bulk.spec.ts`, `tests/access/invitations.spec.ts`, `src/features/guests/guest-selection.test.ts`, `tests/e2e/guests-select.spec.ts` | Planned | #4 F3b step 1 (database): `invite_guests` / `uninvite_guests` change many guests in one all-or-nothing step; already-invited and deleted guests skipped; another user's guests and events refused. Step 2 (screens): "Select guests" mode, tick boxes, "Select all shown", "Clear selection", "Done"; "Invite to event…" and "Remove from event…" pop-ups need a choice; Cancel changes nothing |
| FR-10-AC3 | Filter by tag with count | Must | TC-GUEST-006, TC-GUEST-014 | `tests/e2e/guests.spec.ts`, `tests/e2e/guests-select.spec.ts`, `src/features/guests/guest-selection.test.ts` | Planned | #4 F3a: filter by event (kept in the address), count with the event's name, message when nobody is invited. #4 F3b step 2: "Select all shown" follows the filter, and a ticked guest that the filter hides is never changed |
| FR-11-AC1 | Bulk greeting option | Must | TC-GUEST-014 | `tests/api/guest-bulk.spec.ts`, `tests/access/guests.spec.ts`, `src/features/guests/guest-selection.test.ts`, `tests/e2e/guests-select.spec.ts` | Planned | #4 F3b step 1 (database): `set_guests_greeting` in one step; ticked guests with their own greeting are changed too and lose the marker (owner decision 2026-12-24); a wrong value changes nobody. Step 2 (screens): "Set greeting…" pop-up, which first warns how many ticked guests have their own greeting |
| FR-11-AC2 | Per-guest override kept | Must | TC-GUEST-014 | `tests/api/guest-bulk.spec.ts`, `tests/api/households.spec.ts`, `tests/e2e/guests-select.spec.ts` | Planned | #4 F3b step 1 (database): a guest's own greeting survives bulk changes that don't tick them, and joining or leaving a household. Step 2: the same on screen (an unticked guest keeps their greeting and marker) |
| FR-11-AC3 | Override marker shown | Must | TC-GUEST-012 | `tests/e2e/guests-greeting.spec.ts`, `tests/e2e/guests-select.spec.ts`, `tests/e2e/guests-a11y.spec.ts` | Planned | #4 F3b step 2: choosing a greeting on the guest's form makes it their own; the card shows an "Own greeting" marker (a word, not colour alone); "Use the automatic greeting" removes it; a bulk greeting removes it from ticked guests |
| FR-11-AC4 | Greeting wording in card and messages, per language | Must | | | Not covered | F5 and F6 |
| FR-11-AC5 | Default greeting: "you", or "whole family" in household | Must | TC-GUEST-012, TC-GUEST-017, TC-GUEST-019 | `src/lib/greetings.test.ts`, `src/lib/validation/guests.test.ts`, `tests/api/households.spec.ts`, `tests/e2e/guests-greeting.spec.ts`, `tests/e2e/households.spec.ts` | Planned | #4 F3b step 1: the database sets "you" for new guests, "whole family" on joining a household and "you" on leaving, unless the guest has their own greeting (owner decision 2026-12-24); the app has the same rule for showing it before saving. Step 2: a new guest's form starts on "You"; a household member shows "Whole family", and "Use the automatic greeting" gives it back. Step 3: choosing a household on the form switches to "Whole family" before saving ("No household" back to "You"); an own greeting is kept when joining; members of a new household get "Whole family", and leaving or deleting the household gives "You" again |
| FR-12-AC1 | Duplicate warning across phone formats | Must | TC-GUEST-022, TC-GUEST-024 | `src/features/guests/duplicate-rules.test.ts`, `tests/e2e/guests-duplicates.spec.ts` | Planned | #4 F3c: on "Add a guest", a number already on the list (compared in its standard form, so `077 123 4567` = `+94771234567`) opens a warning naming the guest(s) who have it. Checked in the browser against the guest list read fresh at Save (owner decision 2026-12-27: no number in web addresses). On "Edit guest" only a CHANGED number is checked, with "Keep both" / "Go back" and a link to the other guest (owner decision 2026-12-27). Another user's guests never count |
| FR-12-AC2 | Keep / replace / merge / keep both | Must | TC-GUEST-022, TC-GUEST-023, TC-GUEST-025 | `src/features/guests/duplicate-rules.test.ts`, `tests/e2e/guests-duplicates.spec.ts`, `tests/e2e/guests-a11y.spec.ts` | Planned | #4 F3c: Keep existing (nothing added), Replace with new (the same guest gets the typed details), Merge (only differing details; starts with the existing value, the typed one where the existing is empty, and both sets of events, owner decision 2026-12-27), Keep both; "Go back" keeps the form; several guests on one number ask "Which guest?"; a main contact stays in their household (FR-09-AC4). Merging two guests already saved is not in v1 (risks K-49) |
| FR-12-AC3 | No phone = no phone duplicate check; similar-name hint | Must | TC-GUEST-024 | `src/features/guests/duplicate-rules.test.ts`, `tests/e2e/guests-duplicates.spec.ts` | Planned | #4 F3c: no number, no check; a hint under the name box lists up to 3 similar names (same words ignoring capitals, spaces, dots and order, or at most 2 letters different for names of 6+ letters; owner decision 2026-12-27), in Sinhala and Tamil too, never blocking. Watch for noisy hints in UAT (risks K-50) |
| FR-12-AC4 | Duplicates detected within import and against list | Must | TC-IMPORT-002 | `tests/api/guest-import.spec.ts`, `src/features/import/import-rules.test.ts`, `tests/e2e/guests-import.spec.ts` | Planned | #5 F4a: duplicates are found in the browser against the guest list read fresh at Import: a number on the list (written any accepted way) starts as Skip and can be Merge (adds only the import's events and a missing email, `import_guests`) or Keep both; the same number twice in one paste unticks the later row ("same number as row N"); a guest added meanwhile on another phone is noticed before saving (owner decisions 2026-12-29) |

### F4 Import

| Req ID | Summary | Pri | Manual test cases | Automated tests | Status | Notes |
| --- | --- | --- | --- | --- | --- | --- |
| AC-IMP-1 | Preview with problems and duplicates before save | Must | TC-IMPORT-001, TC-IMPORT-002, TC-IMPORT-003, TC-IMPORT-007 | `src/features/import/import-rules.test.ts`, `tests/e2e/guests-import.spec.ts`, `tests/e2e/import-a11y.spec.ts`, `tests/e2e/guests-import-file.spec.ts` | Planned | Applies to FR-13 to FR-17 #5 F4a: the preview shows each row with its problems (no name, name over 100 characters, invalid number), duplicates and a counts line. |
| AC-IMP-2 | Fix/untick rows; nothing saved until confirm | Must | TC-IMPORT-003, TC-IMPORT-007 | `tests/api/guest-import.spec.ts`, `src/features/import/import-rules.test.ts`, `tests/e2e/guests-import.spec.ts`, `tests/e2e/guests-import-file.spec.ts` | Planned | #5 F4a: rows can be corrected (Edit) or unticked; a ticked row with a problem blocks Import (owner decision 2026-12-29); nothing is saved before Import, and the whole import is saved in one all-or-nothing step (`import_guests`; one bad row, a deleted merge target or more than 1,000 rows saves nothing) |
| AC-IMP-3 | Summary: added / merged / skipped | Must | TC-IMPORT-001, TC-IMPORT-002 | `src/features/import/import-rules.test.ts`, `tests/e2e/guests-import.spec.ts` | Planned | #5 F4a: the guest list shows "Import finished. Added: X. Merged: Y. Skipped: Z."; skipped = unticked rows and rows set to Skip |
| AC-IMP-4 | Tags and greeting for all imported rows | Must | TC-IMPORT-001 | `tests/api/guest-import.spec.ts`, `tests/e2e/guests-import.spec.ts` | Planned | #5 F4a: "Invite everyone imported to" and "Greeting for the new guests" on the preview; new guests get both (no "own greeting" marker), merged guests get the events only |
| AC-IMP-5 | Sinhala/Tamil kept correctly (UTF-8) | Must | TC-IMPORT-001, TC-IMPORT-006, TC-IMPORT-007, TC-IMPORT-008, TC-IMPORT-013 | `tests/api/guest-import.spec.ts`, `src/features/import/paste-parser.test.ts`, `tests/e2e/guests-import.spec.ts`, `src/features/import/file-reader.test.ts`, `tests/unit/excel-files.test.ts`, `tests/e2e/guests-import-file.spec.ts`, `src/features/import/vcard-parser.test.ts`, `tests/e2e/guests-import-contacts.spec.ts` | Planned | #5 F4a: pasted Sinhala (with joined letters) and Tamil names are split and saved exactly |
| FR-13-AC1 | Paste: name and phone split per line | Must | TC-IMPORT-001 | `src/features/import/paste-parser.test.ts`, `tests/e2e/guests-import.spec.ts` | Planned | #5 F4a: "Name, phone", "Name phone", "Name" only and Tab-separated lines; numbering and bullets at the start removed; a number needs 3+ digits |
| FR-13-AC2 | Paste: empty lines and extra spaces ignored | Must | TC-IMPORT-001 | `src/features/import/paste-parser.test.ts`, `tests/e2e/guests-import.spec.ts` | Planned | #5 F4a: an empty paste says "Paste at least one guest." |
| FR-13-AC3 | Paste 1,000 lines: preview within 3 s | Must | TC-IMPORT-005 | `tests/api/guest-import.spec.ts`, `src/features/import/paste-parser.test.ts`, `src/features/import/import-rules.test.ts`, `tests/e2e/import-speed.spec.ts` | Planned | #5 F4a: 1,000 lines accepted, 1,001 refused with a message; the checks of 1,000 rows against 2,000 guests take well under a second (unit test); the database saves 1,000 rows in one call. Step 3: timed browser test on an imitated mid-range phone (calibrated Chrome slowdown, risk K-54): the preview of 1,000 lines appears in about 0.3-0.8 s (limit 3 s), drawn in parts; TC-IMPORT-005 times it on a real mid-range phone |
| FR-14-AC1 | CSV/XLSX ≤ 5 MB with column mapping | Must | TC-IMPORT-007, TC-IMPORT-008 | `src/features/import/file-reader.test.ts`, `src/features/import/column-mapping.test.ts`, `src/features/import/import-rules.test.ts`, `tests/unit/excel-files.test.ts`, `tests/e2e/guests-import-file.spec.ts`, `tests/api/guest-import.spec.ts`, `tests/access/households.spec.ts`, `tests/access/invitations.spec.ts` | Planned | #5 F4b: CSV (UTF-8 mark, quoted cells, semicolons) and `.xlsx` (first sheet only, empty rows skipped, row numbers kept) read in the browser; Name / Phone / Email / Household / Events columns chosen, only those kept; household and event columns saved (same-name rows share one household, an existing one is joined; a row's own events added; unknown event names only a note; a merge never changes the household; never another user's household or event) |
| FR-14-AC2 | Wrong type or > 5 MB rejected | Must | TC-IMPORT-008, TC-IMPORT-009 | `src/features/import/file-reader.test.ts`, `tests/unit/excel-files.test.ts`, `tests/e2e/guests-import-file.spec.ts` | Planned | #5 F4b: the type is checked from the name AND the first bytes: `.exe`, `.docx`, a renamed program / ZIP / PDF, a renamed Word file, an old `.xls`, a CSV not in UTF-8 and files over 5 MB are refused, each with its own message |
| FR-14-AC3 | Excel numeric phone without leading 0 recognised | Must | TC-IMPORT-007 | `tests/unit/excel-files.test.ts`, `tests/e2e/guests-import-file.spec.ts` | Planned | #5 F4b: 771234567 and 94773456789 stored as numbers come through in full and are saved as +94... |
| FR-14-AC4 | Automatic column mapping from header | Must | TC-IMPORT-007, TC-IMPORT-011 | `src/features/import/column-mapping.test.ts`, `src/features/import/sample-csv.test.ts`, `tests/e2e/guests-import-file.spec.ts` | Planned | #5 F4b: English, Sinhala and Tamil column names; without column names, the phone and name are guessed from the first guest; every choice can be changed and is kept when coming back from the preview |
| FR-14-AC5 | Sample CSV template downloadable | Must | TC-IMPORT-010 | `src/features/import/sample-csv.test.ts`, `tests/e2e/guests-import-file.spec.ts` | Planned | #5 F4b (owner decision 2026-12-30): column names + a Sinhala and a Tamil example with phone `07X XXX XXXX`, so importing it by mistake is blocked; UTF-8 mark so Excel shows the letters |
| FR-15-AC1 | .vcf 2.1/3.0/4.0 contacts in preview | Must | TC-IMPORT-013, TC-IMPORT-014 | `src/features/import/vcard-parser.test.ts`, `src/features/import/file-reader.test.ts`, `tests/e2e/guests-import-contacts.spec.ts` | Planned | #5 F4b step 3: Android 2.1 (quoted-printable, soft line breaks), iPhone 3.0 (grouped numbers) and 4.0 (`tel:`) read by our own parser; many contacts per file; a contacts file skips column matching; up to 20 MB and 1,000 contacts |
| FR-15-AC2 | Choose among several numbers; mobile pre-selected | Must | TC-IMPORT-013, TC-IMPORT-014, TC-IMPORT-015 | `src/features/import/vcard-parser.test.ts`, `tests/e2e/guests-import-contacts.spec.ts` | Planned | #5 F4b step 3: "Which number?" in the row; the first number marked mobile that the app accepts starts chosen (else the first accepted number) |
| FR-15-AC3 | Photos and other fields ignored, not stored | Must | TC-IMPORT-013 | `src/features/import/vcard-parser.test.ts`, `tests/e2e/guests-import-contacts.spec.ts` | Planned | #5 F4b step 3: only FN, N, TEL and EMAIL are read; photos, addresses and notes never reach the page or the database |
| FR-16-AC1 | Contact picker on Chrome Android | Should | TC-IMPORT-015, TC-IMPORT-016 | `src/features/import/contact-picker.test.ts`, `tests/e2e/guests-import-contacts.spec.ts` | Planned | #5 F4b step 3: browser tests use a stand-in picker (Playwright can't run Chrome on Android); the real picker is checked by TC-IMPORT-015 on a real device |
| FR-16-AC2 | Button hidden where unsupported; .vcf suggested | Should | TC-IMPORT-014, TC-IMPORT-016 | `src/features/import/contact-picker.test.ts`, `tests/e2e/guests-import-contacts.spec.ts` | Planned | #5 F4b step 3: the choice is not offered; the hint suggests exporting a `.vcf` file |
| FR-16-AC3 | Only selected contacts received | Should | TC-IMPORT-015 | `src/features/import/contact-picker.test.ts`, `tests/e2e/guests-import-contacts.spec.ts` | Planned | #5 F4b step 3: the page asks for name, phone and email only (never address or photo), several may be ticked; only the ticked contacts reach the preview |
| FR-17-AC1 | Create link: random token, label, expiry ≤ 60 days | Must | | | Not covered | |
| FR-17-AC2 | Contributor adds guests without login, with CAPTCHA | Must | | | Not covered | |
| FR-17-AC3 | Contributor cannot see existing list or others' entries | Must | | | Not covered | Security |
| FR-17-AC4 | Entries go to "Pending review" | Must | | | Not covered | |
| FR-17-AC5 | Duplicates flagged; approve / merge / reject / approve all | Must | | | Not covered | |
| FR-17-AC6 | Revoked/expired link shows "no longer valid" | Must | | | Not covered | |
| FR-17-AC7 | Wrong token reveals no data | Must | | | Not covered | Security rule 4 |
| FR-17-AC8 | Max 300 entries per link per day | Must | | | Not covered | |

### F5 Cards

| Req ID | Summary | Pri | Manual test cases | Automated tests | Status | Notes |
| --- | --- | --- | --- | --- | --- | --- |
| FR-18-AC1 | Upload JPG/PNG/PDF ≤ 10 MB, private, preview | Must | | | Not covered | |
| FR-18-AC2 | Multi-page PDF: choose name page | Must | | | Not covered | |
| FR-18-AC3 | Wrong type, renamed file, > 10 MB rejected | Must | | | Not covered | Security rule 6 |
| FR-18-AC4 | Low-resolution warning | Must | | | Not covered | |
| FR-19-AC1 | Draw, move, resize name box (touch and mouse) | Must | | | Not covered | |
| FR-19-AC2 | Alignment left/centre/right | Must | | | Not covered | |
| FR-19-AC3 | Optional greeting box follows greeting option | Must | | | Not covered | |
| FR-19-AC4 | Box position relative to card size | Must | | | Not covered | |
| FR-20-AC1 | Bundled fonts for each script | Must | | | Not covered | |
| FR-20-AC2 | Font size and colour | Must | | | Not covered | |
| FR-20-AC3 | Long name auto-shrinks; "Name too long" flag | Must | | | Not covered | |
| FR-21-AC1 | Correct Sinhala/Tamil shaping, no "□" | Must | | | Not covered | Native-speaker review |
| FR-21-AC2 | Mixed scripts use correct fonts | Must | | | Not covered | |
| FR-21-AC3 | Card language per event | Must | | | Not covered | |
| FR-22-AC1 | Preview with any guest and test names | Must | | | Not covered | |
| FR-22-AC2 | Preview matches output exactly | Must | | | Not covered | |
| FR-23-AC1 | One card per invited guest (main contacts), same format | Must | | | Not covered | |
| FR-23-AC2 | Generation in browser only | Must | | | Not covered | |
| FR-23-AC3 | Progress bar and cancel | Must | | | Not covered | |
| FR-23-AC4 | 500 guests without crash on mid-range Android | Must | | | Not covered | Real device needed |
| FR-23-AC5 | Edits mark cards "Needs regenerating" | Must | | | Not covered | |
| FR-24-AC1 | ZIP with one card per guest | Must | | | Not covered | |
| FR-24-AC2 | Safe, readable file names | Must | | | Not covered | |
| FR-24-AC3 | Same names get different file names | Must | | | Not covered | |

### F6 Sending

| Req ID | Summary | Pri | Manual test cases | Automated tests | Status | Notes |
| --- | --- | --- | --- | --- | --- | --- |
| FR-25-AC1 | Queue shows next unsent guest and Send button | Must | | | Not covered | |
| FR-25-AC2 | wa.me link to guest number with message and RSVP link | Must | | | Not covered | Real device needed |
| FR-25-AC3 | Marked Sent on return; next guest; Skip / Not sent | Must | | | Not covered | |
| FR-25-AC4 | No WhatsApp automation or WhatsApp login | Must | | | Not covered | Security rule 8 |
| FR-25-AC5 | Guests without phone listed separately | Must | | | Not covered | |
| FR-25-AC6 | Resume queue where stopped | Must | | | Not covered | |
| FR-26-AC1 | Share sheet with card image and text | Must | | | Not covered | Real device needed |
| FR-26-AC2 | Fallback where file share unsupported | Must | | | Not covered | |
| FR-26-AC3 | Mark Sent (Shared) | Must | | | Not covered | |
| FR-27-AC1 | Email all unsent with card and RSVP link | Must | | | Not covered | |
| FR-27-AC2 | Couple's display name; Reply-To couple | Must | | | Not covered | |
| FR-27-AC3 | Sent / Failed status with reason | Must | | | Not covered | |
| FR-27-AC4 | Max 500 emails per event per day | Must | | | Not covered | |
| FR-27-AC5 | Email says who invited and how to be removed | Must | | | Not covered | |
| FR-28-AC1 | Status per event shown | Must | | | Not covered | |
| FR-28-AC2 | Opened = RSVP link opened; no tracking pixels | Should | | | Not covered | |
| FR-28-AC3 | Link-preview bots don't count as Opened | Should | | | Not covered | |
| FR-28-AC4 | Filter by status | Must | | | Not covered | |

### F7 RSVP

| Req ID | Summary | Pri | Manual test cases | Automated tests | Status | Notes |
| --- | --- | --- | --- | --- | --- | --- |
| FR-29-AC1 | RSVP page shows card, events, language switch | Must | | | Not covered | |
| FR-29-AC2 | No login; token ≥ 22 random URL-safe chars | Must | | | Not covered | Security rule 4 |
| FR-29-AC3 | Wrong/expired/deleted token shows "no longer valid", no data | Must | | | Not covered | Security rule 4 |
| FR-29-AC4 | Only own data shown | Must | | | Not covered | Security |
| FR-29-AC5 | Link preview: event title and couple names only | Must | | | Not covered | AD-08 |
| FR-29-AC6 | Privacy note and "Remove my details" | Must | | | Not covered | |
| FR-30-AC1 | Attending / not attending per event | Must | | | Not covered | |
| FR-30-AC2 | Adults ≥ 1, children, drivers within limits | Must | | | Not covered | |
| FR-30-AC3 | Vegetarian count and note ≤ 200 chars | Must | | | Not covered | |
| FR-30-AC4 | Confirmation shown; headcount updates | Must | | | Not covered | |
| FR-30-AC5 | Change until deadline; read-only after | Must | | | Not covered | |
| FR-30-AC6 | Rate limit and CAPTCHA on submit | Must | | | Not covered | Security rule 5 |
| FR-31-AC1 | "Open in Maps" button | Must | | | Not covered | |
| FR-31-AC2 | No map link: address text, button hidden | Must | | | Not covered | |
| FR-32-AC1 | Google Calendar link and .ics download | Must | | | Not covered | |
| FR-32-AC2 | Correct details in Asia/Colombo time, no other guests' data | Must | | | Not covered | |

### F8 Headcount

| Req ID | Summary | Pri | Manual test cases | Automated tests | Status | Notes |
| --- | --- | --- | --- | --- | --- | --- |
| FR-33-AC1 | Totals per event (status counts, adults, children, drivers, meals) | Must | | | Not covered | |
| FR-33-AC2 | Households counted once | Must | | | Not covered | |
| FR-33-AC3 | Totals match individual RSVPs and export | Must | | | Not covered | |
| FR-33-AC4 | Meal notes list visible only to owner | Must | | | Not covered | |
| FR-34-AC1 | Export CSV and XLSX with totals and rows | Must | | | Not covered | |
| FR-34-AC2 | Sinhala/Tamil correct in Excel (UTF-8 BOM) | Must | | | Not covered | |
| FR-34-AC3 | "Totals only" export without names | Must | | | Not covered | |
| FR-34-AC4 | CSV injection escaped | Must | | | Not covered | Security |

## 6. Non-functional requirements

NFRs have several checks each; list all tests that cover any part of the NFR, and note partial coverage in Notes.

| Req ID | Summary | Pri | Manual test cases | Automated tests | Status | Notes |
| --- | --- | --- | --- | --- | --- | --- |
| NFR-01 | Data isolation: RLS, A vs B for every table | Must | TC-EVENT-009, TC-ACCOUNT-018, TC-ACCOUNT-019, TC-GUEST-011 | `tests/access/profiles.spec.ts`, `tests/access/events.spec.ts`, `tests/access/delete-account.spec.ts`, `tests/e2e/events.spec.ts`, `scripts/check-db-gates.mjs`, `tests/config/supabase-config.test.ts`, `tests/preview/public-api.spec.ts`, `tests/access/guests.spec.ts`, `tests/access/invitations.spec.ts`, `tests/e2e/guests.spec.ts`, `tests/access/households.spec.ts`, `tests/e2e/households.spec.ts`, `tests/e2e/guests-duplicates.spec.ts` | Planned | One `tests/access/` file per table. #2: `profiles` covered (read/insert/update/delete, A vs B and anon); CI gate 7 checks RLS on, access file present, no anon grants for every table. #3: `events` covered (A vs B all four operations, can't plant or move events via owner_id, anon refused; other user's event address shows "not found"; data cache emptied on log out). TC-EVENT-009 runnable since #1 Part 1b, not run yet. #2 F1b: the delete-account function can't be pointed at another user, and a visitor can't use it. #2 F1c: a Google login with the same email joins that account, and a never-confirmed password sign-up made by someone else is removed (TC-ACCOUNT-018, 019, manual) #4 F3a: `guests` and `invitations` covered (A vs B all operations; cross-account links refused by the "same owner" keys, directly and through `save_guest`; owner_id can't be set or changed; invitations can't be changed at all; anon refused, also for `save_guest`); another user's guest address shows "not found"; CI gate E: anon may not call any database function. #4 F3b: `households` covered (A vs B all operations; A can't put a guest into B's household, take over B's household through `save_household`, or make B's guest a member or main contact; owner_id can't be set; anon refused); the bulk functions can't touch B's guests, invitations or events, and anon can't call them; the preview check adds `households` and the four new functions. Step 3: another user's household address shows "Household not found". #4 F3c: another user's guest with the same number or a similar name is never shown as a duplicate. #5 F4a: `import_guests` can't merge into B's guest, can't use B's event (nothing saved), ignores an `owner_id` sent with a row, and anon can't call it; the preview check adds it. |
| NFR-02 | Secrets only in Edge Functions / env; secret scanning | Must | | `tests/fixtures/supabase-api.test.ts`, `.github/workflows/ci.yml` | Planned | Partial (#1 Part 1b): the tests' admin key never goes through Playwright, so it can't appear in failure traces or CI reports; preview checks run with no admin key at all. gitleaks and the bundle scan run in CI (gates 2 and 6) |
| NFR-03 | Random tokens ≥ 128 bits; WhatsApp only via wa.me / share | Must | | | Not covered | |
| NFR-04 | Privacy: minimum data, retention, deletion, guest removal, no PII in logs | Must | TC-ACCOUNT-013 | `supabase/functions/delete-account/handler_test.ts`, `tests/api/delete-account.spec.ts` | Planned | Partial (#2 F1b): account deletion removes the login and all rows at once (FR-04); the function's logs contain only the user id and attempt counts, never the login pass (unit test). Retention job and guest "Remove my details" come later |
| NFR-05 | Rate limits and CAPTCHA on public pages | Must | TC-ACCOUNT-008, TC-ACCOUNT-009, TC-ACCOUNT-011, TC-ACCOUNT-012 | `src/lib/auth/errors.test.ts`, `tests/config/supabase-config.test.ts`, `tests/api/auth.spec.ts`, `tests/preview/public-api.spec.ts`, `tests/preview/public-pages.spec.ts` | Planned | Partial (#2, #1 Part 1b): CAPTCHA token required on login, sign-up and reset. On invite-test (preview checks): a missing or fake token is refused on all three, proving the real secret is set; the real CAPTCHA box appears on the three pages in si/ta/en. Manual on invite-test 2026-12-17: TC-ACCOUNT-009 (iPhone; Android still to run), TC-ACCOUNT-011 and TC-ACCOUNT-012 passed. Rate limits still manual (TC-ACCOUNT-008, not run). RSVP and add-guests pages come later |
| NFR-06 | Upload types, sizes, private buckets | Must | | | Not covered | |
| NFR-07 | HTTPS, security headers, XSS-safe output, dependency audit | Must | | `tests/e2e/events.spec.ts`, `tests/config/security-headers.test.ts`, `tests/preview/security-headers.spec.ts`, `tests/preview/public-pages.spec.ts`, `tests/fixtures/index.ts`, `tests/preview/delete-account.spec.ts`, `tests/e2e/guests.spec.ts` | Planned | Partial (#3, #1 Part 1b, #2 F1b: on invite-test the delete-account function lets only our own app's addresses call it from a browser; other websites get no permission): HTML in event titles shown as text, never run. Security headers (HSTS, CSP, no framing, nosniff, referrer, permissions) defined in `public/_headers`, locked in by a unit test, checked on the real preview; the local copy sends the same headers, and every browser test fails on a CSP violation. ZAP comes later #4 F3a: HTML typed into a guest name is shown as text. |
| NFR-08 | Performance targets | Must | TC-IMPORT-005, TC-GUEST-027 | `tests/e2e/import-speed.spec.ts` | Planned | Partial (#5 F4a step 3, on an imitated mid-range phone, risk K-54): ticking a row in a 1,000-row preview reacts in about 20-80 ms (INP limit 200 ms); filtering a guest list of 1,000 guests takes about 125-230 ms (middle of 5 rounds, limit 300 ms). Lists are drawn in parts (risk K-19). Bug fix 2026-12-31 (F4b pull request): that filter test failed on GitHub (330-420 ms with all 1,000 cards drawn); the guest list is now drawn as you scroll (risk K-61) and the filter takes about 25-60 ms from the list as it opens; the time after scrolling through all 1,000 is reported with no limit. Real phone: TC-GUEST-027. RSVP page, dashboard load, card generation and headcount targets: Lighthouse CI and real device, later features |
| NFR-09 | Capacity: 10 events, 2,000 guests; 200 RSVPs/min | Should | TC-GUEST-027 | `tests/e2e/guests.spec.ts`, `tests/e2e/import-speed.spec.ts` | Planned | Partial (#4 F3a): the guest list reads in batches past the database's 1,000-row limit; 1,001 guests all shown. #5 F4a step 3: with 2,000 guests all cards appear and the filter still works on an imitated mid-range phone (times reported, no limit). 2026-12-31: the guest list is drawn as you scroll, so the tests scroll down until all 1,001 / 2,000 cards are drawn (risk K-61). k6 load test still to come |
| NFR-10 | Sinhala, Tamil, English UI, fonts, dates | Must | TC-I18N-001, TC-I18N-002, TC-I18N-003, TC-A11Y-001, TC-ACCOUNT-001, TC-ACCOUNT-003, TC-ACCOUNT-010, TC-ACCOUNT-015, TC-ACCOUNT-022, TC-EVENT-002, TC-EVENT-003, TC-GUEST-003, TC-GUEST-016, TC-GUEST-021, TC-GUEST-026, TC-IMPORT-006, TC-IMPORT-012, TC-IMPORT-017 | `src/locales/locales.test.ts`, `src/lib/dates.test.ts`, `tests/e2e/home.spec.ts`, `tests/e2e/signup-login.spec.ts`, `tests/e2e/events.spec.ts`, `tests/e2e/delete-account.spec.ts`, `tests/e2e/guests.spec.ts`, `tests/e2e/guests-a11y.spec.ts` | Planned | Partial (#1, #2, #3): language switch, detection, memory, key completeness; account and event screens and emails in si/ta/en; event dates and times in the NFR-10 formats (month names from the translation files, Sri Lanka wall-clock time, never converted). Automated tests pass; manual not run. Native-speaker review still to come #4 F3a: guest screens in si/ta/en, names sorted in each language's alphabetical order. #4 F3b step 2: greetings, the marker and Select mode in si/ta/en (draft wording, K-26). Step 3: household screens in si/ta/en; households sorted among guests in each language's order. #4 F3c: duplicate pop-ups, merge screen and similar-name hint in si/ta/en; the hint compares Sinhala and Tamil names too. #5 F4a: the import screens in si/ta/en (axe scans of every text; wording TC-IMPORT-006). |
| NFR-11 | Mobile-first 360 px, touch targets, PWA, offline message | Must | TC-ACCOUNT-010, TC-ACCOUNT-015, TC-ACCOUNT-021, TC-ACCOUNT-022, TC-EVENT-007, TC-EVENT-008, TC-GUEST-009, TC-GUEST-010, TC-GUEST-013, TC-GUEST-017, TC-GUEST-022, TC-IMPORT-001, TC-IMPORT-003, TC-IMPORT-005 |  | Planned | Partial (#2, #3): account and event screens at 360 px (manual). #2 F1c: Google sign-in from the installed app (TC-ACCOUNT-021, risk K-32) passed on one phone 2026-12-22. PWA and offline message still to come #4 F3a: guest screens at 360 px and on real phones (manual). #4 F3b step 2: Select mode on a real phone, the bar staying in reach while scrolling (manual). Step 3: making a household and the grouped list on a real phone (manual). #4 F3c: the duplicate pop-up on a real phone (manual). #5 F4a: the paste box and the preview checked at 360 px in si/ta/en (no sideways scrolling); real phones in TC-IMPORT-001, 003 and 005. |
| NFR-12 | WCAG 2.2 AA, axe, keyboard, screen readers | Must | TC-A11Y-001, TC-A11Y-002, TC-ACCOUNT-005, TC-ACCOUNT-015, TC-ACCOUNT-022, TC-EVENT-005, TC-EVENT-006, TC-EVENT-007, TC-GUEST-008, TC-GUEST-009, TC-GUEST-015, TC-GUEST-020, TC-GUEST-025, TC-GUEST-027, TC-IMPORT-004, TC-IMPORT-011, TC-IMPORT-017 | `tests/e2e/home.spec.ts`, `tests/e2e/auth-a11y.spec.ts`, `tests/e2e/events-a11y.spec.ts`, `tests/e2e/events.spec.ts`, `tests/e2e/delete-account.spec.ts`, `tests/e2e/guests-a11y.spec.ts`, `tests/e2e/import-a11y.spec.ts`, `tests/e2e/guests.spec.ts` | Planned | Partial (#1, #2, #3): axe on home, all account screens and the event list, form (with errors) and delete dialog in si/ta/en passes; delete dialog keyboard focus checked; #2 F1b: Settings (also with its error) and "account deleted" pages in si/ta/en; #2 F1c: Login with the "Google sign-in was cancelled" message in si/ta/en (the Google button is on the already-scanned Login and Sign-up screens); manual not run #4 F3a: axe on the filtered guest list, the guest form with errors and the delete dialog in si/ta/en. #4 F3b step 2: axe on Select mode with the greeting pop-up (warning and marker showing) and on the form with an own greeting, in si/ta/en. Step 3: axe on the household form with errors, a household group with the "can't be deleted yet" dialog, and a main contact's guest form, in si/ta/en. #4 F3c: axe on the duplicate pop-up (with "Please choose one." and "Which guest?"), the merge screen and the Edit page pop-up, in si/ta/en; the merge screen moves the focus to its heading. #5 F4a: axe on the paste box with its message and on the preview with every kind of row, in si/ta/en; the preview moves the focus to its heading, and a blocked Import to the first row that needs fixing (keyboard and screen reader: TC-IMPORT-004). 2026-12-31: "Show more guests" under a long guest list draws the next part and moves the focus to the first new guest (browser test with a stand-in that never reports scrolling; screen reader: TC-GUEST-027). |
| NFR-13 | Reliability: no data loss on dropped connection; backups | Should | | `tests/api/guests.spec.ts`, `tests/api/households.spec.ts`, `tests/api/guest-bulk.spec.ts`, `tests/api/guest-import.spec.ts` | Planned | Partial (#4 F3a): a guest and their events are saved in one all-or-nothing step (`save_guest`); a failed save keeps the typed values in the form. #4 F3b: households (`save_household`) and bulk changes are all-or-nothing too. #5 F4a: a whole import is all-or-nothing (`import_guests`). Backups not covered |
| NFR-14 | Browser support matrix | Must | | | Not covered | See test plan section 8 |
| NFR-15 | Testability: test ids, CI gates, SonarQube | Must | | `tests/fixtures/safe-targets.test.ts`, `tests/config/preview-address.test.ts`, `.github/workflows/ci.yml`, `scripts/check-db-gates.mjs`, `scripts/wait-for-preview.ts`, `sonar-project.properties`, `tests/config/coverage-scope.test.ts` | Planned | Partial (#1, #2): "never touch live" guard unit tests pass (now also checks the tests' own Supabase address); CI gates: secret scan, lint, format, type-check, unit, build, bundle scan, audit, database checks (gate 7), access + API + E2E tests on a throw-away local Supabase (gates 8-10). #1 Part 1b: gate 14 preview checks (CI waits for the pull request's Cloudflare preview of this commit, then runs `tests/preview/`); gate 13 SonarQube Cloud scan (coverage of logic files; a unit test keeps the local and SonarQube coverage lists the same). Lighthouse, ZAP and later gates still to come |

## 7. Change log

| Version | Date | Change |
| --- | --- | --- |
| 0.1 | 2026-12-08 | First draft: all v1 acceptance criteria listed, no tests yet. |
| 0.2 | 2026-12-08 | Issue #1 Part 1a: first tests linked to NFR-10, NFR-12, NFR-15 (partial coverage). |
| 0.3 | 2026-12-10 | Issue #2 (F1a, email accounts): tests linked to FR-02-AC1 to AC4, FR-03-AC1/AC2, NFR-01, NFR-05, NFR-11 (partial); FR-02-AC5 blocked until invite-test. Manual cases TC-ACCOUNT-001 to 012. |
| 0.4 | 2026-12-10 | Issue #3 (F2 Events): tests linked to FR-05-AC1 to AC4, FR-06-AC1 and FR-07-AC1 (partial), NFR-01, NFR-07, NFR-10, NFR-11, NFR-12. FR-06-AC2, FR-07-AC2 and FR-07-AC3 wait for F3/F6/F7. Manual cases TC-EVENT-001 to 009 (008 and 009 blocked until invite-test). |
| 0.5 | 2026-12-16 | Issue #1 Part 1b (cloud setup): tests linked to NFR-01, NFR-05, NFR-07 (preview checks against Cloudflare + invite-test; security headers), NFR-02 (admin key kept out of Playwright, now Planned) and NFR-15 (preview address, CI job). TC-ACCOUNT-012 partly automated. |
| 0.6 | 2026-12-17 | Issue #1 Part 1b: NFR-15 adds the SonarQube Cloud scan (gate 13) and the coverage-scope test. Manual results on invite-test: TC-ACCOUNT-009 (iPhone), 011, 012 passed; TC-ACCOUNT-008, TC-EVENT-008 and 009 unblocked. |
| 0.7 | 2026-12-19 | Issue #2 F1b (delete account): tests linked to FR-04-AC1, AC2 and AC5 (Deno unit tests of the function, API, access and E2E tests, gate D, preview check on invite-test); NFR-07 adds the function's browser-access (CORS) check; NFR-01, NFR-10, NFR-11, NFR-12 extended; NFR-04 partly covered. FR-04-AC3 waits for F4/F7 links, AC4 for the F6 email queue. Manual cases TC-ACCOUNT-013 to 015. |
| 0.8 | 2026-12-22 | Issue #2 F1c (Google login): tests linked to FR-01-AC1 to AC3 (unit tests of the return-address reader, browser tests up to the trip to Google, settings test for the allowed return addresses, axe scan of the "cancelled" message). FR-02-AC5 reworded by the owner and moved from Blocked to Planned. NFR-01, NFR-10, NFR-11, NFR-12 extended. Preview check `tests/preview/google-login.spec.ts`. Manual cases TC-ACCOUNT-016 to 023. |
| 0.9 | 2026-12-22 | Issue #4 F3a (guest list): tests linked to FR-08-AC1 to AC7 (AC6 partial) and FR-10-AC3; F2 leftovers FR-07-AC1 (guest count) and FR-07-AC2 (guests kept) now covered; NFR-01, NFR-07, NFR-10, NFR-11, NFR-12 extended; NFR-09 and NFR-13 partly covered. Notes say which part (F3b, F3c, F4 to F8) each open F3 row waits for. Manual cases TC-GUEST-001 to 011. |
| 0.10 | 2026-12-24 | Issue #4 F3b step 1 (database for households, greetings and bulk changes): tests linked to FR-09-AC1, AC4, AC5, FR-10-AC2, FR-11-AC1, AC2, AC5 (API, access and unit tests; screens follow in steps 2 and 3); FR-08-AC1, FR-08-AC6, FR-04-AC2, NFR-01 and NFR-13 extended. FR-11-AC3 waits for step 2 (the flag is stored). |
| 0.11 | 2026-12-26 | Issue #4 F3b step 2 (greetings and Select mode on screen): FR-11-AC3 moves from Not covered to Planned (marker on the guest card); browser, unit and axe tests added to FR-08-AC6, FR-10-AC2, FR-10-AC3, FR-11-AC1, AC2, AC5; NFR-10, NFR-11, NFR-12 extended. Manual cases TC-GUEST-012 to 016. |
| 0.12 | 2026-12-26 | Issue #4 F3b step 3 (household screens): browser, unit and axe tests and manual cases TC-GUEST-017 to 021 added to FR-09-AC1, AC4, AC5 and FR-11-AC5; NFR-01, NFR-10, NFR-11, NFR-12 extended. No status changes (the FR-09 rows were already Planned from step 1). Owner decision 2026-12-26: manual cases from F3b on run in the system test cycle (test plan section 4). |
| 0.13 | 2026-12-27 | Issue #4 F3c (duplicate warnings): FR-12-AC1, AC2 and AC3 move from Not covered to Planned (unit tests of the rules, browser tests, axe scans, manual cases TC-GUEST-022 to 026); NFR-01, NFR-10, NFR-11, NFR-12 extended. F3 summary 5 not covered / 19 planned; total 106 / 50. FR-12-AC4 stays with F4. |
| 0.14 | 2026-12-29 | Issue #5 F4a step 1 (database import function): AC-IMP-2, AC-IMP-4, AC-IMP-5 and FR-12-AC4 move from Not covered to Planned (API tests of `import_guests`; screens follow in step 2); FR-13-AC3 gets the 1,000-row database test (preview speed still to come); NFR-01 and NFR-13 extended. F3 summary 4 / 20, F4 24 / 3; total 102 / 54. |
| 0.15 | 2026-12-29 | Issue #5 F4a step 2 (paste and preview screens): AC-IMP-1, AC-IMP-3, FR-13-AC1, AC2 and AC3 move to Planned; unit tests of the paste reader and the preview rules, browser tests, axe scans and manual cases TC-IMPORT-001 to 006 added to the F4 rows and FR-12-AC4; NFR-10, NFR-11, NFR-12 extended. F4 summary 19 / 8; total 97 / 59. |
| 0.16 | 2026-12-29 | Issue #5 F4a step 3 (speed with big lists): `tests/e2e/import-speed.spec.ts` added to FR-13-AC3 (timed preview), NFR-08 (moves from Not covered to Planned: tap and filter times) and NFR-09 (2,000 guests); TC-IMPORT-005 linked to NFR-08. Non-functional summary 3 / 12; total 96 / 60. |
| 0.17 | 2026-12-30 | Issue #5 F4b step 1 (file import, database): FR-14-AC1 moves from Not covered to Planned (API and access tests of the household and event columns in `import_guests`). F4 summary 18 / 9; total 95 / 61. |
| 0.18 | 2026-12-30 | Issue #5 F4b step 2 (CSV and Excel files): FR-14-AC2 to AC5 move from Not covered to Planned and FR-14-AC1 is now fully linked (unit tests of the file reader, column matching and sample CSV; real `.xlsx` files in `tests/unit/excel-files.test.ts`; browser tests; manual cases TC-IMPORT-007 to 012); AC-IMP-1, AC-IMP-2, AC-IMP-5, NFR-10 and NFR-12 extended. F4 summary 14 / 13; total 91 / 65. |
| 0.19 | 2026-12-30 | Issue #5 F4b step 3 (contacts): FR-15-AC1 to AC3 and FR-16-AC1 to AC3 move from Not covered to Planned (unit tests of the vCard reader and the contact picker logic, browser tests with a stand-in picker, axe scans, manual cases TC-IMPORT-013 to 017); AC-IMP-5, NFR-10 and NFR-12 extended. F4 summary 8 / 19; total 85 / 71. |
| 0.20 | 2026-12-31 | Bug fix in the F4b pull request (#5): the guest list is drawn as you scroll (risk K-61). NFR-08, NFR-09 and NFR-12 notes updated; new browser test for "Show more guests"; manual case TC-GUEST-027 added to NFR-09 and NFR-12. No status changes. |
