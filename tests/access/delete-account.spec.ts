// delete-account.spec.ts (access control): nobody can delete SOMEONE ELSE's account (FR-04, NFR-01).
//
// The rule being proven: the delete-account Edge Function only ever deletes the account of the
// person whose login pass is sent. User A can't point it at user B, and a visitor who is not
// logged in can't delete anyone.
//
// How the function makes sure (supabase/functions/delete-account/handler.ts): it takes the user
// id ONLY from the login pass, which the login server checks; the request body may contain
// nothing but { "confirm": "DELETE" }, so there is no place to name another user.
//
// Note: this file is not about a table, so the "one access file per table" check (gate 7) does
// not need it. It sits here because it is an access-control test (security rule 2).

import { test, expect } from '../fixtures';
import { eventRow } from '../fixtures/data/events';

test.describe('delete-account function: access control', () => {
  test('NFR-01 user A cannot delete user B account by naming B in the request @security @regression', async ({
    api,
    userA,
    userB,
  }) => {
    // Arrange: B has an event.
    const bEvent = await api.createEvent(userB.accessToken, eventRow());

    // Act: A sends the right word, plus B's id and email in the ways an attacker might try.
    for (const extra of [{ userId: userB.id }, { user_id: userB.id }, { email: userB.email }]) {
      const response = await api.tryDeleteAccount(userA.accessToken, {
        confirm: 'DELETE',
        ...extra,
      });

      // Assert 1: refused: the body may hold nothing but the confirmation word.
      expect(response.status(), JSON.stringify(Object.keys(extra))).toBe(400);
    }

    // Assert 2: both accounts are untouched, and B's event is still there.
    expect(await api.userExists(userB.id)).toBe(true);
    expect(await api.userExists(userA.id)).toBe(true);
    const bEvents = await api.select('events', userB.accessToken, { id: `eq.${bEvent.id}` });
    expect(await bEvents.json()).toHaveLength(1);
  });

  test('NFR-01 when user A deletes their account, user B and B data are untouched @security @regression', async ({
    api,
    userA,
    userB,
  }) => {
    // Arrange: both users have an event.
    await api.createEvent(userA.accessToken, eventRow());
    const bEvent = await api.createEvent(userB.accessToken, eventRow());

    // Act: A deletes A's own account.
    const response = await api.tryDeleteAccount(userA.accessToken);
    expect(response.status()).toBe(200);

    // Assert: A is gone; B still exists, can log in, and still sees B's event.
    expect(await api.userExists(userA.id)).toBe(false);
    expect(await api.userExists(userB.id)).toBe(true);
    expect((await api.tryLogIn(userB.email, userB.password)).status()).toBe(200);
    const bEvents = await api.select('events', userB.accessToken, { id: `eq.${bEvent.id}` });
    expect(await bEvents.json()).toHaveLength(1);
  });

  test('NFR-01 a visitor who is not logged in cannot delete any account @security @regression', async ({
    api,
    userB,
  }) => {
    // Act: no login pass, but B's id in the body.
    const response = await api.tryDeleteAccount(null, { confirm: 'DELETE', userId: userB.id });

    // Assert: refused as "not logged in", and B still exists.
    expect(response.status()).toBe(401);
    expect(await api.userExists(userB.id)).toBe(true);
  });
});
