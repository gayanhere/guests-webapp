// guests-import-file.spec.ts: end-to-end tests for "Import guests" from a CSV or Excel file
// (F4b, issue #5).
//
// Covers:
//   FR-14-AC1: a .csv or .xlsx file is read, its columns are matched to Name, Phone number, Email,
//              Household and Events, and the rows go to the preview. Only the chosen columns
//              are kept.
//   FR-14-AC2: other file types (.exe, .docx, an old .xls, a renamed Word file), a CSV not saved
//              as UTF-8, and files over 5 MB are refused with a clear message.
//   FR-14-AC3: an Excel phone stored as a number (771234567, leading 0 lost) is still accepted.
//   FR-14-AC4: the columns are suggested from the header row; without one, from the first guest.
//   FR-14-AC5: the sample CSV downloads, and importing it by mistake is blocked.
//   AC-IMP-2:  file rows can be corrected (email, household) or unticked before Import.
//   AC-IMP-5:  Sinhala and Tamil names are kept exactly.
//   Owner decisions 2026-12-30: same household name → one household (first row = main contact,
//   "Whole family"); event names matched ignoring capitals and spaces, unknown names a note only;
//   a merge never changes the household.
//
// Set-up ("Arrange") goes through the API; the step being tested goes through the screen. After
// each import the database is read too, so the test proves what was SAVED.
// Files are made up inside the tests (CSV) or read from tests/fixtures/files (Excel, see its
// README). The numbers are made up and only stored: automated tests never open WhatsApp.

import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { test, expect } from '../fixtures';
import { eventRow } from '../fixtures/data/events';
import { guestRow } from '../fixtures/data/guests';
import type { SupabaseApi } from '../fixtures/supabase-api';
import type { TestFile } from '../pages/ImportGuestsPage';

/** The Excel test files (tests/fixtures/files/README.md lists what is in them). */
const GUESTS_XLSX = fileURLToPath(new URL('../fixtures/files/guests.xlsx', import.meta.url));
const RENAMED_WORD_FILE = readFileSync(
  new URL('../fixtures/files/word-document-renamed.xlsx', import.meta.url),
);

/** A CSV file as Excel's "CSV UTF-8" saves it: the invisible UTF-8 mark, then the lines. */
function csvFile(name: string, lines: readonly string[]): TestFile {
  return { name, mimeType: 'text/csv', buffer: Buffer.from(`\uFEFF${lines.join('\r\n')}\r\n`) };
}

/** One guest as the database has it now, with their household and the events they're invited to. */
interface SavedGuest {
  full_name: string;
  phone_e164: string | null;
  email: string | null;
  household_id: string | null;
  greeting: string;
  event_ids: string[];
}

/**
 * All of a user's guests, read from the database, sorted by name in plain character order
 * (English letters, then Tamil, then Sinhala). The test sorts them itself: the database's order for
 * Sinhala and Tamil depends on its language settings.
 */
async function savedGuests(api: SupabaseApi, as: string): Promise<SavedGuest[]> {
  const response = await api.select('guests', as, {
    select: 'full_name,phone_e164,email,household_id,greeting,invitations(event_id)',
  });
  expect(response.status()).toBe(200);
  const rows = (await response.json()) as (Omit<SavedGuest, 'event_ids'> & {
    invitations: { event_id: string }[];
  })[];
  return rows
    .map(({ invitations, ...guest }) => ({
      ...guest,
      event_ids: invitations.map((invitation) => invitation.event_id).sort(),
    }))
    .sort((a, b) => (a.full_name < b.full_name ? -1 : 1));
}

/** A user's households (name and main contact's id), read from the database. */
async function savedHouseholds(api: SupabaseApi, as: string) {
  const response = await api.select('households', as, {
    select: 'id,name,main_contact_guest_id',
    order: 'name',
  });
  expect(response.status()).toBe(200);
  return (await response.json()) as { id: string; name: string; main_contact_guest_id: string }[];
}

test.describe('Import guests from a CSV or Excel file', () => {
  test('FR-14-AC1 FR-14-AC4 AC-IMP-5 a CSV with column names is matched, previewed and imported with households and events @smoke @regression', async ({
    api,
    guestListPage,
    importGuestsPage,
    logIn,
    userA,
  }) => {
    // Arrange: two events ("Wedding", "Homecoming"); Sunil on the list with +94771234567 and no
    // email; logged in, on "Import guests".
    const wedding = await api.createEvent(userA.accessToken, eventRow({ title: 'Wedding' }));
    const homecoming = await api.createEvent(userA.accessToken, eventRow({ title: 'Homecoming' }));
    await api.createGuest(userA.accessToken, guestRow({ full_name: 'Sunil Perera', email: null }));
    await logIn(userA);
    await importGuestsPage.goto();

    // Act 1: upload a CSV whose column names differ from the sample's, with a "Notes" column.
    await importGuestsPage.uploadFile(
      csvFile('guests.csv', [
        'Name,Mobile,E-mail,Family,Invited to,Notes',
        'අමල් සිල්වා,071 234 5678,amal@example.com,Silva family,Wedding,private note',
        'கமலா ராஜன்,0723456789,,silva  FAMILY,"wedding, HOME COMING, Party",',
        'Sunil P,077 123 4567,sunil@example.com,Perera family,Homecoming,',
        'Chamari,0734567890,,,,',
      ]),
    );

    // Assert 1: "Match your columns" with every column suggested (FR-14-AC4); "Notes" unused.
    await expect(importGuestsPage.columnsHeading).toBeVisible();
    await expect(importGuestsPage.fileSummary).toHaveText('guests.csv: 5 rows.');
    await expect(importGuestsPage.hasHeaderBox).toBeChecked();
    await expect(importGuestsPage.columnBox('Name (required)')).toHaveValue('0');
    await expect(importGuestsPage.columnBox('Phone number')).toHaveValue('1');
    await expect(importGuestsPage.columnBox('Email')).toHaveValue('2');
    await expect(importGuestsPage.columnBox('Household')).toHaveValue('3');
    await expect(importGuestsPage.columnBox('Events')).toHaveValue('4');
    await expect(importGuestsPage.columnExample('Name (required)')).toHaveText(
      'First guest: අමල් සිල්වා',
    );

    // Act 2: show the preview.
    await importGuestsPage.filePreviewButton.click();

    // Assert 2: rows are numbered as in the file (row 1 = the column names); each shows its
    // details; "Party" is only a note; Sunil's number is already on the list (starts as Skip).
    await expect(importGuestsPage.previewHeading).toBeFocused();
    await expect(importGuestsPage.counts).toHaveText(
      '4 rows. To add: 3. To merge: 0. To skip: 1. Need fixing: 0.',
    );
    await expect(importGuestsPage.details(2)).toHaveText(
      'Email: amal@example.com · Household: Silva family · Events: Wedding',
    );
    await expect(importGuestsPage.unknownEventsNote(3)).toHaveText(
      'Not one of your events, so ignored: Party. You can invite this guest later.',
    );
    await expect(importGuestsPage.choiceGroup(4)).toBeVisible();
    await expect(importGuestsPage.preview).not.toContainText('private note');

    // Act 3: merge row 4 into Sunil Perera, then Import.
    await importGuestsPage.chooseForRow(4, 'Sunil Perera');
    await importGuestsPage.importButton.click();

    // Assert 3: the summary on the guest list.
    await expect(guestListPage.notice).toHaveText(
      'Import finished. Added: 3. Merged: 1. Skipped: 0.',
    );

    // Assert 4 (database): Amal and Kamala share ONE new household, "Silva family" as first
    // written, with Amal (the first row) as main contact; both are greeted "Whole family".
    // Kamala got both events; Chamari has no household. Sunil got his email and the
    // homecoming, but NO household (a merge never changes it). The note was never saved.
    const households = await savedHouseholds(api, userA.accessToken);
    expect(households.map((household) => household.name)).toEqual(['Silva family']);
    const silva = households[0]?.id ?? '';
    const guests = await savedGuests(api, userA.accessToken);
    expect(guests).toEqual([
      {
        full_name: 'Chamari',
        phone_e164: '+94734567890',
        email: null,
        household_id: null,
        greeting: 'you',
        event_ids: [],
      },
      {
        full_name: 'Sunil Perera',
        phone_e164: '+94771234567',
        email: 'sunil@example.com',
        household_id: null,
        greeting: 'you',
        event_ids: [homecoming.id],
      },
      {
        full_name: 'கமலா ராஜன்',
        phone_e164: '+94723456789',
        email: null,
        household_id: silva,
        greeting: 'family',
        event_ids: [wedding.id, homecoming.id].sort(),
      },
      {
        full_name: 'අමල් සිල්වා',
        phone_e164: '+94712345678',
        email: 'amal@example.com',
        household_id: silva,
        greeting: 'family',
        event_ids: [wedding.id],
      },
    ]);
    expect(JSON.stringify(guests)).not.toContain('private');
  });

  test('FR-14-AC3 an Excel file: the first sheet is read and phones stored as numbers are accepted @regression', async ({
    api,
    guestListPage,
    importGuestsPage,
    logIn,
    userA,
  }) => {
    // Arrange: logged in, on "Import guests"; no events (so the event names are only notes).
    await logIn(userA);
    await importGuestsPage.goto();

    // Act 1: upload guests.xlsx (row 2's phone is the NUMBER 771234567; row 4 is empty; a second
    // sheet "Notes" holds a row that is not a guest).
    await importGuestsPage.uploadFile(GUESTS_XLSX);

    // Assert 1: the four non-empty rows of the first sheet; columns suggested.
    await expect(importGuestsPage.fileSummary).toHaveText('guests.xlsx: 4 rows.');
    await expect(importGuestsPage.columnBox('Phone number')).toHaveValue('1');

    // Act 2: show the preview.
    await importGuestsPage.filePreviewButton.click();

    // Assert 2: rows 2, 3 and 5 (row 5 keeps its number); none needs fixing; nothing from the
    // second sheet.
    await expect(importGuestsPage.counts).toHaveText(
      '3 rows. To add: 3. To merge: 0. To skip: 0. Need fixing: 0.',
    );
    await expect(importGuestsPage.tickBox(2)).toHaveAccessibleName(/771234567/);
    await expect(importGuestsPage.row(5)).toBeVisible();
    await expect(importGuestsPage.preview).not.toContainText('Not a guest');

    // Act 3: Import.
    await importGuestsPage.importButton.click();
    await expect(guestListPage.notice).toHaveText(
      'Import finished. Added: 3. Merged: 0. Skipped: 0.',
    );

    // Assert 3 (database): the numbers in the standard form (Nimal, Kamala, Amal), and Kamala and
    // Amal in one shared household.
    const guests = await savedGuests(api, userA.accessToken);
    expect(guests.map((guest) => guest.phone_e164)).toEqual([
      '+94773456789',
      '+94772345678',
      '+94771234567',
    ]);
    expect(guests[1]?.household_id).not.toBeNull();
    expect(guests[1]?.household_id).toBe(guests[2]?.household_id);
  });

  test('FR-14-AC2 other file types, old Excel files, non-UTF-8 CSVs and files over 5 MB are refused with a clear message @regression @security', async ({
    importGuestsPage,
    logIn,
    userA,
  }) => {
    // Arrange: logged in, on "Import guests"; the file box shown.
    await logIn(userA);
    await importGuestsPage.goto();
    await importGuestsPage.chooseMethod('file');

    // Each case: [the file, the message expected].
    const cases: [TestFile, string][] = [
      [
        {
          name: 'setup.exe',
          mimeType: 'application/octet-stream',
          buffer: Buffer.from('MZ\x90\x00'),
        },
        'This file can’t be used. Choose a .csv or .xlsx file.',
      ],
      [
        { name: 'letter.docx', mimeType: 'application/octet-stream', buffer: RENAMED_WORD_FILE },
        'This file can’t be used. Choose a .csv or .xlsx file.',
      ],
      [
        { name: 'guests.xlsx', mimeType: 'application/octet-stream', buffer: RENAMED_WORD_FILE },
        'We couldn’t read this Excel file. Check that it opens in Excel, save it again as .xlsx or “CSV UTF-8”, and choose it again.',
      ],
      [
        {
          name: 'guests.xls',
          mimeType: 'application/vnd.ms-excel',
          buffer: Buffer.from([0xd0, 0xcf, 0x11, 0xe0]),
        },
        'This is an old Excel file (.xls). Open it in Excel, save it as .xlsx or as “CSV UTF-8”, then choose it again.',
      ],
      [
        // "Amal Silvá" in an old Windows encoding: the "á" is the single byte E1 (not UTF-8).
        {
          name: 'guests.csv',
          mimeType: 'text/csv',
          buffer: Buffer.from('Name\nAmal Silv\xe1\n', 'latin1'),
        },
        'This CSV file isn’t saved as UTF-8, so Sinhala and Tamil letters would be lost. In Excel choose Save As, then “CSV UTF-8 (Comma delimited)”, and choose the new file.',
      ],
      [
        { name: 'big.csv', mimeType: 'text/csv', buffer: Buffer.alloc(5 * 1024 * 1024 + 1, 'A') },
        'This file is bigger than 5 MB. Remove the columns or rows you don’t need, or split it into two files.',
      ],
    ];

    for (const [file, message] of cases) {
      // Act: choose the file.
      await importGuestsPage.fileInput.setInputFiles(file);

      // Assert: the message under the box, and the box marked as having a problem.
      await expect(importGuestsPage.fileError).toHaveText(message);
      await expect(importGuestsPage.fileInput).toHaveAttribute('aria-invalid', 'true');
      await expect(importGuestsPage.columnsForm).toBeHidden();
    }

    // Act + Assert: a good file afterwards goes on to "Match your columns".
    await importGuestsPage.fileInput.setInputFiles(csvFile('ok.csv', ['Name', 'Amal Silva']));
    await expect(importGuestsPage.columnsHeading).toBeVisible();
  });

  test('FR-14-AC4 a file without column names: columns guessed from the first guest, choices can be changed and are kept @regression', async ({
    importGuestsPage,
    logIn,
    page,
    userA,
  }) => {
    // Arrange: logged in, on "Import guests".
    await logIn(userA);
    await importGuestsPage.goto();

    // Act 1: upload a file whose first row is already a guest: phone, name, town.
    await importGuestsPage.uploadFile(
      csvFile('list.csv', ['0712345678,Amal Silva,Colombo', '0723456789,Bimal Fernando,Kandy']),
    );

    // Assert 1: no column names; the phone is column A, the name column B.
    await expect(importGuestsPage.hasHeaderBox).not.toBeChecked();
    await expect(importGuestsPage.columnBox('Phone number')).toHaveValue('0');
    await expect(importGuestsPage.columnBox('Name (required)')).toHaveValue('1');
    await expect(importGuestsPage.columnExample('Name (required)')).toHaveText(
      'First guest: Amal Silva',
    );
    await expect(importGuestsPage.columnExample('Email')).toHaveText('Not imported.');

    // Act 2: choose "Not in the file" for the name, then Show preview.
    await importGuestsPage.columnBox('Name (required)').selectOption({ label: 'Not in the file' });
    await importGuestsPage.filePreviewButton.click();

    // Assert 2: the name is required; the cursor goes to its box.
    await expect(page.getByTestId('form-error')).toHaveText(
      'Choose the column with the guests’ names.',
    );
    await expect(importGuestsPage.columnBox('Name (required)')).toBeFocused();

    // Act 3: choose column B again, then Show preview.
    await importGuestsPage
      .columnBox('Name (required)')
      .selectOption({ label: 'Column B: Amal Silva' });
    await importGuestsPage.filePreviewButton.click();

    // Assert 3: both rows (row 1 is a guest too).
    await expect(importGuestsPage.tickBox(1)).toHaveAccessibleName(/Amal Silva\s+0712345678/);
    await expect(importGuestsPage.tickBox(2)).toHaveAccessibleName(/Bimal Fernando\s+0723456789/);

    // Act 4: back to the column choices.
    await importGuestsPage.backToColumnsButton.click();

    // Assert 4: the choices are kept; "Choose another file" goes back to the file box.
    await expect(importGuestsPage.columnBox('Name (required)')).toHaveValue('1');
    await importGuestsPage.chooseAnotherButton.click();
    await expect(importGuestsPage.fileInput).toBeVisible();
  });

  test('AC-IMP-2 a file row’s email and household can be corrected or the row unticked before Import @regression', async ({
    api,
    guestListPage,
    importGuestsPage,
    logIn,
    userA,
  }) => {
    // Arrange: logged in, on "Import guests".
    await logIn(userA);
    await importGuestsPage.goto();
    const longHousehold = 'H'.repeat(101);

    // Act 1: upload rows with a bad email and a household name over 100 characters.
    await importGuestsPage.uploadFile(
      csvFile('guests.csv', [
        'Name,Email,Household',
        'Amal Silva,amal@,',
        `Bimal Fernando,,${longHousehold}`,
      ]),
    );
    await importGuestsPage.filePreviewButton.click();

    // Assert 1: both rows need fixing; their boxes start open.
    await expect(importGuestsPage.problems(2)).toHaveText(
      'Enter a valid email address, like name@example.com.',
    );
    await expect(importGuestsPage.problems(3)).toHaveText(
      'The household name is too long: use at most 100 characters.',
    );

    // Act 2: correct row 2's email, untick row 3, then Import.
    await importGuestsPage.editRow(2, { email: 'amal@example.com' });
    await importGuestsPage.tickBox(3).uncheck();
    await importGuestsPage.importButton.click();

    // Assert 2: one added, one skipped; the corrected email was saved.
    await expect(guestListPage.notice).toHaveText(
      'Import finished. Added: 1. Merged: 0. Skipped: 1.',
    );
    const guests = await savedGuests(api, userA.accessToken);
    expect(guests.map((guest) => [guest.full_name, guest.email])).toEqual([
      ['Amal Silva', 'amal@example.com'],
    ]);
  });

  test('FR-14-AC5 the sample CSV downloads, and importing it by mistake is blocked @regression', async ({
    api,
    importGuestsPage,
    logIn,
    page,
    userA,
  }) => {
    // Arrange: logged in, on "Import guests", the file box shown.
    await logIn(userA);
    await importGuestsPage.goto();
    await importGuestsPage.chooseMethod('file');

    // Act 1: download the sample.
    const [download] = await Promise.all([
      page.waitForEvent('download'),
      importGuestsPage.sampleButton.click(),
    ]);

    // Assert 1: its name, and its content: the UTF-8 mark, the column names, the two examples.
    expect(download.suggestedFilename()).toBe('guest-list-sample.csv');
    const samplePath = await download.path();
    const sample = readFileSync(samplePath, 'utf8');
    expect(sample.startsWith('\uFEFFName,Phone,Email,Household,Events\r\n')).toBe(true);
    expect(sample).toContain('අමල් සිල්වා,07X XXX XXXX');
    expect(sample).toContain('கமலா ராஜன்,07X XXX XXXX');

    // Act 2: upload the downloaded sample (under its own name: Playwright keeps downloads under
    // a random name without ".csv") and press Import on the preview.
    await importGuestsPage.fileInput.setInputFiles({
      name: download.suggestedFilename(),
      mimeType: 'text/csv',
      buffer: Buffer.from(sample),
    });
    await importGuestsPage.filePreviewButton.click();
    await importGuestsPage.importButton.click();

    // Assert 2: blocked: "07X XXX XXXX" is not a valid number. Nothing was saved.
    await expect(importGuestsPage.message).toHaveText(
      '2 rows need fixing or unticking before you can import.',
    );
    expect(await savedGuests(api, userA.accessToken)).toEqual([]);
  });
});
