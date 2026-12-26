// households.spec.ts: end-to-end tests for households on the guest screens (F3b, issue #4).
//
// Covers:
//   FR-09-AC1: tick guests, "Make a household…", type a name, choose the main contact: the list
//              shows them together under the household's name, main contact first and marked.
//              The form needs a name and a main contact; Sinhala names are kept.
//   FR-09-AC4: unticking the main contact on "Edit household" asks for a new one; the guest form
//              doesn't let a main contact leave; deleting a main contact with other members is
//              refused and leads to the household (owner decision 2026-12-24).
//   FR-09-AC5: a ticked guest from another household moves (and is labelled so); the main
//              contact of another household that keeps members can't be moved.
//   FR-11-AC5: joining a household gives "Whole family", leaving gives "You", unless the
//              greeting is the guest's own (owner decision 2026-12-24).
//   FR-09 (note): renaming and deleting a household; its guests stay. The only member takes the
//              household with them when deleted.
//   NFR-01: another user's household shows "Household not found".
//
// Set-up ("Arrange") goes through the API (fast); the step being tested goes through the screen.
// After each change the database is read too, so the test proves what was SAVED.
// Test users and their data are deleted after each test.

import { test, expect } from '../fixtures';
import { guestRow, HOUSEHOLD_NAMES } from '../fixtures/data/guests';
import { uniqueTag } from '../fixtures/data/events';
import type { SupabaseApi } from '../fixtures/supabase-api';

/** One guest's household and greeting, as the database has them now. */
async function savedState(
  api: SupabaseApi,
  as: string,
  guestId: string,
): Promise<{ household_id: string | null; greeting: string; greeting_is_override: boolean }> {
  const response = await api.select('guests', as, {
    id: `eq.${guestId}`,
    select: 'household_id,greeting,greeting_is_override',
  });
  expect(response.status()).toBe(200);
  const [row] = (await response.json()) as {
    household_id: string | null;
    greeting: string;
    greeting_is_override: boolean;
  }[];
  if (!row) throw new Error('The guest was not found in the database');
  return row;
}

/** All of a user's households (name and main contact), read from the database. */
async function savedHouseholds(
  api: SupabaseApi,
  as: string,
): Promise<{ id: string; name: string; main_contact_guest_id: string }[]> {
  const response = await api.select('households', as, {
    select: 'id,name,main_contact_guest_id',
  });
  expect(response.status()).toBe(200);
  return (await response.json()) as { id: string; name: string; main_contact_guest_id: string }[];
}

/** A unique made-up household name, so tests running at the same time never mix them up. */
function householdName(): string {
  return `Perera family ${uniqueTag()}`;
}

test.describe('Households on the guest screens', () => {
  test('FR-09-AC1 ticked guests become a household shown together under its name @smoke @regression', async ({
    api,
    guestListPage,
    householdFormPage,
    logIn,
    userA,
  }) => {
    // Arrange: three guests on their own; logged in, on the list, Select mode on.
    const sunil = await api.createGuest(userA.accessToken, guestRow());
    const kamala = await api.createGuest(userA.accessToken, guestRow());
    const amal = await api.createGuest(userA.accessToken, guestRow());
    const name = householdName();
    await logIn(userA);
    await guestListPage.goto();
    await guestListPage.selectGuestsButton.click();

    // Act 1: tick Sunil and Kamala, then "Make a household…".
    await guestListPage.selectBox(sunil.full_name).check();
    await guestListPage.selectBox(kamala.full_name).check();
    await guestListPage.makeHouseholdButton.click();

    // Assert 1: the form lists both as ticked members; no main contact chosen yet.
    await expect(householdFormPage.newHeading).toBeVisible();
    await expect(householdFormPage.memberBox(sunil.full_name)).toBeChecked();
    await expect(householdFormPage.memberBox(kamala.full_name)).toBeChecked();
    await expect(householdFormPage.mainContactChoice(kamala.full_name)).not.toBeChecked();

    // Act 2: name it, choose Kamala as the main contact, and make it.
    await householdFormPage.nameInput.fill(name);
    await householdFormPage.mainContactChoice(kamala.full_name).check();
    await householdFormPage.createButton.click();

    // Assert 2: back on the list: the notice, and the household with Kamala (main contact,
    // marked) first, then Sunil. Amal stays on their own.
    await expect(guestListPage.notice).toHaveText('Household made.');
    await expect(guestListPage.householdGroup(name)).toBeVisible();
    await expect(guestListPage.memberCardsOf(name)).toHaveCount(2);
    await expect(guestListPage.memberCardsOf(name).first()).toHaveAccessibleName(kamala.full_name);
    await expect(guestListPage.cardDetail(kamala.full_name, 'guest-main-contact')).toHaveText(
      'Main contact',
    );
    await expect(guestListPage.cardDetail(sunil.full_name, 'guest-main-contact')).toHaveCount(0);
    await expect(guestListPage.guestCard(amal.full_name)).toBeVisible();
    await expect(
      guestListPage.householdGroup(name).getByRole('article', { name: amal.full_name }),
    ).toHaveCount(0);

    // Assert 3: both now have the automatic greeting "Whole family" (FR-11-AC5).
    await expect(guestListPage.cardDetail(sunil.full_name, 'guest-greeting')).toHaveText(
      'Whole family',
    );

    // Assert 4: the database agrees.
    const [household] = await savedHouseholds(api, userA.accessToken);
    expect(household).toMatchObject({ name, main_contact_guest_id: kamala.id });
    expect(await savedState(api, userA.accessToken, sunil.id)).toEqual({
      household_id: household?.id,
      greeting: 'family',
      greeting_is_override: false,
    });
    expect((await savedState(api, userA.accessToken, amal.id)).household_id).toBeNull();
  });

  test('FR-09-AC1 the household form needs a name and a main contact, and keeps Sinhala names @regression', async ({
    api,
    guestListPage,
    householdFormPage,
    logIn,
    userA,
  }) => {
    // Arrange: two guests, ticked, on "Make a household".
    const sunil = await api.createGuest(userA.accessToken, guestRow());
    const kamala = await api.createGuest(userA.accessToken, guestRow());
    await logIn(userA);
    await guestListPage.goto();
    await guestListPage.selectGuestsButton.click();
    await guestListPage.selectAllShownButton.click();
    await guestListPage.makeHouseholdButton.click();

    // Act 1: press "Make household" with no name and no main contact.
    await householdFormPage.createButton.click();

    // Assert 1: both problems are shown, and nothing was saved.
    await expect(householdFormPage.errorFor('household-name')).toHaveText(
      'This field is required.',
    );
    await expect(householdFormPage.errorFor('household-main-contact')).toHaveText(
      'Choose the main contact from the ticked guests.',
    );
    expect(await savedHouseholds(api, userA.accessToken)).toEqual([]);

    // Act 2: a Sinhala name ("Perera family"), and Sunil as the main contact.
    await householdFormPage.nameInput.fill(HOUSEHOLD_NAMES.sinhala);
    await householdFormPage.mainContactChoice(sunil.full_name).check();
    await householdFormPage.createButton.click();

    // Assert 2: saved exactly as typed, and shown under that name.
    await expect(guestListPage.householdGroup(HOUSEHOLD_NAMES.sinhala)).toBeVisible();
    await expect(guestListPage.memberCardsOf(HOUSEHOLD_NAMES.sinhala)).toHaveCount(2);
    const [household] = await savedHouseholds(api, userA.accessToken);
    expect(household).toMatchObject({
      name: HOUSEHOLD_NAMES.sinhala,
      main_contact_guest_id: sunil.id,
    });
    expect((await savedState(api, userA.accessToken, kamala.id)).household_id).toBe(household?.id);
  });

  test('FR-09-AC4 unticking the main contact asks for a new one before saving @regression', async ({
    api,
    guestListPage,
    householdFormPage,
    logIn,
    userA,
  }) => {
    // Arrange: a household of Sunil (main contact), Kamala and Nimal.
    const sunil = await api.createGuest(userA.accessToken, guestRow());
    const kamala = await api.createGuest(userA.accessToken, guestRow());
    const nimal = await api.createGuest(userA.accessToken, guestRow());
    const name = householdName();
    const householdId = await api.createHousehold(
      userA.accessToken,
      [sunil.id, kamala.id, nimal.id],
      { name },
    );
    await logIn(userA);
    await guestListPage.goto();

    // Act 1: open "Edit household" from the list, untick Sunil, and save.
    await guestListPage.editHouseholdLink(name).click();
    await expect(householdFormPage.editHeading).toBeVisible();
    await expect(householdFormPage.mainContactChoice(sunil.full_name)).toBeChecked();
    await householdFormPage.memberBox(sunil.full_name).uncheck();
    await householdFormPage.saveButton.click();

    // Assert 1: Sunil is no longer offered as main contact, a new one is asked for, and the
    // database still has Sunil as the main contact.
    await expect(householdFormPage.mainContactChoice(sunil.full_name)).toHaveCount(0);
    await expect(householdFormPage.errorFor('household-main-contact')).toHaveText(
      'Choose the main contact from the ticked guests.',
    );
    expect((await savedHouseholds(api, userA.accessToken))[0]?.main_contact_guest_id).toBe(
      sunil.id,
    );

    // Act 2: choose Nimal as the new main contact and save.
    await householdFormPage.mainContactChoice(nimal.full_name).check();
    await householdFormPage.saveButton.click();

    // Assert 2: Sunil is on their own again, greeted "You" again (FR-11-AC5); Nimal is marked.
    await expect(guestListPage.notice).toHaveText('Household saved.');
    await expect(guestListPage.memberCardsOf(name)).toHaveCount(2);
    await expect(guestListPage.cardDetail(nimal.full_name, 'guest-main-contact')).toBeVisible();
    await expect(guestListPage.cardDetail(sunil.full_name, 'guest-greeting')).toHaveText('You');
    expect(await savedHouseholds(api, userA.accessToken)).toEqual([
      { id: householdId, name, main_contact_guest_id: nimal.id },
    ]);
    expect(await savedState(api, userA.accessToken, sunil.id)).toEqual({
      household_id: null,
      greeting: 'you',
      greeting_is_override: false,
    });
  });

  test('FR-09-AC5 a ticked guest moves from their old household, which keeps its other members @regression', async ({
    api,
    guestListPage,
    householdFormPage,
    logIn,
    userA,
  }) => {
    // Arrange: the old household (Sunil main contact, Kamala); Amal on their own.
    const sunil = await api.createGuest(userA.accessToken, guestRow());
    const kamala = await api.createGuest(userA.accessToken, guestRow());
    const amal = await api.createGuest(userA.accessToken, guestRow());
    const oldName = householdName();
    const oldId = await api.createHousehold(userA.accessToken, [sunil.id, kamala.id], {
      name: oldName,
    });
    const newName = householdName();
    await logIn(userA);
    await guestListPage.goto();
    await guestListPage.selectGuestsButton.click();

    // Act 1: tick Kamala (in the old household) and Amal, then "Make a household…".
    await guestListPage.selectBox(kamala.full_name).check();
    await guestListPage.selectBox(amal.full_name).check();
    await guestListPage.makeHouseholdButton.click();

    // Assert 1: Kamala is labelled as moving from the old household.
    await expect(householdFormPage.memberBox(kamala.full_name)).toHaveAccessibleName(
      `${kamala.full_name} (moves from ${oldName})`,
    );

    // Act 2: make the new household with Amal as the main contact.
    await householdFormPage.nameInput.fill(newName);
    await householdFormPage.mainContactChoice(amal.full_name).check();
    await householdFormPage.createButton.click();

    // Assert 2: Kamala is now in the new household; the old one keeps Sunil (FR-09-AC5: at most
    // one household per guest).
    await expect(guestListPage.memberCardsOf(newName)).toHaveCount(2);
    await expect(guestListPage.memberCardsOf(oldName)).toHaveCount(1);
    const newHousehold = (await savedHouseholds(api, userA.accessToken)).find(
      (household) => household.name === newName,
    );
    expect((await savedState(api, userA.accessToken, kamala.id)).household_id).toBe(
      newHousehold?.id,
    );
    expect((await savedState(api, userA.accessToken, sunil.id)).household_id).toBe(oldId);
  });

  test('FR-09-AC5 the main contact of another household with members is not moved @regression', async ({
    api,
    guestListPage,
    householdFormPage,
    logIn,
    userA,
  }) => {
    // Arrange: the old household (Sunil main contact, Kamala); Amal on their own.
    const sunil = await api.createGuest(userA.accessToken, guestRow());
    const kamala = await api.createGuest(userA.accessToken, guestRow());
    const amal = await api.createGuest(userA.accessToken, guestRow());
    const oldName = householdName();
    const oldId = await api.createHousehold(userA.accessToken, [sunil.id, kamala.id], {
      name: oldName,
    });
    await logIn(userA);
    await guestListPage.goto();
    await guestListPage.selectGuestsButton.click();

    // Act: tick Sunil and Amal and try to make a household of them.
    await guestListPage.selectBox(sunil.full_name).check();
    await guestListPage.selectBox(amal.full_name).check();
    await guestListPage.makeHouseholdButton.click();
    await householdFormPage.nameInput.fill(householdName());
    await householdFormPage.mainContactChoice(amal.full_name).check();
    await householdFormPage.createButton.click();

    // Assert: the form explains how to fix it, and nothing changed in the database.
    await expect(householdFormPage.errorFor('household-members')).toHaveText(
      `${sunil.full_name} is the main contact of ${oldName}. Untick them, or first choose a new main contact for ${oldName}.`,
    );
    expect(await savedHouseholds(api, userA.accessToken)).toHaveLength(1);
    expect((await savedState(api, userA.accessToken, sunil.id)).household_id).toBe(oldId);
    expect((await savedState(api, userA.accessToken, amal.id)).household_id).toBeNull();
  });

  test('FR-09 a household can be renamed, and deleting it keeps its guests @regression', async ({
    api,
    guestListPage,
    householdFormPage,
    logIn,
    userA,
  }) => {
    // Arrange: a household of Sunil (main contact) and Kamala; Kamala has her own greeting.
    const sunil = await api.createGuest(userA.accessToken, guestRow());
    const kamala = await api.createGuest(userA.accessToken, guestRow());
    const householdId = await api.createHousehold(userA.accessToken, [sunil.id, kamala.id]);
    await api.update(
      'guests',
      userA.accessToken,
      { id: `eq.${kamala.id}` },
      {
        greeting: 'both',
        greeting_is_override: true,
      },
    );
    const newName = householdName();
    await logIn(userA);

    // Act 1: rename it.
    await householdFormPage.gotoEdit(householdId);
    await householdFormPage.nameInput.fill(newName);
    await householdFormPage.saveButton.click();

    // Assert 1: shown under the new name.
    await expect(guestListPage.notice).toHaveText('Household saved.');
    await expect(guestListPage.householdGroup(newName)).toBeVisible();

    // Act 2: delete it, through its pop-up.
    await guestListPage.editHouseholdLink(newName).click();
    await householdFormPage.deleteHouseholdButton.click();
    await expect(householdFormPage.deleteDialog).toContainText('Its 2 guests stay');
    await householdFormPage.confirmDeleteButton.click();

    // Assert 2: the household is gone, both guests are still listed; Sunil is greeted "You"
    // again, Kamala keeps her own greeting.
    await expect(guestListPage.notice).toHaveText(
      'Household deleted. Its guests are still on your list.',
    );
    await expect(guestListPage.householdGroups).toHaveCount(0);
    await expect(guestListPage.guestCards).toHaveCount(2);
    await expect(guestListPage.cardDetail(sunil.full_name, 'guest-greeting')).toHaveText('You');
    await expect(guestListPage.cardDetail(kamala.full_name, 'guest-greeting')).toContainText(
      'Both of you',
    );
    expect(await savedHouseholds(api, userA.accessToken)).toEqual([]);
    expect(await savedState(api, userA.accessToken, kamala.id)).toEqual({
      household_id: null,
      greeting: 'both',
      greeting_is_override: true,
    });
  });

  test('FR-09-AC4 deleting a main contact with other members is refused and leads to the household @regression', async ({
    api,
    guestListPage,
    householdFormPage,
    logIn,
    userA,
  }) => {
    // Arrange: a household of Sunil (main contact) and Kamala.
    const sunil = await api.createGuest(userA.accessToken, guestRow());
    const kamala = await api.createGuest(userA.accessToken, guestRow());
    const name = householdName();
    await api.createHousehold(userA.accessToken, [sunil.id, kamala.id], { name });
    await logIn(userA);
    await guestListPage.goto();

    // Act 1: press Delete on Sunil.
    await guestListPage.deleteButton(sunil.full_name).click();

    // Assert 1: the dialog explains why, and offers the household instead of deleting.
    await expect(guestListPage.blockedDeleteDialog).toContainText(
      `"${sunil.full_name}" is the main contact of ${name}.`,
    );
    await expect(guestListPage.confirmDeleteButton).toHaveCount(0);

    // Act 2: "Close" first (nothing happens), then try again and press "Edit household".
    await guestListPage.blockedCloseButton.click();
    await expect(guestListPage.blockedDeleteDialog).toBeHidden();
    await guestListPage.deleteButton(sunil.full_name).click();
    await guestListPage.blockedEditHouseholdButton.click();

    // Assert 2: on the household's page; Sunil was not deleted.
    await expect(householdFormPage.editHeading).toBeVisible();
    await expect(householdFormPage.nameInput).toHaveValue(name);
    expect((await savedState(api, userA.accessToken, sunil.id)).household_id).not.toBeNull();
  });

  test('FR-09 deleting the only member of a household deletes the household too @regression', async ({
    api,
    guestListPage,
    logIn,
    userA,
  }) => {
    // Arrange: a household with Sunil as its only member.
    const sunil = await api.createGuest(userA.accessToken, guestRow());
    const name = householdName();
    await api.createHousehold(userA.accessToken, [sunil.id], { name });
    await logIn(userA);
    await guestListPage.goto();

    // Act: press Delete on Sunil, read the dialog, and delete.
    await guestListPage.deleteButton(sunil.full_name).click();
    await expect(guestListPage.deleteDialog).toContainText(
      `They are the only member of ${name}, so the household is deleted too.`,
    );
    await guestListPage.confirmDeleteButton.click();

    // Assert: the guest and the household are gone.
    await expect(guestListPage.notice).toHaveText('Guest deleted.');
    await expect(guestListPage.emptyMessage).toBeVisible();
    expect(await savedHouseholds(api, userA.accessToken)).toEqual([]);
  });

  test('FR-11-AC5 choosing a household on the guest form switches the greeting to Whole family @regression', async ({
    api,
    guestListPage,
    guestFormPage,
    logIn,
    userA,
  }) => {
    // Arrange: a household of Sunil; logged in, on "Add a guest".
    const sunil = await api.createGuest(userA.accessToken, guestRow());
    const name = householdName();
    const householdId = await api.createHousehold(userA.accessToken, [sunil.id], { name });
    const kamala = guestRow();
    await logIn(userA);
    await guestFormPage.gotoAdd();

    // Act 1: type the name and choose the household.
    await guestFormPage.fillForm({ name: kamala.full_name, household: name });

    // Assert 1: the greeting follows before saving, and it is not the guest's own.
    await expect(guestFormPage.greetingChoice('Whole family')).toBeChecked();
    await expect(guestFormPage.ownGreetingNote).toBeHidden();

    // Act 2: choose "No household" again, then the household again, and add the guest.
    await guestFormPage.fillForm({ household: 'No household' });
    await expect(guestFormPage.greetingChoice('You')).toBeChecked();
    await guestFormPage.fillForm({ household: name });
    await guestFormPage.addButton.click();

    // Assert 2: the guest is listed in the household, greeted "Whole family".
    await expect(guestListPage.memberCardsOf(name)).toHaveCount(2);
    await expect(guestListPage.cardDetail(kamala.full_name, 'guest-greeting')).toHaveText(
      'Whole family',
    );
    const saved = await api.select('guests', userA.accessToken, {
      full_name: `eq.${kamala.full_name}`,
      select: 'household_id,greeting,greeting_is_override',
    });
    expect(await saved.json()).toEqual([
      { household_id: householdId, greeting: 'family', greeting_is_override: false },
    ]);
  });

  test('FR-11-AC5 a guest with their own greeting keeps it when joining a household @regression', async ({
    api,
    guestFormPage,
    guestListPage,
    logIn,
    userA,
  }) => {
    // Arrange: a household of Sunil; Kamala on her own with her own greeting "Both of you".
    const sunil = await api.createGuest(userA.accessToken, guestRow());
    const name = householdName();
    const householdId = await api.createHousehold(userA.accessToken, [sunil.id], { name });
    const kamala = await api.createGuest(userA.accessToken, guestRow());
    await api.update(
      'guests',
      userA.accessToken,
      { id: `eq.${kamala.id}` },
      {
        greeting: 'both',
        greeting_is_override: true,
      },
    );
    await logIn(userA);
    await guestFormPage.gotoEdit(kamala.id);

    // Act: choose the household and save.
    await guestFormPage.fillForm({ household: name });
    await expect(guestFormPage.greetingChoice('Both of you')).toBeChecked();
    await guestFormPage.saveButton.click();

    // Assert: in the household, still "Both of you" with the "Own greeting" marker.
    await expect(guestListPage.memberCardsOf(name)).toHaveCount(2);
    await expect(guestListPage.cardDetail(kamala.full_name, 'guest-own-greeting')).toBeVisible();
    expect(await savedState(api, userA.accessToken, kamala.id)).toEqual({
      household_id: householdId,
      greeting: 'both',
      greeting_is_override: true,
    });
  });

  test('FR-09-AC4 the guest form does not let a main contact leave their household @regression', async ({
    api,
    guestFormPage,
    householdFormPage,
    logIn,
    userA,
  }) => {
    // Arrange: a household of Sunil (main contact) and Kamala.
    const sunil = await api.createGuest(userA.accessToken, guestRow());
    const kamala = await api.createGuest(userA.accessToken, guestRow());
    const name = householdName();
    await api.createHousehold(userA.accessToken, [sunil.id, kamala.id], { name });
    await logIn(userA);

    // Act 1: open Sunil's Edit page.
    await guestFormPage.gotoEdit(sunil.id);

    // Assert 1: the household is shown as text (no list to change it), with "Edit household".
    await expect(guestFormPage.householdLocked).toContainText(name);
    await expect(guestFormPage.householdSelect).toHaveCount(0);

    // Act 2: an ordinary member's Edit page has the list, with their household chosen.
    await guestFormPage.gotoEdit(kamala.id);
    await expect(guestFormPage.householdSelect).toHaveValue(/.+/);

    // Act 3: back to Sunil, and follow "Edit household".
    await guestFormPage.gotoEdit(sunil.id);
    await guestFormPage.householdLocked.getByRole('link', { name: 'Edit household' }).click();

    // Assert 3: on the household's page.
    await expect(householdFormPage.nameInput).toHaveValue(name);
  });

  test('NFR-01 another user household shows "Household not found" @security @regression', async ({
    api,
    householdFormPage,
    logIn,
    userA,
    userB,
  }) => {
    // Arrange: user B's household; user A is logged in.
    const bGuest = await api.createGuest(userB.accessToken, guestRow());
    const bHouseholdId = await api.createHousehold(userB.accessToken, [bGuest.id]);
    await logIn(userA);

    // Act: user A types the address of B's household.
    await householdFormPage.gotoEdit(bHouseholdId);

    // Assert: nothing of B's household is shown.
    await expect(householdFormPage.notFound).toBeVisible();
    await expect(householdFormPage.nameInput).toHaveCount(0);
  });

  test('FR-09-AC1 "Make a household" without ticked guests explains how to choose them @regression', async ({
    householdFormPage,
    logIn,
    userA,
  }) => {
    // Arrange
    await logIn(userA);

    // Act: open the address directly.
    await householdFormPage.gotoNew();

    // Assert
    await expect(householdFormPage.chooseGuestsFirst).toContainText('press “Select guests”');
    await expect(householdFormPage.createButton).toHaveCount(0);
  });
});
