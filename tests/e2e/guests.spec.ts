// guests.spec.ts: end-to-end tests for F3a, the guest list, in the browser (issue #4).
//
// Covers:
//   FR-08-AC1: add a guest with a name and optional phone, email and events; empty-list message.
//   FR-08-AC2: Sinhala and Tamil names are shown exactly as typed.
//   FR-08-AC3: phone numbers are shown in the one standard form (+94771234567; overseas kept).
//   FR-08-AC4/AC5/AC7: a wrong phone, a wrong email, an empty or 101-character name are flagged
//              and nothing is saved; 100 characters are fine.
//   FR-08-AC6: edit shows the saved values and saves changes; delete asks first; saving a guest
//              that was deleted elsewhere says so. (The RSVP-link part waits for F7.)
//   FR-10:     tick boxes set the events a guest is invited to; with no events the form says so.
//   FR-10-AC3: filter the list by event, with a count; the filter survives a page reload.
//   NFR-01:    another user's guest can't be opened by changing the address.
//   NFR-07:    HTML typed into a name is shown as plain text and never runs.
//   NFR-09:    a list longer than one database batch (1,001 guests) is shown in full: the first
//              50 cards at once, the rest as you scroll (owner decision 2026-12-31).
//   NFR-12:    "Show more guests" (for keyboard and screen-reader users) draws the next part and
//              moves the focus to the first new guest.
//
// Set-up ("Arrange") mostly goes through the API (fast); the step being tested goes through the
// screen, like a user would. Test users and their data are deleted after each test.
// Automated tests never open WhatsApp (CLAUDE.md WhatsApp safety rule); phones are only stored.

import { test, expect } from '../fixtures';
import { eventRow, uniqueTag } from '../fixtures/data/events';
import { GUEST_NAMES, guestRow } from '../fixtures/data/guests';

test.describe('Guest list: add a guest', () => {
  test('FR-08-AC1 a new couple opens the guest list from My events and sees an empty list @regression', async ({
    dashboardPage,
    guestListPage,
    logIn,
    userA,
  }) => {
    // Arrange: a brand-new user (no guests yet), logged in.
    await logIn(userA);

    // Act: open the guest list from "My events".
    await dashboardPage.guestListLink.click();

    // Assert: the empty-list message and the button to add a guest; no filter, no cards.
    await expect(guestListPage.heading).toBeVisible();
    await expect(guestListPage.emptyMessage).toBeVisible();
    await expect(guestListPage.addGuestLink).toBeVisible();
    await expect(guestListPage.guestCards).toHaveCount(0);
    await expect(guestListPage.filter).toHaveCount(0);

    // And "My events" leads back.
    await guestListPage.myEventsLink.click();
    await expect(dashboardPage.heading).toBeVisible();
  });

  test('FR-08-AC1 FR-08-AC3 FR-10 a couple adds a guest with all details and events @smoke @regression', async ({
    api,
    guestListPage,
    guestFormPage,
    logIn,
    userA,
  }) => {
    // Arrange: two events (wedding and homecoming); logged in, on the guest list.
    const wedding = await api.createEvent(userA.accessToken, eventRow());
    const homecoming = await api.createEvent(
      userA.accessToken,
      eventRow({
        type: 'homecoming',
        title: `Homecoming ${uniqueTag()}`,
        event_date: '2027-01-20',
      }),
    );
    const name = `Sunil Perera ${uniqueTag()}`;
    await logIn(userA);
    await guestListPage.goto();

    // Act: Add guest → fill in everything, typing the phone the usual way → Add guest.
    await guestListPage.addGuestLink.click();
    await expect(guestFormPage.addHeading).toBeVisible();
    await guestFormPage.fillForm({
      name,
      phone: '077 123 4567',
      email: 'sunil@example.test',
      tick: [wedding.title, homecoming.title],
    });
    await guestFormPage.addButton.click();

    // Assert 1: back on the list with a notice and the new guest's card. The phone is shown in
    // the standard form (FR-08-AC3); both events are listed, soonest first.
    await expect(guestListPage.notice).toHaveText('Guest added.');
    await expect(guestListPage.guestCard(name)).toBeVisible();
    await expect(guestListPage.cardDetail(name, 'guest-phone')).toHaveText('+94771234567');
    await expect(guestListPage.cardDetail(name, 'guest-email')).toHaveText('sunil@example.test');
    await expect(guestListPage.cardDetail(name, 'guest-events')).toHaveText(
      `${wedding.title}, ${homecoming.title}`,
    );
    await expect(guestListPage.count).toHaveText('1 guest');

    // Assert 2: saved that way in the database too, owned by A, with one invitation per event.
    const saved = (await (
      await api.select('guests', userA.accessToken, { full_name: `eq.${name}` })
    ).json()) as { id: string; owner_id: string; phone_e164: string }[];
    expect(saved).toMatchObject([{ owner_id: userA.id, phone_e164: '+94771234567' }]);
    const invitations = (await (
      await api.select('invitations', userA.accessToken, { guest_id: `eq.${saved[0]?.id}` })
    ).json()) as { event_id: string }[];
    expect(invitations.map((row) => row.event_id).sort()).toEqual(
      [wedding.id, homecoming.id].sort(),
    );
  });

  test('FR-08-AC2 FR-08-AC3 Sinhala and Tamil names are shown exactly; an overseas number is kept @regression', async ({
    api,
    guestListPage,
    guestFormPage,
    logIn,
    userA,
  }) => {
    // Arrange: a Tamil-named guest already exists (added through the API); logged in.
    await api.createGuest(userA.accessToken, guestRow({ full_name: GUEST_NAMES.tamil }));
    await logIn(userA);

    // Act: add a Sinhala-named guest (with "joined letters") through the form, with an overseas
    // number written with spaces.
    await guestFormPage.gotoAdd();
    await guestFormPage.fillForm({ name: GUEST_NAMES.sinhalaJoined, phone: '+61 491 570 006' });
    await guestFormPage.addButton.click();

    // Assert: both names are shown character for character; the overseas number has only its
    // spaces removed.
    await expect(guestListPage.notice).toHaveText('Guest added.');
    await expect(guestListPage.guestCard(GUEST_NAMES.sinhalaJoined)).toBeVisible();
    await expect(guestListPage.guestCard(GUEST_NAMES.tamil)).toBeVisible();
    await expect(guestListPage.cardDetail(GUEST_NAMES.sinhalaJoined, 'guest-phone')).toHaveText(
      '+61491570006',
    );
    await expect(guestListPage.count).toHaveText('2 guests');
  });

  test('FR-08-AC4 FR-08-AC5 FR-08-AC7 wrong values are flagged and nothing is saved @regression', async ({
    api,
    guestListPage,
    guestFormPage,
    logIn,
    userA,
  }) => {
    // Arrange: logged in, on "Add a guest".
    await logIn(userA);
    await guestFormPage.gotoAdd();

    // Act 1: press Add guest with an empty name.
    await guestFormPage.addButton.click();

    // Assert 1: the name is required; the box is marked invalid and the cursor moved to it.
    await expect(guestFormPage.errorFor('guest-name')).toHaveText('This field is required.');
    await expect(guestFormPage.nameInput).toHaveAttribute('aria-invalid', 'true');
    await expect(guestFormPage.nameInput).toBeFocused();

    // Act 2: a 101-character name, a landline number and a badly shaped email.
    await guestFormPage.fillForm({
      name: 'අ'.repeat(101),
      phone: '011 234 5678',
      email: 'sunil@example',
    });
    await guestFormPage.addButton.click();

    // Assert 2: one clear message under each box (FR-08-AC7, AC4, AC5).
    await expect(guestFormPage.errorFor('guest-name')).toHaveText('Use 100 characters or fewer.');
    await expect(guestFormPage.errorFor('guest-phone')).toHaveText(
      'Enter a Sri Lankan mobile number (10 digits, starting with 07) or an overseas number starting with +.',
    );
    await expect(guestFormPage.errorFor('guest-email')).toHaveText(
      'Enter a valid email address, like name@example.com.',
    );
    await expect(guestFormPage.phoneInput).toHaveAttribute('aria-invalid', 'true');

    // Assert 3: nothing was saved, and we are still on the form.
    expect(await (await api.select('guests', userA.accessToken)).json()).toEqual([]);
    await expect(guestFormPage.addHeading).toBeVisible();

    // Act 3: a name of exactly 100 characters, a mobile written with letters, then fixed.
    await guestFormPage.fillForm({ name: 'අ'.repeat(100), phone: '077 ABC 4567', email: '' });
    await guestFormPage.addButton.click();
    await expect(guestFormPage.errorFor('guest-phone')).toBeVisible();
    await expect(guestFormPage.errorFor('guest-name')).toHaveCount(0);
    await guestFormPage.fillForm({ phone: '0771234567' });
    await guestFormPage.addButton.click();

    // Assert 4: now it is saved (100 characters are allowed).
    await expect(guestListPage.notice).toHaveText('Guest added.');
    await expect(guestListPage.guestCard('අ'.repeat(100))).toBeVisible();
  });

  test('FR-10 with no events the form says so, and the guest is listed as not invited yet @regression', async ({
    guestListPage,
    guestFormPage,
    logIn,
    userA,
  }) => {
    // Arrange: a user with no events; logged in, on "Add a guest".
    const name = `Kamala Silva ${uniqueTag()}`;
    await logIn(userA);
    await guestFormPage.gotoAdd();

    // Assert 1: instead of tick boxes, a note explains that events come first.
    await expect(guestFormPage.noEventsNote).toBeVisible();
    await expect(guestFormPage.noEventsNote).toContainText('You have no events yet.');

    // Act: add a guest with a name only.
    await guestFormPage.fillForm({ name });
    await guestFormPage.addButton.click();

    // Assert 2: listed, without phone or email, and "not invited to any event yet".
    await expect(guestListPage.guestCard(name)).toBeVisible();
    await expect(guestListPage.cardDetail(name, 'guest-phone')).toHaveCount(0);
    await expect(guestListPage.cardDetail(name, 'guest-email')).toHaveCount(0);
    await expect(guestListPage.cardDetail(name, 'guest-events')).toHaveText(
      'Not invited to any event yet',
    );
  });
});

test.describe('Guest list: edit and delete', () => {
  test('FR-08-AC6 FR-10 the edit form shows the saved values, and changes appear in the list @regression', async ({
    api,
    guestListPage,
    guestFormPage,
    logIn,
    userA,
  }) => {
    // Arrange: a guest invited to the wedding; a homecoming exists too. Logged in, on the list.
    const wedding = await api.createEvent(userA.accessToken, eventRow());
    const homecoming = await api.createEvent(
      userA.accessToken,
      eventRow({
        type: 'homecoming',
        title: `Homecoming ${uniqueTag()}`,
        event_date: '2027-01-20',
      }),
    );
    const guest = await api.createGuest(userA.accessToken, guestRow());
    await api.inviteGuest(userA.accessToken, guest.id, wedding.id);
    const newName = `Nimal Fernando ${uniqueTag()}`;
    await logIn(userA);
    await guestListPage.goto();

    // Act 1: open Edit for the guest.
    await guestListPage.editButton(guest.full_name).click();

    // Assert 1: the form shows the saved values, with only the wedding ticked.
    await expect(guestFormPage.editHeading).toBeVisible();
    await expect(guestFormPage.nameInput).toHaveValue(guest.full_name);
    await expect(guestFormPage.phoneInput).toHaveValue('+94771234567');
    await expect(guestFormPage.eventBox(wedding.title)).toBeChecked();
    await expect(guestFormPage.eventBox(homecoming.title)).not.toBeChecked();

    // Act 2: new name, phone written another way, email removed, homecoming INSTEAD of wedding.
    await guestFormPage.fillForm({
      name: newName,
      phone: '94 77 765 4321',
      email: '',
      tick: [homecoming.title],
      untick: [wedding.title],
    });
    await guestFormPage.saveButton.click();

    // Assert 2: back on the list with the new values; the old name is gone.
    await expect(guestListPage.notice).toHaveText('Changes saved.');
    await expect(guestListPage.guestCard(newName)).toBeVisible();
    await expect(guestListPage.guestCard(guest.full_name)).toHaveCount(0);
    await expect(guestListPage.cardDetail(newName, 'guest-phone')).toHaveText('+94777654321');
    await expect(guestListPage.cardDetail(newName, 'guest-email')).toHaveCount(0);
    await expect(guestListPage.cardDetail(newName, 'guest-events')).toHaveText(homecoming.title);
  });

  test('FR-08-AC6 a guest with only one event to choose from keeps the box as saved @regression', async ({
    api,
    guestListPage,
    guestFormPage,
    logIn,
    userA,
  }) => {
    // Why: with a single tick box on the page, form libraries easily mix up "ticked" and "not
    // ticked". This checks both directions with exactly one event.

    // Arrange: one event; a guest NOT invited to it.
    const wedding = await api.createEvent(userA.accessToken, eventRow());
    const guest = await api.createGuest(userA.accessToken, guestRow());
    await logIn(userA);

    // Act 1 + Assert 1: the edit form shows the box unticked; tick it and save.
    await guestFormPage.gotoEdit(guest.id);
    await expect(guestFormPage.eventBox(wedding.title)).not.toBeChecked();
    await guestFormPage.fillForm({ tick: [wedding.title] });
    await guestFormPage.saveButton.click();
    await expect(guestListPage.cardDetail(guest.full_name, 'guest-events')).toHaveText(
      wedding.title,
    );

    // Act 2 + Assert 2: the edit form now shows it ticked; untick it and save.
    await guestFormPage.gotoEdit(guest.id);
    await expect(guestFormPage.eventBox(wedding.title)).toBeChecked();
    await guestFormPage.fillForm({ untick: [wedding.title] });
    await guestFormPage.saveButton.click();
    await expect(guestListPage.cardDetail(guest.full_name, 'guest-events')).toHaveText(
      'Not invited to any event yet',
    );
  });

  test('FR-08-AC6 delete asks for confirmation; Cancel keeps the guest, confirming deletes them @regression', async ({
    api,
    guestListPage,
    logIn,
    userA,
  }) => {
    // Arrange: two guests, one invited to an event; logged in, on the list.
    const event = await api.createEvent(userA.accessToken, eventRow());
    const toDelete = await api.createGuest(userA.accessToken, guestRow());
    const toKeep = await api.createGuest(userA.accessToken, guestRow());
    await api.inviteGuest(userA.accessToken, toDelete.id, event.id);
    await logIn(userA);
    await guestListPage.goto();

    // Act 1: Delete → the dialog names the guest; Cancel.
    await guestListPage.deleteButton(toDelete.full_name).click();
    await expect(guestListPage.deleteDialog).toBeVisible();
    await expect(guestListPage.deleteDialog).toContainText(
      `"${toDelete.full_name}" will be removed from your guest list and from every event.`,
    );
    await expect(guestListPage.cancelDeleteButton).toBeFocused();
    await guestListPage.cancelDeleteButton.click();

    // Assert 1: nothing deleted.
    await expect(guestListPage.deleteDialog).toBeHidden();
    await expect(guestListPage.guestCard(toDelete.full_name)).toBeVisible();

    // Act 2: Delete → Delete guest.
    await guestListPage.deleteButton(toDelete.full_name).click();
    await guestListPage.confirmDeleteButton.click();

    // Assert 2: notice; only the other guest is left; the guest's invitation went with them.
    await expect(guestListPage.notice).toHaveText('Guest deleted.');
    await expect(guestListPage.guestCard(toDelete.full_name)).toHaveCount(0);
    await expect(guestListPage.guestCard(toKeep.full_name)).toBeVisible();
    await expect(guestListPage.count).toHaveText('1 guest');
    expect(await (await api.select('invitations', userA.accessToken)).json()).toEqual([]);
  });

  test('FR-08-AC6 saving a guest that was deleted on another device says so @regression', async ({
    api,
    guestFormPage,
    logIn,
    userA,
  }) => {
    // Arrange: the edit form of a guest is open.
    const guest = await api.createGuest(userA.accessToken, guestRow());
    await logIn(userA);
    await guestFormPage.gotoEdit(guest.id);
    await expect(guestFormPage.nameInput).toHaveValue(guest.full_name);

    // Act: meanwhile the guest is deleted elsewhere; then Save is pressed here.
    await api.remove('guests', userA.accessToken, { id: `eq.${guest.id}` });
    await guestFormPage.fillForm({ name: 'Changed name' });
    await guestFormPage.saveButton.click();

    // Assert: a clear message; the guest is not re-created.
    await expect(guestFormPage.formError).toHaveText(
      'This guest no longer exists. They may have been deleted on another device.',
    );
    expect(await (await api.select('guests', userA.accessToken)).json()).toEqual([]);
  });
});

test.describe('Guest list: filter by event', () => {
  test('FR-10-AC3 filtering by an event shows only its guests, with a count @regression', async ({
    page,
    api,
    guestListPage,
    logIn,
    userA,
  }) => {
    // Arrange: a wedding with two guests, a homecoming with one of them, and a third guest with
    // no events. Logged in, on the list.
    const wedding = await api.createEvent(userA.accessToken, eventRow());
    const homecoming = await api.createEvent(
      userA.accessToken,
      eventRow({
        type: 'homecoming',
        title: `Homecoming ${uniqueTag()}`,
        event_date: '2027-01-20',
      }),
    );
    const both = await api.createGuest(userA.accessToken, guestRow());
    const weddingOnly = await api.createGuest(userA.accessToken, guestRow());
    const noEvents = await api.createGuest(userA.accessToken, guestRow());
    await api.inviteGuest(userA.accessToken, both.id, wedding.id);
    await api.inviteGuest(userA.accessToken, both.id, homecoming.id);
    await api.inviteGuest(userA.accessToken, weddingOnly.id, wedding.id);
    await logIn(userA);
    await guestListPage.goto();

    // Assert 1: all three guests, "3 guests".
    await expect(guestListPage.count).toHaveText('3 guests');
    await expect(guestListPage.guestCards).toHaveCount(3);

    // Act 2: show only the wedding's guests.
    await guestListPage.filter.selectOption({ label: wedding.title });

    // Assert 2: two guests, with the event named in the count.
    await expect(guestListPage.count).toHaveText(`2 guests invited to ${wedding.title}`);
    await expect(guestListPage.guestCards).toHaveCount(2);
    await expect(guestListPage.guestCard(noEvents.full_name)).toHaveCount(0);

    // Act 3: switch to the homecoming, then reload the page.
    await guestListPage.filter.selectOption({ label: homecoming.title });
    await page.reload();

    // Assert 3: the filter survived the reload (it is in the address): one guest.
    await expect(guestListPage.count).toHaveText(`1 guest invited to ${homecoming.title}`);
    await expect(guestListPage.guestCard(both.full_name)).toBeVisible();
    await expect(guestListPage.guestCards).toHaveCount(1);

    // Act 4 + Assert 4: back to all guests.
    await guestListPage.filter.selectOption({ label: 'All guests' });
    await expect(guestListPage.count).toHaveText('3 guests');
  });

  test('FR-10-AC3 an event with no guests shows a message; an unknown event in the address shows everyone @regression', async ({
    api,
    guestListPage,
    logIn,
    userA,
  }) => {
    // Arrange: an event with no guests, and one guest; logged in.
    const event = await api.createEvent(userA.accessToken, eventRow());
    await api.createGuest(userA.accessToken, guestRow());
    await logIn(userA);

    // Act 1 + Assert 1: filtered to the empty event: "0 guests invited to ..." and a message.
    await guestListPage.goto(event.id);
    await expect(guestListPage.count).toHaveText(`0 guests invited to ${event.title}`);
    await expect(guestListPage.emptyForEventMessage).toBeVisible();

    // Act 2 + Assert 2: an address with an event id that isn't one of the user's events
    // (e.g. a deleted event) simply shows all guests.
    await guestListPage.goto('3f2b8c1e-9d4a-4c6b-8e2f-1a2b3c4d5e6f');
    await expect(guestListPage.count).toHaveText('1 guest');
    await expect(guestListPage.filter).toHaveValue('');
  });

  test('NFR-09 a list longer than one database batch shows every guest @regression @slow', async ({
    api,
    guestListPage,
    logIn,
    userA,
  }) => {
    test.slow();

    // Arrange: 1,001 guests (the database sends at most 1,000 per request), created in one
    // API call. Names are numbered so the last one can be checked.
    const tag = uniqueTag();
    const rows = Array.from({ length: 1001 }, (_, index) =>
      guestRow({
        full_name: `Guest ${String(index + 1).padStart(4, '0')} ${tag}`,
        phone_e164: null,
        email: null,
      }),
    );
    expect(await api.createGuests(userA.accessToken, rows)).toBe(1001);
    await logIn(userA);

    // Act 1: open the guest list.
    await guestListPage.goto();

    // Assert 1: all 1,001 are counted, but only the first 50 cards are drawn: long lists are
    // drawn as you scroll (owner decision 2026-12-31, risks K-19 and K-61).
    await expect(guestListPage.count).toHaveText('1001 guests');
    await expect(guestListPage.guestCards).toHaveCount(50);
    await expect(guestListPage.showMoreButton).toHaveText('Show more guests (951 not shown yet)');

    // Act 2: scroll down like a person until every card is drawn.
    await guestListPage.scrollUntilDrawn(1001);

    // Assert 2: the last guest is there, and the button is gone (nothing left to show).
    await expect(guestListPage.guestCard(`Guest 1001 ${tag}`)).toBeVisible();
    await expect(guestListPage.showMoreButton).toHaveCount(0);
  });

  test('NFR-12 "Show more guests" draws the next part and moves the focus to the first new guest @regression @a11y', async ({
    api,
    page,
    guestListPage,
    logIn,
    userA,
  }) => {
    // Arrange: a browser that never reports "the end of the list is near" (like a screen-reader
    // user whose reading doesn't scroll the page), so only the button can draw more. Done with a
    // stand-in for the browser's IntersectionObserver that never calls back.
    await page.addInitScript(() => {
      class NeverNear {
        observe() {}
        unobserve() {}
        disconnect() {}
        takeRecords() {
          return [];
        }
      }
      Object.defineProperty(window, 'IntersectionObserver', { value: NeverNear });
    });
    // 300 guests, numbered so their order on the list is known; logged in; on the list.
    const tag = uniqueTag();
    const rows = Array.from({ length: 300 }, (_, index) =>
      guestRow({
        full_name: `Guest ${String(index + 1).padStart(3, '0')} ${tag}`,
        phone_e164: null,
        email: null,
      }),
    );
    expect(await api.createGuests(userA.accessToken, rows)).toBe(300);
    await logIn(userA);
    await guestListPage.goto();
    await expect(guestListPage.guestCards).toHaveCount(50);

    // Act: press "Show more guests" with the keyboard.
    await guestListPage.showMoreButton.press('Enter');

    // Assert: 200 more are drawn (250), the button counts the 50 still missing, and the focus is
    // on the first new guest's Edit button (number 51), so reading carries on from there.
    await expect(guestListPage.guestCards).toHaveCount(250);
    await expect(guestListPage.showMoreButton).toHaveText('Show more guests (50 not shown yet)');
    await expect(guestListPage.editButton(`Guest 051 ${tag}`)).toBeFocused();
  });
});

test.describe('Guests: privacy and safety', () => {
  test('NFR-01 user A cannot open user B guest by changing the address @security @regression', async ({
    api,
    guestFormPage,
    guestListPage,
    logIn,
    userA,
    userB,
  }) => {
    // Arrange: B has a guest; A is logged in.
    const guestOfB = await api.createGuest(userB.accessToken, guestRow());
    await logIn(userA);

    // Act: A types the address of B's guest's edit page.
    await guestFormPage.gotoEdit(guestOfB.id);

    // Assert 1: "Guest not found": no form, nothing of B's guest is shown.
    await expect(guestFormPage.notFound).toBeVisible();
    await expect(guestFormPage.nameInput).toHaveCount(0);
    await expect(guestFormPage.notFound).not.toContainText(guestOfB.full_name);

    // Assert 2: A's own list is empty (B's guest is not listed either).
    await guestListPage.goto();
    await expect(guestListPage.emptyMessage).toBeVisible();
  });

  test('NFR-07 HTML typed into a name is shown as plain text and never runs @security @regression', async ({
    page,
    guestFormPage,
    guestListPage,
    logIn,
    userA,
  }) => {
    // Arrange: fail the test if any pop-up ("dialog" in browser terms, e.g. alert()) appears.
    let popUpOpened = false;
    page.on('dialog', (dialog) => {
      popUpOpened = true;
      void dialog.dismiss();
    });
    const name = `<img src=x onerror=alert(1)> ${uniqueTag()}`;
    await logIn(userA);

    // Act: add a guest whose name is a piece of HTML.
    await guestFormPage.gotoAdd();
    await guestFormPage.fillForm({ name });
    await guestFormPage.addButton.click();

    // Assert: the name is shown as those exact characters; no image element was created and no
    // pop-up opened.
    await expect(guestListPage.guestCard(name)).toBeVisible();
    await expect(guestListPage.guestCard(name).getByRole('heading')).toHaveText(name);
    await expect(guestListPage.guestCard(name).getByRole('img')).toHaveCount(0);
    expect(popUpOpened).toBe(false);
  });
});
