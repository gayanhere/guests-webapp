// guests-duplicates.spec.ts: end-to-end tests for the duplicate warnings on the guest form
// (F3c, issue #4, FR-12).
//
// Covers:
//   FR-12-AC1: adding a guest whose number is already on the list (typed another way:
//              "077 123 4567" for "+94771234567") warns, naming the guest who has it.
//   FR-12-AC2: the four answers: Keep existing, Replace with new, Merge (detail by detail; starts
//              with the existing values and both sets of events, owner decision 2026-12-27) and
//              Keep both. "Go back" returns to the form with everything typed. With several
//              guests on the number, Replace asks which one. A main contact stays in their
//              household (FR-09-AC4).
//   FR-12-AC3: no phone number, no check; a similar name is shown as a hint only.
//   Edit page (owner decision 2026-12-27): changing a number to one another guest has offers
//              "Keep both" or "Go back", with a link to that guest; an unchanged number isn't
//              checked again.
//   NFR-01:    another user's guests never count as duplicates (Row Level Security).
//
// Set-up ("Arrange") goes through the API (fast); the step being tested goes through the screen.
// After each change the database is read too, so the test proves what was SAVED.
// Every test has its own new users, so plain names like "Nimal Perera" can't clash.
// The numbers are made up and only stored: automated tests never open WhatsApp.

import { test, expect } from '../fixtures';
import { eventRow, uniqueTag } from '../fixtures/data/events';
import { guestRow } from '../fixtures/data/guests';
import type { SupabaseApi } from '../fixtures/supabase-api';

/** One guest as the database has it now, with the ids of the events they are invited to. */
interface SavedGuest {
  id: string;
  full_name: string;
  phone_e164: string | null;
  email: string | null;
  household_id: string | null;
  greeting: string;
  event_ids: string[];
}

/** All of a user's guests, read from the database (oldest first). */
async function savedGuests(api: SupabaseApi, as: string): Promise<SavedGuest[]> {
  const response = await api.select('guests', as, {
    select: 'id,full_name,phone_e164,email,household_id,greeting,invitations(event_id)',
    order: 'created_at.asc',
  });
  expect(response.status()).toBe(200);
  const rows = (await response.json()) as (Omit<SavedGuest, 'event_ids'> & {
    invitations: { event_id: string }[];
  })[];
  return rows.map(({ invitations, ...guest }) => ({
    ...guest,
    event_ids: invitations.map((invitation) => invitation.event_id).sort(),
  }));
}

// The number on the list, and the same number the way a couple usually types it.
const NUMBER = '+94771234567';
const NUMBER_TYPED = '077 123 4567';

test.describe('Duplicate phone numbers on "Add a guest"', () => {
  test('FR-12-AC1 FR-12-AC2 a number already on the list warns; Go back keeps the form, Keep existing adds nothing @smoke @regression', async ({
    api,
    guestFormPage,
    guestListPage,
    logIn,
    userA,
  }) => {
    // Arrange: Nimal is on the list with the number; logged in, on "Add a guest".
    await api.createGuest(userA.accessToken, guestRow({ full_name: 'Nimal Perera' }));
    await logIn(userA);
    await guestFormPage.gotoAdd();

    // Act 1: add Kamala with the same number, typed the usual way.
    await guestFormPage.fillForm({ name: 'Kamala Silva', phone: NUMBER_TYPED });
    await guestFormPage.addButton.click();

    // Assert 1: the warning names Nimal and shows the number in its standard form.
    await expect(guestFormPage.duplicateDialog).toBeVisible();
    await expect(guestFormPage.duplicateDialog).toContainText(
      `Nimal Perera already has the number ${NUMBER}.`,
    );

    // Act 2 + Assert 2: "Continue" with nothing chosen asks for a choice.
    await guestFormPage.duplicateContinueButton.click();
    await expect(guestFormPage.duplicateChoiceError).toHaveText('Please choose one.');

    // Act 3 + Assert 3: "Go back" closes the pop-up; the form still has what was typed, and
    // nothing was saved.
    await guestFormPage.duplicateGoBackButton.click();
    await expect(guestFormPage.duplicateDialog).toBeHidden();
    await expect(guestFormPage.nameInput).toHaveValue('Kamala Silva');
    await expect(guestFormPage.phoneInput).toHaveValue(NUMBER_TYPED);
    expect(await savedGuests(api, userA.accessToken)).toHaveLength(1);

    // Act 4: try again and choose "Keep existing".
    await guestFormPage.addButton.click();
    await guestFormPage.answerDuplicate('keepExisting');

    // Assert 4: back on the list with a notice; still only Nimal, on screen and in the database.
    await expect(guestListPage.notice).toHaveText(
      'Nothing added: that guest is already on your list.',
    );
    await expect(guestListPage.guestCard('Nimal Perera')).toBeVisible();
    await expect(guestListPage.guestCards).toHaveCount(1);
    const saved = await savedGuests(api, userA.accessToken);
    expect(saved.map((guest) => guest.full_name)).toEqual(['Nimal Perera']);
  });

  test('FR-12-AC2 Replace with new writes the new details over the guest on the list @regression', async ({
    api,
    guestFormPage,
    guestListPage,
    logIn,
    userA,
  }) => {
    // Arrange: Nimal (old email) is invited to the wedding; a homecoming exists too.
    const wedding = await api.createEvent(userA.accessToken, eventRow());
    const homecoming = await api.createEvent(
      userA.accessToken,
      eventRow({
        type: 'homecoming',
        title: `Homecoming ${uniqueTag()}`,
        event_date: '2027-01-20',
      }),
    );
    const nimal = await api.createGuest(
      userA.accessToken,
      guestRow({ full_name: 'Nimal Perera', email: 'old@example.test' }),
    );
    await api.inviteGuest(userA.accessToken, nimal.id, wedding.id);
    await logIn(userA);
    await guestFormPage.gotoAdd();

    // Act: new details with the same number, invited to the homecoming only → Replace.
    await guestFormPage.fillForm({
      name: 'Nimal Perera Snr',
      phone: NUMBER_TYPED,
      email: 'new@example.test',
      tick: [homecoming.title],
    });
    await guestFormPage.addButton.click();
    await guestFormPage.answerDuplicate('replace');

    // Assert 1: a notice, and the list shows the new name only.
    await expect(guestListPage.notice).toHaveText('Guest details replaced.');
    await expect(guestListPage.guestCard('Nimal Perera Snr')).toBeVisible();
    await expect(guestListPage.guestCards).toHaveCount(1);

    // Assert 2: still ONE guest in the database, the same one (same id), with the new details.
    expect(await savedGuests(api, userA.accessToken)).toEqual([
      expect.objectContaining({
        id: nimal.id,
        full_name: 'Nimal Perera Snr',
        phone_e164: NUMBER,
        email: 'new@example.test',
        event_ids: [homecoming.id],
      }),
    ]);
  });

  test('FR-12-AC2 Merge shows only what differs, starts with the existing values and both events, and saves the picks @regression', async ({
    api,
    guestFormPage,
    guestListPage,
    logIn,
    userA,
  }) => {
    // Arrange: Nimal (no email) is invited to the wedding; a homecoming exists too.
    const wedding = await api.createEvent(userA.accessToken, eventRow());
    const homecoming = await api.createEvent(
      userA.accessToken,
      eventRow({
        type: 'homecoming',
        title: `Homecoming ${uniqueTag()}`,
        event_date: '2027-01-20',
      }),
    );
    const nimal = await api.createGuest(
      userA.accessToken,
      guestRow({ full_name: 'Nimal Perera', email: null }),
    );
    await api.inviteGuest(userA.accessToken, nimal.id, wedding.id);
    await logIn(userA);
    await guestFormPage.gotoAdd();

    // Act 1: another name, an email and the homecoming, same number → Merge.
    await guestFormPage.fillForm({
      name: 'Nimal P',
      phone: NUMBER_TYPED,
      email: 'nimal@example.test',
      tick: [homecoming.title],
    });
    await guestFormPage.addButton.click();
    await guestFormPage.answerDuplicate('merge');

    // Assert 1: the merge screen, with the focus on its heading (screen readers hear it).
    await expect(guestFormPage.mergeHeading).toBeVisible();
    await expect(guestFormPage.mergeHeading).toBeFocused();

    // Assert 2: name, email and events differ; the household and greeting don't, so they aren't
    // asked. Starting picks: the existing name, the new email (the existing one was empty) and
    // both events.
    await expect(guestFormPage.mergeChoice('Name', 'On your list: Nimal Perera')).toBeChecked();
    await expect(guestFormPage.mergeChoice('Name', 'New: Nimal P')).not.toBeChecked();
    await expect(guestFormPage.mergeChoice('Email', 'New: nimal@example.test')).toBeChecked();
    await expect(
      guestFormPage.mergeChoice('Invited to', `Both: ${wedding.title}, ${homecoming.title}`),
    ).toBeChecked();
    await expect(guestFormPage.mergeGroup('Household')).toHaveCount(0);
    await expect(guestFormPage.mergeGroup('Greeting')).toHaveCount(0);

    // Act 2 + Assert 3: "Back" returns to the form with everything typed.
    await guestFormPage.mergeBackButton.click();
    await expect(guestFormPage.addHeading).toBeVisible();
    await expect(guestFormPage.nameInput).toHaveValue('Nimal P');
    await expect(guestFormPage.emailInput).toHaveValue('nimal@example.test');
    await expect(guestFormPage.eventBox(homecoming.title)).toBeChecked();

    // Act 3: Add → Merge again, pick the NEW name, save.
    await guestFormPage.addButton.click();
    await guestFormPage.answerDuplicate('merge');
    await guestFormPage.mergeChoice('Name', 'New: Nimal P').check();
    await guestFormPage.mergeSaveButton.click();

    // Assert 4: a notice; one guest, the same one, with the picked name, the email and both events.
    await expect(guestListPage.notice).toHaveText('Guest details merged.');
    await expect(guestListPage.guestCards).toHaveCount(1);
    await expect(guestListPage.guestCard('Nimal P')).toBeVisible();
    expect(await savedGuests(api, userA.accessToken)).toEqual([
      expect.objectContaining({
        id: nimal.id,
        full_name: 'Nimal P',
        email: 'nimal@example.test',
        event_ids: [wedding.id, homecoming.id].sort(),
      }),
    ]);
  });

  test('FR-12-AC2 Keep both adds the new guest with the same number @regression', async ({
    api,
    guestFormPage,
    guestListPage,
    logIn,
    userA,
  }) => {
    // Arrange: Sunil is on the list with the number.
    await api.createGuest(userA.accessToken, guestRow({ full_name: 'Sunil Perera' }));
    await logIn(userA);
    await guestFormPage.gotoAdd();

    // Act: his wife shares the phone → Keep both.
    await guestFormPage.fillForm({ name: 'Kamala Perera', phone: NUMBER_TYPED });
    await guestFormPage.addButton.click();
    await guestFormPage.answerDuplicate('keepBoth');

    // Assert: "Guest added."; both on the list and in the database, with the same number.
    await expect(guestListPage.notice).toHaveText('Guest added.');
    await expect(guestListPage.guestCards).toHaveCount(2);
    const saved = await savedGuests(api, userA.accessToken);
    expect(saved.map((guest) => [guest.full_name, guest.phone_e164])).toEqual([
      ['Sunil Perera', NUMBER],
      ['Kamala Perera', NUMBER],
    ]);
  });

  test('FR-12-AC2 with several guests on the number, Replace asks which one and changes only that one @regression', async ({
    api,
    guestFormPage,
    guestListPage,
    logIn,
    userA,
  }) => {
    // Arrange: Sunil and Kamala already share the number.
    const sunil = await api.createGuest(userA.accessToken, guestRow({ full_name: 'Sunil Perera' }));
    const kamala = await api.createGuest(
      userA.accessToken,
      guestRow({ full_name: 'Kamala Perera' }),
    );
    await logIn(userA);
    await guestFormPage.gotoAdd();

    // Act 1: a third entry with the number → Replace.
    await guestFormPage.fillForm({ name: 'Kamala Perera (Amma)', phone: NUMBER_TYPED });
    await guestFormPage.addButton.click();
    await guestFormPage.duplicateChoice('replace').check();

    // Assert 1: both are named, and "Which guest?" appears (the first one chosen to start with).
    await expect(guestFormPage.duplicateDialog).toContainText(
      `2 guests already have the number ${NUMBER}: Sunil Perera, Kamala Perera.`,
    );
    await expect(guestFormPage.duplicateTarget('Sunil Perera')).toBeChecked();

    // Act 2: choose Kamala → Continue.
    await guestFormPage.duplicateTarget('Kamala Perera').check();
    await guestFormPage.duplicateContinueButton.click();

    // Assert 2: Kamala got the new name; Sunil is unchanged; still two guests.
    await expect(guestListPage.notice).toHaveText('Guest details replaced.');
    const saved = await savedGuests(api, userA.accessToken);
    expect(saved.map((guest) => [guest.id, guest.full_name])).toEqual([
      [sunil.id, 'Sunil Perera'],
      [kamala.id, 'Kamala Perera (Amma)'],
    ]);
  });

  test('FR-12-AC2 FR-09-AC4 merging into a main contact keeps them in their household @regression', async ({
    api,
    guestFormPage,
    guestListPage,
    logIn,
    userA,
  }) => {
    // Arrange: Sunil (with the number) is the main contact of the Perera family, with Kamala.
    const sunil = await api.createGuest(userA.accessToken, guestRow({ full_name: 'Sunil Perera' }));
    const kamala = await api.createGuest(
      userA.accessToken,
      guestRow({ full_name: 'Kamala Perera', phone_e164: null }),
    );
    const householdId = await api.createHousehold(userA.accessToken, [sunil.id, kamala.id], {
      name: 'Perera family',
    });
    await logIn(userA);
    await guestFormPage.gotoAdd();

    // Act 1: the same number with no household → Merge.
    await guestFormPage.fillForm({ name: 'Sunil P', phone: NUMBER_TYPED });
    await guestFormPage.addButton.click();
    await guestFormPage.answerDuplicate('merge');

    // Assert 1: no household choice; the screen says Sunil stays in the Perera family.
    await expect(guestFormPage.mergeGroup('Household')).toHaveCount(0);
    await expect(guestFormPage.mergeMainContactNote).toHaveText(
      'Sunil Perera stays in Perera family, because they are its main contact.',
    );

    // Act 2: take the new name, save.
    await guestFormPage.mergeChoice('Name', 'New: Sunil P').check();
    await guestFormPage.mergeSaveButton.click();

    // Assert 2: renamed, still in the household with "Whole family".
    await expect(guestListPage.notice).toHaveText('Guest details merged.');
    const saved = await savedGuests(api, userA.accessToken);
    expect(saved.find((guest) => guest.id === sunil.id)).toMatchObject({
      full_name: 'Sunil P',
      household_id: householdId,
      greeting: 'family',
    });
  });
});

test.describe('No phone number and similar names', () => {
  test('FR-12-AC3 without a number there is no check; a similar name is only a hint @regression', async ({
    api,
    guestFormPage,
    guestListPage,
    logIn,
    userA,
  }) => {
    // Arrange: Nimal is on the list without a number.
    await api.createGuest(
      userA.accessToken,
      guestRow({ full_name: 'Nimal Perera', phone_e164: null }),
    );
    await logIn(userA);
    await guestFormPage.gotoAdd();

    // Act 1 + Assert 1: one letter different → the hint names Nimal.
    await guestFormPage.fillForm({ name: 'Nimal Pereira' });
    await expect(guestFormPage.similarNames).toHaveText(
      'Similar name already on your list: Nimal Perera. Check it isn’t the same person.',
    );

    // Act 2 + Assert 2: a clearly different name → no hint.
    await guestFormPage.fillForm({ name: 'Amal Silva' });
    await expect(guestFormPage.similarNames).toHaveText('');

    // Act 3: the same name again (words swapped), no number → Add guest.
    await guestFormPage.fillForm({ name: 'Perera Nimal' });
    await expect(guestFormPage.similarNames).toContainText('Nimal Perera');
    await guestFormPage.addButton.click();

    // Assert 3: no pop-up: the guest is simply added (names alone aren't duplicates).
    await expect(guestListPage.notice).toHaveText('Guest added.');
    expect(await savedGuests(api, userA.accessToken)).toHaveLength(2);
  });

  test('FR-12-AC3 the hint works for Sinhala names and leaves out the guest being edited @regression', async ({
    api,
    guestFormPage,
    logIn,
    userA,
  }) => {
    // Arrange: two Sinhala guests with the same name, words in another order.
    const first = await api.createGuest(
      userA.accessToken,
      guestRow({ full_name: 'සුනිල් පෙරේරා', phone_e164: null }),
    );
    await api.createGuest(
      userA.accessToken,
      guestRow({ full_name: 'පෙරේරා සුනිල්', phone_e164: '+94712345678' }),
    );
    await logIn(userA);

    // Act: open the first one.
    await guestFormPage.gotoEdit(first.id);

    // Assert: the hint names only the OTHER guest, not the one being edited.
    await expect(guestFormPage.similarNames).toHaveText(
      'Similar name already on your list: පෙරේරා සුනිල්. Check it isn’t the same person.',
    );
  });
});

test.describe('Duplicate phone numbers on "Edit guest"', () => {
  test('FR-12-AC1 changing a number to one another guest has warns; Keep both saves it; an unchanged number is not asked about @regression', async ({
    api,
    guestFormPage,
    guestListPage,
    logIn,
    userA,
  }) => {
    // Arrange: Nimal has the number; Kamala has another one.
    const nimal = await api.createGuest(userA.accessToken, guestRow({ full_name: 'Nimal Perera' }));
    const kamala = await api.createGuest(
      userA.accessToken,
      guestRow({ full_name: 'Kamala Perera', phone_e164: '+94712345678' }),
    );
    await logIn(userA);
    await guestFormPage.gotoEdit(kamala.id);

    // Act 1: give Kamala Nimal's number, typed the usual way → Save.
    await guestFormPage.fillForm({ phone: NUMBER_TYPED });
    await guestFormPage.saveButton.click();

    // Assert 1: the warning names Nimal, with a link to open him.
    await expect(guestFormPage.editDuplicateDialog).toContainText(
      `Nimal Perera already has the number ${NUMBER}.`,
    );
    await expect(guestFormPage.openOtherGuestLink('Nimal Perera')).toBeVisible();

    // Act 2 + Assert 2: "Go back" keeps the form; nothing saved yet.
    await guestFormPage.editDuplicateGoBackButton.click();
    await expect(guestFormPage.editDuplicateDialog).toBeHidden();
    await expect(guestFormPage.phoneInput).toHaveValue(NUMBER_TYPED);
    let saved = await savedGuests(api, userA.accessToken);
    expect(saved.find((guest) => guest.id === kamala.id)?.phone_e164).toBe('+94712345678');

    // Act 3: Save again → Keep both.
    await guestFormPage.saveButton.click();
    await guestFormPage.keepBothButton.click();

    // Assert 3: saved; both now have the number.
    await expect(guestListPage.notice).toHaveText('Changes saved.');
    saved = await savedGuests(api, userA.accessToken);
    expect(saved.map((guest) => guest.phone_e164)).toEqual([NUMBER, NUMBER]);

    // Act 4: edit Nimal's name only (his number unchanged) → Save.
    await guestFormPage.gotoEdit(nimal.id);
    await guestFormPage.fillForm({ name: 'Nimal Perera Snr' });
    await guestFormPage.saveButton.click();

    // Assert 4: no pop-up: saved straight away.
    await expect(guestListPage.notice).toHaveText('Changes saved.');
    await expect(guestListPage.guestCard('Nimal Perera Snr')).toBeVisible();
  });

  test('FR-12-AC1 the link in the warning opens the other guest @regression', async ({
    api,
    guestFormPage,
    logIn,
    userA,
  }) => {
    // Arrange: as above.
    await api.createGuest(
      userA.accessToken,
      guestRow({ full_name: 'Nimal Perera', email: 'nimal@example.test' }),
    );
    const kamala = await api.createGuest(
      userA.accessToken,
      guestRow({ full_name: 'Kamala Perera', phone_e164: '+94712345678' }),
    );
    await logIn(userA);
    await guestFormPage.gotoEdit(kamala.id);
    await guestFormPage.fillForm({ phone: NUMBER_TYPED });
    await guestFormPage.saveButton.click();

    // Act: "Open Nimal Perera".
    await guestFormPage.openOtherGuestLink('Nimal Perera').click();

    // Assert: Nimal's own form, filled with HIS saved values (not Kamala's typed ones).
    await expect(guestFormPage.editDuplicateDialog).toBeHidden();
    await expect(guestFormPage.nameInput).toHaveValue('Nimal Perera');
    await expect(guestFormPage.emailInput).toHaveValue('nimal@example.test');
    await expect(guestFormPage.phoneInput).toHaveValue(NUMBER);
  });
});

test.describe('Duplicates: privacy', () => {
  test('NFR-01 FR-12-AC1 another user guest with the same number is never shown as a duplicate @security @regression', async ({
    api,
    guestFormPage,
    guestListPage,
    logIn,
    userA,
    userB,
  }) => {
    // Arrange: user B has a guest with the number; A has none.
    await api.createGuest(userB.accessToken, guestRow({ full_name: 'B private guest' }));
    await logIn(userA);
    await guestFormPage.gotoAdd();

    // Act: A adds a guest with the same number, and a similar name.
    await guestFormPage.fillForm({ name: 'B private guests', phone: NUMBER_TYPED });

    // Assert: no hint and no pop-up: A's screen never learns about B's guest.
    await expect(guestFormPage.similarNames).toHaveText('');
    await guestFormPage.addButton.click();
    await expect(guestListPage.notice).toHaveText('Guest added.');
    await expect(guestFormPage.duplicateDialog).toHaveCount(0);
  });
});
