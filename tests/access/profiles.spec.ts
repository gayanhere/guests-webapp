// profiles.spec.ts: access-control tests for the "profiles" table (NFR-01, security rule 2).
//
// The rule being proven: a user can see and change ONLY their own profile.
// User A must NOT be able to read, add, change or delete user B's profile,
// and a visitor who is not logged in ("anon") must not reach the table at all.
//
// How: these tests call the database API directly (like RestAssured), the same way a
// curious or malicious user could with the app's public key. The browser is not involved.
//
// Reminder of what the database allows (see supabase/migrations/..._create_profiles.sql):
//   - logged-in users: SELECT, and UPDATE of display_name + preferred_language only,
//     and the row-level policies limit both to their own row (id = auth.uid()).
//   - nobody gets INSERT or DELETE (profiles are created/deleted with the account).
//   - anon: nothing.

import { test, expect } from '../fixtures';

// PostgreSQL's error code for "permission denied" (no grant for this action).
const PERMISSION_DENIED = '42501';

test.describe('profiles table: access control', () => {
  test('NFR-01 user A can read and update their own profile @security @regression', async ({
    api,
    userA,
  }) => {
    // Arrange: user A exists (the fixture created them; the database made their profile).

    // Act 1: A reads their own profile.
    const read = await api.select('profiles', userA.accessToken, { id: `eq.${userA.id}` });

    // Assert 1: exactly one row, theirs, with the default language.
    expect(read.status()).toBe(200);
    const rows = (await read.json()) as { id: string; preferred_language: string }[];
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ id: userA.id, preferred_language: 'en' });

    // Act 2: A changes their own name and language.
    const update = await api.update(
      'profiles',
      userA.accessToken,
      { id: `eq.${userA.id}` },
      { display_name: 'Nimal & Kumari', preferred_language: 'si' },
    );

    // Assert 2: the change worked (1 row changed). This proves the "denied" results below
    // come from the security rules, not from a broken setup.
    expect(update.status()).toBe(200);
    expect(await update.json()).toMatchObject([
      { id: userA.id, display_name: 'Nimal & Kumari', preferred_language: 'si' },
    ]);
  });

  test('NFR-01 user A cannot read user B profile @security @regression', async ({
    api,
    userA,
    userB,
  }) => {
    // Act: A asks for B's profile by B's id.
    const response = await api.select('profiles', userA.accessToken, { id: `eq.${userB.id}` });

    // Assert: the request "works" but returns NOTHING: the row-level policy hides B's row.
    expect(response.status()).toBe(200);
    expect(await response.json()).toEqual([]);

    // And reading the whole table also returns only A's own row.
    const all = await api.select('profiles', userA.accessToken);
    const ids = ((await all.json()) as { id: string }[]).map((row) => row.id);
    expect(ids).toEqual([userA.id]);
  });

  test('NFR-01 user A cannot update user B profile @security @regression', async ({
    api,
    userA,
    userB,
  }) => {
    // Act: A tries to rename B and change B's language.
    const response = await api.update(
      'profiles',
      userA.accessToken,
      { id: `eq.${userB.id}` },
      { display_name: 'Hacked', preferred_language: 'ta' },
    );

    // Assert 1: no rows were changed (the policy makes B's row invisible to A).
    expect(response.status()).toBe(200);
    expect(await response.json()).toEqual([]);

    // Assert 2: B reads their own profile: still untouched.
    const check = await api.select('profiles', userB.accessToken, { id: `eq.${userB.id}` });
    expect(await check.json()).toMatchObject([{ display_name: null, preferred_language: 'en' }]);
  });

  test('NFR-01 user A cannot move their profile onto user B id @security @regression', async ({
    api,
    userA,
    userB,
  }) => {
    // Act: A tries to change the "id" column of their own row to B's id (taking over B's row).
    const response = await api.update(
      'profiles',
      userA.accessToken,
      { id: `eq.${userA.id}` },
      { id: userB.id },
    );

    // Assert: refused. Users may only change display_name and preferred_language (column grant).
    expect(response.status()).toBe(403);
    expect(await response.json()).toMatchObject({ code: PERMISSION_DENIED });
  });

  test('NFR-01 user A cannot insert a profile for user B @security @regression', async ({
    api,
    userA,
    userB,
  }) => {
    // Act: A tries to add a profile row with B's id.
    const response = await api.insert('profiles', userA.accessToken, {
      id: userB.id,
      display_name: 'Fake B',
    });

    // Assert: refused. Nobody may add profiles through the API (only the sign-up trigger can).
    expect(response.status()).toBe(403);
    expect(await response.json()).toMatchObject({ code: PERMISSION_DENIED });
  });

  test('NFR-01 user A cannot delete user B profile @security @regression', async ({
    api,
    userA,
    userB,
  }) => {
    // Act: A tries to delete B's profile.
    const response = await api.remove('profiles', userA.accessToken, { id: `eq.${userB.id}` });

    // Assert 1: refused. Nobody may delete profiles through the API.
    expect(response.status()).toBe(403);
    expect(await response.json()).toMatchObject({ code: PERMISSION_DENIED });

    // Assert 2: B's profile is still there.
    const check = await api.select('profiles', userB.accessToken, { id: `eq.${userB.id}` });
    expect(await check.json()).toHaveLength(1);
  });

  test('NFR-01 a visitor who is not logged in cannot use the profiles table @security @regression', async ({
    api,
    userB,
  }) => {
    // "null" = no logged-in pass: the database treats the caller as "anon".
    // Act + Assert: read, add, change and delete are all refused with "permission denied".
    // (401 = "you are not logged in" is the database API's answer for anon.)
    const read = await api.select('profiles', null, { id: `eq.${userB.id}` });
    expect(read.status()).toBe(401);
    expect(await read.json()).toMatchObject({ code: PERMISSION_DENIED });

    const insert = await api.insert('profiles', null, { id: userB.id });
    expect(insert.status()).toBe(401);

    const update = await api.update(
      'profiles',
      null,
      { id: `eq.${userB.id}` },
      { display_name: 'X' },
    );
    expect(update.status()).toBe(401);

    const remove = await api.remove('profiles', null, { id: `eq.${userB.id}` });
    expect(remove.status()).toBe(401);
  });

  test('NFR-01 the profile language only accepts si, ta or en @security @regression', async ({
    api,
    userA,
  }) => {
    // Act: A tries to save an unsupported language on their own profile.
    const response = await api.update(
      'profiles',
      userA.accessToken,
      { id: `eq.${userA.id}` },
      { preferred_language: 'fr' },
    );

    // Assert: the database refuses it (check constraint, error code 23514).
    expect(response.status()).toBe(400);
    expect(await response.json()).toMatchObject({ code: '23514' });
  });
});
