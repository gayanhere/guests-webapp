// events.spec.ts: access-control tests for the "events" table (NFR-01, security rule 2).
//
// The rule being proven: a user can see and change ONLY their own events.
// User A must NOT be able to read, add, change or delete user B's events, and a visitor who is
// not logged in ("anon") must not reach the table at all.
//
// How: these tests call the database API directly (like RestAssured), the same way a curious or
// malicious user could with the app's public key. The browser is not involved.
//
// Reminder of what the database allows (see supabase/migrations/..._create_events.sql):
//   - logged-in users: SELECT, INSERT and UPDATE of the event's own fields (never owner_id, id
//     or the dates), and DELETE. The row-level policies limit all four to owner_id = auth.uid().
//   - owner_id is filled in by the database from the login.
//   - anon: nothing.

import { test, expect } from '../fixtures';
import { eventRow } from '../fixtures/data/events';

// PostgreSQL's error code for "permission denied" (no grant for this action or column).
const PERMISSION_DENIED = '42501';

test.describe('events table: access control', () => {
  test('NFR-01 user A can create, read, update and delete their own event @security @regression', async ({
    api,
    userA,
  }) => {
    // This "happy path" proves the set-up works, so the "denied" results below really come from
    // the security rules and not from a broken table.

    // Act 1: A creates an event WITHOUT saying who owns it.
    const created = await api.insert('events', userA.accessToken, eventRow());

    // Assert 1: saved, and the database made A the owner by itself.
    expect(created.status()).toBe(201);
    const rows = (await created.json()) as { id: string; owner_id: string }[];
    expect(rows).toHaveLength(1);
    const event = rows[0] as { id: string; owner_id: string };
    expect(event.owner_id).toBe(userA.id);

    // Act 2 + Assert 2: A reads it back.
    const read = await api.select('events', userA.accessToken, { id: `eq.${event.id}` });
    expect(await read.json()).toHaveLength(1);

    // Act 3 + Assert 3: A changes the title.
    const update = await api.update(
      'events',
      userA.accessToken,
      { id: `eq.${event.id}` },
      { title: 'Homecoming at Kandy' },
    );
    expect(update.status()).toBe(200);
    expect(await update.json()).toMatchObject([{ id: event.id, title: 'Homecoming at Kandy' }]);

    // Act 4 + Assert 4: A deletes it, and it is gone.
    const remove = await api.remove('events', userA.accessToken, { id: `eq.${event.id}` });
    expect(remove.status()).toBe(200);
    expect(await remove.json()).toHaveLength(1);
    const after = await api.select('events', userA.accessToken, { id: `eq.${event.id}` });
    expect(await after.json()).toEqual([]);
  });

  test('NFR-01 user A cannot read user B events @security @regression', async ({
    api,
    userA,
    userB,
  }) => {
    // Arrange: each user has one event.
    const eventOfA = await api.createEvent(userA.accessToken, eventRow());
    const eventOfB = await api.createEvent(userB.accessToken, eventRow());

    // Act 1: A asks for B's event by its exact id.
    const byId = await api.select('events', userA.accessToken, { id: `eq.${eventOfB.id}` });

    // Assert 1: the request "works" but returns NOTHING: the policy hides B's row.
    expect(byId.status()).toBe(200);
    expect(await byId.json()).toEqual([]);

    // Act 2: A asks for ALL events, and for everything owned by B.
    const all = await api.select('events', userA.accessToken);
    const ownedByB = await api.select('events', userA.accessToken, {
      owner_id: `eq.${userB.id}`,
    });

    // Assert 2: only A's own event comes back; asking for B's rows gives nothing.
    const ids = ((await all.json()) as { id: string }[]).map((row) => row.id);
    expect(ids).toEqual([eventOfA.id]);
    expect(await ownedByB.json()).toEqual([]);
  });

  test('NFR-01 user A cannot update user B event @security @regression', async ({
    api,
    userA,
    userB,
  }) => {
    // Arrange: B has an event.
    const eventOfB = await api.createEvent(userB.accessToken, eventRow({ title: 'B wedding' }));

    // Act: A tries to rename it and move it to another venue.
    const response = await api.update(
      'events',
      userA.accessToken,
      { id: `eq.${eventOfB.id}` },
      { title: 'Hacked', venue_name: 'Somewhere else' },
    );

    // Assert 1: no rows were changed (B's row is invisible to A).
    expect(response.status()).toBe(200);
    expect(await response.json()).toEqual([]);

    // Assert 2: B reads their event: untouched.
    const check = await api.select('events', userB.accessToken, { id: `eq.${eventOfB.id}` });
    expect(await check.json()).toMatchObject([
      { title: 'B wedding', venue_name: 'Galle Face Hotel' },
    ]);
  });

  test('NFR-01 user A cannot delete user B event @security @regression', async ({
    api,
    userA,
    userB,
  }) => {
    // Arrange: B has an event.
    const eventOfB = await api.createEvent(userB.accessToken, eventRow());

    // Act: A tries to delete it.
    const response = await api.remove('events', userA.accessToken, { id: `eq.${eventOfB.id}` });

    // Assert 1: nothing was deleted.
    expect(response.status()).toBe(200);
    expect(await response.json()).toEqual([]);

    // Assert 2: B's event is still there.
    const check = await api.select('events', userB.accessToken, { id: `eq.${eventOfB.id}` });
    expect(await check.json()).toHaveLength(1);
  });

  test('NFR-01 user A cannot create an event owned by user B @security @regression', async ({
    api,
    userA,
    userB,
  }) => {
    // Act: A tries to add an event and say that B owns it (planting data in B's account).
    const response = await api.insert('events', userA.accessToken, {
      ...eventRow(),
      owner_id: userB.id,
    });

    // Assert 1: refused. Users may not fill in owner_id at all (column grant): it always comes
    // from the login.
    expect(response.status()).toBe(403);
    expect(await response.json()).toMatchObject({ code: PERMISSION_DENIED });

    // Assert 2: B still has no events.
    const check = await api.select('events', userB.accessToken);
    expect(await check.json()).toEqual([]);
  });

  test('NFR-01 user A cannot move their own event to user B @security @regression', async ({
    api,
    userA,
    userB,
  }) => {
    // Arrange: A has an event.
    const eventOfA = await api.createEvent(userA.accessToken, eventRow());

    // Act: A tries to change the owner of their own event to B.
    const response = await api.update(
      'events',
      userA.accessToken,
      { id: `eq.${eventOfA.id}` },
      { owner_id: userB.id },
    );

    // Assert 1: refused: owner_id can never be changed (column grant).
    expect(response.status()).toBe(403);
    expect(await response.json()).toMatchObject({ code: PERMISSION_DENIED });

    // Assert 2: the event still belongs to A, and B sees nothing.
    const check = await api.select('events', userA.accessToken, { id: `eq.${eventOfA.id}` });
    expect(await check.json()).toMatchObject([{ owner_id: userA.id }]);
    expect(await (await api.select('events', userB.accessToken)).json()).toEqual([]);
  });

  test('NFR-01 a visitor who is not logged in cannot use the events table @security @regression', async ({
    api,
    userB,
  }) => {
    // Arrange: B has an event (so there IS something a visitor could try to read).
    const eventOfB = await api.createEvent(userB.accessToken, eventRow());

    // Act + Assert: "null" = no logged-in pass, so the database treats the caller as "anon".
    // Read, add, change and delete are all refused (401 = "you are not logged in").
    const read = await api.select('events', null, { id: `eq.${eventOfB.id}` });
    expect(read.status()).toBe(401);
    expect(await read.json()).toMatchObject({ code: PERMISSION_DENIED });

    const insert = await api.insert('events', null, eventRow());
    expect(insert.status()).toBe(401);

    const update = await api.update(
      'events',
      null,
      { id: `eq.${eventOfB.id}` },
      { title: 'Hacked' },
    );
    expect(update.status()).toBe(401);

    const remove = await api.remove('events', null, { id: `eq.${eventOfB.id}` });
    expect(remove.status()).toBe(401);

    // And B's event is unchanged.
    const check = await api.select('events', userB.accessToken, { id: `eq.${eventOfB.id}` });
    expect(await check.json()).toMatchObject([{ title: eventOfB.title }]);
  });
});
