# Manual test cases: Guests (F3)

Requirements: FR-08 to FR-12 · Feature code: GUEST

## Scope notes

- **This file covers issue #4 part F3a, the guest list:** add, edit and delete a guest, phone and email checks, the events a guest is invited to (tick boxes), and the filter by event. It also covers two F2 leftovers that needed guests: the delete-event dialog counts invited guests (FR-07-AC1), and those guests stay in the list (FR-07-AC2). It includes the parts of NFR-01, NFR-10, NFR-11 and NFR-12 that apply to these screens.
- **F3b step 2 (TC-GUEST-012 to 016):** a guest's greeting on the form, the "Own greeting" marker (FR-11-AC3, AC5), and "Select guests" mode: invite to or remove from an event, and set the greeting, for many guests at once (FR-10-AC2, FR-11-AC1, AC2).
- **F3b step 3 (TC-GUEST-017 to 021):** households (FR-09-AC1, AC4, AC5): make one from ticked guests, the grouped list with the main contact marked, Edit household (rename, take members out, change the main contact, delete), the household choice on the guest form with the greeting following it (FR-11-AC5), and the main-contact rules (can't be deleted, can't leave from the guest form, can't be moved while others remain).
- **F3c (TC-GUEST-022 to 026):** duplicate warnings (FR-12-AC1 to AC3): a phone number already on the list (typed any accepted way) on "Add a guest", with the four answers Keep existing, Replace with new, Merge and Keep both; the "Another guest has this phone number" warning on "Edit guest" (Keep both / Go back, owner decision 2026-12-27); and the "similar name" hint under the name box.
- **Long lists (TC-GUEST-027, added 2026-12-31 with the F4b pull request, issue #5):** the guest list is drawn as you scroll (first 50 guests, 200 more near the end) with a "Show more guests" button for keyboard and screen-reader users (NFR-08, NFR-09, NFR-12, risk K-61).
- **When to run (owner decision 2026-12-26):** from F3b on, these cases are run in the system test cycle before release, not before the pull request merges ([test-plan-v1.md](../../docs/test-plan-v1.md) section 4, risk R-16). TC-GUEST-012 onwards stay `Not run` until then.
- **Already automated** (Playwright on emulated Desktop Chrome, Pixel and iPhone, plus API and unit tests):
  - add a guest with every field
  - every accepted way of writing a phone number, and the refused ones (60+ unit cases)
  - empty name, 101-character name, wrong phone, wrong email
  - Sinhala and Tamil names kept exactly
  - edit a guest and change their events
  - delete a guest (dialog, Cancel, confirm)
  - saving a guest that was deleted elsewhere
  - filter by event with a count
  - 1,001 guests all shown
  - another user's guest shows "Guest not found"
  - HTML in a name is shown as text
  - the database refusing bad data sent around the form
  - access control on `guests` and `invitations` (user A vs user B, cross-account links, not-logged-in visitors)
  - axe scans of the list, form and dialog in all three languages
  - F3b: the greeting on the form and the marker; "Use the automatic greeting"; Select mode (invite, remove, set greeting, "Select all shown" following the filter, hidden guests never changed, the own-greeting warning, Cancel and "Please choose one."); axe scans of Select mode with its pop-up and of the form with an own greeting
  - F3c duplicates: the warning when the number is typed another way, naming the guest who has it; "Please choose one." and "Go back"; Keep existing (nothing added), Replace with new (same guest, new details), Merge (only differing details, starting picks, "Back", saved picks), Keep both; several guests on one number ("Which guest?"); a main contact staying in their household when merged; no phone, no check; the similar-name hint in English and Sinhala, leaving out the guest being edited; the Edit page warning with Keep both, Go back and the link to the other guest; an unchanged number not asked about; another user's guests never counted; 29 unit tests of the rules; axe scans of the pop-ups and the merge screen in all three languages
  - F3b households: make a household from ticked guests (grouped, main contact first and marked, greetings become "Whole family"); name and main contact required; Sinhala name; unticking the main contact asks for a new one; moving a guest from another household; refusing to move a main contact whose household keeps members; rename and delete (guests stay, greetings go back); refusing to delete a main contact, and the only member taking the household with them; the household choice on the guest form and the greeting following it; a main contact's household locked on the form; another user's household "not found"; axe scans of the household form, the household group with the blocked dialog, and a main contact's form; database rules and access control for households (API and access tests)

  See [traceability.md](../../docs/traceability.md). The cases below cover what automation can't judge: how the screens look and read, other browsers, keyboards and screen readers, real phones, and the cloud project.
- **Not in this part yet** (cases come with those parts):
  - F4: duplicates inside an import and against the list (FR-12-AC4) are in [import.md](import.md) (TC-IMPORT-002)
  - F6, F7 and F8: what an event tag controls later, meaning the sending queue, RSVP links and headcount (FR-10-AC1). A deleted guest's RSVP link stopping (FR-08-AC6) comes with F7.
- **Where to run:** on the Cloudflare preview of this branch (it uses `invite-test`), or locally.
  - **The preview needs the F3a database change on `invite-test` first.** Claude applies it with your OK. Until then the guest pages on the preview show "We couldn't load your guests".
  - Locally:
    1. Start Docker Desktop.
    2. Run `npm run db:start`.
    3. Run `npm run dev` and open **http://localhost:5173**.
    4. To look inside the database, open Supabase Studio at **http://127.0.0.1:54323** → Table Editor → `guests` / `invitations`.
- **Two accounts:** cases about other users' data need User B in a private/incognito window.
- **Phone numbers:** the numbers below are made up and may belong to real people. These cases only **store** numbers; nothing here opens WhatsApp or sends a message.
- Sinhala and Tamil wording is **draft** until native-speaker review (exit criterion X-09).

## Test cases

### TC-GUEST-001: Add a guest with every field on laptop browsers

| Field | Value |
| --- | --- |
| Requirement | FR-08-AC1, FR-08-AC3, FR-10 |
| Ticket | [#4](https://github.com/gayanhere/guests-webapp/issues/4) |
| Priority | High |
| Type | Happy path |
| Devices | Laptop: Chrome, Edge, Firefox |
| Automated by | `tests/e2e/guests.spec.ts` (partial: Chromium and WebKit engines only). Kept manual for Firefox and Edge, and the look of the screens |

**Preconditions**
- Logged in as User A, who has two events: a wedding `Nimali & Kasun's Wedding` and a homecoming `Homecoming at Kandy`, and no guests.
- App language: English.

**Test data**
- Name: `Sunil Perera`
- Phone: `077 123 4567`
- Email: `sunil@example.test`
- Invited to: both events

**Steps**
1. On **My events**, tap **Guest list**.
2. Note the message "You have no guests yet…", then tap **Add guest**.
3. Fill in the test data and tick both events.
4. Tap **Add guest**.
5. Open Supabase Studio → `guests`, then `invitations`.
6. Repeat steps 2–4 in Edge and Firefox with names `Sunil Perera Edge` and `Sunil Perera Firefox`.

**Expected result**
- After step 1: the **Guests** page opens.
- After step 4:
  - back on **Guests** with a green "Guest added." and "1 guest";
  - the card shows `Sunil Perera`, *Phone: +94771234567*, *Email: sunil@example.test*, and *Invited to:* both event titles (soonest event first), with **Edit** and **Delete** buttons.
- After step 5:
  - the guest row has `phone_e164` `+94771234567` and User A's `owner_id`;
  - there are two `invitations` rows for this guest, one per event.
- After step 6: the same result in Edge and Firefox; guests are sorted by name.

**Actual result**
-

**Status:** Not run · **Last run:** – · – · – · –

---

### TC-GUEST-002: Every way of writing a phone number, and numbers that are refused

| Field | Value |
| --- | --- |
| Requirement | FR-08-AC3, FR-08-AC4 |
| Ticket | [#4](https://github.com/gayanhere/guests-webapp/issues/4) |
| Priority | High |
| Type | Edge case / Negative |
| Devices | Laptop, Chrome |
| Automated by | `src/lib/phone.test.ts` (all forms), `tests/e2e/guests.spec.ts` (a few). Kept manual as an end-to-end check of the forms couples really type, and of the message wording |

**Preconditions**
- Logged in as User A. App language: English.

**Test data**

| # | Phone typed | Expected after saving |
| --- | --- | --- |
| 1 | `0771234567` | `+94771234567` |
| 2 | `077 123 4567` | `+94771234567` |
| 3 | `+94771234567` | `+94771234567` |
| 4 | `94771234567` | `+94771234567` |
| 5 | `077-123-4567` | `+94771234567` |
| 6 | `771234567` (the 0 lost, as Excel does) | `+94771234567` |
| 7 | `0094 77 123 4567` | `+94771234567` |
| 8 | `+61 491 570 006` (Australia) | `+61491570006` |
| 9 | `011 234 5678` (Colombo landline) | Refused |
| 10 | `077 123 456` (one digit short) | Refused |
| 11 | `077 ABC 4567` | Refused |
| 12 | `+94 11 234 5678` (landline with +94) | Refused |

**Steps**
1. For each row, open **Add guest**, type the name `Phone test <row number>` and the phone from the row, and tap **Add guest**.
2. For rows 1–8, check the phone on the guest's card. Then delete the guest before the next row.
3. For rows 9–12, read the message under the phone box.

**Expected result**
- Rows 1–8: saved; the card shows the number in the "Expected" column.
- Rows 9–12:
  - nothing is saved;
  - under the phone box: "Enter a Sri Lankan mobile number (10 digits, starting with 07) or an overseas number starting with +.";
  - the box has a red border;
  - the typed text stays, so it can be corrected.

**Actual result**
- As expected.

**Status:** Pass · **Last run:** 2026-12-24 · local, feature/4-guest-list @ 2adb16c · Laptop, Chrome · Gayan

---

### TC-GUEST-003: Sinhala and Tamil names and screens read naturally

| Field | Value |
| --- | --- |
| Requirement | FR-08-AC2, NFR-10 |
| Ticket | [#4](https://github.com/gayanhere/guests-webapp/issues/4) |
| Priority | High |
| Type | Language |
| Devices | Laptop, Chrome |
| Automated by | `tests/e2e/guests.spec.ts`, `tests/api/guests.spec.ts` (names stored and shown exactly), `src/locales/locales.test.ts` (every text exists in all three languages). Kept manual: whether letters look right and the wording reads naturally |

**Preconditions**
- Logged in as User A, with one event.

**Test data**
- Sinhala names: `සුනිල් පෙරේරා`, `ශ්‍රී ප්‍රියන්ත ජයසිංහ`
- Tamil name: `சுரேஷ் குமார்`

**Steps**
1. Switch the app to **සිංහල**. Add the two Sinhala guests and tick the event for one of them.
2. On **Add guest**, press the add button with an empty name and the phone `12345`. Read the messages.
3. Open the delete dialog of a guest, then **Cancel**.
4. Switch to **தமிழ்**. Add the Tamil guest, then repeat steps 2 and 3.
5. Use the **Show** filter in both languages.

**Expected result**
- The names show exactly as typed. Vowel signs and joined letters (ශ්‍රී, ප්‍රි) are not broken into pieces.
- Every heading, label, hint, message, button, count ("… guests"), filter and dialog is in the chosen language. No English is left except names and email addresses.
- Text wraps neatly and nothing overlaps.

**Actual result**
-

**Status:** Not run · **Last run:** – · – · – · –

---

### TC-GUEST-004: Wrong email, empty name and very long name

| Field | Value |
| --- | --- |
| Requirement | FR-08-AC1, FR-08-AC5, FR-08-AC7 |
| Ticket | [#4](https://github.com/gayanhere/guests-webapp/issues/4) |
| Priority | Medium |
| Type | Negative |
| Devices | Laptop, Chrome |
| Automated by | `tests/e2e/guests.spec.ts`, `src/lib/validation/guests.test.ts`, `tests/api/guests.spec.ts`. Kept manual: how the messages look and read |

**Preconditions**
- Logged in as User A, on **Add guest**.

**Test data**
- Emails: `sunil`, `sunil@example`, `sunil perera@example.test`
- A 101-character name: copy `Sunil Perera ` eight times (104 characters), then delete the last 3 characters
- A 100-character name: the same with one more character deleted

**Steps**
1. Leave the name empty and tap **Add guest**.
2. Type the name `Sunil Perera`, then try each email in turn, tapping **Add guest** each time.
3. Clear the email, paste the 101-character name and tap **Add guest**.
4. Delete one character (100 left) and tap **Add guest**.

**Expected result**
- Step 1: "This field is required." under the name; the cursor moves to the name box.
- Step 2: "Enter a valid email address, like name@example.com." each time; nothing saved.
- Step 3: "Use 100 characters or fewer."; nothing saved.
- Step 4: saved; the long name wraps on the card without making the page scroll sideways.

**Actual result**
-

**Status:** Not run · **Last run:** – · – · – · –

---

### TC-GUEST-005: Edit a guest, change their events, then delete them

| Field | Value |
| --- | --- |
| Requirement | FR-08-AC6, FR-10 |
| Ticket | [#4](https://github.com/gayanhere/guests-webapp/issues/4) |
| Priority | High |
| Type | Happy path |
| Devices | Laptop, Chrome (two tabs) |
| Automated by | `tests/e2e/guests.spec.ts`. Kept manual: two tabs open at once, and the look of the dialog |

**Preconditions**
- Logged in as User A, with the two events from TC-GUEST-001 and the guest `Sunil Perera`, invited to the wedding only.

**Test data**
- New name: `Sunil & Kamala Perera` · New phone: `94 77 765 4321` · Email: (cleared)

**Steps**
1. Tap **Edit** on `Sunil Perera`. Check the form shows the saved values, with only the wedding ticked.
2. Change to the test data, untick the wedding, tick the homecoming, and tap **Save changes**.
3. Open the guest list in a second tab and check the card.
4. In tab 1, tap **Edit** on the guest. In tab 2, **Delete** the guest (dialog → **Delete guest**).
5. In tab 1, change the name and tap **Save changes**.
6. Add another guest, then tap **Delete** on them, then **Cancel**, then **Delete** again and **Delete guest**.

**Expected result**
- Step 2:
  - "Changes saved.";
  - the card shows the new name, *Phone: +94777654321*, no email, and *Invited to:* the homecoming only.
- Step 3: the second tab shows the same values.
- Step 5:
  - "This guest no longer exists. They may have been deleted on another device.";
  - the guest is not added back.
- Step 6:
  - the dialog names the guest and says they will be removed from the list and every event;
  - **Cancel** keeps them;
  - **Delete guest** removes them with "Guest deleted.".

**Actual result**
-

**Status:** Not run · **Last run:** – · – · – · –

---

### TC-GUEST-006: Filter the guest list by event

| Field | Value |
| --- | --- |
| Requirement | FR-10-AC3 |
| Ticket | [#4](https://github.com/gayanhere/guests-webapp/issues/4) |
| Priority | Medium |
| Type | Happy path |
| Devices | Laptop, Chrome |
| Automated by | `tests/e2e/guests.spec.ts`. Kept manual: how the filter and count look, and the Back button |

**Preconditions**
- Logged in as User A with the two events and three guests:
  - `Guest One`, invited to both events;
  - `Guest Two`, invited to the wedding only;
  - `Guest Three`, with no events.

**Steps**
1. Open **Guest list**. Read the count.
2. In **Show**, choose the wedding. Read the count and the list.
3. Choose the homecoming, then reload the page (F5).
4. Choose **All guests**.
5. Choose the homecoming, tap **My events**, then the browser's **Back** button.

**Expected result**
- Step 1: "3 guests"; all three listed.
- Step 2: "2 guests invited to Nimali & Kasun's Wedding"; only Guest One and Guest Two.
- Step 3: after the reload the homecoming is still chosen: "1 guest invited to Homecoming at Kandy", only Guest One.
- Step 4: "3 guests" again.
- Step 5: Back returns to the guest list with the homecoming still chosen.

**Actual result**
-

**Status:** Not run · **Last run:** – · – · – · –

---

### TC-GUEST-007: Deleting an event counts its guests, who stay in the list

| Field | Value |
| --- | --- |
| Requirement | FR-07-AC1, FR-07-AC2 |
| Ticket | [#4](https://github.com/gayanhere/guests-webapp/issues/4) (F2 leftovers from [#3](https://github.com/gayanhere/guests-webapp/issues/3)) |
| Priority | High |
| Type | Happy path |
| Devices | Laptop, Chrome |
| Automated by | `tests/e2e/events.spec.ts`, `tests/api/guests.spec.ts`. Kept manual: how the dialog reads in all three languages |

**Preconditions**
- The set-up of TC-GUEST-006.

**Steps**
1. On **My events**, tap **Delete** on the wedding. Read the dialog in English, then switch to සිංහල and தமிழ் and read it again.
2. Tap the delete button in the dialog.
3. Open **Guest list**.
4. Open the delete dialog of the homecoming, then **Cancel**.

**Expected result**
- Step 1: the dialog says the event will be deleted, then "2 invited guests will stay in your guest list, without this event." (and the same meaning in Sinhala and Tamil).
- Step 3:
  - still "3 guests";
  - Guest One is invited to the homecoming only;
  - Guest Two shows "Not invited to any event yet".
- Step 4: "1 invited guest will stay…" (one guest: the singular wording).

**Actual result**
- As expected.

**Status:** Pass · **Last run:** 2026-12-24 · local, feature/4-guest-list @ 2adb16c · Laptop, Chrome · Gayan

---

### TC-GUEST-008: Guest screens with the keyboard only and with a screen reader

| Field | Value |
| --- | --- |
| Requirement | NFR-12 |
| Ticket | [#4](https://github.com/gayanhere/guests-webapp/issues/4) |
| Priority | Medium |
| Type | Accessibility |
| Devices | Laptop: Chrome + NVDA (Windows); iPhone: Safari + VoiceOver |
| Automated by | `tests/e2e/guests-a11y.spec.ts` (axe scans), `tests/e2e/guests.spec.ts` (focus moves to the first error, Cancel is focused in the dialog). Kept manual: what a screen reader actually says |

**Preconditions**
- Logged in as User A with two events and a few guests.

**Steps**
1. Using only **Tab**, **Shift+Tab**, **Space** and **Enter**: add a guest, ticking an event with Space.
2. Press **Add guest** with a wrong phone number. Listen to and watch what happens.
3. Change the **Show** filter with the arrow keys.
4. Open the delete dialog of a guest, press **Escape**, then open it again and delete.
5. With NVDA (or VoiceOver), move through a guest card and the "Invited to" group.

**Expected result**
- Every control can be reached and used in a sensible order, with a visible focus outline.
- Step 2:
  - the cursor moves to the phone box;
  - the screen reader reads the label, the hint and the error.
- Step 3: the new count is announced (e.g. "2 guests invited to …").
- Step 4:
  - focus starts on **Cancel**;
  - **Escape** closes the dialog without deleting;
  - focus returns to the guest's **Delete** button.
- Step 5:
  - the card is announced with the guest's name;
  - the buttons are read as "Edit <name>" and "Delete <name>";
  - the tick boxes are read as a group called "Invited to (optional)".

**Actual result**
-

**Status:** Not run · **Last run:** – · – · – · –

---

### TC-GUEST-009: Guest screens at 360 px width and 200% zoom

| Field | Value |
| --- | --- |
| Requirement | NFR-11, NFR-12 |
| Ticket | [#4](https://github.com/gayanhere/guests-webapp/issues/4) |
| Priority | Medium |
| Type | Layout |
| Devices | Laptop, Chrome DevTools device mode at 360 × 740; Chrome at 200% zoom |
| Automated by | Not automated (visual tests come later) |

**Preconditions**
- Logged in as User A with two events with long titles (about 60 characters each). There is a guest with a long name, a phone, a long email, and both events.

**Steps**
1. Set the width to 360 px. Open the guest list, the add form and the edit form, in English, Sinhala and Tamil.
2. Open the delete dialog.
3. Back on a normal width, zoom Chrome to 200% and repeat steps 1–2 in English.

**Expected result**
- No sideways scrolling.
- Long names, emails and event titles wrap inside the card, and long event titles wrap next to their tick boxes.
- Buttons and tick boxes are at least 44 px tall and easy to tap.
- The dialog fits the screen.

**Actual result**
-

**Status:** Not run · **Last run:** – · – · – · –

---

### TC-GUEST-010: Add and edit guests on real phones

| Field | Value |
| --- | --- |
| Requirement | FR-08-AC1, FR-08-AC2, FR-08-AC3, NFR-11 |
| Ticket | [#4](https://github.com/gayanhere/guests-webapp/issues/4) |
| Priority | High |
| Type | Real device |
| Devices | Tier 1: Samsung mid-range (Chrome, Samsung Internet), Redmi (Chrome), iPhone (Safari) |
| Automated by | `tests/e2e/guests.spec.ts` (partial: emulated Pixel and iPhone). Kept manual: real keyboards and pasting behave differently from emulation (test plan risk R-10) |

**Preconditions**
- The preview link of this branch. `invite-test` has the F3a database change.
- Logged in as User A on the phone, with one event.

**Test data**
- Name: `සුනිල් පෙරේරා`, typed with the phone's Sinhala keyboard
- Phone: copy a number from the phone's Contacts app (any contact, e.g. `077 123 4567` saved as a test contact) and paste it

**Steps**
1. Open **Guest list → Add guest**. Tap the phone box and look at the keyboard.
2. Type the name with the Sinhala keyboard. Paste the copied phone number. Tick the event.
3. Tap **Add guest**.
4. **Edit** the guest and change the phone to an overseas number starting with `+`.

**Expected result**
- Step 1: the phone box opens the number keypad (with `+`).
- Steps 2–3:
  - the pasted number is accepted even if it contains spaces, hyphens or brackets;
  - the card shows it as `+94…`;
  - the Sinhala name looks right.
- Step 4: the overseas number is saved without spaces.
- Throughout: every button and tick box is easy to tap, and the form isn't hidden behind the keyboard.

**Actual result**
-

**Status:** Not run · **Last run:** – · – · – · –

---

### TC-GUEST-011: Another user's guest can't be opened on the cloud test project

| Field | Value |
| --- | --- |
| Requirement | NFR-01 |
| Ticket | [#4](https://github.com/gayanhere/guests-webapp/issues/4) |
| Priority | High |
| Type | Security |
| Devices | Laptop, Chrome (normal + incognito window) |
| Automated by | `tests/access/guests.spec.ts`, `tests/access/invitations.spec.ts`, `tests/e2e/guests.spec.ts` (full, on the **local** database); `tests/preview/public-api.spec.ts` (logged-out visitors on `invite-test`). Kept manual: proves the **cloud** project's rules for logged-in users |

**Preconditions**
- The preview link of this branch. `invite-test` has the F3a database change.
- User A (normal window) and User B (incognito window) are logged in on the preview.
- User B has a guest `B's private guest`.

**Test data**
- The address of B's guest, copied from B's **Edit** button: `https://<preview>/guests/<B's guest id>/edit`

**Steps**
1. In User B's window, tap **Edit** on `B's private guest` and copy the address from the address bar.
2. Paste that address into User A's window and press **Enter**.
3. In User A's window, open **Guest list**.

**Expected result**
- After step 2: "Guest not found" ("This guest doesn't exist or isn't yours."); none of B's details appear.
- After step 3: B's guest is not listed.

**Actual result**
- Run on the **local** database instead of the preview: as expected (the other user's guest could not be opened).
- Still to do: the same check on the preview link, which is what proves the **cloud** project's rules.

**Status:** Pass (local only) · **Last run:** 2026-12-24 · local, feature/4-guest-list @ 2adb16c · Laptop, Chrome · Gayan

---

### TC-GUEST-012: Choose a guest's greeting, see the marker, and go back to the automatic one

| Field | Value |
| --- | --- |
| Requirement | FR-11-AC3, FR-11-AC5 |
| Ticket | [#4](https://github.com/gayanhere/guests-webapp/issues/4) |
| Priority | Medium |
| Type | Happy path |
| Devices | Laptop, Chrome |
| Automated by | `tests/e2e/guests-greeting.spec.ts`. Kept manual: how the marker and the note look and read |

**Preconditions**
- Logged in as User A, with no guests yet.

**Test data**
- Guests: `කමලා සිල්වා` (Sinhala), `Mr & Mrs Perera`

**Steps**
1. Tap **Add guest**. Look at **Greeting**.
2. Type the name `කමලා සිල්වා` and tap **Add guest**. Look at her card.
3. Add `Mr & Mrs Perera`, choosing **Both of you** before tapping **Add guest**. Look at the card.
4. Tap **Edit** on `Mr & Mrs Perera`. Read the note under **Greeting**.
5. Tap **Use the automatic greeting**, then **Save changes**. Look at the card.

**Expected result**
- Step 1: **You** is already chosen. There is no note about an own greeting.
- Step 2: the card shows "Greeting: You" with no marker.
- Step 3: the card shows "Greeting: Both of you" and a small **Own greeting** marker next to it. The marker is a word in a pale box, easy to see, not just a colour.
- Step 4: **Both of you** is chosen. The note says it is this guest's own greeting and stays the same if they join or leave a household. A **Use the automatic greeting** button is shown.
- Step 5: **You** becomes chosen and the note disappears. After saving, the card shows "Greeting: You" with no marker.

**Actual result**
-

**Status:** Not run · **Last run:** – · – · – · –

---

### TC-GUEST-013: Select many guests on a phone, invite them to an event, then remove them

| Field | Value |
| --- | --- |
| Requirement | FR-10-AC2, NFR-11 |
| Ticket | [#4](https://github.com/gayanhere/guests-webapp/issues/4) |
| Priority | High |
| Type | Happy path |
| Devices | Android phone, Chrome |
| Automated by | `tests/e2e/guests-select.spec.ts` (emulated phones). Kept manual: a real touch screen, the bar staying in reach while scrolling a long list |

**Preconditions**
- Logged in as User A on the phone, with the two events from TC-GUEST-001 (wedding and homecoming).
- At least **15 guests**, none invited yet (enough to scroll), including `සුනිල් පෙරේරා` and `குமார் ராஜா`.

**Steps**
1. Open **Guest list** and tap **Select guests**.
2. Tick `සුනිල් පෙරේරා`, `குமார் ராஜா` and one guest near the **bottom** of the list. Scroll up and down while ticking.
3. Tap **Invite to event…**, choose the wedding, tap **Invite**.
4. With the same guests still ticked, tap **Remove from event…**, choose the wedding, tap **Remove**.
5. Tap **Done**.

**Expected result**
- Step 1: a bar appears with "0 selected", **Select all shown**, **Clear selection**, **Invite to event…**, **Remove from event…** and **Set greeting…**. The change buttons are greyed out. Each card has a **Select** tick box.
- Step 2: the bar stays at the top of the screen while scrolling, and its count goes up to "3 selected". The tick boxes are easy to tap. Nothing scrolls sideways.
- Step 3: the pop-up says "Invite 3 selected guests to:" and lists both events. Afterwards the bar shows "3 guests are now invited to Nimali & Kasun's Wedding.", and those three cards list the wedding. The other guests don't.
- Step 4: "Remove" is red. Afterwards: "3 guests are no longer invited to Nimali & Kasun's Wedding.", and the three cards say "Not invited to any event yet".
- Step 5: the bar and tick boxes disappear.

**Actual result**
-

**Status:** Not run · **Last run:** – · – · – · –

---

### TC-GUEST-014: Set the greeting for many guests: the warning, and guests who are not ticked

| Field | Value |
| --- | --- |
| Requirement | FR-11-AC1, FR-11-AC2, FR-10-AC3 |
| Ticket | [#4](https://github.com/gayanhere/guests-webapp/issues/4) |
| Priority | High |
| Type | Edge case |
| Devices | Laptop, Chrome |
| Automated by | `tests/e2e/guests-select.spec.ts`, `tests/api/guest-bulk.spec.ts`. Kept manual: the warning reads clearly before anything changes |

**Preconditions**
- Logged in as User A, with the wedding event and four guests:
  - `Guest One` and `Guest Two`, invited to the wedding, automatic greeting;
  - `Guest Three`, invited to the wedding, own greeting **Both of you** (chosen on the form);
  - `Guest Four`, not invited, own greeting **Whole family**.

**Steps**
1. Open **Guest list**, tap **Select guests**, and tick `Guest Four`.
2. In **Show**, choose the wedding. Read the bar's count.
3. Tap **Select all shown**. Read the count.
4. Tap **Set greeting…**. Read the pop-up.
5. Tap **Set greeting** without choosing anything.
6. Choose **Whole family** and tap **Set greeting**.
7. In **Show**, choose **All guests** and look at all four cards.

**Expected result**
- Step 2: `Guest Four` is hidden. The bar says "0 selected", because hidden guests never count.
- Step 3: "3 selected".
- Step 4: "Choose the greeting for 3 selected guests." and a highlighted warning: "1 selected guest has their own greeting. It will be replaced, and the “Own greeting” marker removed."
- Step 5: "Please choose one." appears under the choices; nothing changes.
- Step 6: "3 guests now have the greeting “Whole family”."
- Step 7: Guests One, Two and Three show "Whole family" **without** a marker. `Guest Four` still shows "Whole family" **with** the **Own greeting** marker; it was never changed.

**Actual result**
-

**Status:** Not run · **Last run:** – · – · – · –

---

### TC-GUEST-015: Select mode with the keyboard only and with a screen reader

| Field | Value |
| --- | --- |
| Requirement | NFR-12, FR-10-AC2 |
| Ticket | [#4](https://github.com/gayanhere/guests-webapp/issues/4) |
| Priority | Medium |
| Type | Accessibility |
| Devices | Laptop, Chrome (keyboard); Android phone with TalkBack, or iPhone with VoiceOver |
| Automated by | `tests/e2e/guests-a11y.spec.ts` (axe scans only). Kept manual: real keyboard and screen-reader use |

**Preconditions**
- Logged in as User A with the wedding event and three guests.

**Steps**
1. Keyboard only: with **Tab** reach **Select guests** and press **Enter**. Tick two guests with **Space**.
2. Tab to **Set greeting…** and press **Enter**. Use the arrow keys to choose **Both of you**, Tab to **Set greeting** and press **Enter**.
3. Open **Invite to event…** again and press **Escape**.
4. With the screen reader on, tick a guest's **Select** box, then open **Set greeting…**.

**Expected result**
- Steps 1 and 2: every control can be reached with a visible focus outline. The pop-up starts on **Cancel**; the arrow keys move between the three greetings.
- Step 3: Escape closes the pop-up; the focus returns to **Invite to event…**; nothing changed.
- Step 4: the box is read as "Select <guest name>, checkbox". The new count ("1 selected") is announced. The pop-up is read as a dialog with its title, and the greetings as a group named "Greeting".

**Actual result**
-

**Status:** Not run · **Last run:** – · – · – · –

---

### TC-GUEST-016: Greetings and Select mode read naturally in Sinhala and Tamil

| Field | Value |
| --- | --- |
| Requirement | NFR-10, FR-11 |
| Ticket | [#4](https://github.com/gayanhere/guests-webapp/issues/4) |
| Priority | Medium |
| Type | Localisation |
| Devices | Laptop, Chrome (ideally with the native-speaker reviewer) |
| Automated by | `src/locales/locales.test.ts` (every text exists in all three languages). Kept manual: whether the words are natural |

**Preconditions**
- The set-up of TC-GUEST-014.

**Steps**
1. Switch to **සිංහල**. Open a guest's **Edit** page and read **Greeting**, its three choices and the own-greeting note.
2. On the guest list, use **Select guests**, tick two guests, and open each of the three pop-ups (Cancel each time). Read the bar, the pop-ups and the warning.
3. Do one **Set greeting** and read the notice.
4. Repeat steps 1 to 3 in **தமிழ்**.

**Expected result**
- The words for You / Both of you / Whole family suit a wedding invitation in each language.
- All texts are complete and natural; none are in English, cut off or overlapping.
- Note any wording to change for the native-speaker review (K-26).

**Actual result**
-

**Status:** Not run · **Last run:** – · – · – · –

---

### TC-GUEST-017: Make a household on a phone, see it grouped, and change its main contact

| Field | Value |
| --- | --- |
| Requirement | FR-09-AC1, FR-09-AC4, FR-11-AC5, NFR-11 |
| Ticket | [#4](https://github.com/gayanhere/guests-webapp/issues/4) |
| Priority | High |
| Type | Happy path |
| Devices | Android phone, Chrome |
| Automated by | `tests/e2e/households.spec.ts` (emulated phones), `tests/api/households.spec.ts`. Kept manual: a real touch screen, how the grouped list looks and reads |

**Preconditions**
- Logged in as User A on the phone, with at least 6 guests on their own (no households yet), including `සුනිල් පෙරේරා`, `කමලා පෙරේරා` and `නිමල් පෙරේරා`, all with the automatic greeting.

**Test data**
- Household name: `පෙරේරා පවුල` ("Perera family" in Sinhala)

**Steps**
1. Open **Guest list**, tap **Select guests**, tick the three Pereras, and tap **Make a household…**.
2. Tap **Make household** without filling anything in.
3. Type the name `පෙරේරා පවුල`, choose `කමලා පෙරේරා` as **Main contact**, and tap **Make household**.
4. Look at the guest list.
5. Tap **Edit household**. Untick `කමලා පෙරේරා` and tap **Save changes**.
6. Choose `සුනිල් පෙරේරා` as the main contact and tap **Save changes**.

**Expected result**
- Step 1: "Make a household" shows the three Pereras, all ticked, and no main contact chosen. The hint says ticked guests become "Whole family" unless they have their own greeting.
- Step 2: "This field is required." under the name and "Choose the main contact from the ticked guests." under **Main contact**. Nothing is saved.
- Step 3: back on the list with "Household made.".
- Step 4: the three Pereras are in one pale box under the heading `පෙරේරා පවුල`, with **Edit household**. `කමලා පෙරේරා` comes first and has a **Main contact** marker. All three show "Greeting: Whole family". The other guests are outside the box, and the box sits in name order among them. Nothing scrolls sideways.
- Step 5: `කමලා පෙරේරා` is no longer offered as main contact, and "Choose the main contact from the ticked guests." appears. Nothing is saved yet.
- Step 6: "Household saved.". The box holds `සුනිල් පෙරේරා` (marked **Main contact**, first) and `නිමල් පෙරේරා`. `කමලා පෙරේරා` is back on her own with "Greeting: You".

**Actual result**
-

**Status:** Not run · **Last run:** – · – · – · –

---

### TC-GUEST-018: The main contact rules, and moving a guest between households

| Field | Value |
| --- | --- |
| Requirement | FR-09-AC4, FR-09-AC5 |
| Ticket | [#4](https://github.com/gayanhere/guests-webapp/issues/4) |
| Priority | High |
| Type | Negative / edge case |
| Devices | Laptop, Chrome |
| Automated by | `tests/e2e/households.spec.ts`, `tests/api/households.spec.ts`. Kept manual: the messages explain clearly what to do |

**Preconditions**
- Logged in as User A, with:
  - household `Silva family`: `Amal Silva` (main contact) and `Nisha Silva`;
  - household `Fernando family`: `Ruwan Fernando` only (main contact);
  - `Dilan Jayasuriya` on his own.

**Steps**
1. On `Amal Silva`'s card, tap **Delete**. Read the dialog, tap **Close**.
2. Tap **Edit** on `Amal Silva`. Look at **Household**.
3. On the list, tap **Select guests**, tick `Amal Silva` and `Dilan Jayasuriya`, tap **Make a household…**. Type `New family`, choose `Dilan Jayasuriya` as main contact, tap **Make household**.
4. Tap **Cancel**. Tap **Select guests**, tick `Nisha Silva` and `Dilan Jayasuriya`, tap **Make a household…**. Read Nisha's label. Type `New family`, choose `Dilan Jayasuriya`, tap **Make household**.
5. On `Ruwan Fernando`'s card, tap **Delete**. Read the dialog, then tap **Delete guest**.

**Expected result**
- Step 1: the title is "This guest can't be deleted yet". It says `Amal Silva` is the main contact of `Silva family` and a new main contact must be chosen first. It offers **Edit household** and **Close**, and no red delete button. **Close** changes nothing.
- Step 2: **Household** shows `Silva family` as text (no list), with a note that the main contact can't leave from here and an **Edit household** button.
- Step 3: under **Members**: "Amal Silva is the main contact of Silva family. Untick them, or first choose a new main contact for Silva family." Nothing is saved.
- Step 4: Nisha's label ends with "(moves from Silva family)". After saving, `New family` holds Nisha and Dilan, and `Silva family` still holds Amal.
- Step 5: the dialog says Ruwan is the only member of `Fernando family`, so the household is deleted too. Afterwards Ruwan and the `Fernando family` box are gone.

**Actual result**
-

**Status:** Not run · **Last run:** – · – · – · –

---

### TC-GUEST-019: Choose a household on the guest form; rename and delete a household

| Field | Value |
| --- | --- |
| Requirement | FR-09-AC1, FR-11-AC5 |
| Ticket | [#4](https://github.com/gayanhere/guests-webapp/issues/4) |
| Priority | Medium |
| Type | Happy path |
| Devices | Laptop, Chrome |
| Automated by | `tests/e2e/households.spec.ts`. Kept manual: how the list and the greeting change look while filling in the form |

**Preconditions**
- Logged in as User A, with household `குமார் குடும்பம்` ("Kumar family" in Tamil) holding `குமார் ராஜா` (main contact).
- `Priya Kumar` on her own, with her own greeting **Both of you** (chosen on her form).

**Steps**
1. Tap **Add guest**, type `லதா குமார்`, and in **Household** choose `குமார் குடும்பம்`. Look at **Greeting**.
2. Choose **No household** again, then `குமார் குடும்பம்` again. Tap **Add guest**.
3. Tap **Edit** on `Priya Kumar`, choose `குமார் குடும்பம்`, and tap **Save changes**.
4. Tap **Edit household** on `குமார் குடும்பம்`, change the name to `Kumar family`, and tap **Save changes**.
5. Tap **Edit household** again, tap **Delete household…**, read the pop-up, and tap **Delete household**.

**Expected result**
- Step 1: **Whole family** becomes chosen straight away, and no own-greeting note appears.
- Step 2: **No household** switches the greeting back to **You**, and the household switches it to **Whole family** again. After adding, `லதா குமார்` is in the household box with "Greeting: Whole family".
- Step 3: Priya joins the box and keeps "Greeting: Both of you" with the **Own greeting** marker.
- Step 4: "Household saved." and the box heading reads `Kumar family`.
- Step 5: the pop-up says the household will be deleted, its 3 guests stay on the list, and their greeting goes back to "You" unless it is their own. Afterwards: "Household deleted. Its guests are still on your list.". The three guests are listed on their own. Raja and Latha show "You", and Priya still shows "Both of you" with the marker.

**Actual result**
-

**Status:** Not run · **Last run:** – · – · – · –

---

### TC-GUEST-020: Household screens with the keyboard only and with a screen reader

| Field | Value |
| --- | --- |
| Requirement | NFR-12 |
| Ticket | [#4](https://github.com/gayanhere/guests-webapp/issues/4) |
| Priority | Medium |
| Type | Accessibility |
| Devices | Laptop, Chrome + NVDA (Windows) or an Android phone with TalkBack |
| Automated by | `tests/e2e/guests-a11y.spec.ts` (axe scans in si/ta/en). Kept manual: what a screen reader actually says, and the keyboard order |

**Preconditions**
- The set-up of TC-GUEST-018.

**Steps**
1. Using only the keyboard (Tab, Shift+Tab, Space, Enter, arrow keys), go through the guest list to the `Silva family` box and its **Edit household** button.
2. With the screen reader on, move through the `Silva family` box.
3. Open **Edit household**, untick the main contact, and press **Save changes** with the keyboard.
4. On the list, open **Delete** on `Amal Silva` and close the dialog with **Escape**.

**Expected result**
- Step 1: every button and tick box can be reached, the focus outline is always visible, and the order follows the screen.
- Step 2: the screen reader announces the household's name as a heading, **Edit household** with the household's name, each member's name, and "Main contact".
- Step 3: the error under **Main contact** is read out and the main contact choices can be reached with the arrow keys.
- Step 4: the dialog's title and text are read. Escape closes it, and the focus goes back to the **Delete** button.

**Actual result**
-

**Status:** Not run · **Last run:** – · – · – · –

---

### TC-GUEST-021: Household screens read naturally in Sinhala and Tamil

| Field | Value |
| --- | --- |
| Requirement | NFR-10, FR-09 |
| Ticket | [#4](https://github.com/gayanhere/guests-webapp/issues/4) |
| Priority | Medium |
| Type | Localisation |
| Devices | Laptop, Chrome (ideally with the native-speaker reviewer) |
| Automated by | `src/locales/locales.test.ts` (every text exists in all three languages). Kept manual: whether the words are natural |

**Preconditions**
- The set-up of TC-GUEST-018.

**Steps**
1. Switch to **සිංහල**. Read the guest list (the household box and **Main contact**), the **Make a household…** form with its errors, **Edit household**, the **Delete household…** pop-up, the "can't be deleted yet" dialog, and a main contact's **Edit** page.
2. Repeat step 1 in **தமிழ்**.

**Expected result**
- The words for household (පවුල / குடும்பம்) and main contact (ප්‍රධාන සම්බන්ධීකරු / முதன்மைத் தொடர்பாளர்) are natural for a wedding guest list.
- All texts are complete and natural; none are in English, cut off or overlapping.
- Note any wording to change for the native-speaker review (K-26).

**Actual result**
-

**Status:** Not run · **Last run:** – · – · – · –

---

### TC-GUEST-022: A phone number already on the list, on a phone: the warning, Go back, Keep existing and Keep both

| Field | Value |
| --- | --- |
| Requirement | FR-12-AC1, FR-12-AC2, NFR-11 |
| Ticket | [#4](https://github.com/gayanhere/guests-webapp/issues/4) |
| Priority | High |
| Type | Happy path |
| Devices | Android phone, Chrome |
| Automated by | `tests/e2e/guests-duplicates.spec.ts` (emulated phones). Kept manual: a real touch screen, how the pop-up looks and reads |

**Preconditions**
- Logged in as User A on the phone. Guest `සුනිල් පෙරේරා` is on the list with the number `+94771234567`. No other guest has that number.

**Test data**
- New guest: `කමලා පෙරේරා`, phone typed as `077 123 4567`

**Steps**
1. Open **Add a guest**, type the name and phone, and tap **Add guest**.
2. Tap **Continue** without choosing anything.
3. Tap **Go back**.
4. Tap **Add guest** again, choose **Keep the guest on your list, and don't add this one**, and tap **Continue**.
5. Open **Add a guest** again, type the same name and phone, tap **Add guest**, choose **Keep both (for example, family members who share a phone)**, and tap **Continue**.

**Expected result**
- Step 1: the pop-up "This phone number is already on your list" says "සුනිල් පෙරේරා already has the number +94771234567." and offers the four answers. It fits the screen, nothing scrolls sideways, and each answer is easy to tap.
- Step 2: "Please choose one." Nothing is saved.
- Step 3: the pop-up closes; the form still shows the name and `077 123 4567`.
- Step 4: back on the list with "Nothing added: that guest is already on your list." Only `සුනිල් පෙරේරා` has the number.
- Step 5: "Guest added."; both guests are listed, each with `+94771234567`.

**Actual result**
-

**Status:** Not run · **Last run:** – · – · – · –

---

### TC-GUEST-023: Replace with new and Merge keep the right details

| Field | Value |
| --- | --- |
| Requirement | FR-12-AC2, FR-09-AC4, FR-11-AC5 |
| Ticket | [#4](https://github.com/gayanhere/guests-webapp/issues/4) |
| Priority | High |
| Type | Happy path, edge cases |
| Devices | Laptop: Chrome and Firefox |
| Automated by | `tests/e2e/guests-duplicates.spec.ts`, `src/features/guests/duplicate-rules.test.ts`. Kept manual: Firefox, and judging that the merge screen is clear |

**Preconditions**
- Logged in as User A, with a wedding and a homecoming.
- `Nimal Perera`, phone `+94771234567`, no email, invited to the wedding only.
- `Sunil Perera`, phone `+94712345678`, is the main contact of the household `Perera family` (with one other member).

**Test data**
- Replace: name `Nimal Perera Snr`, phone `0771234567`, email `nimal@example.test`, homecoming ticked
- Merge: name `N. Perera`, phone `+94 77 123 4567`, email `perera@example.test`, homecoming ticked
- Main contact: name `Sunil P`, phone `071 234 5678`, no household chosen

**Steps**
1. Add a guest with the "Replace" data, tap **Add guest**, choose **Replace their details with the new ones**, and tap **Continue**. Open the guest's **Edit** page.
2. Add a guest with the "Merge" data, tap **Add guest**, choose **Merge: choose which details to keep**, and tap **Continue**. Look at the choices.
3. Tap **Back**, then **Add guest** and **Merge** again. Choose **New: N. Perera** and **On your list: nimal@example.test**, keep **Both** for the events, and tap **Save merged details**.
4. Add a guest with the "Main contact" data and choose **Merge**. Choose **New: Sunil P** and save.

**Expected result**
- Step 1: "Guest details replaced." Still one guest with that number, now `Nimal Perera Snr`, `nimal@example.test`, invited to the homecoming only.
- Step 2: the "Merge guest details" screen shows only Name, Email and Invited to (not Household or Greeting). It starts on the existing name and email, and on "Both" for the events.
- Step 3: "Back" shows the form with everything typed. After saving: "Guest details merged."; one guest, `N. Perera`, `nimal@example.test`, invited to both events.
- Step 4: no Household choice; the screen says Sunil stays in `Perera family` because he is its main contact. After saving he is `Sunil P`, still in the household, with "Whole family".

**Actual result**
-

**Status:** Not run · **Last run:** – · – · – · –

---

### TC-GUEST-024: The Edit page warning, and the "similar name" hint

| Field | Value |
| --- | --- |
| Requirement | FR-12-AC1, FR-12-AC3 |
| Ticket | [#4](https://github.com/gayanhere/guests-webapp/issues/4) |
| Priority | Medium |
| Type | Edge cases |
| Devices | Laptop, Chrome; iPhone, Safari |
| Automated by | `tests/e2e/guests-duplicates.spec.ts`, `src/features/guests/duplicate-rules.test.ts`. Kept manual: Safari, and whether the hints are helpful rather than noisy |

**Preconditions**
- Logged in as User A with `Nimal Perera` (`+94771234567`), `Kamala Perera` (`+94712345678`), `සුනිල් පෙරේරා` (no phone) and `சுரேஷ் குமார்` (no phone).

**Test data**
- Names to type: `Nimal Pereira`, `perera nimal`, `Kamal Perera`, `Amal`, `පෙරේරා සුනිල්`, `சுரேஷ் குமா`

**Steps**
1. Open Kamala's **Edit** page, change her phone to `077 123 4567`, and tap **Save changes**. Tap **Go back**, then **Save changes** again and **Keep both**.
2. Open Nimal's **Edit** page, change only his email to `nimal@example.test`, and tap **Save changes**.
3. Open Kamala's **Edit** page, change her phone to `0771234567` (her number now), and tap **Save changes**.
4. On **Add a guest**, type each test name in turn into **Name** and read the line under the box.
5. Type `Amal Silva` with no phone and tap **Add guest**.

**Expected result**
- Step 1: "Another guest has this phone number" names Nimal, with an **Open Nimal Perera** link. Go back keeps the typed number. Keep both: "Changes saved.".
- Step 2: no pop-up (Nimal's number didn't change); "Changes saved.".
- Step 3: no pop-up (the number is the one she already has).
- Step 4: `Nimal Pereira` and `perera nimal` name Nimal; `Kamal Perera` names Nimal too (only 2 letters differ: a hint, nothing more); `Amal` shows nothing; the Sinhala and Tamil names name `සුනිල් පෙරේරා` and `சுரேஷ் குமார்`. Never more than 3 names.
- Step 5: no pop-up; "Guest added." (no phone, no check).

**Actual result**
-

**Status:** Not run · **Last run:** – · – · – · –

---

### TC-GUEST-025: Duplicate screens with the keyboard only and with a screen reader

| Field | Value |
| --- | --- |
| Requirement | NFR-12, FR-12-AC2 |
| Ticket | [#4](https://github.com/gayanhere/guests-webapp/issues/4) |
| Priority | Medium |
| Type | Accessibility |
| Devices | Laptop, Chrome with NVDA; Android phone with TalkBack |
| Automated by | `tests/e2e/guests-a11y.spec.ts` (axe scans in si, ta, en). Kept manual: keyboard order, what a screen reader says |

**Preconditions**
- The set-up of TC-GUEST-022 (before step 5).

**Steps**
1. Keyboard only: open **Add a guest**, type a name like `Sunil Pereira` and the phone `077 123 4567`.
2. Press Enter to add. Move through the pop-up with Tab and the arrow keys; press Escape.
3. Open the pop-up again, choose **Merge** with the arrow keys and press Enter on **Continue**.
4. On the merge screen, change a choice with the arrow keys and press **Back**, then repeat with a screen reader on.

**Expected result**
- Step 1: the screen reader reads the "Similar name already on your list…" line when it appears.
- Step 2: the focus starts on **Go back** and stays inside the pop-up; the answers are one group read as "What would you like to do?"; Escape closes the pop-up like **Go back**, and the focus returns to the form where it was.
- Step 3: the merge screen opens with the focus on its heading "Merge guest details", which the screen reader reads.
- Step 4: each detail is a group (Name, Email, Invited to) whose choices are read in full ("On your list: …", "New: …"); the focus is always visible.

**Actual result**
-

**Status:** Not run · **Last run:** – · – · – · –

---

### TC-GUEST-026: Duplicate screens read naturally in Sinhala and Tamil

| Field | Value |
| --- | --- |
| Requirement | NFR-10, FR-12 |
| Ticket | [#4](https://github.com/gayanhere/guests-webapp/issues/4) |
| Priority | Medium |
| Type | Localisation |
| Devices | Laptop, Chrome (ideally with the native-speaker reviewer) |
| Automated by | `src/locales/locales.test.ts` (every text exists in all three languages). Kept manual: whether the words are natural |

**Preconditions**
- The set-up of TC-GUEST-023.

**Steps**
1. Switch to **සිංහල**. Read the "similar name" hint, the "This phone number is already on your list" pop-up (with "Which guest?"), the merge screen, the Edit page pop-up, and the three new green notices.
2. Repeat step 1 in **தமிழ்**.

**Expected result**
- The four answers, "Merge", "Replace" and "own greeting / automatic" are natural for a wedding guest list.
- All texts are complete and natural; none are in English, cut off or overlapping.
- Note any wording to change for the native-speaker review (K-26).

**Actual result**
-

**Status:** Not run · **Last run:** – · – · – · –

---

### TC-GUEST-027: A long guest list shows more guests as you scroll, and with "Show more guests"

| Field | Value |
| --- | --- |
| Requirement | NFR-08, NFR-09, NFR-12 |
| Ticket | [#5](https://github.com/gayanhere/guests-webapp/issues/5) |
| Priority | Medium |
| Type | Performance, Accessibility |
| Devices | Mid-range Android phone (Samsung Galaxy A15 class), Chrome with TalkBack; Laptop, Chrome with NVDA |
| Automated by | `tests/e2e/guests.spec.ts` (1,001 guests: 50 cards at first, all reached by scrolling; "Show more guests" with the keyboard moves the focus) and `tests/e2e/import-speed.spec.ts` (timed on an imitated phone, risk K-54). Kept manual: a real phone's scrolling, what a screen reader says |

**Preconditions**
- Logged in as User A, with about 300 made-up guests on the list (for example imported from a 300-line paste like `Test Guest 1 0710000001` to `Test Guest 300 0710000300`; ask Claude to make one) and one event.

**Test data**
- The 300 guests, including a few with Sinhala and Tamil names, for example `නිමාලි පෙරේරා` and `கவிதா சுப்பிரமணியம்`.

**Steps**
1. On the phone, open the guest list and note the "300 guests" line.
2. Scroll down steadily to the end of the list.
3. Scroll back to the top, choose the event in the filter, then **All guests** again.
4. On the laptop with NVDA, open the guest list and press Tab (or read with the arrow keys) until you reach the end of the drawn list.
5. Press **Show more guests** with Enter.

**Expected result**
- Step 1: the first guests appear at once; the count says 300.
- Step 2: more guests keep appearing as you scroll, without a visible pause or freeze, until the last guest; no button is left at the end.
- Step 3: each change shows its result within about 0.3 seconds, and the list starts again from the top.
- Step 4: after the drawn guests you reach a button read as "Show more guests (… not shown yet)" (it may already have added more by itself when the page scrolled).
- Step 5: more guests are added, and the focus moves to the first new guest's **Edit** button, which the screen reader reads ("Edit <name>"); you can carry on reading from there.

**Actual result**
-

**Status:** Not run · **Last run:** – · – · – · –

---

## Execution log

| Cycle | Date | Build / URL | Tester | Device(s) | Run | Pass | Fail | Blocked | Notes |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | 2026-12-24 | local, feature/4-guest-list @ 2adb16c | Gayan | Laptop, Chrome | 3 | 3 | 0 | 0 | Risk-based subset: TC-GUEST-002, 007, 011. TC-GUEST-011 run locally; its cloud (preview) run is still to do. Others not run |
