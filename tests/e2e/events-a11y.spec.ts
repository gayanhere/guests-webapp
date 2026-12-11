// events-a11y.spec.ts: accessibility scans (axe) of the F2 Events screens (NFR-12, issue #3).
//
// Each screen is scanned in all three languages, in the state a user actually sees:
//   - "My events" with an event card in it,
//   - "Create an event" after pressing Create with empty boxes (error messages showing),
//   - the "Delete this event?" dialog, open.
// The gate: NO serious or critical problems (WCAG 2.2 A/AA rules).

import { test, expect } from '../fixtures';
import { eventRow } from '../fixtures/data/events';
import type { LanguageCode } from '../pages/HomePage';

const LANGUAGES: LanguageCode[] = ['en', 'si', 'ta'];

test.describe('Event screens: accessibility', () => {
  for (const language of LANGUAGES) {
    test(`NFR-12 My events with an event has no serious accessibility issues in ${language} @a11y`, async ({
      api,
      homePage,
      dashboardPage,
      logIn,
      userA,
      findSeriousA11yIssues,
    }) => {
      // Arrange: one event; logged in; switched to the language.
      const event = await api.createEvent(userA.accessToken, eventRow());
      await logIn(userA);
      await homePage.chooseLanguage(language);
      await expect.poll(() => homePage.pageLanguage()).toBe(language);
      await expect(dashboardPage.eventCard(event.title)).toBeVisible();

      // Act + Assert: scan; nothing serious found.
      expect(await findSeriousA11yIssues()).toEqual([]);
    });

    test(`NFR-12 the event form with errors has no serious accessibility issues in ${language} @a11y`, async ({
      page,
      homePage,
      eventFormPage,
      logIn,
      userA,
      findSeriousA11yIssues,
    }) => {
      // Arrange: logged in, on "Create an event", in the language.
      await logIn(userA);
      await eventFormPage.gotoCreate();
      await homePage.chooseLanguage(language);
      await expect.poll(() => homePage.pageLanguage()).toBe(language);

      // Act 1: press the submit button with empty boxes, so the error messages appear.
      await page.getByTestId('event-form-submit').click();
      await expect(eventFormPage.errorFor('event-title')).toBeVisible();

      // Act 2 + Assert: scan; nothing serious found. (That each box is marked invalid and linked
      // to its message is checked in English in events.spec.ts, FR-05-AC2.)
      expect(await findSeriousA11yIssues()).toEqual([]);
    });

    test(`NFR-12 the delete dialog has no serious accessibility issues in ${language} @a11y`, async ({
      page,
      api,
      homePage,
      dashboardPage,
      logIn,
      userA,
      findSeriousA11yIssues,
    }) => {
      // Arrange: one event; logged in; switched to the language.
      const event = await api.createEvent(userA.accessToken, eventRow());
      await logIn(userA);
      await homePage.chooseLanguage(language);
      await expect.poll(() => homePage.pageLanguage()).toBe(language);

      // Act 1: open the dialog (the card's only button is Delete; its text depends on the language).
      await dashboardPage.eventCard(event.title).getByRole('button').click();
      await expect(page.getByRole('dialog')).toBeVisible();

      // Act 2 + Assert: scan; nothing serious found.
      expect(await findSeriousA11yIssues()).toEqual([]);
    });
  }
});
