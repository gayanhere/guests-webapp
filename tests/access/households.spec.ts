// households.spec.ts: access-control tests for the "households" table and the save_household()
// function (NFR-01, security rule 2).
//
// The rule being proven: a user can see and change ONLY their own households.
// User A must NOT be able to read, add, change or delete user B's households (directly, or
// through save_household / save_guest), must not be able to link guests and households across
// the two accounts, and a visitor who is not logged in ("anon") must not reach them at all.
//
// How: these tests call the database API directly (like RestAssured), the same way a curious or
// malicious user could with the app's public key. The browser is not involved.
//
// Reminder of what the database allows (see supabase/migrations/..._households_and_greetings.sql):
//   - logged-in users: SELECT, INSERT and UPDATE of name / main_contact_guest_id only (never
//     owner_id or id), and DELETE. The row-level policies limit all four to owner_id = auth.uid().
//   - guests may only join a household of the SAME owner, and a household's main contact must be
//     a guest of the same owner ("same owner" foreign keys → error 23503 / HTTP 409).
//   - save_household(), save_guest() and import_guests() run with the caller's own rights; an
//     import's household column can only find or create the caller's OWN households (F4b).
//   - anon: nothing (no table rights, may not call the functions).

import { test, expect } from '../fixtures';
import {
  guestRow,
  importGuestsArgs,
  importRow,
  saveGuestArgs,
  saveHouseholdArgs,
} from '../fixtures/data/guests';

// PostgreSQL's error code for "permission denied" (no grant for this action or column).
const PERMISSION_DENIED = '42501';
// "Not one of yours" from save_household (see the migration).
const NOT_FOUND = 'P0002';
// A "same owner" foreign key refused the link (the other account's row doesn't count).
const FOREIGN_KEY = '23503';

test.describe('households table: access control', () => {
  test('NFR-01 user A can create, read, rename and delete their own household @security @regression', async ({
    api,
    userA,
  }) => {
    // This "happy path" proves the set-up works, so the "denied" results below really come from
    // the security rules and not from a broken table.

    // Arrange: A has two guests.
    const sunil = await api.createGuest(userA.accessToken, guestRow());
    const kamala = await api.createGuest(userA.accessToken, guestRow());

    // Act 1: A creates a household of the two (the app's way: save_household).
    const created = await api.rpc(
      'save_household',
      userA.accessToken,
      saveHouseholdArgs([sunil.id, kamala.id]),
    );

    // Assert 1: saved, and the database made A the owner by itself.
    expect(created.status()).toBe(200);
    const householdId = (await created.json()) as string;
    const read = await api.select('households', userA.accessToken, { id: `eq.${householdId}` });
    expect(await read.json()).toMatchObject([
      { owner_id: userA.id, main_contact_guest_id: sunil.id },
    ]);

    // Act 2 + Assert 2: A renames it directly.
    const rename = await api.update(
      'households',
      userA.accessToken,
      { id: `eq.${householdId}` },
      { name: 'Silva family' },
    );
    expect(rename.status()).toBe(200);
    expect(await rename.json()).toMatchObject([{ id: householdId, name: 'Silva family' }]);

    // Act 3 + Assert 3: A deletes it; it is gone, and the two guests stay.
    const remove = await api.remove('households', userA.accessToken, { id: `eq.${householdId}` });
    expect(remove.status()).toBe(200);
    expect(await remove.json()).toHaveLength(1);
    expect(
      await (await api.select('households', userA.accessToken, { id: `eq.${householdId}` })).json(),
    ).toEqual([]);
    expect(await (await api.select('guests', userA.accessToken)).json()).toHaveLength(2);
  });

  test('NFR-01 user A cannot read user B households @security @regression', async ({
    api,
    userA,
    userB,
  }) => {
    // Arrange: each user has a household.
    const guestOfA = await api.createGuest(userA.accessToken, guestRow());
    const guestOfB = await api.createGuest(userB.accessToken, guestRow());
    const householdOfA = await api.createHousehold(userA.accessToken, [guestOfA.id]);
    const householdOfB = await api.createHousehold(userB.accessToken, [guestOfB.id]);

    // Act 1: A asks for B's household by its exact id.
    const byId = await api.select('households', userA.accessToken, { id: `eq.${householdOfB}` });

    // Assert 1: the request "works" but returns NOTHING: the policy hides B's row.
    expect(byId.status()).toBe(200);
    expect(await byId.json()).toEqual([]);

    // Act 2: A asks for ALL households, and for everything owned by B.
    const all = await api.select('households', userA.accessToken);
    const ownedByB = await api.select('households', userA.accessToken, {
      owner_id: `eq.${userB.id}`,
    });

    // Assert 2: only A's own household comes back; asking for B's rows gives nothing.
    expect(((await all.json()) as { id: string }[]).map((row) => row.id)).toEqual([householdOfA]);
    expect(await ownedByB.json()).toEqual([]);
  });

  test('NFR-01 user A cannot rename or take over user B household @security @regression', async ({
    api,
    userA,
    userB,
  }) => {
    // Arrange: B has a household; A has a guest of their own.
    const guestOfB = await api.createGuest(userB.accessToken, guestRow());
    const householdOfB = await api.createHousehold(userB.accessToken, [guestOfB.id], {
      name: 'B family',
    });
    const guestOfA = await api.createGuest(userA.accessToken, guestRow());

    // Act 1: A tries to rename it directly.
    const rename = await api.update(
      'households',
      userA.accessToken,
      { id: `eq.${householdOfB}` },
      { name: 'Hacked' },
    );

    // Assert 1: no rows were changed (B's row is invisible to A).
    expect(rename.status()).toBe(200);
    expect(await rename.json()).toEqual([]);

    // Act 2: A calls save_household with B's household id, to rename it and make A's own guest
    // its only member and main contact.
    const takeOver = await api.rpc(
      'save_household',
      userA.accessToken,
      saveHouseholdArgs([guestOfA.id], { p_household_id: householdOfB, p_name: 'Hacked' }),
    );

    // Assert 2: refused with "not found" (exactly what a wrong id gives).
    expect(takeOver.ok()).toBe(false);
    expect(await takeOver.json()).toMatchObject({ code: NOT_FOUND });

    // Assert 3: B's household is untouched, and B's guest is still its member.
    const check = await api.select('households', userB.accessToken, { id: `eq.${householdOfB}` });
    expect(await check.json()).toMatchObject([
      { name: 'B family', main_contact_guest_id: guestOfB.id },
    ]);
    const member = await api.select('guests', userB.accessToken, { id: `eq.${guestOfB.id}` });
    expect(await member.json()).toMatchObject([{ household_id: householdOfB }]);
  });

  test('NFR-01 user A cannot delete user B household @security @regression', async ({
    api,
    userA,
    userB,
  }) => {
    // Arrange: B has a household.
    const guestOfB = await api.createGuest(userB.accessToken, guestRow());
    const householdOfB = await api.createHousehold(userB.accessToken, [guestOfB.id]);

    // Act: A tries to delete it.
    const response = await api.remove('households', userA.accessToken, {
      id: `eq.${householdOfB}`,
    });

    // Assert 1: nothing was deleted.
    expect(response.status()).toBe(200);
    expect(await response.json()).toEqual([]);

    // Assert 2: B's household is still there, with its member.
    const check = await api.select('households', userB.accessToken, { id: `eq.${householdOfB}` });
    expect(await check.json()).toHaveLength(1);
  });

  test('NFR-01 user A cannot create a household owned by user B @security @regression', async ({
    api,
    userA,
    userB,
  }) => {
    // Arrange: B has a guest (so a household in B's account would have a valid main contact).
    const guestOfB = await api.createGuest(userB.accessToken, guestRow());

    // Act: A tries to add a household and say that B owns it (planting data in B's account).
    const response = await api.insert('households', userA.accessToken, {
      name: 'Planted',
      main_contact_guest_id: guestOfB.id,
      owner_id: userB.id,
    });

    // Assert 1: refused. Users may not fill in owner_id at all (column grant).
    expect(response.status()).toBe(403);
    expect(await response.json()).toMatchObject({ code: PERMISSION_DENIED });

    // Assert 2: B still has no households.
    expect(await (await api.select('households', userB.accessToken)).json()).toEqual([]);
  });

  test('NFR-01 user A cannot put their own guest into user B household @security @regression', async ({
    api,
    userA,
    userB,
  }) => {
    // Arrange: B has a household; A has a guest.
    const guestOfB = await api.createGuest(userB.accessToken, guestRow());
    const householdOfB = await api.createHousehold(userB.accessToken, [guestOfB.id]);
    const guestOfA = await api.createGuest(userA.accessToken, guestRow());

    // Act 1: A changes their own guest's household_id to B's household, directly.
    const direct = await api.update(
      'guests',
      userA.accessToken,
      { id: `eq.${guestOfA.id}` },
      { household_id: householdOfB },
    );

    // Assert 1: refused by the "same owner" foreign key (HTTP 409).
    expect(direct.status()).toBe(409);
    expect(await direct.json()).toMatchObject({ code: FOREIGN_KEY });

    // Act 2: the same through save_guest (the app's "edit guest" path), and as a NEW guest.
    const edit = await api.rpc(
      'save_guest',
      userA.accessToken,
      saveGuestArgs({ p_guest_id: guestOfA.id, p_household_id: householdOfB }),
    );
    const add = await api.rpc(
      'save_guest',
      userA.accessToken,
      saveGuestArgs({ p_household_id: householdOfB }),
    );

    // Assert 2: both refused, nothing saved.
    expect(await edit.json()).toMatchObject({ code: FOREIGN_KEY });
    expect(await add.json()).toMatchObject({ code: FOREIGN_KEY });
    const guestsOfA = (await (await api.select('guests', userA.accessToken)).json()) as {
      household_id: string | null;
    }[];
    expect(guestsOfA).toEqual([expect.objectContaining({ household_id: null })]);

    // Assert 3: B's household still has only B's own guest.
    const members = await api.select('guests', userB.accessToken, {
      household_id: `eq.${householdOfB}`,
    });
    expect(((await members.json()) as { id: string }[]).map((row) => row.id)).toEqual([
      guestOfB.id,
    ]);
  });

  test('NFR-01 user A cannot pull user B guest into their own household @security @regression', async ({
    api,
    userA,
    userB,
  }) => {
    // Arrange: A has a guest; B has a guest in a household of their own.
    const guestOfA = await api.createGuest(userA.accessToken, guestRow());
    const guestOfB = await api.createGuest(userB.accessToken, guestRow());
    const householdOfB = await api.createHousehold(userB.accessToken, [guestOfB.id]);

    // Act 1: A creates a household and lists B's guest as an extra member.
    const extraMember = await api.rpc(
      'save_household',
      userA.accessToken,
      saveHouseholdArgs([guestOfA.id, guestOfB.id], { p_main_contact_id: guestOfA.id }),
    );

    // Assert 1: A's household is saved, but B's guest is invisible to A, so it is NOT added.
    expect(extraMember.status()).toBe(200);
    const householdOfA = (await extraMember.json()) as string;
    const membersOfA = await api.select('guests', userA.accessToken, {
      household_id: `eq.${householdOfA}`,
    });
    expect(((await membersOfA.json()) as { id: string }[]).map((row) => row.id)).toEqual([
      guestOfA.id,
    ]);

    // Act 2: A tries to make B's guest the MAIN CONTACT of a new household.
    const mainContact = await api.rpc(
      'save_household',
      userA.accessToken,
      saveHouseholdArgs([guestOfB.id], { p_main_contact_id: guestOfB.id }),
    );

    // Assert 2: refused by the "main contact is a member (of the same owner)" rule.
    expect(mainContact.ok()).toBe(false);
    expect(await mainContact.json()).toMatchObject({ code: FOREIGN_KEY });

    // Assert 3: B's guest is still in B's own household, untouched.
    const check = await api.select('guests', userB.accessToken, { id: `eq.${guestOfB.id}` });
    expect(await check.json()).toMatchObject([{ household_id: householdOfB, greeting: 'family' }]);
  });

  test('NFR-01 a visitor who is not logged in cannot use the households table or save_household @security @regression', async ({
    api,
    userB,
  }) => {
    // Arrange: B has a household (so there IS something a visitor could try to read).
    const guestOfB = await api.createGuest(userB.accessToken, guestRow());
    const householdOfB = await api.createHousehold(userB.accessToken, [guestOfB.id], {
      name: 'B family',
    });

    // Act + Assert: "null" = no logged-in pass, so the database treats the caller as "anon".
    // Read, add, change and delete are all refused (401 = "you are not logged in").
    const read = await api.select('households', null, { id: `eq.${householdOfB}` });
    expect(read.status()).toBe(401);
    expect(await read.json()).toMatchObject({ code: PERMISSION_DENIED });

    expect(
      (
        await api.insert('households', null, { name: 'X', main_contact_guest_id: guestOfB.id })
      ).status(),
    ).toBe(401);
    expect(
      (
        await api.update('households', null, { id: `eq.${householdOfB}` }, { name: 'Hacked' })
      ).status(),
    ).toBe(401);
    expect((await api.remove('households', null, { id: `eq.${householdOfB}` })).status()).toBe(401);

    // save_household: a visitor may not call it at all.
    const viaFunction = await api.rpc(
      'save_household',
      null,
      saveHouseholdArgs([guestOfB.id], { p_household_id: householdOfB, p_name: 'Hacked' }),
    );
    expect(viaFunction.status()).toBe(401);
    expect(await viaFunction.json()).toMatchObject({ code: PERMISSION_DENIED });

    // And B's household is unchanged.
    const check = await api.select('households', userB.accessToken, { id: `eq.${householdOfB}` });
    expect(await check.json()).toMatchObject([{ name: 'B family' }]);
  });
});

test.describe('import: access control (F4b household column, issue #5)', () => {
  test('NFR-01 import_guests never joins user B household with the same name @security @regression', async ({
    api,
    userA,
    userB,
  }) => {
    // Arrange: B has the "Perera family" household with one member.
    const guestOfB = await api.createGuest(userB.accessToken, guestRow());
    const householdOfB = await api.createHousehold(userB.accessToken, [guestOfB.id], {
      name: 'Perera family',
    });

    // Act: A imports a guest whose household column says "Perera family".
    const response = await api.rpc(
      'import_guests',
      userA.accessToken,
      importGuestsArgs({ p_new_guests: [importRow({ household_name: 'Perera family' })] }),
    );

    // Assert 1: the import works, but A got a NEW household of A's own (B's is invisible to A).
    expect(response.status()).toBe(200);
    const householdsOfA = (await (await api.select('households', userA.accessToken)).json()) as {
      id: string;
      name: string;
    }[];
    expect(householdsOfA).toHaveLength(1);
    expect(householdsOfA[0]?.id).not.toBe(householdOfB);
    expect(householdsOfA[0]?.name).toBe('Perera family');

    // Assert 2: B's household still has only B's own member.
    const membersOfB = await api.select('guests', userB.accessToken, {
      household_id: `eq.${householdOfB}`,
    });
    expect(await membersOfB.json()).toMatchObject([{ id: guestOfB.id }]);
  });
});
