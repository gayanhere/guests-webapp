# Manual test cases: Events (F2)

Requirements: FR-05 to FR-07 · Feature code: EVENT

## Scope notes

- **This file covers issue #3 (F2 Events): create, edit and delete an event**, plus the parts of NFR-01, NFR-10, NFR-11 and NFR-12 that apply to these screens.
- **Already automated** (Playwright on emulated Desktop Chrome, Pixel and iPhone, plus API and unit tests):
  - create with all fields
  - required fields
  - https-only map link (in the form and in the database)
  - Sinhala and Tamil text kept exactly
  - dates in si / ta / en
  - edit shows saved values and saves changes
  - delete dialog (Cancel, Escape, confirm)
  - another user's event shows "Event not found"
  - the next user on the same browser doesn't see the previous user's events
  - HTML in a title is shown as text
  - access control on `events` (user A vs user B, and not-logged-in visitors)
  - axe scans of all three screens in all three languages

  See [traceability.md](../../docs/traceability.md). The cases below cover what automation can't judge: how the screens look and read, other browsers, keyboard and screen readers, real phones, and the cloud project.
- **Not in this feature yet** (they need guests, invitations or RSVP pages; cases come with those features):
  - FR-06-AC2: warning when the date or time changes after cards were sent (F6)
  - FR-07-AC1 counts: the guest count was added in F3a (#4) and is tested in [guests.md](guests.md) TC-GUEST-007; the RSVP count comes with F7
  - FR-07-AC2: guests kept without the tag after a delete: added in F3a, tested in TC-GUEST-007
  - FR-07-AC3: deleted event's RSVP links show "no longer valid" (F7)
  - FR-06-AC1: new values shown on RSVP pages (F7)
- **Deviation from the test plan (section 5.1):** there is no Cloudflare preview or `invite-test` project yet (issue #1 Part 1b comes after F2). Until then, run the laptop cases locally. The real-phone and cloud cases (TC-EVENT-008, TC-EVENT-009) are **Blocked** and must be run once previews exist.
- **How to run locally (laptop):**
  1. Start Docker Desktop.
  2. In the project folder run `npm run db:start`.
  3. Run `npm run dev` and open **http://localhost:5173**.
  4. Sign up with a made-up `@example.test` email and confirm it in the fake inbox **Mailpit** (**http://127.0.0.1:54324**). Or reuse an account from an earlier session.
  5. To look inside the database, open **Supabase Studio** at **http://127.0.0.1:54323** → Table Editor → `events`.
- **Two accounts:** cases about other users' data need a second account, User B. Create it the same way, in a private/incognito window so both can stay logged in.
- **Date boxes** show the format of the browser's or phone's own language setting (e.g. `mm/dd/yyyy` in US English, `dd/mm/yyyy` in UK English). That is the browser's picker, not our app. The dates shown on event cards always follow the app language.
- Sinhala and Tamil wording is **draft** until native-speaker review (exit criterion X-09).

## Test cases

### TC-EVENT-001: Create a wedding event with every field on laptop browsers

| Field | Value |
| --- | --- |
| Requirement | FR-05-AC1, FR-05-AC3 |
| Ticket | [#3](https://github.com/gayanhere/guests-webapp/issues/3) |
| Priority | High |
| Type | Happy path |
| Devices | Laptop: Chrome, Edge, Firefox |
| Automated by | `tests/e2e/events.spec.ts` (partial: Chromium and WebKit engines only). Kept manual for Firefox and Edge, the real date/time pickers, and the look of the card |

**Preconditions**
- Logged in as User A, who has no events.
- App language: English.

**Test data**
- Type: Wedding
- Title: `Nimali & Kasun's Wedding`
- Couple's names: `Nimali & Kasun`
- Date: 15 January 2027 · Start time: 4:30 PM
- Venue name: `Galle Face Hotel` · Venue address: `2 Galle Road, Colombo 3`
- Map link: `https://maps.app.goo.gl/AbC123`
- Last day to reply: 1 January 2027
- Invitation language: සිංහල

**Steps**
1. On **My events**, note the message "You have no events yet…".
2. Tap **Create event**.
3. Fill in every field with the test data, using the date and time pickers (not typing).
4. Tap **Create event**.
5. Open Supabase Studio → `events` and find the new row.
6. Repeat steps 2–4 in Edge and Firefox with titles `… Edge` and `… Firefox`.

**Expected result**
- After step 4: back on **My events** with a green "Event created." and a card showing *Wedding*, the title, *Nimali & Kasun*, *Date: 15 January 2027*, *Time: 4:30 pm*, *Venue: Galle Face Hotel*, and **Edit** and **Delete** buttons.
- After step 5: the row has the address, map link, deadline `2027-01-01`, start time `16:30:00` and language `si`, and `owner_id` is User A's id.
- After step 6: the same result in Edge and Firefox; events are listed soonest first.

**Actual result**
-

**Status:** Not run · **Last run:** – · – · – · –

---

### TC-EVENT-002: Form messages read naturally in Sinhala, Tamil and English

| Field | Value |
| --- | --- |
| Requirement | FR-05-AC2, FR-05-AC3, NFR-10 |
| Ticket | [#3](https://github.com/gayanhere/guests-webapp/issues/3) |
| Priority | Medium |
| Type | Language |
| Devices | Laptop, Chrome |
| Automated by | `tests/e2e/events.spec.ts`, `tests/e2e/events-a11y.spec.ts` (partial: messages appear; English text checked). Kept manual: only a person can judge whether the Sinhala and Tamil wording is clear |

**Preconditions**
- Logged in as User A.

**Test data**
- Title: `x` repeated 121 times (paste: `xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx`)
- Map link: `http://maps.google.com`
- Date: 15 January 2027; Last day to reply: 16 January 2027

**Steps**
1. Choose **සිංහල** in the header and open **Create event** (උත්සවයක් සාදන්න).
2. Tap the create button without filling anything in.
3. Choose type *Wedding*, enter the test data title, map link, date and last day to reply, and a venue name; tap create again.
4. Repeat steps 1–3 in **தமிழ்** and in **English**.

**Expected result**
- After step 2: messages under *type* ("choose one"), *title*, *date* and *venue name* ("required"), in the chosen language. The first problem gets the keyboard focus. Nothing is saved.
- After step 3: messages under the title (at most 120 characters), the map link (must start with https://) and the last day to reply (can't be after the event). Nothing is saved.
- Every message is complete, with no "□" boxes, no cut-off words, no English left in the Sinhala/Tamil screens (except "Google Maps" and "https://"), and reads naturally to a native reader.

**Actual result**
-

**Status:** Not run · **Last run:** – · – · – · –

---

### TC-EVENT-003: Sinhala and Tamil titles and venues look right, and dates read naturally

| Field | Value |
| --- | --- |
| Requirement | FR-05-AC4, NFR-10 |
| Ticket | [#3](https://github.com/gayanhere/guests-webapp/issues/3) |
| Priority | High |
| Type | Language |
| Devices | Laptop, Chrome and Firefox |
| Automated by | `tests/api/events.spec.ts`, `tests/e2e/events.spec.ts` (partial: text is stored and shown character for character; date texts checked). Kept manual: whether the letters are *drawn* correctly needs a human reader |

**Preconditions**
- Logged in as User A.

**Test data**
- Event 1: Wedding, title `ශ්‍රී ප්‍රියන්ත සහ නිමාලිගේ විවාහ මංගල්‍යය`, venue `ක්‍රිෂාන් මංගල ශාලාව, මහනුවර`, date 15 January 2027, time 4:30 PM
- Event 2: Homecoming, title `சுரேஷ் குமார் திருமணம்`, venue `கார்த்திகேயன் சிவராஜா மண்டபம், யாழ்ப்பாணம்`, date 20 January 2027, time 10:00 AM

**Steps**
1. Create both events (type the Sinhala and Tamil text with a Sinhala/Tamil keyboard, or paste it from this page).
2. On **My events**, look at both cards in **English**.
3. Switch to **සිංහල**, then to **தமிழ்**.
4. Open **Edit** on each event.

**Expected result**
- After step 2: titles and venues look exactly like the test data. Joined letters (ශ්‍රී, ප්‍රි, ක්‍රි) are joined, with no stray marks and no "□".
- After step 3, Sinhala: dates `2027 ජනවාරි 15` / `2027 ජනවාරි 20`, times `ප.ව. 4.30` / `පෙ.ව. 10.00`, types *විවාහ මංගල්‍යය* / *ගෙදර ඒම*.
- After step 3, Tamil: dates `15 ஜனவரி 2027` / `20 ஜனவரி 2027`, times `பி.ப. 4:30` / `மு.ப. 10:00`, types *திருமணம்* / *மறுவீடு*.
- After step 4: the edit form shows the same text, unchanged.
- A native reader finds the month names, am/pm words and event type names natural. Note any better wording in *Actual result*.

**Actual result**
-

**Status:** Not run · **Last run:** – · – · – · –

---

### TC-EVENT-004: Edit an event on one browser and see the change on another

| Field | Value |
| --- | --- |
| Requirement | FR-06-AC1 |
| Ticket | [#3](https://github.com/gayanhere/guests-webapp/issues/3) |
| Priority | Medium |
| Type | Happy path |
| Devices | Laptop: Chrome and Firefox |
| Automated by | `tests/e2e/events.spec.ts` (partial: one browser, including after a reload). Kept manual: two browsers logged in as the same user at once |

**Preconditions**
- User A has the event from TC-EVENT-001 (`Nimali & Kasun's Wedding`).
- User A is logged in on Chrome **and** Firefox, both on **My events**.

**Test data**
- New title: `Nimali & Kasun's Wedding (new venue)`
- New date: 10 February 2027 · new start time: 9:00 AM · new venue: `Earl's Regency, Kandy`

**Steps**
1. In Chrome, tap **Edit** on the event.
2. Check the form shows all saved values (including the date, time, map link and invitation language).
3. Enter the new values and tap **Save changes**.
4. In Firefox, reload **My events**.

**Expected result**
- After step 2: every box holds the saved value; *Wedding* is selected.
- After step 3: Chrome shows "Changes saved." and the card shows the new title, *10 February 2027*, *9:00 am* and the new venue.
- After step 4: Firefox shows the same new values; the old title appears nowhere.

**Actual result**
-

**Status:** Not run · **Last run:** – · – · – · –

---

### TC-EVENT-005: Delete dialog with a screen reader

| Field | Value |
| --- | --- |
| Requirement | FR-07-AC1, NFR-12 |
| Ticket | [#3](https://github.com/gayanhere/guests-webapp/issues/3) |
| Priority | Medium |
| Type | Accessibility |
| Devices | Laptop: Chrome + NVDA (Windows, free) |
| Automated by | `tests/e2e/events.spec.ts`, `tests/e2e/events-a11y.spec.ts` (partial: dialog behaviour and axe scan). Kept manual: what a screen reader actually says |

**Preconditions**
- User A has two events: `Wedding A` and `Homecoming B`.
- NVDA is running ([nvaccess.org](https://www.nvaccess.org/download/)).

**Test data**
- None beyond the two events.

**Steps**
1. On **My events**, use the **Tab** key to reach the *Delete* button of `Homecoming B`.
2. Listen to what NVDA says for the button.
3. Press **Enter**.
4. Listen to what NVDA says when the dialog opens; press **Tab** a few times.
5. Press **Escape**.
6. Press **Enter** again, Tab to **Delete event**, press **Enter**.

**Expected result**
- After step 2: NVDA says "Delete Homecoming B, button" (not just "Delete"), so it's clear which event it belongs to.
- After step 4: NVDA announces a dialog named "Delete this event?" and reads the text saying `"Homecoming B" will be deleted permanently`. The focus starts on **Cancel**. Tab moves only between **Cancel** and **Delete event**, never to the page behind.
- After step 5: the dialog closes, the event is still there, and the focus is back on its *Delete* button.
- After step 6: the dialog closes, NVDA reads "Event deleted.", and only `Wedding A` is listed.

**Actual result**
-

**Status:** Not run · **Last run:** – · – · – · –

---

### TC-EVENT-006: Create, edit and delete an event with the keyboard only

| Field | Value |
| --- | --- |
| Requirement | FR-05-AC1, FR-06-AC1, FR-07-AC1, NFR-12 |
| Ticket | [#3](https://github.com/gayanhere/guests-webapp/issues/3) |
| Priority | Medium |
| Type | Accessibility |
| Devices | Laptop, Chrome |
| Automated by | `tests/e2e/events.spec.ts` (partial: the delete dialog by keyboard). Kept manual: the whole journey without a mouse |

**Preconditions**
- Logged in as User A. Mouse/trackpad not used from step 1 on.

**Test data**
- Type: Homecoming · Title: `Keyboard test` · Date: 20 January 2027 · Venue: `Kandy Hotel`

**Steps**
1. Use **Tab** / **Shift+Tab** to reach **Create event**; press **Enter**.
2. Choose *Homecoming* with the arrow keys; Tab through the form, entering the test data (dates and times with the keyboard).
3. Tab to **Create event**; press **Enter**.
4. Tab to the event's **Edit**; press **Enter**; change the title to `Keyboard test 2`; press **Enter** in the title box.
5. Tab to the event's **Delete**; press **Enter**; Tab to **Delete event**; press **Enter**.

**Expected result**
- Every step can be done without the mouse; the focused element always has a clearly visible blue outline.
- After step 3: the event is listed. After step 4: "Changes saved." and the new title. After step 5: "Event deleted." and the empty-list message.

**Actual result**
-

**Status:** Not run · **Last run:** – · – · – · –

---

### TC-EVENT-007: Event screens at 360 px width and 200% zoom

| Field | Value |
| --- | --- |
| Requirement | NFR-11, NFR-12 |
| Ticket | [#3](https://github.com/gayanhere/guests-webapp/issues/3) |
| Priority | Low |
| Type | Edge case |
| Devices | Laptop, Chrome (DevTools device mode) |
| Automated by | none (layout judgement) |

**Preconditions**
- User A has the two events from TC-EVENT-003 plus one with the longest allowed title.

**Test data**
- Longest title (120 characters): `Dr. A. B. C. Wickramasinghe-Bandaranayake and Nimali Jayasuriya's Wedding Celebration at the Grand Ballroom, Colombo 07.`

**Steps**
1. Press **F12**, turn on the device toolbar, choose a width of **360** px.
2. Look at **My events** in English, සිංහල and தமிழ், scrolling down.
3. Open **Create event**, tap create with empty boxes (messages showing), and look again.
4. Open the **Delete** dialog for the long-titled event.
5. Turn off the device toolbar, set browser zoom to **200%**, repeat steps 2–4.

**Expected result**
- No sideways scrolling on any screen; long titles and venues wrap onto several lines.
- Nothing overlaps or is cut off; buttons are at least finger-sized.
- The dialog fits the screen and its buttons can be reached.

**Actual result**
-

**Status:** Not run · **Last run:** – · – · – · –

---

### TC-EVENT-008: Create, edit and delete an event on real phones

| Field | Value |
| --- | --- |
| Requirement | FR-05-AC1, FR-06-AC1, FR-07-AC1, NFR-11 |
| Ticket | [#3](https://github.com/gayanhere/guests-webapp/issues/3) |
| Priority | High |
| Type | Real device |
| Devices | Tier 1: Samsung mid-range (Chrome, Samsung Internet), Redmi (Chrome), iPhone (Safari) |
| Automated by | `tests/e2e/events.spec.ts` (partial: emulated Pixel and iPhone). Kept manual: real date/time pickers and keyboards behave differently from emulation (test plan risk R-10) |

**Preconditions**
- A Cloudflare preview link for this change, using `invite-test` (issue #1 Part 1b). **Blocked until then.**
- Logged in as User A on the phone.

**Test data**
- Type: Wedding · Title: `ශ්‍රී ප්‍රියන්ත සහ නිමාලිගේ විවාහ මංගල්‍යය` (typed with the phone's Sinhala keyboard) · Date: 15 January 2027 · Time: 4:30 PM · Venue: `Galle Face Hotel` · Map link: copy **Share → Copy link** from the Google Maps app for any place

**Steps**
1. Open **Create event** and fill in the test data, using the phone's date and time pickers.
2. Paste the copied Google Maps link into **Map link**.
3. Tap **Create event**.
4. **Edit** the event, change the time to 6:00 PM, save.
5. **Delete** the event.

**Expected result**
- After step 1: the phone's own date and time pickers open; the chosen values appear in the boxes; the Sinhala keyboard works in the title box.
- After step 2: the pasted Google Maps link (`https://maps.app.goo.gl/...`) is accepted.
- After steps 3–5: the same results as on the laptop (card shown, change saved, event removed); every button is easy to tap; the dialog fits the screen.

**Actual result**
-

**Status:** Not run (preview + invite-test available since #1 Part 1b) · **Last run:** – · – · – · –

---

### TC-EVENT-009: Another user's event can't be opened on the cloud test project

| Field | Value |
| --- | --- |
| Requirement | NFR-01 |
| Ticket | [#3](https://github.com/gayanhere/guests-webapp/issues/3) |
| Priority | High |
| Type | Security |
| Devices | Laptop, Chrome (normal + incognito window) |
| Automated by | `tests/access/events.spec.ts`, `tests/e2e/events.spec.ts` (full, on the **local** database). Kept manual: proves the **cloud** project got the same migration and security rules |

**Preconditions**
- Preview link + `invite-test` exist (issue #1 Part 1b). **Blocked until then.**
- User A (normal window) and User B (incognito window) are logged in on the preview.
- User B has an event `B's private wedding`.

**Test data**
- The address of B's event, copied from B's **Edit** button: `https://<preview>/events/<B's event id>/edit`

**Steps**
1. In User B's window, tap **Edit** on `B's private wedding` and copy the address from the address bar.
2. Paste that address into User A's window and press **Enter**.
3. In User A's window, open **My events**.

**Expected result**
- After step 2: "Event not found" ("This event doesn't exist or isn't yours."); none of B's details appear.
- After step 3: B's event is not listed.

**Actual result**
-

**Status:** Not run (preview + invite-test available since #1 Part 1b) · **Last run:** – · – · – · –

---

## Execution log

| Cycle | Date | Build / URL | Tester | Device(s) | Run | Pass | Fail | Blocked | Notes |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
