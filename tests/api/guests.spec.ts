// guests.spec.ts (API): the database's own rules for guests and their event tags
// (FR-08, FR-10, FR-07-AC2, architecture AD-10).
//
// Why: the form checks values in the browser, but anyone can skip the form and call the database
// API directly with the public key. These tests do exactly that, as a logged-in user, and check:
//   1. the database refuses what the form would refuse (names, phone form, email shape);
//   2. save_guest() saves a guest and their events together, and all-or-nothing;
//   3. deleting a guest removes their tags, and deleting an event keeps its guests (FR-07-AC2).
//
// Selenium/Java comparison: RestAssured tests sending payloads straight to the API.
//
// Database error codes used below:
//   23502 = a required value is missing ("not null")       → HTTP 400
//   23514 = a rule was broken ("check constraint")          → HTTP 400
//   23505 = a duplicate of something that must be unique  → HTTP 409

import { test, expect } from '../fixtures';
import { eventRow } from '../fixtures/data/events';
import { GUEST_NAMES, guestRow, saveGuestArgs } from '../fixtures/data/guests';
import type { SupabaseApi } from '../fixtures/supabase-api';

const MISSING_REQUIRED = '23502';
const RULE_BROKEN = '23514';
const DUPLICATE = '23505';

/** The ids of the events a guest is invited to, sorted (order doesn't matter). */
async function eventIdsOf(api: SupabaseApi, token: string, guestId: string): Promise<string[]> {
  const response = await api.select('invitations', token, { guest_id: `eq.${guestId}` });
  const rows = (await response.json()) as { event_id: string }[];
  return rows.map((row) => row.event_id).sort();
}

test.describe('guests table: the database checks the values', () => {
  test('FR-08-AC1 the database refuses a guest without a name @regression', async ({
    api,
    userA,
  }) => {
    // Act 1: no name at all.
    const row: Record<string, unknown> = { ...guestRow() };
    delete row.full_name;
    const missing = await api.insert('guests', userA.accessToken, row);

    // Assert 1: refused ("required value missing").
    expect(missing.status()).toBe(400);
    expect(await missing.json()).toMatchObject({ code: MISSING_REQUIRED });

    // Act 2 + Assert 2: an empty name, or one made only of spaces, counts as no name.
    for (const name of ['', '   ']) {
      const response = await api.insert('guests', userA.accessToken, guestRow({ full_name: name }));
      expect(response.status(), `name "${name}"`).toBe(400);
      expect(await response.json()).toMatchObject({ code: RULE_BROKEN });
    }

    // Nothing was saved.
    expect(await (await api.select('guests', userA.accessToken)).json()).toEqual([]);
  });

  test('FR-08-AC1 a guest with only a name is accepted @regression', async ({ api, userA }) => {
    // Act: name only, no phone, no email.
    const response = await api.insert(
      'guests',
      userA.accessToken,
      guestRow({ phone_e164: null, email: null }),
    );

    // Assert: saved.
    expect(response.status()).toBe(201);
  });

  test('FR-08-AC7 the database accepts a 100-character name and refuses 101 @regression', async ({
    api,
    userA,
  }) => {
    // Arrange: 100 Sinhala letters (one character each), and 101.
    const hundred = 'ස'.repeat(100);

    // Act + Assert 1: exactly 100 is fine.
    const ok = await api.insert('guests', userA.accessToken, guestRow({ full_name: hundred }));
    expect(ok.status()).toBe(201);

    // Act + Assert 2: 101 is refused.
    const tooLong = await api.insert(
      'guests',
      userA.accessToken,
      guestRow({ full_name: `${hundred}ස` }),
    );
    expect(tooLong.status()).toBe(400);
    expect(await tooLong.json()).toMatchObject({ code: RULE_BROKEN });
  });

  test('FR-08-AC2 Sinhala, Tamil and English names are stored exactly @regression', async ({
    api,
    userA,
  }) => {
    // Act + Assert: each name is saved and read back character for character (including the
    // invisible "joiner" inside ශ්‍රී).
    for (const name of [
      GUEST_NAMES.sinhala,
      GUEST_NAMES.sinhalaJoined,
      GUEST_NAMES.tamil,
      "Mr & Mrs O'Brien",
    ]) {
      const saved = await api.createGuest(userA.accessToken, guestRow({ full_name: name }));
      const read = await api.select('guests', userA.accessToken, { id: `eq.${saved.id}` });
      expect(await read.json(), name).toMatchObject([{ full_name: name }]);
    }
  });

  test('FR-08-AC3 the database only stores phone numbers in the standard form @regression', async ({
    api,
    userA,
  }) => {
    // Act + Assert 1: the standard form of a Sri Lankan mobile and of an overseas number are fine.
    for (const phone of ['+94771234567', '+61491570006']) {
      const response = await api.insert(
        'guests',
        userA.accessToken,
        guestRow({ phone_e164: phone }),
      );
      expect(response.status(), phone).toBe(201);
    }

    // Act + Assert 2: anything else is refused, even if it's the same phone written another way.
    // (The app always converts first; this stops direct API calls from saving other forms,
    // which would break duplicate checks, FR-12.)
    for (const phone of [
      '0771234567', // local form
      '077 123 4567', // with spaces
      '94771234567', // no plus
      '+94 77 123 4567', // standard but with spaces
      '+94112345678', // Sri Lankan landline (owner decision: mobiles only)
      '+9477123456', // +94 mobile, one digit short
      '+0771234567', // plus then zero
      'phone', // not a number
    ]) {
      const response = await api.insert(
        'guests',
        userA.accessToken,
        guestRow({ phone_e164: phone }),
      );
      expect(response.status(), phone).toBe(400);
      expect(await response.json(), phone).toMatchObject({ code: RULE_BROKEN });
    }
  });

  test('FR-08-AC5 the database refuses badly shaped or too long email addresses @regression', async ({
    api,
    userA,
  }) => {
    // Act + Assert: no "@", nothing after it, no dot after it, a space, and 255 characters.
    for (const email of [
      'sunil',
      'sunil@',
      'sunil@example',
      'sunil perera@example.test',
      `${'a'.repeat(246)}@x.test12`, // 255 characters
    ]) {
      const response = await api.insert('guests', userA.accessToken, guestRow({ email }));
      expect(response.status(), email).toBe(400);
      expect(await response.json(), email).toMatchObject({ code: RULE_BROKEN });
    }
  });

  test('FR-10 a guest can be invited to each event only once @regression', async ({
    api,
    userA,
  }) => {
    // Arrange: a guest already invited to an event.
    const event = await api.createEvent(userA.accessToken, eventRow());
    const guest = await api.createGuest(userA.accessToken, guestRow());
    await api.inviteGuest(userA.accessToken, guest.id, event.id);

    // Act: invite the same guest to the same event again.
    const again = await api.insert('invitations', userA.accessToken, {
      event_id: event.id,
      guest_id: guest.id,
    });

    // Assert: refused as a duplicate; still one invitation.
    expect(again.status()).toBe(409);
    expect(await again.json()).toMatchObject({ code: DUPLICATE });
    expect(await eventIdsOf(api, userA.accessToken, guest.id)).toEqual([event.id]);
  });
});

test.describe('save_guest: a guest and their events, saved together', () => {
  test('FR-08-AC1 FR-10 a new guest is saved with the ticked events @regression', async ({
    api,
    userA,
  }) => {
    // Arrange: two events.
    const wedding = await api.createEvent(userA.accessToken, eventRow());
    const homecoming = await api.createEvent(userA.accessToken, eventRow({ type: 'homecoming' }));

    // Act: save a new guest invited to both.
    const args = saveGuestArgs({ p_event_ids: [wedding.id, homecoming.id] });
    const response = await api.rpc('save_guest', userA.accessToken, args);

    // Assert 1: the function answers with the new guest's id.
    expect(response.status()).toBe(200);
    const guestId = (await response.json()) as string;

    // Assert 2: the guest is saved as sent, owned by A, with both events.
    const saved = await api.select('guests', userA.accessToken, { id: `eq.${guestId}` });
    expect(await saved.json()).toMatchObject([
      {
        owner_id: userA.id,
        full_name: args.p_full_name,
        phone_e164: args.p_phone_e164,
        email: args.p_email,
      },
    ]);
    expect(await eventIdsOf(api, userA.accessToken, guestId)).toEqual(
      [wedding.id, homecoming.id].sort(),
    );
  });

  test('FR-08-AC6 FR-10 editing a guest changes the details and the ticked events @regression', async ({
    api,
    userA,
  }) => {
    // Arrange: a guest invited to the wedding only; a homecoming exists too.
    const wedding = await api.createEvent(userA.accessToken, eventRow());
    const homecoming = await api.createEvent(userA.accessToken, eventRow({ type: 'homecoming' }));
    const guest = await api.createGuest(userA.accessToken, guestRow());
    await api.inviteGuest(userA.accessToken, guest.id, wedding.id);

    // Act 1: edit: new name, phone removed, and invited to the homecoming INSTEAD of the wedding.
    const edit = await api.rpc(
      'save_guest',
      userA.accessToken,
      saveGuestArgs({
        p_guest_id: guest.id,
        p_full_name: GUEST_NAMES.tamil,
        p_phone_e164: null,
        p_event_ids: [homecoming.id],
      }),
    );

    // Assert 1: same guest, new details, only the homecoming.
    expect(edit.status()).toBe(200);
    expect(await edit.json()).toBe(guest.id);
    const saved = await api.select('guests', userA.accessToken, { id: `eq.${guest.id}` });
    expect(await saved.json()).toMatchObject([{ full_name: GUEST_NAMES.tamil, phone_e164: null }]);
    expect(await eventIdsOf(api, userA.accessToken, guest.id)).toEqual([homecoming.id]);

    // Act 2: save again with the same event, plus that event repeated (a double tap).
    await api.rpc(
      'save_guest',
      userA.accessToken,
      saveGuestArgs({ p_guest_id: guest.id, p_event_ids: [homecoming.id, homecoming.id] }),
    );

    // Assert 2: still exactly one invitation (no duplicates).
    expect(await eventIdsOf(api, userA.accessToken, guest.id)).toEqual([homecoming.id]);

    // Act 3: save with no events ticked.
    await api.rpc(
      'save_guest',
      userA.accessToken,
      saveGuestArgs({ p_guest_id: guest.id, p_event_ids: [] }),
    );

    // Assert 3: the guest stays, without any event.
    expect(await eventIdsOf(api, userA.accessToken, guest.id)).toEqual([]);
    expect(
      await (await api.select('guests', userA.accessToken, { id: `eq.${guest.id}` })).json(),
    ).toHaveLength(1);
  });

  test('NFR-13 save_guest is all or nothing: a bad name keeps the old details and events @regression', async ({
    api,
    userA,
  }) => {
    // Arrange: a guest invited to the wedding; a homecoming exists too.
    const wedding = await api.createEvent(userA.accessToken, eventRow());
    const homecoming = await api.createEvent(userA.accessToken, eventRow({ type: 'homecoming' }));
    const guest = await api.createGuest(userA.accessToken, guestRow({ full_name: 'Old name' }));
    await api.inviteGuest(userA.accessToken, guest.id, wedding.id);

    // Act: an edit that changes the events AND has a name that is too long (101 characters).
    const response = await api.rpc(
      'save_guest',
      userA.accessToken,
      saveGuestArgs({
        p_guest_id: guest.id,
        p_full_name: 'x'.repeat(101),
        p_event_ids: [homecoming.id],
      }),
    );

    // Assert: refused, and NOTHING changed: same name, still only the wedding.
    expect(response.status()).toBe(400);
    expect(await response.json()).toMatchObject({ code: RULE_BROKEN });
    const saved = await api.select('guests', userA.accessToken, { id: `eq.${guest.id}` });
    expect(await saved.json()).toMatchObject([{ full_name: 'Old name' }]);
    expect(await eventIdsOf(api, userA.accessToken, guest.id)).toEqual([wedding.id]);
  });

  test('FR-08-AC6 save_guest for a deleted guest says "not found" and saves nothing @regression', async ({
    api,
    userA,
  }) => {
    // Arrange: a guest that is then deleted (e.g. in another browser tab).
    const guest = await api.createGuest(userA.accessToken, guestRow());
    await api.remove('guests', userA.accessToken, { id: `eq.${guest.id}` });

    // Act: the edit form in the old tab saves.
    const response = await api.rpc(
      'save_guest',
      userA.accessToken,
      saveGuestArgs({ p_guest_id: guest.id }),
    );

    // Assert: refused with "guest not found", and no guest was re-created.
    expect(response.ok()).toBe(false);
    expect(await response.json()).toMatchObject({ code: 'P0002' });
    expect(await (await api.select('guests', userA.accessToken)).json()).toEqual([]);
  });
});

test.describe('deleting guests and events', () => {
  test('FR-08-AC6 deleting a guest also removes their event tags @regression', async ({
    api,
    userA,
  }) => {
    // Arrange: a guest invited to an event.
    const event = await api.createEvent(userA.accessToken, eventRow());
    const guest = await api.createGuest(userA.accessToken, guestRow());
    await api.inviteGuest(userA.accessToken, guest.id, event.id);

    // Act: delete the guest.
    await api.remove('guests', userA.accessToken, { id: `eq.${guest.id}` });

    // Assert: the invitation went with them; the event stays.
    expect(await (await api.select('invitations', userA.accessToken)).json()).toEqual([]);
    expect(
      await (await api.select('events', userA.accessToken, { id: `eq.${event.id}` })).json(),
    ).toHaveLength(1);
  });

  test('FR-07-AC2 deleting an event keeps its guests, without that event tag @regression', async ({
    api,
    userA,
  }) => {
    // Arrange: one guest invited to the wedding and the homecoming, another to the wedding only.
    const wedding = await api.createEvent(userA.accessToken, eventRow());
    const homecoming = await api.createEvent(userA.accessToken, eventRow({ type: 'homecoming' }));
    const both = await api.createGuest(userA.accessToken, guestRow());
    const weddingOnly = await api.createGuest(userA.accessToken, guestRow());
    await api.inviteGuest(userA.accessToken, both.id, wedding.id);
    await api.inviteGuest(userA.accessToken, both.id, homecoming.id);
    await api.inviteGuest(userA.accessToken, weddingOnly.id, wedding.id);

    // Act: delete the wedding.
    await api.remove('events', userA.accessToken, { id: `eq.${wedding.id}` });

    // Assert 1: BOTH guests are still in the list (guests are never deleted with an event).
    const guests = (await (await api.select('guests', userA.accessToken)).json()) as {
      id: string;
    }[];
    expect(guests.map((guest) => guest.id).sort()).toEqual([both.id, weddingOnly.id].sort());

    // Assert 2: only the wedding tags are gone: the first guest keeps the homecoming, the
    // second guest now has no events.
    expect(await eventIdsOf(api, userA.accessToken, both.id)).toEqual([homecoming.id]);
    expect(await eventIdsOf(api, userA.accessToken, weddingOnly.id)).toEqual([]);
  });
});
