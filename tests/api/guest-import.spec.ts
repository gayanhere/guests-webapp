// guest-import.spec.ts (API): saving a whole import in ONE step (F4a, issue #5).
//
// The database function under test (supabase/migrations/..._import_guests.sql):
//   import_guests(new guests, merges, event ids, greeting)
// It adds the new guests, merges rows into guests already on the list, and gives every imported
// guest the chosen events. One transaction: everything is saved, or nothing (AC-IMP-2, NFR-13).
// Owner decision 2026-12-29: Merge only ADDS (the import's events, and an email only when the
// guest has none); it never changes a name, phone, household or greeting.
// F4b (owner decision 2026-12-30): a row from a file may also carry a household name (rows with
// the same name share one household: an existing one with that name is joined, otherwise one is
// created with the first such row as main contact) and its own events.
// "Another user's guests and events can't be used this way" lives in tests/access/ (guests and
// invitations).
//
// Selenium/Java comparison: RestAssured tests sending payloads straight to the API.

import { test, expect } from '../fixtures';
import { eventRow } from '../fixtures/data/events';
import {
  GUEST_NAMES,
  guestRow,
  importGuestsArgs,
  importRow,
  type ImportMerge,
} from '../fixtures/data/guests';
import type { SupabaseApi } from '../fixtures/supabase-api';

// Error codes (see the migration): a value rule was broken, too many rows, guest not found.
const RULE_BROKEN = '23514';
const TOO_MANY_ROWS = '22023';
const GUEST_NOT_FOUND = 'P0002';

/** The columns these tests look at, for one guest. */
type SavedGuest = {
  id: string;
  full_name: string;
  phone_e164: string | null;
  email: string | null;
  household_id: string | null;
  greeting: string;
  greeting_is_override: boolean;
};

/** All of a user's guests, sorted by name so the order is predictable. */
async function savedGuests(api: SupabaseApi, token: string): Promise<SavedGuest[]> {
  const response = await api.select('guests', token, {
    select: 'id,full_name,phone_e164,email,household_id,greeting,greeting_is_override',
    order: 'full_name',
  });
  return (await response.json()) as SavedGuest[];
}

/** The ids of the events a guest is invited to, sorted (order doesn't matter). */
async function eventsOf(api: SupabaseApi, token: string, guestId: string): Promise<string[]> {
  const response = await api.select('invitations', token, { guest_id: `eq.${guestId}` });
  return ((await response.json()) as { event_id: string }[]).map((row) => row.event_id).sort();
}

test.describe('adding guests in one import (AC-IMP-2, AC-IMP-4)', () => {
  test('AC-IMP-2 all new guests are added in one call, with the chosen events and greeting @smoke @regression', async ({
    api,
    userA,
  }) => {
    // Arrange: a wedding and a homecoming, and three rows from a paste (one without a phone).
    const wedding = await api.createEvent(userA.accessToken, eventRow());
    const homecoming = await api.createEvent(userA.accessToken, eventRow({ type: 'homecoming' }));
    const rows = [
      importRow({ full_name: 'Amal Silva', phone_e164: '+94771234567' }),
      importRow({ full_name: 'Bimal Fernando', phone_e164: '+94712345678' }),
      importRow({ full_name: 'Chamari Perera', phone_e164: null }),
    ];

    // Act: import them, invited to both events, greeted "both of you".
    const response = await api.rpc(
      'import_guests',
      userA.accessToken,
      importGuestsArgs({
        p_new_guests: rows,
        p_event_ids: [wedding.id, homecoming.id],
        p_greeting: 'both',
      }),
    );

    // Assert 1: the summary counts are right (AC-IMP-3).
    expect(response.status()).toBe(200);
    expect(await response.json()).toEqual({ added: 3, merged: 0 });

    // Assert 2: all three are saved exactly as sent, greeted "both", without the "own greeting"
    // marker (the greeting was chosen for the whole import, not on each guest's form).
    const saved = await savedGuests(api, userA.accessToken);
    expect(saved).toMatchObject([
      { full_name: 'Amal Silva', phone_e164: '+94771234567', email: null },
      { full_name: 'Bimal Fernando', phone_e164: '+94712345678', email: null },
      { full_name: 'Chamari Perera', phone_e164: null, email: null },
    ]);
    for (const guest of saved) {
      expect(guest).toMatchObject({ greeting: 'both', greeting_is_override: false });
      // Assert 3: each one is invited to both events.
      expect(await eventsOf(api, userA.accessToken, guest.id)).toEqual(
        [wedding.id, homecoming.id].sort(),
      );
    }
  });

  test('AC-IMP-4 with no events chosen, guests are added without any event @regression', async ({
    api,
    userA,
  }) => {
    // Arrange: an event exists, but the couple ticks no event for the import.
    await api.createEvent(userA.accessToken, eventRow());

    // Act: import two guests with no events.
    const response = await api.rpc(
      'import_guests',
      userA.accessToken,
      importGuestsArgs({ p_new_guests: [importRow(), importRow()] }),
    );

    // Assert: both added, greeted "you" (the default), and invited to nothing.
    expect(await response.json()).toEqual({ added: 2, merged: 0 });
    const saved = await savedGuests(api, userA.accessToken);
    expect(saved).toHaveLength(2);
    for (const guest of saved) {
      expect(guest.greeting).toBe('you');
      expect(await eventsOf(api, userA.accessToken, guest.id)).toEqual([]);
    }
  });

  test('AC-IMP-5 Sinhala and Tamil names are kept exactly, including joined letters @regression', async ({
    api,
    userA,
  }) => {
    // Arrange: one Sinhala name, one Sinhala name with invisible joiners (ශ්‍රී), one Tamil name.
    const names = [GUEST_NAMES.sinhala, GUEST_NAMES.sinhalaJoined, GUEST_NAMES.tamil];

    // Act: import them.
    await api.rpc(
      'import_guests',
      userA.accessToken,
      importGuestsArgs({ p_new_guests: names.map((name) => importRow({ full_name: name })) }),
    );

    // Assert: the stored names are character-for-character the same as the ones sent.
    const stored = (await savedGuests(api, userA.accessToken)).map((guest) => guest.full_name);
    expect(stored.sort()).toEqual([...names].sort());
  });

  test('AC-IMP-2 an empty import saves nothing and reports zero @regression', async ({
    api,
    userA,
  }) => {
    // Act: an import with no rows at all (every row was set to Skip).
    const response = await api.rpc('import_guests', userA.accessToken, importGuestsArgs());

    // Assert: nothing added or merged.
    expect(await response.json()).toEqual({ added: 0, merged: 0 });
    expect(await savedGuests(api, userA.accessToken)).toEqual([]);
  });
});

test.describe('merging into guests already on the list (owner decision 2026-12-29)', () => {
  test('FR-12-AC4 merge adds the events and a missing email, and changes nothing else @regression', async ({
    api,
    userA,
  }) => {
    // Arrange: Sunil is on the list with no email, invited to the homecoming, in a household,
    // and greeted "both of you".
    const wedding = await api.createEvent(userA.accessToken, eventRow());
    const homecoming = await api.createEvent(userA.accessToken, eventRow({ type: 'homecoming' }));
    const sunil = await api.createGuest(
      userA.accessToken,
      guestRow({ full_name: 'Sunil Perera', email: null }),
    );
    await api.inviteGuest(userA.accessToken, sunil.id, homecoming.id);
    const householdId = await api.createHousehold(userA.accessToken, [sunil.id]);
    await api.rpc('set_guests_greeting', userA.accessToken, {
      p_guest_ids: [sunil.id],
      p_greeting: 'both',
    });
    const before = (await savedGuests(api, userA.accessToken))[0];

    // Act: the import has a row with Sunil's number, set to Merge, with an email; the import's
    // event is the wedding.
    const response = await api.rpc(
      'import_guests',
      userA.accessToken,
      importGuestsArgs({
        p_merges: [{ guest_id: sunil.id, email: 'sunil@example.test' }],
        p_event_ids: [wedding.id],
        p_greeting: 'family',
      }),
    );

    // Assert 1: one merge, nobody added.
    expect(await response.json()).toEqual({ added: 0, merged: 1 });

    // Assert 2: the email was filled in; name, phone, household and greeting are unchanged
    // (the import's greeting "family" is for NEW guests only).
    expect(await savedGuests(api, userA.accessToken)).toEqual([
      { ...before, email: 'sunil@example.test', household_id: householdId },
    ]);

    // Assert 3: he is now invited to the wedding AND still to the homecoming.
    expect(await eventsOf(api, userA.accessToken, sunil.id)).toEqual(
      [wedding.id, homecoming.id].sort(),
    );
  });

  test('FR-12-AC4 merge keeps the email the guest already has @regression', async ({
    api,
    userA,
  }) => {
    // Arrange: a guest with an email already.
    const guest = await api.createGuest(
      userA.accessToken,
      guestRow({ email: 'first@example.test' }),
    );

    // Act: merge an import row with a different email into them.
    await api.rpc(
      'import_guests',
      userA.accessToken,
      importGuestsArgs({ p_merges: [{ guest_id: guest.id, email: 'other@example.test' }] }),
    );

    // Assert: the existing email stays (merge never overwrites).
    expect(await savedGuests(api, userA.accessToken)).toMatchObject([
      { email: 'first@example.test' },
    ]);
  });

  test('FR-12-AC4 adding and merging in the same import are counted separately @regression', async ({
    api,
    userA,
  }) => {
    // Arrange: one guest on the list, already invited to the wedding.
    const wedding = await api.createEvent(userA.accessToken, eventRow());
    const existing = await api.createGuest(userA.accessToken, guestRow());
    await api.inviteGuest(userA.accessToken, existing.id, wedding.id);

    // Act: two new rows plus one merge into the existing guest, all for the wedding.
    const response = await api.rpc(
      'import_guests',
      userA.accessToken,
      importGuestsArgs({
        p_new_guests: [importRow(), importRow()],
        p_merges: [{ guest_id: existing.id, email: null }],
        p_event_ids: [wedding.id],
      }),
    );

    // Assert: 2 added, 1 merged; three guests in total, each invited to the wedding ONCE (the
    // existing invitation was not doubled).
    expect(await response.json()).toEqual({ added: 2, merged: 1 });
    const saved = await savedGuests(api, userA.accessToken);
    expect(saved).toHaveLength(3);
    for (const guest of saved) {
      expect(await eventsOf(api, userA.accessToken, guest.id)).toEqual([wedding.id]);
    }
  });
});

test.describe('all or nothing (AC-IMP-2, NFR-13)', () => {
  test('NFR-13 one bad row cancels the whole import: no guest added, no merge made @regression', async ({
    api,
    userA,
  }) => {
    // Arrange: a guest on the list with no email, and an event.
    const wedding = await api.createEvent(userA.accessToken, eventRow());
    const existing = await api.createGuest(userA.accessToken, guestRow({ email: null }));

    // Act: an import with a good row, a merge, and one row whose name is too long (101
    // characters, above the 100 allowed by FR-08-AC7).
    const response = await api.rpc(
      'import_guests',
      userA.accessToken,
      importGuestsArgs({
        p_new_guests: [importRow(), importRow({ full_name: 'A'.repeat(101) })],
        p_merges: [{ guest_id: existing.id, email: 'new@example.test' }],
        p_event_ids: [wedding.id],
      }),
    );

    // Assert 1: refused because of the rule.
    expect(response.ok()).toBe(false);
    expect(await response.json()).toMatchObject({ code: RULE_BROKEN });

    // Assert 2: nothing changed: still only the existing guest, without the email or the event.
    expect(await savedGuests(api, userA.accessToken)).toMatchObject([
      { id: existing.id, email: null },
    ]);
    expect(await eventsOf(api, userA.accessToken, existing.id)).toEqual([]);
  });

  test('NFR-13 a phone number not in the standard form is refused and nothing is saved @regression', async ({
    api,
    userA,
  }) => {
    // Act: a row with a phone as a person types it ("077 123 4567") instead of +94771234567.
    // The app always converts numbers first; this is the database's safety net.
    const response = await api.rpc(
      'import_guests',
      userA.accessToken,
      importGuestsArgs({ p_new_guests: [importRow(), importRow({ phone_e164: '077 123 4567' })] }),
    );

    // Assert: refused, and the good row was not saved either.
    expect(await response.json()).toMatchObject({ code: RULE_BROKEN });
    expect(await savedGuests(api, userA.accessToken)).toEqual([]);
  });

  test('NFR-13 a wrong greeting is refused and nothing is saved @regression', async ({
    api,
    userA,
  }) => {
    // Act: an import with a greeting that doesn't exist.
    const response = await api.rpc('import_guests', userA.accessToken, {
      ...importGuestsArgs({ p_new_guests: [importRow()] }),
      p_greeting: 'dear',
    });

    // Assert: refused by the greeting rule; nobody added.
    expect(await response.json()).toMatchObject({ code: RULE_BROKEN });
    expect(await savedGuests(api, userA.accessToken)).toEqual([]);
  });

  test('NFR-13 a merge into a guest deleted since the preview cancels the whole import @regression', async ({
    api,
    userA,
  }) => {
    // Arrange: a guest that is deleted after the preview was made.
    const gone = await api.createGuest(userA.accessToken, guestRow());
    await api.remove('guests', userA.accessToken, { id: `eq.${gone.id}` });

    // Act: an import with a new row and a merge into the deleted guest.
    const response = await api.rpc(
      'import_guests',
      userA.accessToken,
      importGuestsArgs({
        p_new_guests: [importRow()],
        p_merges: [{ guest_id: gone.id, email: null }],
      }),
    );

    // Assert: "guest not found", and the new row was not saved either (the app reloads the list
    // and shows the preview again).
    expect(await response.json()).toMatchObject({ code: GUEST_NOT_FOUND });
    expect(await savedGuests(api, userA.accessToken)).toEqual([]);
  });
});

test.describe('size limit (FR-13-AC3: up to 1,000 lines)', () => {
  test('FR-13-AC3 an import of 1,000 rows is saved in one call @regression @slow', async ({
    api,
    userA,
  }) => {
    // Arrange: 1,000 rows (the biggest paste allowed).
    const rows = Array.from({ length: 1000 }, () => importRow());

    // Act: import them all at once.
    const response = await api.rpc(
      'import_guests',
      userA.accessToken,
      importGuestsArgs({ p_new_guests: rows }),
    );

    // Assert: all 1,000 added.
    expect(response.status()).toBe(200);
    expect(await response.json()).toEqual({ added: 1000, merged: 0 });
  });

  test('FR-13-AC3 more than 1,000 rows in total is refused and nothing is saved @regression', async ({
    api,
    userA,
  }) => {
    // Arrange: one guest on the list, and 1,000 new rows plus one merge = 1,001 rows.
    const existing = await api.createGuest(userA.accessToken, guestRow({ email: null }));
    const rows = Array.from({ length: 1000 }, () => importRow());

    // Act: try to import them.
    const response = await api.rpc(
      'import_guests',
      userA.accessToken,
      importGuestsArgs({
        p_new_guests: rows,
        p_merges: [{ guest_id: existing.id, email: 'new@example.test' }],
      }),
    );

    // Assert: refused as "too many rows"; only the existing guest is there, unchanged.
    expect(response.ok()).toBe(false);
    expect(await response.json()).toMatchObject({ code: TOO_MANY_ROWS });
    expect(await savedGuests(api, userA.accessToken)).toMatchObject([
      { id: existing.id, email: null },
    ]);
  });
});

/** A user's households (id, name, main contact), sorted by name. */
async function savedHouseholds(
  api: SupabaseApi,
  token: string,
): Promise<{ id: string; name: string; main_contact_guest_id: string }[]> {
  const response = await api.select('households', token, {
    select: 'id,name,main_contact_guest_id',
    order: 'name',
  });
  return (await response.json()) as { id: string; name: string; main_contact_guest_id: string }[];
}

test.describe('households and events from a file (F4b, FR-14-AC1, owner decision 2026-12-30)', () => {
  test('FR-14-AC1 rows with the same household name make one household; the first row is its main contact @regression', async ({
    api,
    userA,
  }) => {
    // Arrange: three rows of one family, the name typed slightly differently each time (capitals,
    // extra spaces), and one guest on their own.
    const rows = [
      importRow({ full_name: 'Amal Perera', household_name: ' Perera Family ' }),
      importRow({ full_name: 'Bimali Perera', household_name: 'perera  family' }),
      importRow({ full_name: 'Chamath Perera', household_name: 'PERERA FAMILY' }),
      importRow({ full_name: 'Dilan Silva' }),
    ];

    // Act: import them, greeted "both of you" for the import.
    const response = await api.rpc(
      'import_guests',
      userA.accessToken,
      importGuestsArgs({ p_new_guests: rows, p_greeting: 'both' }),
    );

    // Assert 1: four added, one household, named as in the first row (without the end spaces).
    expect(response.status()).toBe(200);
    expect(await response.json()).toEqual({ added: 4, merged: 0 });
    const households = await savedHouseholds(api, userA.accessToken);
    expect(households).toHaveLength(1);
    const [household] = households;
    expect(household?.name).toBe('Perera Family');

    // Assert 2: the three family members are in it, greeted "whole family" (the household rule,
    // FR-11-AC5); the first row is the main contact. The guest on their own gets "both".
    const saved = await savedGuests(api, userA.accessToken);
    const byName = new Map(saved.map((guest) => [guest.full_name, guest]));
    for (const name of ['Amal Perera', 'Bimali Perera', 'Chamath Perera']) {
      expect(byName.get(name)).toMatchObject({ household_id: household?.id, greeting: 'family' });
    }
    expect(household?.main_contact_guest_id).toBe(byName.get('Amal Perera')?.id);
    expect(byName.get('Dilan Silva')).toMatchObject({ household_id: null, greeting: 'both' });
  });

  test('FR-14-AC1 a household name already on the list is joined; its main contact stays @regression', async ({
    api,
    userA,
  }) => {
    // Arrange: the couple already has the "Silva family" with one member (the main contact).
    const existing = await api.createGuest(
      userA.accessToken,
      guestRow({ full_name: 'Kamal Silva' }),
    );
    const householdId = await api.createHousehold(userA.accessToken, [existing.id], {
      name: 'Silva family',
    });

    // Act: import a guest of the "silva FAMILY" (different capitals).
    const response = await api.rpc(
      'import_guests',
      userA.accessToken,
      importGuestsArgs({
        p_new_guests: [importRow({ full_name: 'Nimali Silva', household_name: 'silva FAMILY' })],
      }),
    );

    // Assert: still one household, same name and main contact; the new guest joined it.
    expect(response.status()).toBe(200);
    expect(await savedHouseholds(api, userA.accessToken)).toEqual([
      { id: householdId, name: 'Silva family', main_contact_guest_id: existing.id },
    ]);
    const saved = await savedGuests(api, userA.accessToken);
    expect(saved).toMatchObject([
      { full_name: 'Kamal Silva', household_id: householdId },
      { full_name: 'Nimali Silva', household_id: householdId, greeting: 'family' },
    ]);
  });

  test('FR-14-AC1 different household names make different households; a blank name means none @regression', async ({
    api,
    userA,
  }) => {
    // Arrange: two families, and a row whose household cell holds only spaces.
    const rows = [
      importRow({ full_name: 'Ajith Perera', household_name: 'Perera family' }),
      importRow({ full_name: 'Ravi Kumar', household_name: GUEST_NAMES.tamil }),
      importRow({ full_name: 'Sunil Dias', household_name: '   ' }),
    ];

    // Act: import them.
    const response = await api.rpc(
      'import_guests',
      userA.accessToken,
      importGuestsArgs({ p_new_guests: rows }),
    );

    // Assert: two households (the Tamil name kept exactly, AC-IMP-5); the blank one has none.
    expect(response.status()).toBe(200);
    expect((await savedHouseholds(api, userA.accessToken)).map((h) => h.name).sort()).toEqual(
      ['Perera family', GUEST_NAMES.tamil].sort(),
    );
    const saved = await savedGuests(api, userA.accessToken);
    expect(saved.find((guest) => guest.full_name === 'Sunil Dias')).toMatchObject({
      household_id: null,
      greeting: 'you',
    });
  });

  test("FR-14-AC1 a row's own events are added to the events for everyone, each once @regression", async ({
    api,
    userA,
  }) => {
    // Arrange: three events. The import invites everyone to the wedding; the row's own event
    // column says homecoming, plus the wedding again (it must not be added twice).
    const wedding = await api.createEvent(userA.accessToken, eventRow());
    const homecoming = await api.createEvent(userA.accessToken, eventRow({ type: 'homecoming' }));
    await api.createEvent(userA.accessToken, eventRow());

    // Act: import one row with its own events, and one without.
    const response = await api.rpc(
      'import_guests',
      userA.accessToken,
      importGuestsArgs({
        p_new_guests: [
          importRow({ full_name: 'Amal Silva', event_ids: [homecoming.id, wedding.id] }),
          importRow({ full_name: 'Bimal Silva' }),
        ],
        p_event_ids: [wedding.id],
      }),
    );

    // Assert: Amal has the wedding and the homecoming (once each); Bimal only the wedding.
    // Nobody got the third event.
    expect(response.status()).toBe(200);
    const [amal, bimal] = await savedGuests(api, userA.accessToken);
    expect(await eventsOf(api, userA.accessToken, amal?.id ?? '')).toEqual(
      [wedding.id, homecoming.id].sort(),
    );
    expect(await eventsOf(api, userA.accessToken, bimal?.id ?? '')).toEqual([wedding.id]);
  });

  test("FR-12-AC4 a merge adds the row's own events but never changes the household @regression", async ({
    api,
    userA,
  }) => {
    // Arrange: a guest on the list, in no household; a homecoming event.
    const existing = await api.createGuest(userA.accessToken, guestRow({ email: null }));
    const homecoming = await api.createEvent(userA.accessToken, eventRow({ type: 'homecoming' }));

    // Act: merge a file row into them, with its own event AND a household name (sent anyway).
    const response = await api.rpc(
      'import_guests',
      userA.accessToken,
      importGuestsArgs({
        p_merges: [
          {
            guest_id: existing.id,
            email: null,
            event_ids: [homecoming.id],
            household_name: 'Perera family',
          } as ImportMerge,
        ],
      }),
    );

    // Assert: merged; the guest got the event, but no household was made or joined (merge only
    // adds, owner decision 2026-12-29).
    expect(response.status()).toBe(200);
    expect(await response.json()).toEqual({ added: 0, merged: 1 });
    expect(await eventsOf(api, userA.accessToken, existing.id)).toEqual([homecoming.id]);
    expect(await savedHouseholds(api, userA.accessToken)).toEqual([]);
    expect(await savedGuests(api, userA.accessToken)).toMatchObject([{ household_id: null }]);
  });

  test('NFR-13 a household name over 100 characters cancels the whole import @regression', async ({
    api,
    userA,
  }) => {
    // Arrange: a good row, then a row whose household name is 101 characters.
    const rows = [
      importRow({ household_name: 'Perera family' }),
      importRow({ household_name: 'x'.repeat(101) }),
    ];

    // Act: try to import them.
    const response = await api.rpc(
      'import_guests',
      userA.accessToken,
      importGuestsArgs({ p_new_guests: rows }),
    );

    // Assert: refused by the table rule; nothing saved (no guests, no households).
    expect(response.ok()).toBe(false);
    expect(await response.json()).toMatchObject({ code: RULE_BROKEN });
    expect(await savedGuests(api, userA.accessToken)).toEqual([]);
    expect(await savedHouseholds(api, userA.accessToken)).toEqual([]);
  });
});
