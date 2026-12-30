// guests-import.spec.ts: end-to-end tests for "Import guests" by pasting a list (F4a, issue #5).
//
// Covers:
//   FR-13-AC1: each pasted line becomes a preview row with the name and phone split correctly
//              ("Name, phone", "Name phone", "Name" only, numbering removed).
//   FR-13-AC2: empty lines and extra spaces are ignored; an empty paste says so.
//   AC-IMP-1:  the preview shows each row's problems (no name, invalid number) and duplicates.
//   AC-IMP-2:  nothing is saved until Import; rows can be corrected or unticked; a ticked row with
//              a problem blocks Import (owner decision 2026-12-29).
//   AC-IMP-3:  the guest list then shows "Added: X. Merged: Y. Skipped: Z."
//   AC-IMP-4:  the events and greeting chosen for everyone imported.
//   AC-IMP-5:  Sinhala and Tamil names are kept exactly.
//   FR-12-AC4: a number already on the list starts as Skip, and can be Merge (adds the events
//              only) or Keep both; the same number twice in the paste unticks the later row; a
//              guest list changed meanwhile is noticed before saving.
//   NFR-01:    another user's guests never count as duplicates (Row Level Security).
//
// Set-up ("Arrange") goes through the API (fast); the step being tested goes through the screen.
// After each import the database is read too, so the test proves what was SAVED.
// The numbers are made up and only stored: automated tests never open WhatsApp.

import { test, expect } from '../fixtures';
import { eventRow } from '../fixtures/data/events';
import { GUEST_NAMES, guestRow } from '../fixtures/data/guests';
import type { SupabaseApi } from '../fixtures/supabase-api';

/** One guest as the database has it now, with the ids of the events they are invited to. */
interface SavedGuest {
  id: string;
  full_name: string;
  phone_e164: string | null;
  email: string | null;
  greeting: string;
  greeting_is_override: boolean;
  event_ids: string[];
}

/** All of a user's guests, read from the database, sorted by name. */
async function savedGuests(api: SupabaseApi, as: string): Promise<SavedGuest[]> {
  const response = await api.select('guests', as, {
    select: 'id,full_name,phone_e164,email,greeting,greeting_is_override,invitations(event_id)',
    order: 'full_name.asc',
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

test.describe('Import guests by pasting a list', () => {
  test('FR-13-AC1 AC-IMP-1 AC-IMP-3 AC-IMP-4 a pasted list is previewed, then imported with the chosen events and greeting @smoke @regression', async ({
    api,
    guestListPage,
    importGuestsPage,
    logIn,
    userA,
  }) => {
    // Arrange: one event; Sunil is on the list with +94771234567; logged in, on the guest list.
    const wedding = await api.createEvent(userA.accessToken, eventRow());
    await api.createGuest(userA.accessToken, guestRow({ full_name: 'Sunil Perera', email: null }));
    await logIn(userA);
    await guestListPage.goto();

    // Act 1: open "Import guests" and paste five guests in different shapes, with a blank line
    // and extra spaces.
    await guestListPage.importGuestsLink.click();
    await expect(importGuestsPage.heading).toBeVisible();
    await importGuestsPage.pasteAndPreview([
      '1. Amal Silva, 071 234 5678',
      'Bimal Fernando 0723456789',
      '',
      '   Chamari   Perera   ',
      'Sunil P 077 123 4567',
      'Amal again +94 71 234 5678',
    ]);

    // Assert 1: the preview opens with the focus on its heading, and five rows split correctly
    // (FR-13-AC1, AC2): numbering and spaces removed, the empty line skipped.
    await expect(importGuestsPage.previewHeading).toBeFocused();
    await expect(importGuestsPage.rows).toHaveCount(5);
    await expect(importGuestsPage.tickBox(1)).toHaveAccessibleName('Row 1 Amal Silva 071 234 5678');
    await expect(importGuestsPage.tickBox(2)).toHaveAccessibleName(
      'Row 2 Bimal Fernando 0723456789',
    );
    await expect(importGuestsPage.tickBox(3)).toHaveAccessibleName('Row 3 Chamari Perera no phone');

    // Assert 2: Sunil's number (written another way) is a duplicate, starting as Skip; row 5
    // repeats row 1's number and starts unticked (FR-12-AC4, owner decisions 2026-12-29).
    await expect(importGuestsPage.choiceGroup(4)).toContainText(
      'Already on your list: Sunil Perera',
    );
    await expect(
      importGuestsPage.choiceGroup(4).getByRole('radio', { name: /^Skip:/ }),
    ).toBeChecked();
    await expect(importGuestsPage.tickBox(5)).not.toBeChecked();
    await expect(importGuestsPage.sameAsNote(5)).toContainText('Same number as row 1');
    await expect(importGuestsPage.counts).toHaveText(
      '5 rows. To add: 3. To merge: 0. To skip: 2. Need fixing: 0.',
    );

    // Assert 3: nothing is saved yet (AC-IMP-2).
    expect(await savedGuests(api, userA.accessToken)).toHaveLength(1);

    // Act 2: invite everyone imported to the wedding, greet them "Both of you", and import.
    await importGuestsPage.inviteAllTo(wedding.title);
    await importGuestsPage.chooseGreeting('Both of you');
    await importGuestsPage.importButton.click();

    // Assert 4: back on the guest list with the summary (AC-IMP-3).
    await expect(guestListPage.notice).toHaveText(
      'Import finished. Added: 3. Merged: 0. Skipped: 2.',
    );

    // Assert 5: the three new guests are saved in the standard phone form, greeted "both"
    // (not marked as their own greeting) and invited to the wedding; Sunil is unchanged.
    expect(await savedGuests(api, userA.accessToken)).toMatchObject([
      {
        full_name: 'Amal Silva',
        phone_e164: '+94712345678',
        greeting: 'both',
        event_ids: [wedding.id],
      },
      {
        full_name: 'Bimal Fernando',
        phone_e164: '+94723456789',
        greeting: 'both',
        event_ids: [wedding.id],
      },
      {
        full_name: 'Chamari Perera',
        phone_e164: null,
        greeting: 'both',
        greeting_is_override: false,
        event_ids: [wedding.id],
      },
      { full_name: 'Sunil Perera', phone_e164: '+94771234567', greeting: 'you', event_ids: [] },
    ]);
  });

  test('FR-12-AC4 Merge adds the events to the guest on the list; ticking the repeat keeps both @regression', async ({
    api,
    guestListPage,
    importGuestsPage,
    logIn,
    userA,
  }) => {
    // Arrange: a wedding; Sunil on the list, invited to nothing; logged in, on the import page.
    const wedding = await api.createEvent(userA.accessToken, eventRow());
    const sunil = await api.createGuest(
      userA.accessToken,
      guestRow({ full_name: 'Sunil Perera', email: null }),
    );
    await logIn(userA);
    await importGuestsPage.goto();

    // Act 1: paste two rows with Sunil's number.
    await importGuestsPage.pasteAndPreview(['Sunil P, 0771234567', 'Sunethra Perera 077 123 4567']);

    // Act 2: row 1 → Merge into Sunil; tick row 2 (the repeat) and choose Keep both; invite
    // everyone to the wedding; import.
    await importGuestsPage.chooseForRow(1, 'Sunil Perera');
    await importGuestsPage.tickBox(2).check();
    await importGuestsPage.chooseForRow(2, 'Keep both');
    await expect(importGuestsPage.counts).toHaveText(
      '2 rows. To add: 1. To merge: 1. To skip: 0. Need fixing: 0.',
    );
    await importGuestsPage.inviteAllTo(wedding.title);
    await importGuestsPage.importButton.click();

    // Assert 1: the summary.
    await expect(guestListPage.notice).toHaveText(
      'Import finished. Added: 1. Merged: 1. Skipped: 0.',
    );

    // Assert 2: Sunil keeps his name and gets the wedding (merge only adds); Sunethra is a new
    // guest with the same number.
    expect(await savedGuests(api, userA.accessToken)).toMatchObject([
      { full_name: 'Sunethra Perera', phone_e164: '+94771234567', event_ids: [wedding.id] },
      { id: sunil.id, full_name: 'Sunil Perera', event_ids: [wedding.id] },
    ]);
  });

  test('AC-IMP-2 a row with a problem blocks Import until it is corrected or unticked @regression', async ({
    api,
    guestListPage,
    importGuestsPage,
    logIn,
    userA,
  }) => {
    // Arrange: logged in, on the import page, no guests yet.
    await logIn(userA);
    await importGuestsPage.goto();

    // Act 1: paste a number without a name, a name with a wrong number, and a good row.
    await importGuestsPage.pasteAndPreview(['0771234567', 'Amal Silva 07712', 'Good Guest']);

    // Assert 1: both problems are shown in their rows.
    await expect(importGuestsPage.problems(1)).toHaveText('Add a name, or untick this row.');
    await expect(importGuestsPage.problems(2)).toContainText('Enter a Sri Lankan mobile number');
    await expect(importGuestsPage.counts).toContainText('Need fixing: 2.');

    // Act 2: press Import anyway.
    await importGuestsPage.importButton.click();

    // Assert 2: refused with a message, the focus on the first problem row, nothing saved.
    await expect(importGuestsPage.message).toHaveText(
      '2 rows need fixing or unticking before you can import.',
    );
    await expect(importGuestsPage.tickBox(1)).toBeFocused();
    expect(await savedGuests(api, userA.accessToken)).toEqual([]);

    // Act 3: give row 1 a name, untick row 2, and import.
    await importGuestsPage.editRow(1, { name: 'Nimal Perera' });
    await importGuestsPage.tickBox(2).uncheck();
    await importGuestsPage.importButton.click();

    // Assert 3: two added, the unticked row skipped.
    await expect(guestListPage.notice).toHaveText(
      'Import finished. Added: 2. Merged: 0. Skipped: 1.',
    );
    expect(await savedGuests(api, userA.accessToken)).toMatchObject([
      { full_name: 'Good Guest', phone_e164: null },
      { full_name: 'Nimal Perera', phone_e164: '+94771234567' },
    ]);
  });

  test('FR-13-AC2 an empty paste says so, and "Change the pasted list" keeps the text @regression', async ({
    api,
    importGuestsPage,
    logIn,
    userA,
  }) => {
    // Arrange: logged in, on the import page.
    await logIn(userA);
    await importGuestsPage.goto();

    // Act 1: only blank lines and spaces.
    await importGuestsPage.pasteAndPreview(['', '   ', '']);

    // Assert 1: a message under the box, no preview.
    await expect(importGuestsPage.pasteError).toHaveText('Paste at least one guest.');
    await expect(importGuestsPage.preview).toBeHidden();

    // Act 2: a real list, preview, then back.
    await importGuestsPage.pasteAndPreview(['Amal Silva 0712345678', 'Bimal Fernando']);
    await expect(importGuestsPage.rows).toHaveCount(2);
    await importGuestsPage.backButton.click();

    // Assert 2: the paste box still has the list, and nothing was saved.
    await expect(importGuestsPage.pasteBox).toHaveValue('Amal Silva 0712345678\nBimal Fernando');
    expect(await savedGuests(api, userA.accessToken)).toEqual([]);
  });

  test('AC-IMP-5 Sinhala and Tamil names are imported exactly @regression', async ({
    api,
    guestListPage,
    importGuestsPage,
    logIn,
    userA,
  }) => {
    // Arrange: logged in, on the import page.
    await logIn(userA);
    await importGuestsPage.goto();

    // Act: paste a Sinhala name with joined letters (ශ්‍රී) and a Tamil name, then import.
    await importGuestsPage.pasteAndPreview([
      `${GUEST_NAMES.sinhalaJoined}, 0771234567`,
      `${GUEST_NAMES.tamil} 0712345678`,
    ]);
    await importGuestsPage.importButton.click();
    await expect(guestListPage.notice).toContainText('Added: 2.');

    // Assert: the stored names are the same, character for character.
    const names = (await savedGuests(api, userA.accessToken)).map((guest) => guest.full_name);
    expect(names.sort()).toEqual([GUEST_NAMES.sinhalaJoined, GUEST_NAMES.tamil].sort());
  });

  test('FR-12-AC4 a guest added on another phone meanwhile is noticed before saving @regression', async ({
    api,
    guestListPage,
    importGuestsPage,
    logIn,
    userA,
  }) => {
    // Arrange: logged in; a preview with one new row (its number is not on the list yet).
    await logIn(userA);
    await importGuestsPage.goto();
    await importGuestsPage.pasteAndPreview(['Nimal Perera 0771234567']);
    await expect(importGuestsPage.choiceGroup(1)).toBeHidden();

    // Act 1: meanwhile, on "another phone", a guest with that number is added; then Import.
    await api.createGuest(userA.accessToken, guestRow({ full_name: 'Nimal Silva' }));
    await importGuestsPage.importButton.click();

    // Assert 1: nothing saved; the row now shows the duplicate, set to Skip, with a message.
    await expect(importGuestsPage.message).toContainText('Your guest list changed');
    await expect(importGuestsPage.choiceGroup(1)).toContainText(
      'Already on your list: Nimal Silva',
    );
    await expect(
      importGuestsPage.choiceGroup(1).getByRole('radio', { name: /^Skip:/ }),
    ).toBeChecked();
    expect(await savedGuests(api, userA.accessToken)).toHaveLength(1);

    // Act 2: the couple decides to keep both, and imports.
    await importGuestsPage.chooseForRow(1, 'Keep both');
    await importGuestsPage.importButton.click();

    // Assert 2: now added.
    await expect(guestListPage.notice).toHaveText(
      'Import finished. Added: 1. Merged: 0. Skipped: 0.',
    );
    expect(await savedGuests(api, userA.accessToken)).toHaveLength(2);
  });

  test("NFR-01 another user's guest with the same number is not a duplicate @security @regression", async ({
    api,
    importGuestsPage,
    logIn,
    userA,
    userB,
  }) => {
    // Arrange: user B has a guest with the number; user A is logged in, on the import page.
    await api.createGuest(userB.accessToken, guestRow({ full_name: 'B Guest' }));
    await logIn(userA);
    await importGuestsPage.goto();

    // Act: A pastes that number.
    await importGuestsPage.pasteAndPreview(['Amal Silva 0771234567']);

    // Assert: no duplicate choice, nothing of B's shown: the row is simply "to add".
    await expect(importGuestsPage.counts).toHaveText(
      '1 row. To add: 1. To merge: 0. To skip: 0. Need fixing: 0.',
    );
    await expect(importGuestsPage.choiceGroup(1)).toBeHidden();
    await expect(importGuestsPage.preview).not.toContainText('B Guest');
  });
});
