// delete-account.spec.ts (API): the delete-account Edge Function, called directly (FR-04).
//
// Selenium/Java comparison: RestAssured tests against our own server endpoint
// POST /functions/v1/delete-account, without the browser. They prove the server's rules,
// whatever the app's screen does:
//   - it deletes the CALLER's login and every row they own (FR-04-AC2),
//   - it refuses unless the body says exactly { "confirm": "DELETE" } (FR-04-AC1),
//   - it refuses callers who are not logged in, and a login pass that was already used to
//     delete the account.
// The retries (FR-04-AC5) are proven by the Deno unit tests next to the function, where a fake
// can fail on purpose (supabase/functions/delete-account/handler_test.ts).
// "Another user can't delete MY account" lives in tests/access/delete-account.spec.ts.

import { test, expect } from '../fixtures';
import { eventRow } from '../fixtures/data/events';
import { guestRow } from '../fixtures/data/guests';

test.describe('delete-account function', () => {
  test('FR-04-AC2 deletes the caller login and all their data @security @regression', async ({
    api,
    userA,
  }) => {
    // Arrange: A has an event, a guest invited to it (F3a, #4) and a household of two guests
    // (F3b, #4), and can see them. The household matters: its members are main contact and
    // member, which the database protects with extra rules that must not block the deletion.
    const event = await api.createEvent(userA.accessToken, eventRow());
    const guest = await api.createGuest(userA.accessToken, guestRow());
    await api.inviteGuest(userA.accessToken, guest.id, event.id);
    const member = await api.createGuest(userA.accessToken, guestRow());
    await api.createHousehold(userA.accessToken, [guest.id, member.id]);
    const before = await api.select('events', userA.accessToken, { id: `eq.${event.id}` });
    expect(await before.json()).toHaveLength(1);
    expect(await (await api.select('guests', userA.accessToken)).json()).toHaveLength(2);
    expect(await (await api.select('invitations', userA.accessToken)).json()).toHaveLength(1);
    expect(await (await api.select('households', userA.accessToken)).json()).toHaveLength(1);

    // Act: A asks to delete their account, the way the app does.
    const response = await api.tryDeleteAccount(userA.accessToken);

    // Assert 1: the server says it's done.
    expect(response.status()).toBe(200);
    expect(await response.json()).toEqual({ deleted: true });

    // Assert 2: the login is gone, and the old email + password no longer work.
    expect(await api.userExists(userA.id)).toBe(false);
    const login = await api.tryLogIn(userA.email, userA.password);
    expect(login.status()).toBe(400);
    expect(await login.json()).toMatchObject({ error_code: 'invalid_credentials' });

    // Assert 3: the event row is gone too (deleted together with the login, ON DELETE CASCADE).
    // Why this read proves it: A's old pass still carries A's id, and the security rule shows
    // A every row with that owner id. Before, it showed one row; now it shows none.
    const after = await api.select('events', userA.accessToken, { id: `eq.${event.id}` });
    expect(await after.json()).toEqual([]);

    // Assert 4: the same for the guests, their invitation and their household.
    expect(await (await api.select('guests', userA.accessToken)).json()).toEqual([]);
    expect(await (await api.select('invitations', userA.accessToken)).json()).toEqual([]);
    expect(await (await api.select('households', userA.accessToken)).json()).toEqual([]);
  });

  test('FR-04-AC1 refuses unless the body says exactly confirm DELETE @security @regression', async ({
    api,
    userA,
  }) => {
    // Arrange: bodies a careless app or a curious user might send.
    const wrongBodies: unknown[] = [
      {}, // no confirmation at all
      { confirm: 'delete' }, // lower case
      { confirm: 'DELETE ' }, // extra space (the app trims; the server is strict)
      { confirm: 'මකන්න' }, // the Sinhala word: the word is DELETE in every language
      { confirm: true },
      { confirm: 'DELETE', extra: 'x' }, // unknown fields are refused, not ignored
    ];

    for (const body of wrongBodies) {
      // Act: send it with A's valid pass.
      const response = await api.tryDeleteAccount(userA.accessToken, body);

      // Assert: refused with "confirmation required".
      expect(response.status(), JSON.stringify(body)).toBe(400);
      expect(await response.json()).toEqual({ error: 'confirmation_required' });
    }

    // And A's account is untouched: still there, and A can still log in.
    expect(await api.userExists(userA.id)).toBe(true);
    expect((await api.tryLogIn(userA.email, userA.password)).status()).toBe(200);
  });

  test('FR-04-AC2 refuses callers who are not logged in @security @regression', async ({ api }) => {
    // Arrange: three kinds of "not logged in": no pass, the app's PUBLIC key pretending to be a
    // login pass, and made-up text.
    const fakePasses: (string | null)[] = [
      null,
      process.env.SUPABASE_PUBLISHABLE_KEY ?? 'missing-key',
      'not-a-real-login-pass',
    ];

    for (const pass of fakePasses) {
      // Act: ask to delete "my" account.
      const response = await api.tryDeleteAccount(pass);

      // Assert: refused as "not logged in" (401), by Supabase's gateway or by the function.
      expect(response.status(), pass === null ? 'no pass' : 'fake pass').toBe(401);
    }
  });

  test('FR-04-AC2 a login pass used to delete the account cannot be used again @security @regression', async ({
    api,
    userA,
  }) => {
    // Arrange: A deletes their account.
    expect((await api.tryDeleteAccount(userA.accessToken)).status()).toBe(200);

    // Act: the same pass (still unexpired) is sent again.
    const again = await api.tryDeleteAccount(userA.accessToken);

    // Assert: refused, because the function asks the login server, which no longer knows A.
    expect(again.status()).toBe(401);
    expect(await again.json()).toEqual({ error: 'not_logged_in' });
  });
});
