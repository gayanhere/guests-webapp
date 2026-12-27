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
//   - F3c: "Add a guest" with the "similar name" hint and the "This phone number is already on
//     your list" pop-up open (with "Please choose one." and "Which guest?" showing),
//   - F3c: the "Merge guest details" screen,
//   - F3c: "Edit guest" with the "Another guest has this phone number" pop-up open.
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

    test(`NFR-12 the duplicate phone pop-up has no serious accessibility issues in ${language} @a11y`, async ({
      api,
      page,
      homePage,
      guestFormPage,
      logIn,
      userA,
      findSeriousA11yIssues,
    }) => {
      // Arrange: two guests already share the number; logged in, on "Add a guest".
      await api.createGuest(userA.accessToken, guestRow({ full_name: 'Sunil Perera' }));
      await api.createGuest(userA.accessToken, guestRow({ full_name: 'Kamala Perera' }));
      await logIn(userA);
      await guestFormPage.gotoAdd();
      await homePage.chooseLanguage(language);
      await expect.poll(() => homePage.pageLanguage()).toBe(language);

      // Act: a similar name (hint showing) and the same number → Add. In the pop-up, press the
      // main button with nothing chosen ("Please choose one."), then choose the 2nd answer
      // ("Replace"), which shows "Which guest?".
      // (Boxes by position, because their labels change with the language: name, phone, email.)
      await page.getByRole('textbox').nth(0).fill('Sunil Pereira');
      await page.getByRole('textbox').nth(1).fill('077 123 4567');
      await expect(guestFormPage.similarNames).not.toBeEmpty();
      await page.getByTestId('guest-form-submit').click();
      const dialog = page.getByTestId('confirm-dialog');
      await dialog.getByTestId('confirm-dialog-confirm').click();
      await expect(guestFormPage.duplicateChoiceError).toBeVisible();
      await dialog.getByTestId('duplicate-choice').getByRole('radio').nth(1).check();
      await expect(dialog.getByTestId('duplicate-target')).toBeVisible();

      // Assert: scan; nothing serious found.
      expect(await findSeriousA11yIssues()).toEqual([]);
    });

    test(`NFR-12 the merge screen has no serious accessibility issues in ${language} @a11y`, async ({
      api,
      page,
      homePage,
      guestFormPage,
      logIn,
      userA,
      findSeriousA11yIssues,
    }) => {
      // Arrange: Nimal (no email) is invited to an event; logged in, on "Add a guest".
      const event = await api.createEvent(userA.accessToken, eventRow());
      const nimal = await api.createGuest(
        userA.accessToken,
        guestRow({ full_name: 'Nimal Perera', email: null }),
      );
      await api.inviteGuest(userA.accessToken, nimal.id, event.id);
      await logIn(userA);
      await guestFormPage.gotoAdd();
      await homePage.chooseLanguage(language);
      await expect.poll(() => homePage.pageLanguage()).toBe(language);

      // Act: another name and an email, same number → Add → the 3rd answer ("Merge").
      await page.getByRole('textbox').nth(0).fill('Nimal P');
      await page.getByRole('textbox').nth(1).fill('077 123 4567');
      await page.getByRole('textbox').nth(2).fill('nimal@example.test');
      await page.getByTestId('guest-form-submit').click();
      const dialog = page.getByTestId('confirm-dialog');
      await dialog.getByTestId('duplicate-choice').getByRole('radio').nth(2).check();
      await dialog.getByTestId('confirm-dialog-confirm').click();
      await expect(page.getByTestId('merge-guest')).toBeVisible();
      await expect(page.getByTestId('merge-full_name')).toBeVisible();

      // Assert: scan; nothing serious found.
      expect(await findSeriousA11yIssues()).toEqual([]);
    });

    test(`NFR-12 the edit form's duplicate phone pop-up has no serious accessibility issues in ${language} @a11y`, async ({
      api,
      page,
      homePage,
      guestFormPage,
      logIn,
      userA,
      findSeriousA11yIssues,
    }) => {
      // Arrange: Nimal has the number, Kamala another one; logged in, on Kamala's "Edit guest".
      await api.createGuest(userA.accessToken, guestRow({ full_name: 'Nimal Perera' }));
      const kamala = await api.createGuest(
        userA.accessToken,
        guestRow({ full_name: 'Kamala Perera', phone_e164: '+94712345678' }),
      );
      await logIn(userA);
      await guestFormPage.gotoEdit(kamala.id);
      await homePage.chooseLanguage(language);
      await expect.poll(() => homePage.pageLanguage()).toBe(language);

      // Act: give Kamala Nimal's number → Save.
      await page.getByRole('textbox').nth(1).fill('077 123 4567');
      await page.getByTestId('guest-form-submit').click();
      await expect(page.getByTestId('confirm-dialog')).toBeVisible();

      // Assert: scan; nothing serious found.
      expect(await findSeriousA11yIssues()).toEqual([]);
    });
  }
});
