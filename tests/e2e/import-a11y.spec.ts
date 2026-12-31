// import-a11y.spec.ts: accessibility scans (axe) of "Import guests" (NFR-12, F4a and F4b,
// issue #5).
//
// Each screen is scanned in all three languages, in the state a user actually sees:
//   - the paste box after "Show preview" was pressed with nothing pasted (its message showing),
//   - the file box after a file that can't be used was chosen (its message showing),
//   - "Match your columns" after a file with Sinhala column names, then the preview of that
//     file with its rows' details, an unknown-event note and the Email / Household boxes open,
//   - "Pick from contacts" (with a stand-in contact picker, as on Chrome on Android) and the
//     preview of the picked contacts with a "Which number?" choice,
//   - the preview with every kind of row: a row with problems (its Name and Phone boxes open),
//     a number already on the list (the Skip / Merge / Keep both choice), the same number as an
//     earlier row ("Same number as row 1"), the choices for everyone imported, and the message
//     after pressing Import while a row still needs fixing.
// Buttons are found by test id or role (not by English words), because the text changes with
// the language.
// The gate: NO serious or critical problems (WCAG 2.2 A/AA rules).

import { test, expect } from '../fixtures';
import { eventRow } from '../fixtures/data/events';
import { guestRow } from '../fixtures/data/guests';
import type { LanguageCode } from '../pages/HomePage';

const LANGUAGES: LanguageCode[] = ['en', 'si', 'ta'];

test.describe('Import screens: accessibility', () => {
  for (const language of LANGUAGES) {
    test(`NFR-12 the paste box with its message has no serious accessibility issues in ${language} @a11y`, async ({
      page,
      homePage,
      importGuestsPage,
      logIn,
      userA,
      findSeriousA11yIssues,
    }) => {
      // Arrange: logged in, on "Import guests", in the language.
      await logIn(userA);
      await importGuestsPage.goto();
      await homePage.chooseLanguage(language);
      await expect.poll(() => homePage.pageLanguage()).toBe(language);

      // Act: press "Show preview" with nothing pasted.
      await page.getByTestId('import-show-preview').click();
      await expect(importGuestsPage.pasteError).toBeVisible();

      // Assert: scan; nothing serious found.
      expect(await findSeriousA11yIssues()).toEqual([]);
    });

    test(`NFR-12 the import preview with every kind of row has no serious accessibility issues in ${language} @a11y`, async ({
      api,
      page,
      homePage,
      importGuestsPage,
      logIn,
      userA,
      findSeriousA11yIssues,
    }) => {
      // Arrange: an event and Sunil on the list; logged in, on "Import guests", in the language.
      await api.createEvent(userA.accessToken, eventRow());
      await api.createGuest(userA.accessToken, guestRow({ full_name: 'Sunil Perera' }));
      await logIn(userA);
      await importGuestsPage.goto();
      await homePage.chooseLanguage(language);
      await expect.poll(() => homePage.pageLanguage()).toBe(language);

      // Act: paste a row with problems, Sunil's number, a new row and its repeat; then press
      // Import (refused: row 1 needs fixing).
      await page
        .getByRole('textbox')
        .fill(
          ['07712', 'Sunil P 0771234567', 'Amal Silva 0712345678', 'Amal again 0712345678'].join(
            '\n',
          ),
        );
      await page.getByTestId('import-show-preview').click();
      await expect(importGuestsPage.choiceGroup(2)).toBeVisible();
      await expect(importGuestsPage.sameAsNote(4)).toBeVisible();
      await importGuestsPage.importButton.click();
      await expect(importGuestsPage.message).toBeVisible();

      // Assert: scan; nothing serious found.
      expect(await findSeriousA11yIssues()).toEqual([]);
    });

    test(`NFR-12 the file box with its message has no serious accessibility issues in ${language} @a11y`, async ({
      page,
      homePage,
      logIn,
      userA,
      findSeriousA11yIssues,
    }) => {
      // Arrange: logged in, on "Import guests", in the language; "Upload a file" chosen (the
      // second choice: its words change with the language).
      await logIn(userA);
      await page.goto('/guests/import');
      await homePage.chooseLanguage(language);
      await expect.poll(() => homePage.pageLanguage()).toBe(language);
      await page.getByTestId('import-method').getByRole('radio').last().check();

      // Act: choose a file that is not a spreadsheet.
      await page.getByTestId('import-file-input').setInputFiles({
        name: 'setup.exe',
        mimeType: 'application/octet-stream',
        buffer: Buffer.from('MZ'),
      });
      await expect(page.getByTestId('import-file-error')).toBeVisible();

      // Assert: scan; nothing serious found.
      expect(await findSeriousA11yIssues()).toEqual([]);
    });

    test(`NFR-12 "Match your columns" and a file's preview have no serious accessibility issues in ${language} @a11y`, async ({
      api,
      page,
      homePage,
      importGuestsPage,
      logIn,
      userA,
      findSeriousA11yIssues,
    }) => {
      // Arrange: an event; logged in, on "Import guests", in the language, "Upload a file" chosen.
      await api.createEvent(userA.accessToken, eventRow({ title: 'Wedding' }));
      await logIn(userA);
      await page.goto('/guests/import');
      await homePage.chooseLanguage(language);
      await expect.poll(() => homePage.pageLanguage()).toBe(language);
      await page.getByTestId('import-method').getByRole('radio').last().check();

      // Act 1: choose a CSV with Sinhala column names: a good row, and a row with a bad email,
      // an unknown event and a household.
      await page.getByTestId('import-file-input').setInputFiles({
        name: 'guests.csv',
        mimeType: 'text/csv',
        buffer: Buffer.from(
          [
            'නම,දුරකථන අංකය,ඊමේල්,පවුල,Events',
            'අමල් සිල්වා,0712345678,amal@example.com,Silva family,Wedding',
            'கமலா ராஜன்,0723456789,kamala@,Silva family,Party',
          ].join('\n'),
        ),
      });
      await expect(page.getByTestId('import-columns')).toBeVisible();

      // Assert 1: scan "Match your columns".
      expect(await findSeriousA11yIssues()).toEqual([]);

      // Act 2: show the preview (row 3 has a problem, so its boxes are open).
      await page.getByTestId('import-file-preview').click();
      await expect(importGuestsPage.details(2)).toBeVisible();
      await expect(importGuestsPage.unknownEventsNote(3)).toBeVisible();
      await expect(importGuestsPage.problems(3)).toBeVisible();

      // Assert 2: scan the preview.
      expect(await findSeriousA11yIssues()).toEqual([]);
    });

    test(`NFR-12 "Pick from contacts" and picked contacts with "Which number?" have no serious accessibility issues in ${language} @a11y`, async ({
      page,
      homePage,
      importGuestsPage,
      logIn,
      userA,
      findSeriousA11yIssues,
    }) => {
      // Arrange: a stand-in contact picker (Playwright's browsers have none) that hands over one
      // contact with two numbers; logged in, on "Import guests", in the language.
      await page.addInitScript(() => {
        Object.defineProperty(navigator, 'contacts', {
          value: {
            getProperties: () => Promise.resolve(['name', 'tel']),
            select: () =>
              Promise.resolve([{ name: ['Amal Silva'], tel: ['011 234 5678', '077 123 4567'] }]),
          },
        });
      });
      await logIn(userA);
      await page.goto('/guests/import');
      await homePage.chooseLanguage(language);
      await expect.poll(() => homePage.pageLanguage()).toBe(language);

      // Act 1: choose the contacts option (the third choice; its words change with the language).
      await page.getByTestId('import-method').getByRole('radio').nth(2).check();
      await expect(page.getByTestId('import-pick-contacts')).toBeVisible();

      // Assert 1: scan the picker stage.
      expect(await findSeriousA11yIssues()).toEqual([]);

      // Act 2: pick (the stand-in answers at once).
      await page.getByTestId('import-pick-contacts').click();
      await expect(importGuestsPage.phoneChoice(1)).toBeVisible();

      // Assert 2: scan the preview with the "Which number?" choice.
      expect(await findSeriousA11yIssues()).toEqual([]);
    });
  }
});
