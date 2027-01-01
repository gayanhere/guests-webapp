# Manual test cases: Import (F4)

Requirements: FR-13 to FR-17, AC-IMP-1 to AC-IMP-5, FR-12-AC4 · Feature code: IMPORT

## Scope notes

- **This file covers issue #5 parts F4a, paste a list (TC-IMPORT-001 to 006), and F4b, CSV and Excel files (TC-IMPORT-007 to 012) and contacts (TC-IMPORT-013 to 017):**
  - pasting a list, one guest per line (FR-13);
  - the preview shared by every import method: problems, duplicates, correcting and unticking rows, the events and greeting for everyone imported, and the summary after Import (AC-IMP-1 to AC-IMP-5);
  - duplicates inside the paste and against the list (FR-12-AC4).
  - Owner decisions 2026-12-29 ([requirements.md](../../docs/requirements.md), note under the F4 common rules):
    - a number already on the list starts as **Skip**, and can be switched to **Merge** or **Keep both**;
    - **Merge only adds** the import's events (and a missing email);
    - the same number twice in one paste: the later row starts unticked;
    - a row with a problem blocks Import until it is fixed or unticked.
  - CSV and Excel files (FR-14): choosing a file, which files are refused, matching the columns, the sample CSV.
  - contacts files (`.vcf`, FR-15) and "Pick from your phone's contacts" on Android (FR-16).
  - Owner decisions 2026-12-30 (note under FR-14):
    - rows with the same **household** name go into one household: an existing one with that name is joined, otherwise a new one is made with the first row as main contact;
    - **event** names are matched to the couple's events ignoring capitals and spaces; a name that matches no event is only a note;
    - the **sample CSV** has two example rows with the phone `07X XXX XXXX`, so importing it by mistake is blocked.
- **When to run (owner decision 2026-12-26):** in the system test cycle before release, not before the pull request merges ([test-plan-v1.md](../../docs/test-plan-v1.md) section 4, risk R-16). All cases stay `Not run` until then.
- **Already automated** (Playwright on emulated Desktop Chrome, Pixel and iPhone, plus API and unit tests):
  - splitting lines: "Name, phone", "Name phone", "Name" only, Tabs from a spreadsheet, numbering and bullets removed, short numbers inside a name left alone, empty lines and extra spaces ignored, 1,000 lines accepted and 1,001 refused (unit tests)
  - the preview: rows numbered and split correctly, the focus on "Check your guests", the counts line, nothing saved before Import
  - problems: no name, a name over 100 characters, a number that isn't valid; Import refused with "N rows need fixing or unticking" and the focus on the first one; fixing a row in its boxes; unticking a row
  - duplicates: a number on the list written another way starts as Skip; Merge adds the events and keeps the guest's details; Keep both; the same number twice unticks the later row; a guest added meanwhile on another phone is noticed before saving; another user's guests never counted
  - Import: the chosen events and greeting saved for the new guests (not marked as their own greeting), the summary "Added / Merged / Skipped", Sinhala and Tamil names kept exactly
  - the database function `import_guests`: all or nothing, 1,000-row limit, merge only adds, access control (user A vs user B, not-logged-in visitors)
  - axe scans of the paste box and of the preview with every kind of row, in all three languages
  - files (F4b): reading CSV files (UTF-8 mark, quoted cells, semicolons, Sinhala and Tamil) and `.xlsx` files (first sheet only, phones stored as numbers, empty rows skipped, row numbers kept); refusing `.exe`, `.docx`, old `.xls`, a renamed Word file, a non-UTF-8 CSV and files over 5 MB; the columns suggested from English, Sinhala and Tamil column names or from the first guest; only the chosen columns kept; the email, household and event columns in the preview and in the database; the sample CSV's content and that importing it is blocked; axe scans of the file box, "Match your columns" and a file's preview in all three languages
  - contacts (F4b step 3): reading vCard 2.1 (Android, quoted-printable Sinhala, soft line breaks), 3.0 (iPhone, grouped numbers) and 4.0 (`tel:` numbers); many contacts in one file; the name from N when there is no FN; photos, addresses and notes never kept; the mobile pre-selected and another number chosen; a renamed non-contacts file refused; 20 MB and 1,000-contact limits; "Pick from contacts" with a stand-in picker (asks for name, phone and email only, several allowed, refused / closed picker), hidden without a picker; axe scans of the picker and of "Which number?" in all three languages

  See [traceability.md](../../docs/traceability.md). The cases below cover what automation can't judge: a real paste from another app, how the screens look and read, keyboards and screen readers, a real mid-range phone, and the cloud project.
- **Not in this part yet** (cases come with that part):
  - F4c: the family "add guests" link and "Pending review" (FR-17)
- **Contacts safety (TC-IMPORT-013 to 015):** never import real people's contacts into the test project. First create the made-up test contacts listed in each case on the phone, export or pick **only those**, and delete them from the phone afterwards.
- **Where to run:** on the Cloudflare preview of this branch (it uses `invite-test`; the F4a and F4b database changes are already there), or locally.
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
6. On the guest list (now about 1,050 guests), at the top of the list, choose the event in the filter, then **All guests** again, timing each change.
7. Scroll down to the end of the guest list, then repeat step 6.

**Expected result**
- Step 1: the preview appears within **3 seconds** (FR-13-AC3).
- Steps 2 and 3: scrolling is smooth; ticking and typing react straight away (within about 0.2 seconds, NFR-08). Long lists are drawn in parts: if you scroll fast, the last rows may take a few seconds to appear.
- Step 4: "Import finished. Added: 999. Merged: 0. Skipped: 1." The guest list then opens without freezing.
- Step 5: "Your list has 1001 lines. Paste at most 1000 at a time." No preview.
- Step 6: each change shows its result within about **0.3 seconds** (NFR-08). Write the times in Actual result, so the speed tests' phone estimate can be checked (risk K-54).
- Step 7: more guests appear as you scroll (the guest list is drawn as you scroll, risk K-61), and you reach the last guest. The filter may now take longer (all drawn cards are taken away; no limit): write the times in Actual result.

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

---

### TC-IMPORT-007: Import a real Excel file with household and event columns, from a phone

| Field | Value |
| --- | --- |
| Requirement | FR-14-AC1, FR-14-AC3, FR-14-AC4, AC-IMP-1, AC-IMP-3, AC-IMP-5, FR-09-AC1 |
| Ticket | [#5](https://github.com/gayanhere/guests-webapp/issues/5) |
| Priority | High |
| Type | Happy path |
| Devices | Android phone, Chrome |
| Automated by | `tests/e2e/guests-import-file.spec.ts` (a small `.xlsx` made by a script, emulated phones). Kept manual: a file really made in Excel or Google Sheets, the phone's own file chooser, and how the screens look on a real phone |

**Preconditions**
- Logged in as User A on the phone. Two events: "Wedding" and "Homecoming".
- On the guest list: `Sunil Perera`, `+94771234567`, no email, in a household named `Perera family` (he is its only member).
- On a computer, make the test data below in Excel (or Google Sheets), type the phones in column B **as numbers** (so Excel drops the leading 0), and save it as `guests.xlsx`. Put the file on the phone (e.g. Google Drive, or email it to yourself and download it).

**Test data** (sheet 1; row 1 is the column names)

| Name | Mobile | Email | Family | Events |
| --- | --- | --- | --- | --- |
| සුනිල් පෙරේරා | 712345678 | sunil.p@example.com | perera  FAMILY | wedding |
| சுரேஷ் குமார் | 723456789 | | Kumar family | Wedding, Home coming |
| Amal Silva | 0734567890 | amal@example.com | Kumar family | Party |
| Sunil P | 771234567 | sunil@example.com | | Homecoming |

**Steps**
1. Open **Guests**, tap **Import guests**, choose **Upload a file (CSV, Excel or contacts .vcf)**, tap the file box and choose `guests.xlsx`.
2. Check "Match your columns", then tap **Show preview**.
3. On row 5 (Sunil P), choose **Merge into Sunil Perera**. Tap **Import**.
4. Open each imported guest, then the households.

**Expected result**
- Step 1: "Match your columns" says `guests.xlsx: 5 rows.`; "The first row has column names" is ticked; Name = Column A, Phone number = Column B, Email = Column C, Household = Column D, Events = Column E. Under each box, the first guest's value (e.g. "First guest: සුනිල් පෙරේරා").
- Step 2: rows 2 to 5; no row needs fixing (the phones without their 0 are accepted). Each row shows its details ("Email: ... · Household: ... · Events: ..."). Row 4 says "Not one of your events, so ignored: Party." Row 5 starts as **Skip**. The greeting hint mentions "Whole family". Nothing scrolls sideways.
- Step 3: "Import finished. Added: 3. Merged: 1. Skipped: 0."
- Step 4:
  - සුනිල් පෙරේරා joined the existing `Perera family` household (Sunil Perera stays its main contact), greeting "Whole family", invited to the Wedding, phone `+94712345678`.
  - சுரேஷ் குமார் and Amal Silva are in one new household `Kumar family`, main contact சுரேஷ் குமார், both "Whole family". சுரேஷ் is invited to both events; Amal to none.
  - Sunil Perera now has the email `sunil@example.com` and the Homecoming; his name, phone, household and greeting did not change.

**Actual result**
-

**Status:** Not run · **Last run:** – · – · – · –

---

### TC-IMPORT-008: CSV files saved by Excel on a computer: "CSV UTF-8" works, plain "CSV" is explained

| Field | Value |
| --- | --- |
| Requirement | FR-14-AC1, FR-14-AC2, AC-IMP-5 |
| Ticket | [#5](https://github.com/gayanhere/guests-webapp/issues/5) |
| Priority | High |
| Type | Edge case |
| Devices | Windows computer with Excel, Chrome |
| Automated by | `src/features/import/file-reader.test.ts`, `tests/e2e/guests-import-file.spec.ts` (files made in the test). Kept manual: files really saved by Excel, in its different CSV formats |

**Preconditions**
- Logged in as User A on the computer. No guests yet.
- In Excel, type the test data below, then save it twice: **Save As → CSV UTF-8 (Comma delimited)** as `utf8.csv`, and **Save As → CSV (Comma delimited)** as `plain.csv`.

**Test data**

| Name | Phone |
| --- | --- |
| කමල් ජයසූරිය | 077 111 2233 |
| கமலா ராஜன் | +94 71 222 3344 |

**Steps**
1. Open **Import guests**, choose **Upload a file (CSV, Excel or contacts .vcf)**, and choose `plain.csv`.
2. Choose `utf8.csv` instead, then tap **Show preview** and **Import**.

**Expected result**
- Step 1: the message "This CSV file isn't saved as UTF-8, so Sinhala and Tamil letters would be lost..." with how to save it. Nothing goes further. (If Excel replaced the letters with `?` when saving, the message may not appear; then the preview shows `?` names: note it in **Actual result**.)
- Step 2: "Match your columns", then a preview with both names exactly as typed (no boxes or broken letters), then "Added: 2".

**Actual result**
-

**Status:** Not run · **Last run:** – · – · – · –

---

### TC-IMPORT-009: Files that can't be used are refused, from the iPhone's Files app

| Field | Value |
| --- | --- |
| Requirement | FR-14-AC2, security rule 6 |
| Ticket | [#5](https://github.com/gayanhere/guests-webapp/issues/5) |
| Priority | Medium |
| Type | Negative |
| Devices | iPhone, Safari |
| Automated by | `src/features/import/file-reader.test.ts`, `tests/unit/excel-files.test.ts`, `tests/e2e/guests-import-file.spec.ts`. Kept manual: real files from a real phone's file chooser |

**Preconditions**
- Logged in as User A on the iPhone. In the Files app: a photo saved as a file, a Word document (`.docx`), an old Excel file (`.xls`, if you have one), and a file over 5 MB (e.g. a long video or a big PDF).

**Steps**
1. Open **Import guests**, choose **Upload a file (CSV, Excel or contacts .vcf)**, tap the file box. Note which files the chooser lets you pick.
2. Choose each test file in turn (if the chooser greys a file out, that counts as refused).

**Expected result**
- Each file is refused with a clear message under the box: "This file can't be used. Choose a .csv or .xlsx file." (photo, Word), "This is an old Excel file (.xls)..." (old Excel), "This file is bigger than 5 MB..." (big file).
- The page never freezes, nothing is imported, and a good file chosen afterwards still works.

**Actual result**
-

**Status:** Not run · **Last run:** – · – · – · –

---

### TC-IMPORT-010: The sample CSV opens correctly in Excel and Google Sheets, and can't be imported by mistake

| Field | Value |
| --- | --- |
| Requirement | FR-14-AC5, AC-IMP-5 |
| Ticket | [#5](https://github.com/gayanhere/guests-webapp/issues/5) |
| Priority | Medium |
| Type | Happy path |
| Devices | Windows computer with Excel, Chrome; Android phone, Chrome |
| Automated by | `src/features/import/sample-csv.test.ts`, `tests/e2e/guests-import-file.spec.ts`. Kept manual: opening the file in real spreadsheet programs |

**Preconditions**
- Logged in as User A. No guests yet.

**Steps**
1. On the computer, open **Import guests**, choose **Upload a file (CSV, Excel or contacts .vcf)**, tap **Download a sample CSV**. Open the downloaded `guest-list-sample.csv` in Excel.
2. On the phone, download it the same way and open it in Google Sheets.
3. On either, choose the downloaded sample in the file box, tap **Show preview**, then **Import**.

**Expected result**
- Steps 1 and 2: five columns Name, Phone, Email, Household, Events; two example rows with a Sinhala and a Tamil name shown correctly (not as `à¶...` or boxes); the phone is `07X XXX XXXX`; "Wedding, Homecoming" stays in one cell.
- Step 3: every column is suggested; both rows say the number isn't valid; Import says "2 rows need fixing or unticking before you can import." Nothing is saved.

**Actual result**
-

**Status:** Not run · **Last run:** – · – · – · –

---

### TC-IMPORT-011: The file screens with a keyboard and a screen reader

| Field | Value |
| --- | --- |
| Requirement | NFR-12, FR-14-AC1 |
| Ticket | [#5](https://github.com/gayanhere/guests-webapp/issues/5) |
| Priority | Medium |
| Type | Accessibility |
| Devices | Windows computer, Chrome + NVDA (or keyboard only); Android phone, TalkBack |
| Automated by | `tests/e2e/import-a11y.spec.ts` (axe scans). Kept manual: what a screen reader actually says, and keyboard use |

**Preconditions**
- Logged in as User A. A CSV with the column names `Name,Phone,Notes` and two guests.

**Steps**
1. With the keyboard only (Tab, arrow keys, Space, Enter), choose **Upload a file (CSV, Excel or contacts .vcf)**, open the file box and choose the CSV.
2. On "Match your columns", move through every box with Tab and change the Phone number box with the arrow keys. Listen to what the screen reader says for each box.
3. Set Name to "Not in the file" and press **Show preview**.
4. Set Name back to Column A and press **Show preview**.
5. Repeat steps 1 to 4 with TalkBack on the phone.

**Expected result**
- Every control can be reached and used with the keyboard; the focus is always visible.
- The screen reader reads each box's label (e.g. "Phone number") and the text under it ("First guest: ..."), and the file's message when a file is refused.
- Step 3: the message "Choose the column with the guests' names." is read out and the focus moves to the Name box.
- Step 4: the focus moves to "Check your guests".

**Actual result**
-

**Status:** Not run · **Last run:** – · – · – · –

---

### TC-IMPORT-012: The file screens read well in Sinhala and Tamil

| Field | Value |
| --- | --- |
| Requirement | NFR-10, FR-14-AC1, FR-14-AC2 |
| Ticket | [#5](https://github.com/gayanhere/guests-webapp/issues/5) |
| Priority | Medium |
| Type | Language |
| Devices | iPhone, Safari |
| Automated by | `tests/e2e/import-a11y.spec.ts` (every text shown in si and ta). Kept manual: whether the words are natural and correct (the texts are drafts, risk K-26) |

**Preconditions**
- Logged in as User A on the iPhone. The sample CSV and a photo in the Files app. A Sinhala or Tamil speaker helps if possible.

**Steps**
1. Choose **සිංහල**. Open the import page, choose the file option, read the file box, its help text and the sample button.
2. Choose the photo (read the message), then the sample CSV. Read "Match your columns", tap the preview button and read the preview's texts.
3. Choose **தமிழ்** and repeat steps 1 and 2.

**Expected result**
- Every text is in the chosen language, natural and correct: the method choice, the file help, the messages, "Match your columns" with its box names and "First guest", the row details, the notes and the back button.
- Nothing is cut off or overlaps, and nothing scrolls sideways.
- Note any wording to change in **Actual result**.

**Actual result**
-

**Status:** Not run · **Last run:** – · – · – · –

---

### TC-IMPORT-013: Import a contacts file exported from an Android phone

| Field | Value |
| --- | --- |
| Requirement | FR-15-AC1, FR-15-AC2, FR-15-AC3, AC-IMP-5 |
| Ticket | [#5](https://github.com/gayanhere/guests-webapp/issues/5) |
| Priority | High |
| Type | Happy path |
| Devices | Android phone, Chrome |
| Automated by | `src/features/import/vcard-parser.test.ts`, `tests/e2e/guests-import-contacts.spec.ts` (files written the way Android writes them). Kept manual: a file really exported by a phone's Contacts app |

**Preconditions**
- Logged in as User A on the phone. No guests yet.
- In the phone's Contacts app, create the three made-up test contacts below (add a photo to the first one).
- Export **only these three** as a `.vcf` file (Contacts → select them → Share, or Settings → Export, saving to the phone's storage).

**Test data**

| Contact | Phone numbers | Email |
| --- | --- | --- |
| ටෙස්ට් අමල් | Mobile 077 100 0001, Home 011 200 0002 | |
| டெஸ்ட் கமலா | Mobile 071 300 0003 | test.kamala@example.com |
| Test Nimal | (none) | |

**Steps**
1. Open **Import guests**, choose **Upload a file (CSV, Excel or contacts .vcf)**, choose the exported `.vcf` file.
2. Check the preview. On ටෙස්ට් අමල්'s row, look at "Which number?".
3. Tap **Import**, then open the guests.
4. Delete the three test contacts from the phone.

**Expected result**
- Step 1: the preview opens straight away (no "Match your columns"), with 3 rows.
- Step 2: the Sinhala and Tamil names look right. ටෙස්ට් අමල් offers both numbers with **077 100 0001** chosen. டெஸ்ட் கமலா shows "Email: test.kamala@example.com". Test Nimal shows "no phone". No photo is shown anywhere.
- Step 3: "Added: 3". The phones are saved as `+94771000001` and `+94713000003`, the email is saved, and nothing else from the contacts (no photo, no home number).

**Actual result**
-

**Status:** Not run · **Last run:** – · – · – · –

---

### TC-IMPORT-014: Import a contacts file shared from an iPhone

| Field | Value |
| --- | --- |
| Requirement | FR-15-AC1, FR-15-AC2, FR-16-AC2 |
| Ticket | [#5](https://github.com/gayanhere/guests-webapp/issues/5) |
| Priority | High |
| Type | Happy path |
| Devices | iPhone, Safari |
| Automated by | `src/features/import/vcard-parser.test.ts`, `tests/e2e/guests-import-contacts.spec.ts`. Kept manual: a file really made by the iPhone, and the iPhone's file chooser |

**Preconditions**
- Logged in as User A on the iPhone. No guests yet.
- In Contacts, create two made-up test contacts: `Test Chamari` with **mobile** `077 400 0004` and **home** `077 500 0005`, and `ටෙස්ට් සුනිල්` with **iPhone** `071 600 0006`.
- Select both (in a contact list, long-press → Share, or on iCloud.com → Export vCard) and **Save to Files**.

**Steps**
1. Open **Import guests**. Look at the choices under "How do you want to add guests?".
2. Choose **Upload a file (CSV, Excel or contacts .vcf)** and choose the saved `.vcf` file in the Files app.
3. On Test Chamari's row, choose **077 500 0005** under "Which number?". Tap **Import**.
4. Delete the two test contacts.

**Expected result**
- Step 1: only "Paste a list" and "Upload a file..." are offered, with the hint "To add contacts from your phone, export them as a contacts file (.vcf) and upload it." (no contact picker on iPhone).
- Step 2: the preview with 2 rows; Test Chamari offers both numbers with **077 400 0004** (the mobile) chosen.
- Step 3: "Added: 2"; Test Chamari is saved with `+94775000005`.

**Actual result**
-

**Status:** Not run · **Last run:** – · – · – · –

---

### TC-IMPORT-015: "Pick from contacts" on an Android phone shares only the ticked contacts

| Field | Value |
| --- | --- |
| Requirement | FR-16-AC1, FR-16-AC3, FR-15-AC2 |
| Ticket | [#5](https://github.com/gayanhere/guests-webapp/issues/5) |
| Priority | High |
| Type | Happy path, Security |
| Devices | Android phone, Chrome |
| Automated by | `src/features/import/contact-picker.test.ts`, `tests/e2e/guests-import-contacts.spec.ts` (a stand-in picker: Playwright can't run Chrome on Android). Kept manual: the phone's real contact picker and permission |

**Preconditions**
- Logged in as User A on the Android phone, in Chrome. No guests yet.
- In Contacts, create three made-up test contacts: `Test Ruwan` (`077 700 0007` and `011 800 0008`), `Test Dilani` (`071 900 0009`), `Test Kasun` (`072 000 0010`).

**Steps**
1. Open **Import guests**. Choose **Pick from your phone's contacts**, then tap **Pick from contacts**.
2. In the phone's picker, tick only **Test Ruwan** and **Test Dilani**, and confirm.
3. Check the preview, then tap **Import**.
4. Tap **Pick from contacts** again and close the picker without ticking anyone.
5. Delete the three test contacts.

**Expected result**
- Step 1: the phone's own contact list opens (Chrome may first ask to allow it).
- Step 3: exactly 2 rows: Test Ruwan (both numbers offered, **077 700 0007** chosen) and Test Dilani. Test Kasun and no other contact appear. "Added: 2".
- Step 4: nothing happens and no message appears; the page stays on "Pick from contacts".

**Actual result**
-

**Status:** Not run · **Last run:** – · – · – · –

---

### TC-IMPORT-016: No contact picker on a computer or iPhone: the choice is hidden

| Field | Value |
| --- | --- |
| Requirement | FR-16-AC2 |
| Ticket | [#5](https://github.com/gayanhere/guests-webapp/issues/5) |
| Priority | Medium |
| Type | Edge case |
| Devices | Windows computer, Chrome; iPhone, Safari; Android phone, Samsung Internet (if available) |
| Automated by | `tests/e2e/guests-import-contacts.spec.ts` (Playwright's browsers have no picker). Kept manual: real browsers |

**Preconditions**
- Logged in as User A.

**Steps**
1. On each device, open **Import guests** and read the choices under "How do you want to add guests?".

**Expected result**
- Computer Chrome and iPhone Safari: only "Paste a list" and "Upload a file...", with the hint about exporting a `.vcf` file.
- Samsung Internet: either the same, or "Pick from your phone's contacts" if that browser offers a contact picker; if it is offered, tapping it must open the phone's picker (note which in **Actual result**).

**Actual result**
-

**Status:** Not run · **Last run:** – · – · – · –

---

### TC-IMPORT-017: The contact screens read well in Sinhala and Tamil, and with TalkBack

| Field | Value |
| --- | --- |
| Requirement | NFR-10, NFR-12, FR-15-AC2, FR-16-AC1 |
| Ticket | [#5](https://github.com/gayanhere/guests-webapp/issues/5) |
| Priority | Medium |
| Type | Language, Accessibility |
| Devices | Android phone, Chrome + TalkBack |
| Automated by | `tests/e2e/import-a11y.spec.ts` (axe scans in si, ta and en). Kept manual: natural wording (the texts are drafts, risk K-26) and what TalkBack says |

**Preconditions**
- Logged in as User A on the Android phone. The made-up contacts of TC-IMPORT-015 exist (delete them afterwards). A Sinhala or Tamil speaker helps if possible.

**Steps**
1. Choose **සිංහල**. Open the import page, read the three choices and the contacts option's text, tap the pick button and pick Test Ruwan.
2. Read the preview, including "Which number?".
3. Turn on TalkBack and move through the "Which number?" choice; choose the other number.
4. Choose **தமிழ்** and repeat steps 1 and 2.

**Expected result**
- Every text is in the chosen language, natural and correct; nothing is cut off or scrolls sideways.
- TalkBack reads "Which number?" (in the language) as a group, then each number, and says which is chosen.
- Note any wording to change in **Actual result**.

**Actual result**
-

**Status:** Not run · **Last run:** – · – · – · –
