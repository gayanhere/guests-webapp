// import-a11y.spec.ts: accessibility scans (axe) of "Import guests" (NFR-12, F4a, issue #5).
//
// Each screen is scanned in all three languages, in the state a user actually sees:
//   - the paste box after "Show preview" was pressed with nothing pasted (its message showing),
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
  }
});
