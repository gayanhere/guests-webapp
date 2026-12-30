# Manual test cases: Import (F4)

Requirements: FR-13 to FR-17, AC-IMP-1 to AC-IMP-5, FR-12-AC4 · Feature code: IMPORT

## Scope notes

- **This file covers issue #5 part F4a, paste a list (TC-IMPORT-001 to 006):**
  - pasting a list, one guest per line (FR-13);
  - the preview shared by every import method: problems, duplicates, correcting and unticking rows, the events and greeting for everyone imported, and the summary after Import (AC-IMP-1 to AC-IMP-5);
  - duplicates inside the paste and against the list (FR-12-AC4).
  - Owner decisions 2026-12-29 ([requirements.md](../../docs/requirements.md), note under the F4 common rules):
    - a number already on the list starts as **Skip**, and can be switched to **Merge** or **Keep both**;
    - **Merge only adds** the import's events (and a missing email);
    - the same number twice in one paste: the later row starts unticked;
    - a row with a problem blocks Import until it is fixed or unticked.
- **When to run (owner decision 2026-12-26):** in the system test cycle before release, not before the pull request merges ([test-plan-v1.md](../../docs/test-plan-v1.md) section 4, risk R-16). All cases stay `Not run` until then.
- **Already automated** (Playwright on emulated Desktop Chrome, Pixel and iPhone, plus API and unit tests):
  - splitting lines: "Name, phone", "Name phone", "Name" only, Tabs from a spreadsheet, numbering and bullets removed, short numbers inside a name left alone, empty lines and extra spaces ignored, 1,000 lines accepted and 1,001 refused (unit tests)
  - the preview: rows numbered and split correctly, the focus on "Check your guests", the counts line, nothing saved before Import
  - problems: no name, a name over 100 characters, a number that isn't valid; Import refused with "N rows need fixing or unticking" and the focus on the first one; fixing a row in its boxes; unticking a row
  - duplicates: a number on the list written another way starts as Skip; Merge adds the events and keeps the guest's details; Keep both; the same number twice unticks the later row; a guest added meanwhile on another phone is noticed before saving; another user's guests never counted
  - Import: the chosen events and greeting saved for the new guests (not marked as their own greeting), the summary "Added / Merged / Skipped", Sinhala and Tamil names kept exactly
  - the database function `import_guests`: all or nothing, 1,000-row limit, merge only adds, access control (user A vs user B, not-logged-in visitors)
  - axe scans of the paste box and of the preview with every kind of row, in all three languages

  See [traceability.md](../../docs/traceability.md). The cases below cover what automation can't judge: a real paste from another app, how the screens look and read, keyboards and screen readers, a real mid-range phone, and the cloud project.
- **Not in this part yet** (cases come with those parts):
  - F4b: CSV / Excel files and column matching (FR-14), `.vcf` contact files (FR-15), "Pick from contacts" on Android (FR-16)
  - F4c: the family "add guests" link and "Pending review" (FR-17)
- **Where to run:** on the Cloudflare preview of this branch (it uses `invite-test`; the F4a database change is already there), or locally.
  - Locally:
    1. Start Docker Desktop.
    2. Run `npm run db:start`.
    3. Run `npm run dev` and open **http://localhost:5173**.
- **WhatsApp safety:** these cases never send anything. The numbers are made up and only stored.

---

### TC-IMPORT-001: Paste a list copied from WhatsApp notes on a phone, then import it

| Field | Value |
| --- | --- |
| Requirement | FR-13-AC1, FR-13-AC2, AC-IMP-1, AC-IMP-3, AC-IMP-4, AC-IMP-5, NFR-11 |
| Ticket | [#5](https://github.com/gayanhere/guests-webapp/issues/5) |
| Priority | High |
| Type | Happy path |
| Devices | Android phone, Chrome |
| Automated by | `tests/e2e/guests-import.spec.ts` (emulated phones, typed text). Kept manual: a real copy from another app, how the preview looks and reads on a real screen |

**Preconditions**
- Logged in as User A on the phone. One event, "Wedding". No guests yet.
- In WhatsApp (a chat with yourself, or "Notes"), or in Google Keep, write the test data below as one message or note, then copy it all.

**Test data** (one guest per line, exactly as below, including the empty line and the extra spaces)

```
1. සුනිල් පෙරේරා, 077 123 4567
சுரேஷ் குமார் 0712345678

  Amal   Silva  +94 72 345 6789
Chamari Perera
```

**Steps**
1. Open **Guests**, tap **Import guests**.
2. Paste the copied text into the box and tap **Show preview**.
3. Under "Invite everyone imported to", tick **Wedding**. Under "Greeting for the new guests", choose **Both of you**.
4. Tap **Import**.

**Expected result**
- Step 2: "Check your guests" with 4 rows: `Row 1 සුනිල් පෙරේරා 077 123 4567`, `Row 2 சுரேஷ் குமார் 0712345678`, `Row 3 Amal Silva +94 72 345 6789`, `Row 4 Chamari Perera no phone`. The "1." and the extra spaces are gone; the empty line is not a row. The counts line says "4 rows. To add: 4. To merge: 0. To skip: 0. Need fixing: 0." Sinhala and Tamil letters look right (no boxes or broken letters). Nothing scrolls sideways.
- Step 4: the guest list says "Import finished. Added: 4. Merged: 0. Skipped: 0." All four guests are listed, each invited to the Wedding, with the greeting "Both of you" and no "Own greeting" marker. The phones show in the standard form (e.g. `+94771234567`).

**Actual result**
-

**Status:** Not run · **Last run:** – · – · – · –

---

### TC-IMPORT-002: Numbers already on the list, and the same number twice in one paste

| Field | Value |
| --- | --- |
| Requirement | FR-12-AC4, AC-IMP-1, AC-IMP-3 |
| Ticket | [#5](https://github.com/gayanhere/guests-webapp/issues/5) |
| Priority | High |
| Type | Edge case |
| Devices | Desktop, Chrome |
| Automated by | `tests/e2e/guests-import.spec.ts`. Kept manual: the wording of the choices, reading the whole flow as a couple would |

**Preconditions**
- Logged in as User A. One event, "Wedding". On the list: `Sunil Perera` with `+94771234567`, invited to nothing; `Kamala Silva` with `+94712345678`.

**Test data**

```
Sunil P, 077 123 4567
Sunethra Perera 0771234567
Kamala S 071 234 5678
Nimal Fernando 0723456789
```

**Steps**
1. Open **Import guests**, paste the test data and tap **Show preview**.
2. Look at rows 1 to 4 without changing anything.
3. Row 1: choose **Merge into Sunil Perera**. Row 2: tick it, then choose **Keep both**. Leave row 3 on **Skip**.
4. Tick **Wedding** under "Invite everyone imported to" and tap **Import**.

**Expected result**
- Step 2:
  - Row 1 says "Already on your list: Sunil Perera. What should happen to this row?" with **Skip** chosen.
  - Row 2 is unticked and says "Same number as row 1. This row is unticked: tick it to keep both."
  - Row 3 says "Already on your list: Kamala Silva", with **Skip** chosen.
  - Row 4 has no note.
  - The counts line: "4 rows. To add: 1. To merge: 0. To skip: 3. Need fixing: 0."
- Step 3: the counts line changes to "To add: 2. To merge: 1. To skip: 1."
- Step 4: "Import finished. Added: 2. Merged: 1. Skipped: 1."
  - `Sunil Perera` keeps his name and number and is now invited to the Wedding.
  - `Sunethra Perera` (`+94771234567`) and `Nimal Fernando` are new guests invited to the Wedding.
  - `Kamala Silva` is unchanged and not invited.
  - No `Sunil P` or `Kamala S` appears.

**Actual result**
-

**Status:** Not run · **Last run:** – · – · – · –

---

### TC-IMPORT-003: Rows with problems: Import waits until they are fixed or unticked

| Field | Value |
| --- | --- |
| Requirement | AC-IMP-1, AC-IMP-2, FR-08-AC4, FR-08-AC7 |
| Ticket | [#5](https://github.com/gayanhere/guests-webapp/issues/5) |
| Priority | High |
| Type | Negative |
| Devices | iPhone, Safari |
| Automated by | `tests/e2e/guests-import.spec.ts`. Kept manual: correcting rows on a real touch screen and keyboard |

**Preconditions**
- Logged in as User A on the iPhone. No guests yet.

**Test data**

```
0771234567
Amal Silva 07712
Bimal Fernando 0112345678
Good Guest
```

**Steps**
1. Open **Import guests**, paste the test data and tap **Show preview**.
2. Tap **Import**.
3. In row 1, type `Nimal Perera` in the **Name** box and tap **Done**.
4. In row 2, change the phone to `071 234 5678` and tap **Done**.
5. Untick row 3 (a landline). Tap **Import**.

**Expected result**
- Step 1:
  - Rows 1 to 3 open with their Name and Phone boxes.
  - Row 1 says "Add a name, or untick this row."
  - Rows 2 and 3 say "Enter a Sri Lankan mobile number (10 digits, starting with 07) or an overseas number starting with +."
  - The counts line ends "Need fixing: 3."
  - Typing in the boxes doesn't zoom the page.
- Step 2: "3 rows need fixing or unticking before you can import." The screen moves to row 1. Nothing is saved (the guest list is still empty).
- Steps 3 and 4: each red message disappears as soon as the row is correct.
- Step 5: "Import finished. Added: 3. Merged: 0. Skipped: 1." The list has `Nimal Perera` (`+94771234567`), `Amal Silva` (`+94712345678`) and `Good Guest` (no phone).

**Actual result**
-

**Status:** Not run · **Last run:** – · – · – · –

---

### TC-IMPORT-004: The import screens with a keyboard and a screen reader

| Field | Value |
| --- | --- |
| Requirement | NFR-12, AC-IMP-1, AC-IMP-2 |
| Ticket | [#5](https://github.com/gayanhere/guests-webapp/issues/5) |
| Priority | Medium |
| Type | Accessibility |
| Devices | Desktop, Chrome + NVDA (or Windows Narrator); Android phone + TalkBack |
| Automated by | `tests/e2e/import-a11y.spec.ts` (axe scans). Kept manual: what a screen reader actually says, and the keyboard order |

**Preconditions**
- Logged in as User A. `Sunil Perera` with `+94771234567` is on the list.

**Test data**

```
07712
Sunil P 0771234567
Amal Silva 0712345678
```

**Steps**
1. Using **only the keyboard** (Tab, Shift+Tab, Space, arrow keys, Enter), open **Import guests**, paste the test data (Ctrl+V) and press **Show preview**.
2. With the screen reader on, move through the preview from the heading down to **Import**.
3. Press **Import**.
4. Untick row 1 with the keyboard and press **Import** again.

**Expected result**
- Step 2:
  - The focus starts on "Check your guests".
  - Each tick box is read with its row, for example "Row 2, Sunil P, 0771234567, checkbox, checked".
  - Row 1's tick box is read as invalid, with its problem.
  - Row 2's choice is read as a group: "Already on your list: Sunil Perera. What should happen to this row?", and the arrow keys move between Skip, Merge and Keep both.
  - The counts line is read when it changes.
- Step 3: "1 row needs fixing or unticking before you can import." is read out, and the focus goes to row 1's tick box.
- Step 4: the guest list opens and its summary is read out. Nothing needed a mouse.

**Actual result**
-

**Status:** Not run · **Last run:** – · – · – · –

---

### TC-IMPORT-005: A paste of 1,000 lines on a mid-range Android phone

| Field | Value |
| --- | --- |
| Requirement | FR-13-AC3, NFR-08, NFR-11 |
| Ticket | [#5](https://github.com/gayanhere/guests-webapp/issues/5) |
| Priority | High |
| Type | Performance |
| Devices | Mid-range Android phone (Samsung Galaxy A15 class), Chrome |
| Automated by | Unit test of the checks (1,000 rows against 2,000 guests), the 1,000-row database test, and `tests/e2e/import-speed.spec.ts` (the same steps timed on an imitated phone, risk K-54). Kept manual: a real mid-range phone, which also checks the imitation's estimate |

**Preconditions**
- Logged in as User A on the phone, with about 50 guests on the list and one event.
- A text file or note with 1,000 made-up lines, for example `Test Guest 1 0710000001` to `Test Guest 1000 0710001000`. Ask Claude to make one, and copy it to the phone.

**Test data**
- The 1,000-line list. Add a 1,001st line for step 5.

**Steps**
1. Open **Import guests**, paste the 1,000 lines and tap **Show preview**, timing it with a stopwatch.
2. Scroll from the first row to the last.
3. Untick a row near the end, and edit one row's name.
4. Tap **Import** (no events) and wait.
5. Open **Import guests** again and paste the 1,001-line list.
6. On the guest list (now about 1,050 guests), choose the event in the filter, then **All guests** again, timing each change.

**Expected result**
- Step 1: the preview appears within **3 seconds** (FR-13-AC3).
- Steps 2 and 3: scrolling is smooth; ticking and typing react straight away (within about 0.2 seconds, NFR-08). Long lists are drawn in parts: if you scroll fast, the last rows may take a few seconds to appear.
- Step 4: "Import finished. Added: 999. Merged: 0. Skipped: 1." The guest list then opens without freezing.
- Step 5: "Your list has 1001 lines. Paste at most 1000 at a time." No preview.
- Step 6: each change shows its result within about **0.3 seconds** (NFR-08). Write the times in Actual result, so the speed tests' phone estimate can be checked (risk K-54).

**Actual result**
-

**Status:** Not run · **Last run:** – · – · – · –

---

### TC-IMPORT-006: The import screens read well in Sinhala and Tamil

| Field | Value |
| --- | --- |
| Requirement | NFR-10, AC-IMP-1 |
| Ticket | [#5](https://github.com/gayanhere/guests-webapp/issues/5) |
| Priority | Medium |
| Type | Language |
| Devices | iPhone, Safari |
| Automated by | `tests/e2e/import-a11y.spec.ts` (every text shown in si and ta). Kept manual: whether the words are natural and correct (the texts are drafts, risk K-26) |

**Preconditions**
- Logged in as User A on the iPhone. `Sunil Perera` with `+94771234567` is on the list. A Sinhala or Tamil speaker helps if possible.

**Test data**

```
07712
Sunil P 0771234567
Amal Silva 0712345678
Amal again 0712345678
```

**Steps**
1. Choose **සිංහල**. Open the import page, read the paste box and its help text, paste the test data and tap the preview button.
2. Read every text in the preview, then tap the import button.
3. Choose **தமிழ்** and repeat steps 1 and 2.

**Expected result**
- Every text is in the chosen language, natural and correct: the paste help, "Check your guests", the counts line, the choices for everyone imported, each row's notes and choices, and the messages.
- Nothing is cut off or overlaps, and nothing scrolls sideways.
- Note any wording to change in **Actual result**.

**Actual result**
-

**Status:** Not run · **Last run:** – · – · – · –
