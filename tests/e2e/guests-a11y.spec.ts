// guests-a11y.spec.ts: accessibility scans (axe) of the guest screens (NFR-12, issue #4).
//
// Each screen is scanned in all three languages, in the state a user actually sees:
//   - the guest list with a guest in it and the "Show" filter set to an event,
//   - "Add a guest" after pressing Add with wrong values (error messages showing), with the
//     "Invited to" tick boxes,
//   - the "Delete this guest?" dialog, open,
//   - F3b: Select mode with guests ticked and the "Set the greeting" pop-up open, including
//     the warning about own greetings and the "Own greeting" marker on a card,
//   - F3b: "Edit guest" for a guest with their own greeting (the note and its button),
//   - F3b: "Make a household" after pressing the button with nothing filled in (errors showing),
//     with a member labelled "moves from <household>",
//   - F3b: the list with a household group and the "can't be deleted yet" dialog open,
//   - F3b: "Edit guest" for a main contact (the household shown locked, with its link).
// Buttons are found by test id or role (not by English words), because the text changes with
// the language.
// The gate: NO serious or critical problems (WCAG 2.2 A/AA rules).

import { test, expect } from '../fixtures';
import { eventRow } from '../fixtures/data/events';
import { guestRow, HOUSEHOLD_NAMES } from '../fixtures/data/guests';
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

    test(`NFR-12 Select mode with the greeting pop-up has no serious accessibility issues in ${language} @a11y`, async ({
      page,
      api,
      homePage,
      guestListPage,
      logIn,
      userA,
      findSeriousA11yIssues,
    }) => {
      // Arrange: one event, and two guests, one with their own greeting (so the card shows the
      // marker and the pop-up shows the warning); logged in, on the list, in the language.
      await api.createEvent(userA.accessToken, eventRow());
      const own = await api.createGuest(userA.accessToken, {
        ...guestRow(),
        greeting: 'both',
        greeting_is_override: true,
      });
      await api.createGuest(userA.accessToken, guestRow());
      await logIn(userA);
      await guestListPage.goto();
      await homePage.chooseLanguage(language);
      await expect.poll(() => homePage.pageLanguage()).toBe(language);
      await expect(guestListPage.cardDetail(own.full_name, 'guest-own-greeting')).toBeVisible();

      // Act 1: Select mode, tick both guests (each card's only tick box), open "Set greeting".
      await page.getByTestId('select-toggle').click();
      const boxes = page.getByTestId('guest-card').getByRole('checkbox');
      await expect(boxes).toHaveCount(2);
      await boxes.first().check();
      await boxes.last().check();
      await page.getByTestId('bulk-greeting-button').click();
      await expect(page.getByRole('dialog')).toBeVisible();
      await expect(guestListPage.ownGreetingWarning).toBeVisible();

      // Act 2 + Assert: scan; nothing serious found.
      expect(await findSeriousA11yIssues()).toEqual([]);
    });

    test(`NFR-12 the guest form with an own greeting has no serious accessibility issues in ${language} @a11y`, async ({
      api,
      homePage,
      guestFormPage,
      logIn,
      userA,
      findSeriousA11yIssues,
    }) => {
      // Arrange: a guest with their own greeting; logged in, on "Edit guest", in the language.
      const guest = await api.createGuest(userA.accessToken, {
        ...guestRow(),
        greeting: 'family',
        greeting_is_override: true,
      });
      await logIn(userA);
      await guestFormPage.gotoEdit(guest.id);
      await homePage.chooseLanguage(language);
      await expect.poll(() => homePage.pageLanguage()).toBe(language);

      // Act: wait for the "own greeting" note and its button.
      await expect(guestFormPage.ownGreetingNote).toBeVisible();

      // Assert: scan; nothing serious found.
      expect(await findSeriousA11yIssues()).toEqual([]);
    });

    test(`NFR-12 the household form with errors has no serious accessibility issues in ${language} @a11y`, async ({
      page,
      api,
      homePage,
      guestListPage,
      logIn,
      userA,
      findSeriousA11yIssues,
    }) => {
      // Arrange: a household (Sunil main contact, Kamala) and Amal on their own; logged in, on
      // the list, in the language.
      const sunil = await api.createGuest(userA.accessToken, guestRow());
      const kamala = await api.createGuest(userA.accessToken, guestRow());
      const amal = await api.createGuest(userA.accessToken, guestRow());
      await api.createHousehold(userA.accessToken, [sunil.id, kamala.id], {
        name: HOUSEHOLD_NAMES.tamil,
      });
      await logIn(userA);
      await guestListPage.goto();
      await homePage.chooseLanguage(language);
      await expect.poll(() => homePage.pageLanguage()).toBe(language);

      // Act 1: Select mode, tick Kamala (moves from the household) and Amal, "Make a household…".
      await page.getByTestId('select-toggle').click();
      await guestListPage.guestCard(kamala.full_name).getByRole('checkbox').check();
      await guestListPage.guestCard(amal.full_name).getByRole('checkbox').check();
      await page.getByTestId('make-household-button').click();

      // Act 2: press the button with nothing filled in, so the errors show.
      await page.getByTestId('household-form-submit').click();
      await expect(page.getByTestId('household-main-contact-error')).toBeVisible();

      // Assert: scan; nothing serious found.
      expect(await findSeriousA11yIssues()).toEqual([]);
    });

    test(`NFR-12 a household group with the blocked delete dialog has no serious accessibility issues in ${language} @a11y`, async ({
      page,
      api,
      homePage,
      guestListPage,
      logIn,
      userA,
      findSeriousA11yIssues,
    }) => {
      // Arrange: a household of two (Sunil main contact); logged in, on the list, in the language.
      const sunil = await api.createGuest(userA.accessToken, guestRow());
      const kamala = await api.createGuest(userA.accessToken, guestRow());
      await api.createHousehold(userA.accessToken, [sunil.id, kamala.id], {
        name: HOUSEHOLD_NAMES.sinhala,
      });
      await logIn(userA);
      await guestListPage.goto();
      await homePage.chooseLanguage(language);
      await expect.poll(() => homePage.pageLanguage()).toBe(language);
      await expect(guestListPage.householdGroup(HOUSEHOLD_NAMES.sinhala)).toBeVisible();

      // Act: press Delete on the main contact (the card's only button).
      await guestListPage.guestCard(sunil.full_name).getByRole('button').click();
      await expect(page.getByRole('dialog')).toBeVisible();

      // Assert: scan; nothing serious found.
      expect(await findSeriousA11yIssues()).toEqual([]);
    });

    test(`NFR-12 the guest form of a main contact has no serious accessibility issues in ${language} @a11y`, async ({
      api,
      homePage,
      guestFormPage,
      logIn,
      userA,
      findSeriousA11yIssues,
    }) => {
      // Arrange: a household of two (Sunil main contact); logged in, on Sunil's "Edit guest".
      const sunil = await api.createGuest(userA.accessToken, guestRow());
      const kamala = await api.createGuest(userA.accessToken, guestRow());
      await api.createHousehold(userA.accessToken, [sunil.id, kamala.id]);
      await logIn(userA);
      await guestFormPage.gotoEdit(sunil.id);
      await homePage.chooseLanguage(language);
      await expect.poll(() => homePage.pageLanguage()).toBe(language);

      // Act: wait for the locked household and its link.
      await expect(guestFormPage.householdLocked).toBeVisible();

      // Assert: scan; nothing serious found.
      expect(await findSeriousA11yIssues()).toEqual([]);
    });
  }
});
