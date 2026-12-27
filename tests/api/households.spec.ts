// households.spec.ts (API): the database's own rules for households and greetings
// (FR-09, FR-11, owner decisions 2026-12-24, architecture AD-10).
//
// Why: the screens will guide the couple, but anyone can skip them and call the database API
// directly with the public key. These tests do exactly that, as a logged-in user, and check that
// the database itself keeps the household and greeting rules:
//   1. a household has a name (1-100 characters) and a main contact who is one of its members;
//   2. the main contact can't leave or be deleted while other members remain (FR-09-AC4);
//      the only member CAN be deleted, and the household goes with them;
//   3. a guest belongs to at most one household (FR-09-AC5); deleting a household keeps its guests;
//   4. the greeting follows the household ('you' / 'family') unless it is the guest's own (FR-11-AC5).
//
// Selenium/Java comparison: RestAssured tests sending payloads straight to the API.
//
// Database error codes used below:
//   22023 = "main contact must be a member" (save_household's own check)
//   23503 = a link rule was broken (here: "the main contact is a member of this household")
//   23514 = a value rule was broken ("check constraint", e.g. an empty name)

import { test, expect } from '../fixtures';
import {
  HOUSEHOLD_NAMES,
  guestRow,
  saveGuestArgs,
  saveHouseholdArgs,
} from '../fixtures/data/guests';
import type { SupabaseApi } from '../fixtures/supabase-api';

const NOT_A_MEMBER = '22023';
const LINK_BROKEN = '23503';
const RULE_BROKEN = '23514';

/** The household and greeting fields of one guest, as the database has them now. */
type GuestState = {
  household_id: string | null;
  greeting: string;
  greeting_is_override: boolean;
};

/** Read one guest's household and greeting. */
async function guestState(api: SupabaseApi, token: string, guestId: string): Promise<GuestState> {
  const response = await api.select('guests', token, {
    id: `eq.${guestId}`,
    select: 'household_id,greeting,greeting_is_override',
  });
  const [row] = (await response.json()) as GuestState[];
  if (!row) throw new Error('guest not found');
  return row;
}

/** Read one household (or undefined when it no longer exists). */
async function household(
  api: SupabaseApi,
  token: string,
  householdId: string,
): Promise<{ name: string; main_contact_guest_id: string } | undefined> {
  const response = await api.select('households', token, { id: `eq.${householdId}` });
  const [row] = (await response.json()) as { name: string; main_contact_guest_id: string }[];
  return row;
}

/** The ids of a household's members, sorted (order doesn't matter). */
async function memberIds(api: SupabaseApi, token: string, householdId: string): Promise<string[]> {
  const response = await api.select('guests', token, { household_id: `eq.${householdId}` });
  return ((await response.json()) as { id: string }[]).map((row) => row.id).sort();
}

test.describe('households: the database checks the values', () => {
  test('FR-09 the database refuses a household without a name or with a name over 100 characters @regression', async ({
    api,
    userA,
  }) => {
    // Arrange: A has a guest to be the main contact.
    const guest = await api.createGuest(userA.accessToken, guestRow());

    // Act + Assert 1: an empty name, or one made only of spaces, is refused.
    for (const name of ['', '   ']) {
      const response = await api.rpc(
        'save_household',
        userA.accessToken,
        saveHouseholdArgs([guest.id], { p_name: name }),
      );
      expect(response.ok(), `name "${name}"`).toBe(false);
      expect(await response.json()).toMatchObject({ code: RULE_BROKEN });
    }

    // Act + Assert 2: 101 Sinhala letters are refused; exactly 100 are accepted.
    const tooLong = await api.rpc(
      'save_household',
      userA.accessToken,
      saveHouseholdArgs([guest.id], { p_name: 'ප'.repeat(101) }),
    );
    expect(await tooLong.json()).toMatchObject({ code: RULE_BROKEN });
    const hundred = await api.rpc(
      'save_household',
      userA.accessToken,
      saveHouseholdArgs([guest.id], { p_name: 'ප'.repeat(100) }),
    );
    expect(hundred.status()).toBe(200);

    // Assert 3: only the valid household was saved.
    expect(await (await api.select('households', userA.accessToken)).json()).toHaveLength(1);
  });

  test('FR-09 Sinhala and Tamil household names are saved exactly as typed @regression', async ({
    api,
    userA,
  }) => {
    // Arrange: two guests, one per household.
    const first = await api.createGuest(userA.accessToken, guestRow());
    const second = await api.createGuest(userA.accessToken, guestRow());

    // Act: create a Sinhala-named and a Tamil-named household.
    const sinhala = await api.createHousehold(userA.accessToken, [first.id], {
      name: HOUSEHOLD_NAMES.sinhala,
    });
    const tamil = await api.createHousehold(userA.accessToken, [second.id], {
      name: HOUSEHOLD_NAMES.tamil,
    });

    // Assert: both names come back letter for letter.
    expect((await household(api, userA.accessToken, sinhala))?.name).toBe(HOUSEHOLD_NAMES.sinhala);
    expect((await household(api, userA.accessToken, tamil))?.name).toBe(HOUSEHOLD_NAMES.tamil);
  });
});

test.describe('households: members and the main contact', () => {
  test('FR-09-AC1 a household groups its members under one main contact @regression', async ({
    api,
    userA,
  }) => {
    // Arrange: three guests; two will form the household.
    const sunil = await api.createGuest(userA.accessToken, guestRow());
    const kamala = await api.createGuest(userA.accessToken, guestRow());
    const outsider = await api.createGuest(userA.accessToken, guestRow());

    // Act: group Sunil and Kamala, with Kamala as the main contact.
    const householdId = await api.createHousehold(userA.accessToken, [sunil.id, kamala.id], {
      mainContactId: kamala.id,
    });

    // Assert: both are members, Kamala is the main contact, and the third guest is not in it.
    expect(await memberIds(api, userA.accessToken, householdId)).toEqual(
      [sunil.id, kamala.id].sort(),
    );
    expect(await household(api, userA.accessToken, householdId)).toMatchObject({
      main_contact_guest_id: kamala.id,
    });
    expect((await guestState(api, userA.accessToken, outsider.id)).household_id).toBeNull();
  });

  test('FR-09-AC4 the main contact must be one of the members @regression', async ({
    api,
    userA,
  }) => {
    // Arrange: two guests.
    const sunil = await api.createGuest(userA.accessToken, guestRow());
    const kamala = await api.createGuest(userA.accessToken, guestRow());

    // Act 1: a household of Sunil only, but with Kamala (not a member) as main contact.
    const notMember = await api.rpc(
      'save_household',
      userA.accessToken,
      saveHouseholdArgs([sunil.id], { p_main_contact_id: kamala.id }),
    );
    // Act 2: no main contact at all.
    const none = await api.rpc(
      'save_household',
      userA.accessToken,
      saveHouseholdArgs([sunil.id], { p_main_contact_id: null }),
    );

    // Assert: both refused with "main contact must be a member", and nothing was saved.
    expect(await notMember.json()).toMatchObject({ code: NOT_A_MEMBER });
    expect(await none.json()).toMatchObject({ code: NOT_A_MEMBER });
    expect(await (await api.select('households', userA.accessToken)).json()).toEqual([]);
    expect((await guestState(api, userA.accessToken, sunil.id)).household_id).toBeNull();
  });

  test('FR-09-AC4 removing the main contact needs a new main contact in the same save @regression', async ({
    api,
    userA,
  }) => {
    // Arrange: Sunil (main contact) and Kamala form a household.
    const sunil = await api.createGuest(userA.accessToken, guestRow());
    const kamala = await api.createGuest(userA.accessToken, guestRow());
    const householdId = await api.createHousehold(userA.accessToken, [sunil.id, kamala.id]);

    // Act 1: save the household without Sunil but STILL naming Sunil as main contact.
    const stillSunil = await api.rpc(
      'save_household',
      userA.accessToken,
      saveHouseholdArgs([kamala.id], {
        p_household_id: householdId,
        p_main_contact_id: sunil.id,
      }),
    );

    // Assert 1: refused, and Sunil is still a member and the main contact.
    expect(await stillSunil.json()).toMatchObject({ code: NOT_A_MEMBER });
    expect(await memberIds(api, userA.accessToken, householdId)).toContain(sunil.id);

    // Act 2: Sunil is taken out of the household directly (skipping save_household).
    const direct = await api.update(
      'guests',
      userA.accessToken,
      { id: `eq.${sunil.id}` },
      { household_id: null },
    );

    // Assert 2: refused too: the main contact can't leave on their own.
    expect(direct.ok()).toBe(false);
    expect(await direct.json()).toMatchObject({ code: LINK_BROKEN });

    // Act 3: the proper way: remove Sunil AND make Kamala the main contact, in one save.
    const swap = await api.rpc(
      'save_household',
      userA.accessToken,
      saveHouseholdArgs([kamala.id], {
        p_household_id: householdId,
        p_main_contact_id: kamala.id,
      }),
    );

    // Assert 3: saved. Kamala is the only member and the main contact; Sunil has left.
    expect(swap.status()).toBe(200);
    expect(await memberIds(api, userA.accessToken, householdId)).toEqual([kamala.id]);
    expect(await household(api, userA.accessToken, householdId)).toMatchObject({
      main_contact_guest_id: kamala.id,
    });
    expect((await guestState(api, userA.accessToken, sunil.id)).household_id).toBeNull();
  });

  test('FR-09-AC4 the main contact cannot be deleted while other members remain @regression', async ({
    api,
    userA,
  }) => {
    // Arrange: Sunil (main contact) and Kamala form a household.
    const sunil = await api.createGuest(userA.accessToken, guestRow());
    const kamala = await api.createGuest(userA.accessToken, guestRow());
    const householdId = await api.createHousehold(userA.accessToken, [sunil.id, kamala.id]);

    // Act: delete Sunil.
    const response = await api.remove('guests', userA.accessToken, { id: `eq.${sunil.id}` });

    // Assert: refused (owner decision 2026-12-24: choose a new main contact first), and
    // nothing changed.
    expect(response.ok()).toBe(false);
    expect(await response.json()).toMatchObject({ code: LINK_BROKEN });
    expect(await memberIds(api, userA.accessToken, householdId)).toEqual(
      [sunil.id, kamala.id].sort(),
    );
  });

  test('FR-09 deleting the only member deletes the household too @regression', async ({
    api,
    userA,
  }) => {
    // Arrange: a household with one member (who is therefore the main contact).
    const sunil = await api.createGuest(userA.accessToken, guestRow());
    const householdId = await api.createHousehold(userA.accessToken, [sunil.id]);

    // Act: delete that guest.
    const response = await api.remove('guests', userA.accessToken, { id: `eq.${sunil.id}` });

    // Assert: the guest is deleted, and the empty household is gone with them.
    expect(response.status()).toBe(200);
    expect(await response.json()).toHaveLength(1);
    expect(await household(api, userA.accessToken, householdId)).toBeUndefined();
  });

  test('FR-09 a member who is not the main contact can be deleted; the household stays @regression', async ({
    api,
    userA,
  }) => {
    // Arrange: Sunil (main contact) and Kamala form a household.
    const sunil = await api.createGuest(userA.accessToken, guestRow());
    const kamala = await api.createGuest(userA.accessToken, guestRow());
    const householdId = await api.createHousehold(userA.accessToken, [sunil.id, kamala.id]);

    // Act: delete Kamala.
    const response = await api.remove('guests', userA.accessToken, { id: `eq.${kamala.id}` });

    // Assert: deleted; the household stays with Sunil as its only member and main contact.
    expect(response.status()).toBe(200);
    expect(await memberIds(api, userA.accessToken, householdId)).toEqual([sunil.id]);
  });

  test('FR-09-AC5 a guest belongs to at most one household: joining another one moves them @regression', async ({
    api,
    userA,
  }) => {
    // Arrange: household 1 = Sunil (main contact) + Kamala; household 2 = Nimal alone.
    const sunil = await api.createGuest(userA.accessToken, guestRow());
    const kamala = await api.createGuest(userA.accessToken, guestRow());
    const nimal = await api.createGuest(userA.accessToken, guestRow());
    const first = await api.createHousehold(userA.accessToken, [sunil.id, kamala.id]);
    const second = await api.createHousehold(userA.accessToken, [nimal.id]);

    // Act: Kamala joins household 2.
    const response = await api.rpc(
      'save_household',
      userA.accessToken,
      saveHouseholdArgs([nimal.id, kamala.id], { p_household_id: second }),
    );

    // Assert: Kamala is now ONLY in household 2; household 1 keeps Sunil.
    expect(response.status()).toBe(200);
    expect(await memberIds(api, userA.accessToken, second)).toEqual([nimal.id, kamala.id].sort());
    expect(await memberIds(api, userA.accessToken, first)).toEqual([sunil.id]);
  });

  test('FR-09-AC5 moving the last member to another household removes the empty one @regression', async ({
    api,
    userA,
  }) => {
    // Arrange: household 1 = Sunil alone; household 2 = Nimal alone.
    const sunil = await api.createGuest(userA.accessToken, guestRow());
    const nimal = await api.createGuest(userA.accessToken, guestRow());
    const first = await api.createHousehold(userA.accessToken, [sunil.id]);
    const second = await api.createHousehold(userA.accessToken, [nimal.id]);

    // Act: Sunil joins household 2.
    const response = await api.rpc(
      'save_household',
      userA.accessToken,
      saveHouseholdArgs([nimal.id, sunil.id], { p_household_id: second }),
    );

    // Assert: saved; household 1 had nobody left, so it is gone.
    expect(response.status()).toBe(200);
    expect(await household(api, userA.accessToken, first)).toBeUndefined();
    expect(await memberIds(api, userA.accessToken, second)).toEqual([nimal.id, sunil.id].sort());
  });

  test('FR-09-AC4 the main contact of a household with other members cannot be moved to another household @regression', async ({
    api,
    userA,
  }) => {
    // Arrange: household 1 = Sunil (main contact) + Kamala; Nimal has no household.
    const sunil = await api.createGuest(userA.accessToken, guestRow());
    const kamala = await api.createGuest(userA.accessToken, guestRow());
    const nimal = await api.createGuest(userA.accessToken, guestRow());
    const first = await api.createHousehold(userA.accessToken, [sunil.id, kamala.id]);

    // Act 1: a new household of Nimal and Sunil (which would pull Sunil out of household 1).
    const viaHousehold = await api.rpc(
      'save_household',
      userA.accessToken,
      saveHouseholdArgs([nimal.id, sunil.id]),
    );
    // Act 2: the same through save_guest: Sunil's edit form saved with no household.
    const viaGuest = await api.rpc(
      'save_guest',
      userA.accessToken,
      saveGuestArgs({ p_guest_id: sunil.id, p_household_id: null }),
    );

    // Assert: both refused, and NOTHING was saved (no new household, Sunil still in household 1).
    expect(await viaHousehold.json()).toMatchObject({ code: LINK_BROKEN });
    expect(await viaGuest.json()).toMatchObject({ code: LINK_BROKEN });
    expect(await (await api.select('households', userA.accessToken)).json()).toHaveLength(1);
    expect(await memberIds(api, userA.accessToken, first)).toEqual([sunil.id, kamala.id].sort());
    expect((await guestState(api, userA.accessToken, nimal.id)).household_id).toBeNull();
  });

  test('FR-09 deleting a household keeps its guests @regression', async ({ api, userA }) => {
    // Arrange: Sunil and Kamala form a household.
    const sunil = await api.createGuest(userA.accessToken, guestRow());
    const kamala = await api.createGuest(userA.accessToken, guestRow());
    const householdId = await api.createHousehold(userA.accessToken, [sunil.id, kamala.id]);

    // Act: delete the household.
    const response = await api.remove('households', userA.accessToken, {
      id: `eq.${householdId}`,
    });

    // Assert: the household is gone; both guests are still there, in no household.
    expect(response.status()).toBe(200);
    expect(await household(api, userA.accessToken, householdId)).toBeUndefined();
    for (const guest of [sunil, kamala]) {
      expect((await guestState(api, userA.accessToken, guest.id)).household_id).toBeNull();
    }
  });
});

test.describe('greetings: the default follows the household', () => {
  test('FR-11-AC5 a new guest is greeted as "you" by default @regression', async ({
    api,
    userA,
  }) => {
    // Act: add a guest without saying anything about the greeting (directly and via save_guest).
    const direct = await api.createGuest(userA.accessToken, guestRow());
    const viaFunction = await api.rpc('save_guest', userA.accessToken, saveGuestArgs());
    const viaFunctionId = (await viaFunction.json()) as string;

    // Assert: both start as "you", not chosen by the couple.
    for (const id of [direct.id, viaFunctionId]) {
      expect(await guestState(api, userA.accessToken, id)).toEqual({
        household_id: null,
        greeting: 'you',
        greeting_is_override: false,
      });
    }
  });

  test('FR-11-AC5 a new guest added into a household is greeted as "whole family" @regression', async ({
    api,
    userA,
  }) => {
    // Arrange: a household.
    const sunil = await api.createGuest(userA.accessToken, guestRow());
    const householdId = await api.createHousehold(userA.accessToken, [sunil.id]);

    // Act: add a new guest straight into it (the app's "add guest" with a household chosen).
    const response = await api.rpc(
      'save_guest',
      userA.accessToken,
      saveGuestArgs({ p_household_id: householdId }),
    );

    // Assert: the new guest is greeted as "family".
    const id = (await response.json()) as string;
    expect(await guestState(api, userA.accessToken, id)).toEqual({
      household_id: householdId,
      greeting: 'family',
      greeting_is_override: false,
    });
  });

  test('FR-11-AC5 joining a household gives "whole family"; leaving gives "you" back @regression', async ({
    api,
    userA,
  }) => {
    // Arrange: Sunil and Kamala, both "you".
    const sunil = await api.createGuest(userA.accessToken, guestRow());
    const kamala = await api.createGuest(userA.accessToken, guestRow());

    // Act 1: they form a household.
    const householdId = await api.createHousehold(userA.accessToken, [sunil.id, kamala.id]);

    // Assert 1: both are now greeted as "family".
    for (const guest of [sunil, kamala]) {
      expect((await guestState(api, userA.accessToken, guest.id)).greeting).toBe('family');
    }

    // Act 2: Kamala leaves the household.
    await api.rpc(
      'save_household',
      userA.accessToken,
      saveHouseholdArgs([sunil.id], { p_household_id: householdId }),
    );

    // Assert 2: Kamala is "you" again; Sunil stays "family".
    expect((await guestState(api, userA.accessToken, kamala.id)).greeting).toBe('you');
    expect((await guestState(api, userA.accessToken, sunil.id)).greeting).toBe('family');

    // Act 3: the household is deleted.
    await api.remove('households', userA.accessToken, { id: `eq.${householdId}` });

    // Assert 3: Sunil is "you" again too.
    expect((await guestState(api, userA.accessToken, sunil.id)).greeting).toBe('you');
  });

  test('FR-11-AC5 a guest with their own greeting keeps it when joining or leaving a household @regression', async ({
    api,
    userA,
  }) => {
    // Arrange: Sunil whose greeting the couple chose themselves: "both of you".
    const saved = await api.rpc(
      'save_guest',
      userA.accessToken,
      saveGuestArgs({ p_greeting: 'both', p_greeting_is_override: true }),
    );
    const sunilId = (await saved.json()) as string;

    // Act 1: Sunil joins a household.
    const householdId = await api.createHousehold(userA.accessToken, [sunilId]);

    // Assert 1: still "both", still marked as their own.
    expect(await guestState(api, userA.accessToken, sunilId)).toEqual({
      household_id: householdId,
      greeting: 'both',
      greeting_is_override: true,
    });

    // Act 2: the household is deleted (Sunil leaves it).
    await api.remove('households', userA.accessToken, { id: `eq.${householdId}` });

    // Assert 2: still "both".
    expect(await guestState(api, userA.accessToken, sunilId)).toMatchObject({
      household_id: null,
      greeting: 'both',
      greeting_is_override: true,
    });
  });

  test('FR-11 a greeting that is not one of the three choices is refused @regression', async ({
    api,
    userA,
  }) => {
    // Act: save a guest with a made-up greeting, directly and through save_guest.
    const direct = await api.insert('guests', userA.accessToken, {
      ...guestRow(),
      greeting: 'sir',
    });
    const viaFunction = await api.rpc(
      'save_guest',
      userA.accessToken,
      saveGuestArgs({ p_greeting: 'sir' as 'you' }),
    );

    // Assert: both refused ("check constraint"), nothing saved.
    expect(await direct.json()).toMatchObject({ code: RULE_BROKEN });
    expect(await viaFunction.json()).toMatchObject({ code: RULE_BROKEN });
    expect(await (await api.select('guests', userA.accessToken)).json()).toEqual([]);
  });

  test('FR-08-AC6 editing a guest keeps their household and greeting @regression', async ({
    api,
    userA,
  }) => {
    // Arrange: Sunil in a household (greeted "family").
    const sunil = await api.createGuest(userA.accessToken, guestRow());
    const householdId = await api.createHousehold(userA.accessToken, [sunil.id]);

    // Act: edit Sunil's name, sending the household and greeting back unchanged (as the app does).
    const response = await api.rpc(
      'save_guest',
      userA.accessToken,
      saveGuestArgs({
        p_guest_id: sunil.id,
        p_full_name: 'Sunil Perera (Kandy)',
        p_household_id: householdId,
        p_greeting: 'family',
      }),
    );

    // Assert: saved; still in the household, still "family".
    expect(response.status()).toBe(200);
    expect(await guestState(api, userA.accessToken, sunil.id)).toEqual({
      household_id: householdId,
      greeting: 'family',
      greeting_is_override: false,
    });
  });
});
