// guests-a11y.spec.ts: accessibility scans (axe) of the F3a guest screens (NFR-12, issue #4).
//
// Each screen is scanned in all three languages, in the state a user actually sees:
//   - the guest list with a guest in it and the "Show" filter set to an event,
//   - "Add a guest" after pressing Add with wrong values (error messages showing), with the
//     "Invited to" tick boxes,
//   - the "Delete this guest?" dialog, open.
// The gate: NO serious or critical problems (WCAG 2.2 A/AA rules).

import { test, expect } from '../fixtures';
import { eventRow } from '../fixtures/data/events';
import { guestRow } from '../fixtures/data/guests';
import type { LanguageCode } from '../pages/HomePage';

const LANGUAGES: LanguageCode[] = ['en', 'si', 'ta'];

test.describe('Guest screens: accessibility', () => {
  for (const language of LANGUAGES) {
    test(`NFR-12 the filtered guest list has no serious accessibility issues in ${language} @a11y`, async ({
      api,
      homePage,
      guestListPage,
      logIn,
      userA,
      findSeriousA11yIssues,
    }) => {
      // Arrange: one event with one invited guest; logged in; filtered list; in the language.
      const event = await api.createEvent(userA.accessToken, eventRow());
      const guest = await api.createGuest(userA.accessToken, guestRow());
      await api.inviteGuest(userA.accessToken, guest.id, event.id);
      await logIn(userA);
      await guestListPage.goto(event.id);
      await homePage.chooseLanguage(language);
      await expect.poll(() => homePage.pageLanguage()).toBe(language);
      await expect(guestListPage.guestCard(guest.full_name)).toBeVisible();

      // Act + Assert: scan; nothing serious found.
      expect(await findSeriousA11yIssues()).toEqual([]);
    });

    test(`NFR-12 the guest form with errors has no serious accessibility issues in ${language} @a11y`, async ({
      page,
      api,
      homePage,
      guestFormPage,
      logIn,
      userA,
      findSeriousA11yIssues,
    }) => {
      // Arrange: one event (so the tick boxes are shown); logged in, on "Add a guest".
      await api.createEvent(userA.accessToken, eventRow());
      await logIn(userA);
      await guestFormPage.gotoAdd();
      await homePage.chooseLanguage(language);
      await expect.poll(() => homePage.pageLanguage()).toBe(language);

      // Act 1: a wrong phone and email, empty name; press the submit button.
      await page.getByRole('textbox').nth(1).fill('12345');
      await page.getByRole('textbox').nth(2).fill('not-an-email');
      await page.getByTestId('guest-form-submit').click();
      await expect(guestFormPage.errorFor('guest-phone')).toBeVisible();

      // Act 2 + Assert: scan; nothing serious found. (That each box is marked invalid and linked
      // to its message is checked in English in guests.spec.ts.)
      expect(await findSeriousA11yIssues()).toEqual([]);
    });

    test(`NFR-12 the delete guest dialog has no serious accessibility issues in ${language} @a11y`, async ({
      page,
      api,
      homePage,
      guestListPage,
      logIn,
      userA,
      findSeriousA11yIssues,
    }) => {
      // Arrange: one guest; logged in, on the list, in the language.
      const guest = await api.createGuest(userA.accessToken, guestRow());
      await logIn(userA);
      await guestListPage.goto();
      await homePage.chooseLanguage(language);
      await expect.poll(() => homePage.pageLanguage()).toBe(language);

      // Act 1: open the dialog (the card's only button is Delete; its text depends on language).
      await guestListPage.guestCard(guest.full_name).getByRole('button').click();
      await expect(page.getByRole('dialog')).toBeVisible();

      // Act 2 + Assert: scan; nothing serious found.
      expect(await findSeriousA11yIssues()).toEqual([]);
    });
  }
});
