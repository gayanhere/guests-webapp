// invitations.spec.ts: access-control tests for the "invitations" table (NFR-01, security
// rule 2). An invitation = "guest X is invited to event Y", the event tag of FR-10.
//
// The rules being proven:
//   1. A user can see, add and delete ONLY their own invitations (A can't touch B's).
//   2. Nobody can LINK across accounts: A can't tag A's guest with B's event, or B's guest with
//      A's event, directly or through save_guest() (architecture section 4.4, "composite foreign
//      keys"). This is the attack RLS alone would not stop: the new row itself would be A's.
//   3. A visitor who is not logged in ("anon") can't reach the table at all.
//   4. The bulk functions invite_guests() / uninvite_guests() (F3b, FR-10-AC2) follow the same
//      rules: A can't tag or untag B's guests, can't use B's event, and anon can't call them.
//   5. import_guests() (F4a, issue #5) can't invite imported guests to B's event: the whole
//      import is refused and nothing is saved.
//
// Reminder of what the database allows (see supabase/migrations/..._create_guests.sql):
//   - logged-in users: SELECT, INSERT (event_id and guest_id only) and DELETE; NO update at all.
//   - anon: nothing.

import { test, expect } from '../fixtures';
import { eventRow } from '../fixtures/data/events';
import { guestRow, importGuestsArgs, importRow, saveGuestArgs } from '../fixtures/data/guests';

// PostgreSQL error codes used below.
const PERMISSION_DENIED = '42501'; // no grant for this action or column
const LINK_REFUSED = '23503'; // foreign key: the pointed-at row doesn't exist FOR THIS OWNER

test.describe('invitations table: access control', () => {
  test('NFR-01 user A can invite their own guest to their own event, read it and remove it @security @regression', async ({
    api,
    userA,
  }) => {
    // This "happy path" proves the set-up works, so the "denied" results below really come from
    // the security rules and not from a broken table.

    // Arrange: A has an event and a guest.
    const event = await api.createEvent(userA.accessToken, eventRow());
    const guest = await api.createGuest(userA.accessToken, guestRow());

    // Act 1: A invites the guest to the event WITHOUT saying who owns the invitation.
    const created = await api.insert('invitations', userA.accessToken, {
      event_id: event.id,
      guest_id: guest.id,
    });

    // Assert 1: saved, owned by A.
    expect(created.status()).toBe(201);
    const [invitation] = (await created.json()) as { id: string; owner_id: string }[];
    expect(invitation?.owner_id).toBe(userA.id);
    const invitationId = invitation?.id ?? '';

    // Act 2 + Assert 2: A reads it back.
    const read = await api.select('invitations', userA.accessToken, { id: `eq.${invitationId}` });
    expect(await read.json()).toMatchObject([{ event_id: event.id, guest_id: guest.id }]);

    // Act 3 + Assert 3: A removes it, and it is gone.
    const remove = await api.remove('invitations', userA.accessToken, {
      id: `eq.${invitationId}`,
    });
    expect(await remove.json()).toHaveLength(1);
    const after = await api.select('invitations', userA.accessToken);
    expect(await after.json()).toEqual([]);
  });

  test('NFR-01 user A cannot read or delete user B invitations @security @regression', async ({
    api,
    userA,
    userB,
  }) => {
    // Arrange: B has a guest invited to B's event.
    const eventOfB = await api.createEvent(userB.accessToken, eventRow());
    const guestOfB = await api.createGuest(userB.accessToken, guestRow());
    const invitationOfB = await api.inviteGuest(userB.accessToken, guestOfB.id, eventOfB.id);

    // Act 1: A asks for B's invitation by id, for all invitations, and for B's event.
    const byId = await api.select('invitations', userA.accessToken, {
      id: `eq.${invitationOfB.id}`,
    });
    const all = await api.select('invitations', userA.accessToken);
    const byEvent = await api.select('invitations', userA.accessToken, {
      event_id: `eq.${eventOfB.id}`,
    });

    // Assert 1: nothing comes back: B's rows are invisible to A.
    expect(await byId.json()).toEqual([]);
    expect(await all.json()).toEqual([]);
    expect(await byEvent.json()).toEqual([]);

    // Act 2: A tries to delete B's invitation.
    const remove = await api.remove('invitations', userA.accessToken, {
      id: `eq.${invitationOfB.id}`,
    });

    // Assert 2: nothing deleted; B's invitation is still there.
    expect(await remove.json()).toEqual([]);
    const check = await api.select('invitations', userB.accessToken);
    expect(await check.json()).toHaveLength(1);
  });

  test('NFR-01 user A cannot invite their own guest to user B event @security @regression', async ({
    api,
    userA,
    userB,
  }) => {
    // Arrange: A has a guest; B has an event (A somehow learned its id).
    const guestOfA = await api.createGuest(userA.accessToken, guestRow());
    const eventOfB = await api.createEvent(userB.accessToken, eventRow());

    // Act: A tries to put their guest on B's event (e.g. to appear in B's headcount).
    const response = await api.insert('invitations', userA.accessToken, {
      event_id: eventOfB.id,
      guest_id: guestOfA.id,
    });

    // Assert 1: refused by the "same owner" link: (A, B's event) doesn't exist in events.
    expect(response.status()).toBe(409);
    expect(await response.json()).toMatchObject({ code: LINK_REFUSED });

    // Assert 2: B's event has no invitations.
    expect(await (await api.select('invitations', userB.accessToken)).json()).toEqual([]);
  });

  test('NFR-01 user A cannot invite user B guest to their own event @security @regression', async ({
    api,
    userA,
    userB,
  }) => {
    // Arrange: A has an event; B has a guest (A somehow learned its id).
    const eventOfA = await api.createEvent(userA.accessToken, eventRow());
    const guestOfB = await api.createGuest(userB.accessToken, guestRow());

    // Act: A tries to pull B's guest into A's event (e.g. to read their RSVP later).
    const response = await api.insert('invitations', userA.accessToken, {
      event_id: eventOfA.id,
      guest_id: guestOfB.id,
    });

    // Assert: refused by the "same owner" link, and A has no invitations.
    expect(response.status()).toBe(409);
    expect(await response.json()).toMatchObject({ code: LINK_REFUSED });
    expect(await (await api.select('invitations', userA.accessToken)).json()).toEqual([]);
  });

  test('NFR-01 save_guest refuses user B event and saves nothing at all @security @regression', async ({
    api,
    userA,
    userB,
  }) => {
    // Arrange: A has an event; B has an event.
    const eventOfA = await api.createEvent(userA.accessToken, eventRow());
    const eventOfB = await api.createEvent(userB.accessToken, eventRow());

    // Act: A adds a new guest through save_guest, ticking A's event AND B's event.
    const response = await api.rpc(
      'save_guest',
      userA.accessToken,
      saveGuestArgs({ p_event_ids: [eventOfA.id, eventOfB.id] }),
    );

    // Assert 1: refused by the "same owner" link.
    expect(response.ok()).toBe(false);
    expect(await response.json()).toMatchObject({ code: LINK_REFUSED });

    // Assert 2: all or nothing: not even the guest itself was saved, and nobody has invitations.
    expect(await (await api.select('guests', userA.accessToken)).json()).toEqual([]);
    expect(await (await api.select('invitations', userA.accessToken)).json()).toEqual([]);
    expect(await (await api.select('invitations', userB.accessToken)).json()).toEqual([]);
  });

  test('NFR-01 user A cannot set the owner of an invitation or change one @security @regression', async ({
    api,
    userA,
    userB,
  }) => {
    // Arrange: A has a guest invited to an event, and a second event.
    const event = await api.createEvent(userA.accessToken, eventRow());
    const otherEvent = await api.createEvent(userA.accessToken, eventRow());
    const guest = await api.createGuest(userA.accessToken, guestRow());
    const invitation = await api.inviteGuest(userA.accessToken, guest.id, event.id);

    // Act 1: A tries to add an invitation that says B owns it.
    const planted = await api.insert('invitations', userA.accessToken, {
      event_id: otherEvent.id,
      guest_id: guest.id,
      owner_id: userB.id,
    });

    // Assert 1: refused: owner_id can't be filled in (column grant).
    expect(planted.status()).toBe(403);
    expect(await planted.json()).toMatchObject({ code: PERMISSION_DENIED });

    // Act 2: A tries to CHANGE an invitation (its owner, or which event it is for).
    const moveOwner = await api.update(
      'invitations',
      userA.accessToken,
      { id: `eq.${invitation.id}` },
      { owner_id: userB.id },
    );
    const moveEvent = await api.update(
      'invitations',
      userA.accessToken,
      { id: `eq.${invitation.id}` },
      { event_id: otherEvent.id },
    );

    // Assert 2: both refused: invitations can't be changed at all (no update grant).
    expect(moveOwner.status()).toBe(403);
    expect(await moveOwner.json()).toMatchObject({ code: PERMISSION_DENIED });
    expect(moveEvent.status()).toBe(403);

    // Assert 3: the invitation is exactly as it was.
    const check = await api.select('invitations', userA.accessToken);
    expect(await check.json()).toMatchObject([
      { id: invitation.id, owner_id: userA.id, event_id: event.id },
    ]);
  });

  test('NFR-01 a visitor who is not logged in cannot use the invitations table @security @regression', async ({
    api,
    userB,
  }) => {
    // Arrange: B has a guest invited to an event.
    const eventOfB = await api.createEvent(userB.accessToken, eventRow());
    const guestOfB = await api.createGuest(userB.accessToken, guestRow());
    const invitationOfB = await api.inviteGuest(userB.accessToken, guestOfB.id, eventOfB.id);

    // Act + Assert: read, add and delete as "anon" are all refused (401 = "not logged in").
    const read = await api.select('invitations', null, { id: `eq.${invitationOfB.id}` });
    expect(read.status()).toBe(401);
    expect(await read.json()).toMatchObject({ code: PERMISSION_DENIED });

    const insert = await api.insert('invitations', null, {
      event_id: eventOfB.id,
      guest_id: guestOfB.id,
    });
    expect(insert.status()).toBe(401);

    const remove = await api.remove('invitations', null, { id: `eq.${invitationOfB.id}` });
    expect(remove.status()).toBe(401);

    // And B's invitation is still there.
    expect(await (await api.select('invitations', userB.accessToken)).json()).toHaveLength(1);
  });
});

test.describe('bulk event tags: access control (F3b, FR-10-AC2)', () => {
  test('NFR-01 invite_guests cannot tag user B guests or use user B event @security @regression', async ({
    api,
    userA,
    userB,
  }) => {
    // Arrange: each user has an event and a guest.
    const eventOfA = await api.createEvent(userA.accessToken, eventRow());
    const guestOfA = await api.createGuest(userA.accessToken, guestRow());
    const eventOfB = await api.createEvent(userB.accessToken, eventRow());
    const guestOfB = await api.createGuest(userB.accessToken, guestRow());

    // Act 1: A invites B's guest to A's own event.
    const theirGuest = await api.rpc('invite_guests', userA.accessToken, {
      p_guest_ids: [guestOfB.id],
      p_event_id: eventOfA.id,
    });

    // Assert 1: nothing invited: B's guest is invisible to A, so it is skipped.
    expect(theirGuest.status()).toBe(200);
    expect(await theirGuest.json()).toBe(0);

    // Act 2: A invites A's own guest to B's event.
    const theirEvent = await api.rpc('invite_guests', userA.accessToken, {
      p_guest_ids: [guestOfA.id],
      p_event_id: eventOfB.id,
    });

    // Assert 2: refused by the "same owner" link rule.
    expect(theirEvent.ok()).toBe(false);
    expect(await theirEvent.json()).toMatchObject({ code: LINK_REFUSED });

    // Assert 3: no invitation exists in either account.
    expect(await (await api.select('invitations', userA.accessToken)).json()).toEqual([]);
    expect(await (await api.select('invitations', userB.accessToken)).json()).toEqual([]);
  });

  test('NFR-01 uninvite_guests cannot remove user B invitations @security @regression', async ({
    api,
    userA,
    userB,
  }) => {
    // Arrange: B's guest is invited to B's event.
    const eventOfB = await api.createEvent(userB.accessToken, eventRow());
    const guestOfB = await api.createGuest(userB.accessToken, guestRow());
    await api.inviteGuest(userB.accessToken, guestOfB.id, eventOfB.id);

    // Act: A tries to remove that tag in bulk, knowing both ids.
    const response = await api.rpc('uninvite_guests', userA.accessToken, {
      p_guest_ids: [guestOfB.id],
      p_event_id: eventOfB.id,
    });

    // Assert: nothing removed; B's invitation is still there.
    expect(response.status()).toBe(200);
    expect(await response.json()).toBe(0);
    expect(await (await api.select('invitations', userB.accessToken)).json()).toHaveLength(1);
  });

  test('NFR-01 a visitor who is not logged in cannot call invite_guests or uninvite_guests @security @regression', async ({
    api,
    userB,
  }) => {
    // Arrange: B's guest is invited to B's event.
    const eventOfB = await api.createEvent(userB.accessToken, eventRow());
    const guestOfB = await api.createGuest(userB.accessToken, guestRow());
    await api.inviteGuest(userB.accessToken, guestOfB.id, eventOfB.id);
    const args = { p_guest_ids: [guestOfB.id], p_event_id: eventOfB.id };

    // Act + Assert: both refused outright (401 = "you are not logged in").
    for (const name of ['invite_guests', 'uninvite_guests']) {
      const response = await api.rpc(name, null, args);
      expect(response.status(), name).toBe(401);
      expect(await response.json()).toMatchObject({ code: PERMISSION_DENIED });
    }

    // And B's invitation is untouched.
    expect(await (await api.select('invitations', userB.accessToken)).json()).toHaveLength(1);
  });
});

test.describe('import: access control (F4a and F4b, issue #5)', () => {
  test('NFR-01 import_guests refuses user B event and saves nothing at all @security @regression', async ({
    api,
    userA,
    userB,
  }) => {
    // Arrange: A has an event and a guest (for a merge); B has an event.
    const eventOfA = await api.createEvent(userA.accessToken, eventRow());
    const eventOfB = await api.createEvent(userB.accessToken, eventRow());
    const guestOfA = await api.createGuest(userA.accessToken, guestRow());

    // Act: A imports a new guest and a merge, ticking A's event AND B's event (B's event id
    // copied from somewhere).
    const response = await api.rpc(
      'import_guests',
      userA.accessToken,
      importGuestsArgs({
        p_new_guests: [importRow()],
        p_merges: [{ guest_id: guestOfA.id, email: null }],
        p_event_ids: [eventOfA.id, eventOfB.id],
      }),
    );

    // Assert 1: refused by the "same owner" link.
    expect(response.ok()).toBe(false);
    expect(await response.json()).toMatchObject({ code: LINK_REFUSED });

    // Assert 2: all or nothing: A still has only the one guest, and nobody has invitations.
    expect(await (await api.select('guests', userA.accessToken)).json()).toHaveLength(1);
    expect(await (await api.select('invitations', userA.accessToken)).json()).toEqual([]);
    expect(await (await api.select('invitations', userB.accessToken)).json()).toEqual([]);
  });

  test("NFR-01 import_guests refuses user B event in a row's own events (F4b file column) @security @regression", async ({
    api,
    userA,
    userB,
  }) => {
    // Arrange: A has a guest (for a merge); B has an event.
    const eventOfB = await api.createEvent(userB.accessToken, eventRow());
    const guestOfA = await api.createGuest(userA.accessToken, guestRow());

    // Act 1: A imports a new row whose own event column holds B's event id.
    const viaNewRow = await api.rpc(
      'import_guests',
      userA.accessToken,
      importGuestsArgs({ p_new_guests: [importRow({ event_ids: [eventOfB.id] })] }),
    );
    // Act 2: A merges a row into A's own guest, with B's event as the row's own event.
    const viaMerge = await api.rpc(
      'import_guests',
      userA.accessToken,
      importGuestsArgs({
        p_merges: [{ guest_id: guestOfA.id, email: null, event_ids: [eventOfB.id] }],
      }),
    );

    // Assert 1: both refused by the "same owner" link.
    for (const response of [viaNewRow, viaMerge]) {
      expect(response.ok()).toBe(false);
      expect(await response.json()).toMatchObject({ code: LINK_REFUSED });
    }

    // Assert 2: nothing saved: A still has only the one guest; nobody has invitations.
    expect(await (await api.select('guests', userA.accessToken)).json()).toHaveLength(1);
    expect(await (await api.select('invitations', userA.accessToken)).json()).toEqual([]);
    expect(await (await api.select('invitations', userB.accessToken)).json()).toEqual([]);
  });
});
