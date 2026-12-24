# Manual test cases: Guests (F3)

Requirements: FR-08 to FR-12 · Feature code: GUEST

## Scope notes

- **This file covers issue #4 part F3a, the guest list:** add, edit and delete a guest, phone and email checks, the events a guest is invited to (tick boxes), and the filter by event. It also covers two F2 leftovers that needed guests: the delete-event dialog counts invited guests (FR-07-AC1), and those guests stay in the list (FR-07-AC2). It includes the parts of NFR-01, NFR-10, NFR-11 and NFR-12 that apply to these screens.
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

  See [traceability.md](../../docs/traceability.md). The cases below cover what automation can't judge: how the screens look and read, other browsers, keyboards and screen readers, real phones, and the cloud project.
- **Not in this part yet** (cases come with those parts):
  - F3b: households and main contacts (FR-09), greetings (FR-11), and adding or removing an event tag for many guests at once (FR-10-AC2)
  - F3c: duplicate phone warnings (FR-12)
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

## Execution log

| Cycle | Date | Build / URL | Tester | Device(s) | Run | Pass | Fail | Blocked | Notes |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | 2026-12-24 | local, feature/4-guest-list @ 2adb16c | Gayan | Laptop, Chrome | 3 | 3 | 0 | 0 | Risk-based subset: TC-GUEST-002, 007, 011. TC-GUEST-011 run locally; its cloud (preview) run is still to do. Others not run |
