// guests-greeting.spec.ts: end-to-end tests for a guest's greeting on the guest form and the
// guest list (F3b, issue #4).
//
// Covers:
//   FR-11-AC5: a new guest starts with "You"; a guest in a household gets "Whole family"
//              automatically, and "Use the automatic greeting" brings that back.
//   FR-11-AC3: choosing a greeting on the guest's own form makes it their OWN greeting, shown
//              with an "Own greeting" marker on the list; "Use the automatic greeting" removes it.
//   FR-08-AC6: editing other details keeps the greeting and its marker.
//
// Set-up ("Arrange") goes through the API (fast); the step being tested goes through the screen,
// like a user would. After saving, the database is read too, so the test proves what was SAVED,
// not only what the screen shows. Test users and their data are deleted after each test.

import { test, expect } from '../fixtures';
import { guestRow } from '../fixtures/data/guests';
import type { SupabaseApi } from '../fixtures/supabase-api';

/** The saved greeting of one guest, read straight from the database (as its owner). */
async function savedGreeting(
  api: SupabaseApi,
  as: string,
  guestId: string,
): Promise<{ greeting: string; greeting_is_override: boolean }> {
  return savedGreetingWhere(api, as, { id: `eq.${guestId}` });
}

/** The same, for a guest found by their exact name (e.g. one just added through the screen). */
async function savedGreetingByName(
  api: SupabaseApi,
  as: string,
  name: string,
): Promise<{ greeting: string; greeting_is_override: boolean }> {
  return savedGreetingWhere(api, as, { full_name: `eq.${name}` });
}

/** Shared step: read the greeting of the one guest that matches the filter. */
async function savedGreetingWhere(
  api: SupabaseApi,
  as: string,
  filter: Record<string, string>,
): Promise<{ greeting: string; greeting_is_override: boolean }> {
  const response = await api.select('guests', as, {
    ...filter,
    select: 'greeting,greeting_is_override',
  });
  expect(response.status()).toBe(200);
  const [row] = (await response.json()) as { greeting: string; greeting_is_override: boolean }[];
  if (!row) throw new Error('The guest was not found in the database');
  return row;
}

test.describe('Guest greeting on the form and the list', () => {
  test('FR-11-AC5 a new guest starts with the greeting "You" and no own-greeting marker @regression', async ({
    api,
    guestListPage,
    guestFormPage,
    logIn,
    userA,
  }) => {
    // Arrange: logged in, on "Add a guest".
    const name = guestRow().full_name;
    await logIn(userA);
    await guestFormPage.gotoAdd();

    // Assert 1: "You" is chosen already, and nothing says "own greeting".
    await expect(guestFormPage.greetingChoice('You')).toBeChecked();
    await expect(guestFormPage.ownGreetingNote).toHaveCount(0);

    // Act: type only the name and add the guest.
    await guestFormPage.fillForm({ name });
    await guestFormPage.addButton.click();

    // Assert 2: the card says "You", without the marker...
    await expect(guestListPage.cardDetail(name, 'guest-greeting')).toHaveText('You');
    await expect(guestListPage.cardDetail(name, 'guest-own-greeting')).toHaveCount(0);

    // ...and the database saved "you", not marked as the guest's own.
    expect(await savedGreetingByName(api, userA.accessToken, name)).toEqual({
      greeting: 'you',
      greeting_is_override: false,
    });
  });

  test("FR-11-AC3 choosing a greeting on the form makes it the guest's own, shown with a marker @smoke @regression", async ({
    api,
    guestListPage,
    guestFormPage,
    logIn,
    userA,
  }) => {
    // Arrange: a guest with the default greeting; logged in, on their "Edit guest" page.
    const guest = await api.createGuest(userA.accessToken, guestRow());
    await logIn(userA);
    await guestFormPage.gotoEdit(guest.id);
    await expect(guestFormPage.greetingChoice('You')).toBeChecked();

    // Act 1: choose "Both of you".
    await guestFormPage.fillForm({ greeting: 'Both of you' });

    // Assert 1: the form now says this is the guest's own greeting.
    await expect(guestFormPage.ownGreetingNote).toBeVisible();

    // Act 2: save.
    await guestFormPage.saveButton.click();

    // Assert 2: the card shows "Both of you" with the "Own greeting" marker...
    await expect(guestListPage.notice).toHaveText('Changes saved.');
    await expect(guestListPage.cardDetail(guest.full_name, 'guest-greeting')).toContainText(
      'Both of you',
    );
    await expect(guestListPage.cardDetail(guest.full_name, 'guest-own-greeting')).toHaveText(
      'Own greeting',
    );

    // ...and the database saved it as the guest's own.
    expect(await savedGreeting(api, userA.accessToken, guest.id)).toEqual({
      greeting: 'both',
      greeting_is_override: true,
    });
  });

  test('FR-11-AC3 "Use the automatic greeting" removes the marker and goes back to "You" @regression', async ({
    api,
    guestListPage,
    guestFormPage,
    logIn,
    userA,
  }) => {
    // Arrange: a guest (in no household) whose own greeting is "Both of you".
    const guest = await api.createGuest(userA.accessToken, {
      ...guestRow(),
      greeting: 'both',
      greeting_is_override: true,
    });
    await logIn(userA);

    // The list shows the marker before anything is changed.
    await guestListPage.goto();
    await expect(guestListPage.cardDetail(guest.full_name, 'guest-own-greeting')).toBeVisible();

    // Act 1: open "Edit guest": the form says the greeting is the guest's own.
    await guestFormPage.gotoEdit(guest.id);
    await expect(guestFormPage.greetingChoice('Both of you')).toBeChecked();
    await expect(guestFormPage.ownGreetingNote).toBeVisible();

    // Act 2: "Use the automatic greeting" (outside a household that is "You"), then save.
    await guestFormPage.useAutomaticGreetingButton.click();
    await expect(guestFormPage.greetingChoice('You')).toBeChecked();
    await expect(guestFormPage.ownGreetingNote).toHaveCount(0);
    await guestFormPage.saveButton.click();

    // Assert: "You" without the marker, on screen and in the database.
    await expect(guestListPage.cardDetail(guest.full_name, 'guest-greeting')).toHaveText('You');
    await expect(guestListPage.cardDetail(guest.full_name, 'guest-own-greeting')).toHaveCount(0);
    expect(await savedGreeting(api, userA.accessToken, guest.id)).toEqual({
      greeting: 'you',
      greeting_is_override: false,
    });
  });

  test('FR-11-AC5 a household member is greeted "Whole family", and the automatic greeting brings it back @regression', async ({
    api,
    guestListPage,
    guestFormPage,
    logIn,
    userA,
  }) => {
    // Arrange: two guests in one household (both get "Whole family" automatically)...
    const main = await api.createGuest(userA.accessToken, guestRow());
    const other = await api.createGuest(userA.accessToken, guestRow());
    await api.createHousehold(userA.accessToken, [main.id, other.id]);
    // ...then the second one is given an own greeting "You" (as if chosen on their form).
    const changed = await api.update(
      'guests',
      userA.accessToken,
      { id: `eq.${other.id}` },
      { greeting: 'you', greeting_is_override: true },
    );
    expect(changed.status()).toBe(200);
    await logIn(userA);

    // Assert 1: the list shows "Whole family" (automatic, no marker) and "You" (own, marker).
    await guestListPage.goto();
    await expect(guestListPage.cardDetail(main.full_name, 'guest-greeting')).toHaveText(
      'Whole family',
    );
    await expect(guestListPage.cardDetail(main.full_name, 'guest-own-greeting')).toHaveCount(0);
    await expect(guestListPage.cardDetail(other.full_name, 'guest-own-greeting')).toBeVisible();

    // Act: on the second guest's form, "Use the automatic greeting", then save.
    await guestFormPage.gotoEdit(other.id);
    await guestFormPage.useAutomaticGreetingButton.click();

    // Assert 2: in a household the automatic greeting is "Whole family".
    await expect(guestFormPage.greetingChoice('Whole family')).toBeChecked();
    await guestFormPage.saveButton.click();
    await expect(guestListPage.cardDetail(other.full_name, 'guest-greeting')).toHaveText(
      'Whole family',
    );
    expect(await savedGreeting(api, userA.accessToken, other.id)).toEqual({
      greeting: 'family',
      greeting_is_override: false,
    });
  });

  test('FR-08-AC6 FR-11-AC3 editing other details keeps the greeting and its marker @regression', async ({
    api,
    guestListPage,
    guestFormPage,
    logIn,
    userA,
  }) => {
    // Arrange: a guest whose own greeting is "Whole family"; logged in, on "Edit guest".
    const guest = await api.createGuest(userA.accessToken, {
      ...guestRow(),
      greeting: 'family',
      greeting_is_override: true,
    });
    const newName = guestRow().full_name;
    await logIn(userA);
    await guestFormPage.gotoEdit(guest.id);

    // Act: change only the name, and save.
    await guestFormPage.fillForm({ name: newName });
    await guestFormPage.saveButton.click();

    // Assert: same greeting, still marked as the guest's own.
    await expect(guestListPage.cardDetail(newName, 'guest-greeting')).toContainText('Whole family');
    await expect(guestListPage.cardDetail(newName, 'guest-own-greeting')).toBeVisible();
    expect(await savedGreeting(api, userA.accessToken, guest.id)).toEqual({
      greeting: 'family',
      greeting_is_override: true,
    });
  });
});
