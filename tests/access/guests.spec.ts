// guests.spec.ts: access-control tests for the "guests" table and the save_guest() function
// (NFR-01, security rule 2).
//
// The rule being proven: a user can see and change ONLY their own guests.
// User A must NOT be able to read, add, change or delete user B's guests (directly, or through
// save_guest), and a visitor who is not logged in ("anon") must not reach them at all.
//
// How: these tests call the database API directly (like RestAssured), the same way a curious or
// malicious user could with the app's public key. The browser is not involved.
//
// Reminder of what the database allows (see supabase/migrations/..._create_guests.sql):
//   - logged-in users: SELECT, INSERT and UPDATE of full_name / phone_e164 / email only (never
//     owner_id or id), and DELETE. The row-level policies limit all four to owner_id = auth.uid().
//   - save_guest(), set_guests_greeting() (F3b) and import_guests() (F4a) run with the caller's
//     own rights, so the same rules apply inside them.
//   - anon: nothing (no table rights, may not call any of these functions).

import { test, expect } from '../fixtures';
import { guestRow, importGuestsArgs, importRow, saveGuestArgs } from '../fixtures/data/guests';

// PostgreSQL's error code for "permission denied" (no grant for this action or column).
const PERMISSION_DENIED = '42501';
// save_guest's error code for "that guest is not one of yours" (see the migration).
const GUEST_NOT_FOUND = 'P0002';

test.describe('guests table: access control', () => {
  test('NFR-01 user A can create, read, update and delete their own guest @security @regression', async ({
    api,
    userA,
  }) => {
    // This "happy path" proves the set-up works, so the "denied" results below really come from
    // the security rules and not from a broken table.

    // Act 1: A adds a guest WITHOUT saying who owns it.
    const created = await api.insert('guests', userA.accessToken, guestRow());

    // Assert 1: saved, and the database made A the owner by itself.
    expect(created.status()).toBe(201);
    const [guest] = (await created.json()) as { id: string; owner_id: string }[];
    expect(guest?.owner_id).toBe(userA.id);
    const guestId = guest?.id ?? '';

    // Act 2 + Assert 2: A reads it back.
    const read = await api.select('guests', userA.accessToken, { id: `eq.${guestId}` });
    expect(await read.json()).toHaveLength(1);

    // Act 3 + Assert 3: A changes the name.
    const update = await api.update(
      'guests',
      userA.accessToken,
      { id: `eq.${guestId}` },
      { full_name: 'Kamala Perera' },
    );
    expect(update.status()).toBe(200);
    expect(await update.json()).toMatchObject([{ id: guestId, full_name: 'Kamala Perera' }]);

    // Act 4 + Assert 4: A deletes it, and it is gone.
    const remove = await api.remove('guests', userA.accessToken, { id: `eq.${guestId}` });
    expect(remove.status()).toBe(200);
    expect(await remove.json()).toHaveLength(1);
    const after = await api.select('guests', userA.accessToken, { id: `eq.${guestId}` });
    expect(await after.json()).toEqual([]);
  });

  test('NFR-01 user A cannot read user B guests @security @regression', async ({
    api,
    userA,
    userB,
  }) => {
    // Arrange: each user has one guest.
    const guestOfA = await api.createGuest(userA.accessToken, guestRow());
    const guestOfB = await api.createGuest(userB.accessToken, guestRow());

    // Act 1: A asks for B's guest by its exact id.
    const byId = await api.select('guests', userA.accessToken, { id: `eq.${guestOfB.id}` });

    // Assert 1: the request "works" but returns NOTHING: the policy hides B's row.
    expect(byId.status()).toBe(200);
    expect(await byId.json()).toEqual([]);

    // Act 2: A asks for ALL guests, and for everything owned by B.
    const all = await api.select('guests', userA.accessToken);
    const ownedByB = await api.select('guests', userA.accessToken, {
      owner_id: `eq.${userB.id}`,
    });

    // Assert 2: only A's own guest comes back; asking for B's rows gives nothing.
    const ids = ((await all.json()) as { id: string }[]).map((row) => row.id);
    expect(ids).toEqual([guestOfA.id]);
    expect(await ownedByB.json()).toEqual([]);
  });

  test('NFR-01 user A cannot update user B guest @security @regression', async ({
    api,
    userA,
    userB,
  }) => {
    // Arrange: B has a guest.
    const guestOfB = await api.createGuest(userB.accessToken, guestRow({ full_name: 'B guest' }));

    // Act: A tries to rename it and change the phone number (e.g. to redirect B's invitation).
    const response = await api.update(
      'guests',
      userA.accessToken,
      { id: `eq.${guestOfB.id}` },
      { full_name: 'Hacked', phone_e164: '+94770000000' },
    );

    // Assert 1: no rows were changed (B's row is invisible to A).
    expect(response.status()).toBe(200);
    expect(await response.json()).toEqual([]);

    // Assert 2: B reads their guest: untouched.
    const check = await api.select('guests', userB.accessToken, { id: `eq.${guestOfB.id}` });
    expect(await check.json()).toMatchObject([
      { full_name: 'B guest', phone_e164: '+94771234567' },
    ]);
  });

  test('NFR-01 user A cannot change user B guest through save_guest @security @regression', async ({
    api,
    userA,
    userB,
  }) => {
    // Arrange: B has a guest.
    const guestOfB = await api.createGuest(userB.accessToken, guestRow({ full_name: 'B guest' }));

    // Act: A calls save_guest with B's guest id (the app's "edit guest" path).
    const response = await api.rpc(
      'save_guest',
      userA.accessToken,
      saveGuestArgs({ p_guest_id: guestOfB.id, p_full_name: 'Hacked' }),
    );

    // Assert 1: refused with "guest not found" (exactly what a wrong id gives, so A can't even
    // tell that B's guest exists).
    expect(response.ok()).toBe(false);
    expect(await response.json()).toMatchObject({ code: GUEST_NOT_FOUND });

    // Assert 2: B's guest is untouched, and A got no guest out of it.
    const check = await api.select('guests', userB.accessToken, { id: `eq.${guestOfB.id}` });
    expect(await check.json()).toMatchObject([{ full_name: 'B guest' }]);
    expect(await (await api.select('guests', userA.accessToken)).json()).toEqual([]);
  });

  test('NFR-01 user A cannot delete user B guest @security @regression', async ({
    api,
    userA,
    userB,
  }) => {
    // Arrange: B has a guest.
    const guestOfB = await api.createGuest(userB.accessToken, guestRow());

    // Act: A tries to delete it.
    const response = await api.remove('guests', userA.accessToken, { id: `eq.${guestOfB.id}` });

    // Assert 1: nothing was deleted.
    expect(response.status()).toBe(200);
    expect(await response.json()).toEqual([]);

    // Assert 2: B's guest is still there.
    const check = await api.select('guests', userB.accessToken, { id: `eq.${guestOfB.id}` });
    expect(await check.json()).toHaveLength(1);
  });

  test('NFR-01 user A cannot create a guest owned by user B @security @regression', async ({
    api,
    userA,
    userB,
  }) => {
    // Act: A tries to add a guest and say that B owns it (planting data in B's account).
    const response = await api.insert('guests', userA.accessToken, {
      ...guestRow(),
      owner_id: userB.id,
    });

    // Assert 1: refused. Users may not fill in owner_id at all (column grant).
    expect(response.status()).toBe(403);
    expect(await response.json()).toMatchObject({ code: PERMISSION_DENIED });

    // Assert 2: B still has no guests.
    expect(await (await api.select('guests', userB.accessToken)).json()).toEqual([]);
  });

  test('NFR-01 user A cannot move their own guest to user B @security @regression', async ({
    api,
    userA,
    userB,
  }) => {
    // Arrange: A has a guest.
    const guestOfA = await api.createGuest(userA.accessToken, guestRow());

    // Act: A tries to change the owner of their own guest to B.
    const response = await api.update(
      'guests',
      userA.accessToken,
      { id: `eq.${guestOfA.id}` },
      { owner_id: userB.id },
    );

    // Assert 1: refused: owner_id can never be changed (column grant).
    expect(response.status()).toBe(403);
    expect(await response.json()).toMatchObject({ code: PERMISSION_DENIED });

    // Assert 2: the guest still belongs to A, and B sees nothing.
    const check = await api.select('guests', userA.accessToken, { id: `eq.${guestOfA.id}` });
    expect(await check.json()).toMatchObject([{ owner_id: userA.id }]);
    expect(await (await api.select('guests', userB.accessToken)).json()).toEqual([]);
  });

  test('NFR-01 a visitor who is not logged in cannot use the guests table or save_guest @security @regression', async ({
    api,
    userB,
  }) => {
    // Arrange: B has a guest (so there IS something a visitor could try to read).
    const guestOfB = await api.createGuest(userB.accessToken, guestRow());

    // Act + Assert: "null" = no logged-in pass, so the database treats the caller as "anon".
    // Read, add, change and delete are all refused (401 = "you are not logged in").
    const read = await api.select('guests', null, { id: `eq.${guestOfB.id}` });
    expect(read.status()).toBe(401);
    expect(await read.json()).toMatchObject({ code: PERMISSION_DENIED });

    expect((await api.insert('guests', null, guestRow())).status()).toBe(401);
    expect(
      (
        await api.update('guests', null, { id: `eq.${guestOfB.id}` }, { full_name: 'Hacked' })
      ).status(),
    ).toBe(401);
    expect((await api.remove('guests', null, { id: `eq.${guestOfB.id}` })).status()).toBe(401);

    // save_guest: a visitor may not call it at all (neither to add nor to change a guest).
    const addThroughFunction = await api.rpc('save_guest', null, saveGuestArgs());
    expect(addThroughFunction.status()).toBe(401);
    expect(await addThroughFunction.json()).toMatchObject({ code: PERMISSION_DENIED });
    const changeThroughFunction = await api.rpc(
      'save_guest',
      null,
      saveGuestArgs({ p_guest_id: guestOfB.id, p_full_name: 'Hacked' }),
    );
    expect(changeThroughFunction.status()).toBe(401);

    // And B's guest is unchanged.
    const check = await api.select('guests', userB.accessToken, { id: `eq.${guestOfB.id}` });
    expect(await check.json()).toMatchObject([{ full_name: guestOfB.full_name }]);
  });
});

test.describe('bulk greeting: access control (F3b, FR-11-AC1)', () => {
  test('NFR-01 set_guests_greeting cannot change user B guests @security @regression', async ({
    api,
    userA,
    userB,
  }) => {
    // Arrange: B has a guest greeted "you".
    const guestOfB = await api.createGuest(userB.accessToken, guestRow());

    // Act: A tries to change that guest's greeting in bulk, knowing its id.
    const response = await api.rpc('set_guests_greeting', userA.accessToken, {
      p_guest_ids: [guestOfB.id],
      p_greeting: 'family',
    });

    // Assert: nobody changed; B's guest is still "you".
    expect(response.status()).toBe(200);
    expect(await response.json()).toBe(0);
    const check = await api.select('guests', userB.accessToken, { id: `eq.${guestOfB.id}` });
    expect(await check.json()).toMatchObject([{ greeting: 'you' }]);
  });

  test('NFR-01 a visitor who is not logged in cannot call set_guests_greeting @security @regression', async ({
    api,
    userB,
  }) => {
    // Arrange: B has a guest greeted "you".
    const guestOfB = await api.createGuest(userB.accessToken, guestRow());

    // Act: a visitor tries the bulk greeting.
    const response = await api.rpc('set_guests_greeting', null, {
      p_guest_ids: [guestOfB.id],
      p_greeting: 'family',
    });

    // Assert: refused outright, and B's guest is unchanged.
    expect(response.status()).toBe(401);
    expect(await response.json()).toMatchObject({ code: PERMISSION_DENIED });
    const check = await api.select('guests', userB.accessToken, { id: `eq.${guestOfB.id}` });
    expect(await check.json()).toMatchObject([{ greeting: 'you' }]);
  });
});

test.describe('import: access control (F4a, issue #5)', () => {
  test('NFR-01 import_guests cannot merge into user B guest, and saves nothing @security @regression', async ({
    api,
    userA,
    userB,
  }) => {
    // Arrange: B has a guest with no email.
    const guestOfB = await api.createGuest(userB.accessToken, guestRow({ email: null }));

    // Act: A imports one new guest plus a merge into B's guest (id copied from somewhere),
    // trying to fill in its email.
    const response = await api.rpc(
      'import_guests',
      userA.accessToken,
      importGuestsArgs({
        p_new_guests: [importRow()],
        p_merges: [{ guest_id: guestOfB.id, email: 'hacked@example.test' }],
      }),
    );

    // Assert 1: refused with "guest not found" (the same as a made-up id, so A can't even tell
    // that B's guest exists).
    expect(response.ok()).toBe(false);
    expect(await response.json()).toMatchObject({ code: GUEST_NOT_FOUND });

    // Assert 2: B's guest is untouched, and A's new guest was not saved either.
    const check = await api.select('guests', userB.accessToken, { id: `eq.${guestOfB.id}` });
    expect(await check.json()).toMatchObject([{ email: null }]);
    expect(await (await api.select('guests', userA.accessToken)).json()).toEqual([]);
  });

  test('NFR-01 import_guests cannot create a guest owned by user B @security @regression', async ({
    api,
    userA,
    userB,
  }) => {
    // Act: A imports a row that also carries B's user id as "owner_id".
    const response = await api.rpc('import_guests', userA.accessToken, {
      ...importGuestsArgs(),
      p_new_guests: [{ ...importRow({ full_name: 'Sneaky' }), owner_id: userB.id }],
    });

    // Assert: the extra field is ignored: the guest is A's, and B sees no guest.
    expect(await response.json()).toEqual({ added: 1, merged: 0 });
    expect(await (await api.select('guests', userA.accessToken)).json()).toMatchObject([
      { full_name: 'Sneaky', owner_id: userA.id },
    ]);
    expect(await (await api.select('guests', userB.accessToken)).json()).toEqual([]);
  });

  test('NFR-01 a visitor who is not logged in cannot call import_guests @security @regression', async ({
    api,
    userB,
  }) => {
    // Arrange: B has a guest with no email.
    const guestOfB = await api.createGuest(userB.accessToken, guestRow({ email: null }));

    // Act: a visitor tries an import with a new guest and a merge into B's guest.
    const response = await api.rpc(
      'import_guests',
      null,
      importGuestsArgs({
        p_new_guests: [importRow()],
        p_merges: [{ guest_id: guestOfB.id, email: 'hacked@example.test' }],
      }),
    );

    // Assert: refused outright, and B's guest is unchanged.
    expect(response.status()).toBe(401);
    expect(await response.json()).toMatchObject({ code: PERMISSION_DENIED });
    const check = await api.select('guests', userB.accessToken, { id: `eq.${guestOfB.id}` });
    expect(await check.json()).toMatchObject([{ email: null }]);
  });
});
