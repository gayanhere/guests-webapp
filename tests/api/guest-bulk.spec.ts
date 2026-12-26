// guest-bulk.spec.ts (API): changing many guests in ONE step (FR-10-AC2, FR-11-AC1, FR-11-AC2,
// owner decision 2026-12-24).
//
// The database functions under test (supabase/migrations/..._households_and_greetings.sql):
//   invite_guests(guest ids, event id)    : give many guests one event's tag
//   uninvite_guests(guest ids, event id)  : take one event's tag away from many guests
//   set_guests_greeting(guest ids, greeting) : give many guests the same greeting
// Each is one transaction: everything is changed, or nothing (NFR-13).
// "Another user's guests can't be changed this way" lives in tests/access/ (guests and invitations).
//
// Selenium/Java comparison: RestAssured tests sending payloads straight to the API.

import { test, expect } from '../fixtures';
import { eventRow } from '../fixtures/data/events';
import { guestRow, saveGuestArgs } from '../fixtures/data/guests';
import type { SupabaseApi } from '../fixtures/supabase-api';

// Error codes: a link rule was broken (e.g. no such event), a value rule was broken.
const LINK_BROKEN = '23503';
const RULE_BROKEN = '23514';

/** The ids of the guests invited to an event, sorted (order doesn't matter). */
async function invitedTo(api: SupabaseApi, token: string, eventId: string): Promise<string[]> {
  const response = await api.select('invitations', token, { event_id: `eq.${eventId}` });
  return ((await response.json()) as { guest_id: string }[]).map((row) => row.guest_id).sort();
}

/** Each guest's greeting and "own greeting" marker, by guest id. */
async function greetings(
  api: SupabaseApi,
  token: string,
): Promise<Record<string, { greeting: string; greeting_is_override: boolean }>> {
  const response = await api.select('guests', token, {
    select: 'id,greeting,greeting_is_override',
  });
  const rows = (await response.json()) as {
    id: string;
    greeting: string;
    greeting_is_override: boolean;
  }[];
  return Object.fromEntries(rows.map(({ id, ...rest }) => [id, rest]));
}

test.describe('bulk event tags (FR-10-AC2)', () => {
  test('FR-10-AC2 many guests are invited to an event in one action @regression', async ({
    api,
    userA,
  }) => {
    // Arrange: an event, three guests, one of them already invited.
    const event = await api.createEvent(userA.accessToken, eventRow());
    const guests = await Promise.all(
      [1, 2, 3].map(() => api.createGuest(userA.accessToken, guestRow())),
    );
    const ids = guests.map((guest) => guest.id);
    await api.inviteGuest(userA.accessToken, ids[0] ?? '', event.id);

    // Act: invite all three in one call.
    const response = await api.rpc('invite_guests', userA.accessToken, {
      p_guest_ids: ids,
      p_event_id: event.id,
    });

    // Assert: two were NEWLY invited (the third already was); all three are invited now, once.
    expect(response.status()).toBe(200);
    expect(await response.json()).toBe(2);
    expect(await invitedTo(api, userA.accessToken, event.id)).toEqual([...ids].sort());
  });

  test('FR-10-AC2 the tag is removed from many guests in one action, other events untouched @regression', async ({
    api,
    userA,
  }) => {
    // Arrange: a wedding and a homecoming; three guests invited to both.
    const wedding = await api.createEvent(userA.accessToken, eventRow());
    const homecoming = await api.createEvent(userA.accessToken, eventRow({ type: 'homecoming' }));
    const guests = await Promise.all(
      [1, 2, 3].map(() => api.createGuest(userA.accessToken, guestRow())),
    );
    const ids = guests.map((guest) => guest.id);
    for (const eventId of [wedding.id, homecoming.id]) {
      await api.rpc('invite_guests', userA.accessToken, { p_guest_ids: ids, p_event_id: eventId });
    }

    // Act: remove the first two from the homecoming.
    const response = await api.rpc('uninvite_guests', userA.accessToken, {
      p_guest_ids: ids.slice(0, 2),
      p_event_id: homecoming.id,
    });

    // Assert: two removed; only the third is still invited to the homecoming; the wedding keeps
    // all three.
    expect(response.status()).toBe(200);
    expect(await response.json()).toBe(2);
    expect(await invitedTo(api, userA.accessToken, homecoming.id)).toEqual([ids[2]]);
    expect(await invitedTo(api, userA.accessToken, wedding.id)).toEqual([...ids].sort());
  });

  test('FR-10-AC2 inviting to an event that does not exist changes nothing @regression', async ({
    api,
    userA,
  }) => {
    // Arrange: two guests, and an event that was deleted meanwhile (e.g. on another device).
    const event = await api.createEvent(userA.accessToken, eventRow());
    const guests = await Promise.all(
      [1, 2].map(() => api.createGuest(userA.accessToken, guestRow())),
    );
    await api.remove('events', userA.accessToken, { id: `eq.${event.id}` });

    // Act: invite both to the deleted event.
    const response = await api.rpc('invite_guests', userA.accessToken, {
      p_guest_ids: guests.map((guest) => guest.id),
      p_event_id: event.id,
    });

    // Assert: refused as a whole, and no invitation exists.
    expect(response.ok()).toBe(false);
    expect(await response.json()).toMatchObject({ code: LINK_BROKEN });
    expect(await (await api.select('invitations', userA.accessToken)).json()).toEqual([]);
  });

  test('FR-10-AC2 guests deleted meanwhile are skipped; the others are invited @regression', async ({
    api,
    userA,
  }) => {
    // Arrange: an event and two guests; one guest is deleted after the couple ticked them.
    const event = await api.createEvent(userA.accessToken, eventRow());
    const kept = await api.createGuest(userA.accessToken, guestRow());
    const gone = await api.createGuest(userA.accessToken, guestRow());
    await api.remove('guests', userA.accessToken, { id: `eq.${gone.id}` });

    // Act: invite both.
    const response = await api.rpc('invite_guests', userA.accessToken, {
      p_guest_ids: [kept.id, gone.id],
      p_event_id: event.id,
    });

    // Assert: one invited (the guest who still exists).
    expect(await response.json()).toBe(1);
    expect(await invitedTo(api, userA.accessToken, event.id)).toEqual([kept.id]);
  });
});

test.describe('bulk greeting (FR-11-AC1, FR-11-AC2)', () => {
  test('FR-11-AC1 many guests get the same greeting in one action @regression', async ({
    api,
    userA,
  }) => {
    // Arrange: three guests, all "you".
    const guests = await Promise.all(
      [1, 2, 3].map(() => api.createGuest(userA.accessToken, guestRow())),
    );
    const ids = guests.map((guest) => guest.id);

    // Act: give all three "both of you".
    const response = await api.rpc('set_guests_greeting', userA.accessToken, {
      p_guest_ids: ids,
      p_greeting: 'both',
    });

    // Assert: three changed, all "both", none marked as their own greeting.
    expect(response.status()).toBe(200);
    expect(await response.json()).toBe(3);
    const after = await greetings(api, userA.accessToken);
    for (const id of ids) {
      expect(after[id]).toEqual({ greeting: 'both', greeting_is_override: false });
    }
  });

  test('FR-11-AC2 a guest with their own greeting who is NOT ticked keeps it @regression', async ({
    api,
    userA,
  }) => {
    // Arrange: Sunil has his own greeting "both"; Kamala and Nimal have the default.
    const sunilSaved = await api.rpc(
      'save_guest',
      userA.accessToken,
      saveGuestArgs({ p_greeting: 'both', p_greeting_is_override: true }),
    );
    const sunilId = (await sunilSaved.json()) as string;
    const kamala = await api.createGuest(userA.accessToken, guestRow());
    const nimal = await api.createGuest(userA.accessToken, guestRow());

    // Act: bulk greeting "whole family" for Kamala and Nimal only.
    await api.rpc('set_guests_greeting', userA.accessToken, {
      p_guest_ids: [kamala.id, nimal.id],
      p_greeting: 'family',
    });

    // Assert: Sunil keeps his own greeting and its marker; the two ticked guests changed.
    const after = await greetings(api, userA.accessToken);
    expect(after[sunilId]).toEqual({ greeting: 'both', greeting_is_override: true });
    expect(after[kamala.id]).toEqual({ greeting: 'family', greeting_is_override: false });
    expect(after[nimal.id]).toEqual({ greeting: 'family', greeting_is_override: false });
  });

  test('FR-11-AC1 a ticked guest with their own greeting is changed too and loses the marker @regression', async ({
    api,
    userA,
  }) => {
    // Arrange: Sunil has his own greeting "both" (owner decision 2026-12-24: ticked = changed).
    const saved = await api.rpc(
      'save_guest',
      userA.accessToken,
      saveGuestArgs({ p_greeting: 'both', p_greeting_is_override: true }),
    );
    const sunilId = (await saved.json()) as string;

    // Act: bulk greeting "you" with Sunil ticked.
    await api.rpc('set_guests_greeting', userA.accessToken, {
      p_guest_ids: [sunilId],
      p_greeting: 'you',
    });

    // Assert: "you", no longer marked as his own.
    expect((await greetings(api, userA.accessToken))[sunilId]).toEqual({
      greeting: 'you',
      greeting_is_override: false,
    });
  });

  test('FR-11-AC1 a greeting that is not one of the three choices changes nobody @regression', async ({
    api,
    userA,
  }) => {
    // Arrange: two guests, both "you".
    const guests = await Promise.all(
      [1, 2].map(() => api.createGuest(userA.accessToken, guestRow())),
    );

    // Act: bulk greeting with a made-up value.
    const response = await api.rpc('set_guests_greeting', userA.accessToken, {
      p_guest_ids: guests.map((guest) => guest.id),
      p_greeting: 'sir',
    });

    // Assert: refused, and both guests are still "you".
    expect(await response.json()).toMatchObject({ code: RULE_BROKEN });
    const after = await greetings(api, userA.accessToken);
    for (const guest of guests) expect(after[guest.id]?.greeting).toBe('you');
  });
});
