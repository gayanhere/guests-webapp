// guests-select.spec.ts: end-to-end tests for "Select guests" mode on the guest list
// (F3b, issue #4): tick many guests, then change them all in one action.
//
// Covers:
//   FR-10-AC2: invite the ticked guests to an event, or remove them from one, in one action;
//              "Select all shown"; "Clear selection"; "Done"; a pop-up needs a choice first.
//   FR-10-AC3: "Select all shown" follows the "Show" filter, and a ticked guest that the filter
//              hides is NOT changed (safety rule in src/features/guests/guest-selection.ts).
//   FR-11-AC1: give the ticked guests one greeting in one action.
//   FR-11-AC2: guests who are not ticked keep their own greeting; the pop-up warns how many
//              TICKED guests have their own greeting (owner decision 2026-12-24).
//
// Set-up ("Arrange") goes through the API (fast); the step being tested goes through the screen.
// After each change the database is read too, so the test proves what was SAVED.
// Test users and their data are deleted after each test.

import { test, expect } from '../fixtures';
import { eventRow, uniqueTag } from '../fixtures/data/events';
import { guestRow } from '../fixtures/data/guests';
import type { SupabaseApi } from '../fixtures/supabase-api';

/** The ids of the events each guest is invited to, read from the database (as their owner). */
async function invitedEventIds(api: SupabaseApi, as: string, guestId: string): Promise<string[]> {
  const response = await api.select('invitations', as, {
    guest_id: `eq.${guestId}`,
    select: 'event_id',
  });
  expect(response.status()).toBe(200);
  const rows = (await response.json()) as { event_id: string }[];
  return rows.map((row) => row.event_id).sort();
}

/** One guest's saved greeting and "own greeting" flag, read from the database. */
async function savedGreeting(
  api: SupabaseApi,
  as: string,
  guestId: string,
): Promise<{ greeting: string; greeting_is_override: boolean }> {
  const response = await api.select('guests', as, {
    id: `eq.${guestId}`,
    select: 'greeting,greeting_is_override',
  });
  const [row] = (await response.json()) as { greeting: string; greeting_is_override: boolean }[];
  if (!row) throw new Error('The guest was not found in the database');
  return row;
}

test.describe('Guest list: Select mode (bulk changes)', () => {
  test('FR-10-AC2 ticked guests are invited to an event in one action @smoke @regression', async ({
    api,
    guestListPage,
    logIn,
    userA,
  }) => {
    // Arrange: one event and three guests (none invited yet); logged in, on the list.
    const wedding = await api.createEvent(userA.accessToken, eventRow());
    const first = await api.createGuest(userA.accessToken, guestRow());
    const second = await api.createGuest(userA.accessToken, guestRow());
    const third = await api.createGuest(userA.accessToken, guestRow());
    await logIn(userA);
    await guestListPage.goto();

    // Act 1: switch Select mode on.
    await guestListPage.selectGuestsButton.click();

    // Assert 1: the bar says "0 selected", and the change buttons can't be pressed yet.
    await expect(guestListPage.selectBar).toBeVisible();
    await expect(guestListPage.selectedCount).toHaveText('0 selected');
    await expect(guestListPage.inviteToEventButton).toBeDisabled();
    await expect(guestListPage.setGreetingButton).toBeDisabled();

    // Act 2: tick two guests, then invite them to the wedding.
    await guestListPage.selectBox(first.full_name).check();
    await guestListPage.selectBox(second.full_name).check();
    await expect(guestListPage.selectedCount).toHaveText('2 selected');
    await guestListPage.applyBulkChange('invite', wedding.title);

    // Assert 2: the notice, and the two cards now list the wedding (the third doesn't).
    await expect(guestListPage.notice).toHaveText(`2 guests are now invited to ${wedding.title}.`);
    await expect(guestListPage.cardDetail(first.full_name, 'guest-events')).toHaveText(
      wedding.title,
    );
    await expect(guestListPage.cardDetail(second.full_name, 'guest-events')).toHaveText(
      wedding.title,
    );
    await expect(guestListPage.cardDetail(third.full_name, 'guest-events')).toHaveText(
      'Not invited to any event yet',
    );

    // Assert 3: the database agrees.
    expect(await invitedEventIds(api, userA.accessToken, first.id)).toEqual([wedding.id]);
    expect(await invitedEventIds(api, userA.accessToken, second.id)).toEqual([wedding.id]);
    expect(await invitedEventIds(api, userA.accessToken, third.id)).toEqual([]);
  });

  test('FR-10-AC2 ticked guests are removed from one event and keep their other events @regression', async ({
    api,
    guestListPage,
    logIn,
    userA,
  }) => {
    // Arrange: wedding and homecoming; two guests invited to both.
    const wedding = await api.createEvent(userA.accessToken, eventRow());
    const homecoming = await api.createEvent(
      userA.accessToken,
      eventRow({
        type: 'homecoming',
        title: `Homecoming ${uniqueTag()}`,
        event_date: '2027-01-20',
      }),
    );
    const guests = await Promise.all(
      [1, 2].map(() => api.createGuest(userA.accessToken, guestRow())),
    );
    for (const guest of guests) {
      await api.inviteGuest(userA.accessToken, guest.id, wedding.id);
      await api.inviteGuest(userA.accessToken, guest.id, homecoming.id);
    }
    await logIn(userA);
    await guestListPage.goto();

    // Act: Select mode → "Select all shown" → remove them from the wedding.
    await guestListPage.selectGuestsButton.click();
    await guestListPage.selectAllShownButton.click();
    await expect(guestListPage.selectedCount).toHaveText('2 selected');
    await guestListPage.applyBulkChange('uninvite', wedding.title);

    // Assert: the notice; both cards now list only the homecoming, here and in the database.
    await expect(guestListPage.notice).toHaveText(
      `2 guests are no longer invited to ${wedding.title}.`,
    );
    for (const guest of guests) {
      await expect(guestListPage.cardDetail(guest.full_name, 'guest-events')).toHaveText(
        homecoming.title,
      );
      expect(await invitedEventIds(api, userA.accessToken, guest.id)).toEqual([homecoming.id]);
    }
  });

  test('FR-10-AC3 FR-11-AC1 only ticked guests that are shown are changed, and "Select all shown" follows the filter @regression', async ({
    api,
    guestListPage,
    logIn,
    userA,
  }) => {
    // Arrange: a wedding with two invited guests, and one guest who isn't invited.
    const wedding = await api.createEvent(userA.accessToken, eventRow());
    const invitedOne = await api.createGuest(userA.accessToken, guestRow());
    const invitedTwo = await api.createGuest(userA.accessToken, guestRow());
    const notInvited = await api.createGuest(userA.accessToken, guestRow());
    await api.inviteGuest(userA.accessToken, invitedOne.id, wedding.id);
    await api.inviteGuest(userA.accessToken, invitedTwo.id, wedding.id);
    await logIn(userA);
    await guestListPage.goto();

    // Act 1: Select mode; tick one invited and the not-invited guest.
    await guestListPage.selectGuestsButton.click();
    await guestListPage.selectBox(invitedOne.full_name).check();
    await guestListPage.selectBox(notInvited.full_name).check();
    await expect(guestListPage.selectedCount).toHaveText('2 selected');

    // Act 2: show only the wedding's guests: the not-invited guest is hidden.
    await guestListPage.filter.selectOption({ label: wedding.title });

    // Assert 1: only the shown, ticked guest counts.
    await expect(guestListPage.guestCards).toHaveCount(2);
    await expect(guestListPage.selectedCount).toHaveText('1 selected');

    // Act 3: give the selection "Both of you".
    await guestListPage.applyBulkChange('greeting', 'Both of you');

    // Assert 2: one guest changed; the hidden (ticked) guest and the unticked one did not.
    await expect(guestListPage.notice).toHaveText('1 guest now has the greeting “Both of you”.');
    expect(await savedGreeting(api, userA.accessToken, invitedOne.id)).toEqual({
      greeting: 'both',
      greeting_is_override: false,
    });
    expect((await savedGreeting(api, userA.accessToken, notInvited.id)).greeting).toBe('you');
    expect((await savedGreeting(api, userA.accessToken, invitedTwo.id)).greeting).toBe('you');

    // Act 4 + Assert 3: "Select all shown" ticks exactly the two shown guests.
    await guestListPage.selectAllShownButton.click();
    await expect(guestListPage.selectedCount).toHaveText('2 selected');
    await expect(guestListPage.selectBox(invitedTwo.full_name)).toBeChecked();
  });

  test('FR-11-AC1 FR-11-AC2 a bulk greeting warns about own greetings and leaves unticked guests alone @regression', async ({
    api,
    guestListPage,
    logIn,
    userA,
  }) => {
    // Arrange: three guests:
    //   ownTicked   : own greeting "You" (will be ticked)
    //   plainTicked : automatic greeting (will be ticked)
    //   ownUnticked : own greeting "Whole family" (NOT ticked)
    const ownTicked = await api.createGuest(userA.accessToken, {
      ...guestRow(),
      greeting: 'you',
      greeting_is_override: true,
    });
    const plainTicked = await api.createGuest(userA.accessToken, guestRow());
    const ownUnticked = await api.createGuest(userA.accessToken, {
      ...guestRow(),
      greeting: 'family',
      greeting_is_override: true,
    });
    await logIn(userA);
    await guestListPage.goto();

    // Act 1: tick two guests and open "Set greeting…".
    await guestListPage.selectGuestsButton.click();
    await guestListPage.selectBox(ownTicked.full_name).check();
    await guestListPage.selectBox(plainTicked.full_name).check();
    await guestListPage.setGreetingButton.click();

    // Assert 1: the pop-up warns that ONE ticked guest has their own greeting.
    await expect(guestListPage.ownGreetingWarning).toHaveText(
      '1 selected guest has their own greeting. It will be replaced, and the “Own greeting” marker removed.',
    );

    // Act 2: choose "Both of you" and confirm.
    await guestListPage.bulkChoice('greeting', 'Both of you').check();
    await guestListPage.bulkConfirmButton('greeting').click();
    await expect(guestListPage.bulkDialog('greeting')).toBeHidden();

    // Assert 2: both ticked guests show "Both of you" and no marker...
    for (const guest of [ownTicked, plainTicked]) {
      await expect(guestListPage.cardDetail(guest.full_name, 'guest-greeting')).toHaveText(
        'Both of you',
      );
      expect(await savedGreeting(api, userA.accessToken, guest.id)).toEqual({
        greeting: 'both',
        greeting_is_override: false,
      });
    }
    // ...and the unticked guest keeps their own "Whole family" with its marker (FR-11-AC2).
    await expect(
      guestListPage.cardDetail(ownUnticked.full_name, 'guest-own-greeting'),
    ).toBeVisible();
    expect(await savedGreeting(api, userA.accessToken, ownUnticked.id)).toEqual({
      greeting: 'family',
      greeting_is_override: true,
    });
  });

  test('FR-10-AC2 a pop-up needs a choice first, and Cancel changes nothing @regression', async ({
    page,
    api,
    guestListPage,
    logIn,
    userA,
  }) => {
    // Arrange: one event, one guest; Select mode, guest ticked.
    const wedding = await api.createEvent(userA.accessToken, eventRow());
    const guest = await api.createGuest(userA.accessToken, guestRow());
    await logIn(userA);
    await guestListPage.goto();
    await guestListPage.selectGuestsButton.click();
    await guestListPage.selectBox(guest.full_name).check();

    // Act 1: open "Invite to event…" and press Invite without choosing an event.
    await guestListPage.inviteToEventButton.click();
    const dialog = guestListPage.bulkDialog('invite');
    await expect(dialog).toContainText('Invite 1 selected guest to:');
    await guestListPage.bulkConfirmButton('invite').click();

    // Assert 1: "Please choose one." is shown, linked to the choices, and the pop-up stays.
    await expect(page.getByTestId('bulk-choice-error')).toHaveText('Please choose one.');
    await expect(guestListPage.bulkChoice('invite', wedding.title)).toHaveAttribute(
      'aria-invalid',
      'true',
    );

    // Act 2: choose the event after all, but then press Cancel.
    await guestListPage.bulkChoice('invite', wedding.title).check();
    await dialog.getByRole('button', { name: 'Cancel' }).click();

    // Assert 2: the pop-up is closed and the guest is still not invited.
    await expect(dialog).toBeHidden();
    await expect(guestListPage.cardDetail(guest.full_name, 'guest-events')).toHaveText(
      'Not invited to any event yet',
    );
    expect(await invitedEventIds(api, userA.accessToken, guest.id)).toEqual([]);
  });

  test('FR-10-AC2 "Clear selection" and "Done" untick everyone @regression', async ({
    api,
    guestListPage,
    logIn,
    userA,
  }) => {
    // Arrange: two guests; Select mode with both ticked.
    await Promise.all([1, 2].map(() => api.createGuest(userA.accessToken, guestRow())));
    await logIn(userA);
    await guestListPage.goto();
    await guestListPage.selectGuestsButton.click();
    await expect(guestListPage.selectBoxes).toHaveCount(2);
    await guestListPage.selectAllShownButton.click();
    await expect(guestListPage.selectedCount).toHaveText('2 selected');

    // Act 1 + Assert 1: "Clear selection" unticks both.
    await guestListPage.clearSelectionButton.click();
    await expect(guestListPage.selectedCount).toHaveText('0 selected');

    // Act 2: tick all again, then "Done".
    await guestListPage.selectAllShownButton.click();
    await guestListPage.doneSelectingButton.click();

    // Assert 2: the bar and the tick boxes are gone.
    await expect(guestListPage.selectBar).toBeHidden();
    await expect(guestListPage.selectBoxes).toHaveCount(0);

    // Act 3 + Assert 3: back in Select mode, nobody is ticked.
    await guestListPage.selectGuestsButton.click();
    await expect(guestListPage.selectedCount).toHaveText('0 selected');
  });
});
