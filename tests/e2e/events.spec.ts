// events.spec.ts: end-to-end tests for F2 Events in the browser (issue #3).
//
// Covers:
//   FR-05-AC1: create an event with all fields; it appears in "My events". Empty list message.
//   FR-05-AC2: empty required fields are flagged and nothing is saved.
//   FR-05-AC3: a map link that isn't https is refused.
//   FR-05-AC4: Sinhala and Tamil titles and venues are shown exactly; dates in each language.
//   FR-06-AC1: edited values are shown in the app (RSVP pages come with F7).
//   FR-07-AC1: delete asks for confirmation; Cancel / Escape keep the event; confirm deletes it;
//              the dialog says how many guests are invited (F3a, #4).
//   FR-07-AC2: after deleting an event its guests stay in the guest list, without that event.
//   NFR-01:    another user's event can't be opened by changing the address, and after logging
//              out, the next user on the same browser doesn't see the first user's events.
//   NFR-07:    HTML typed into a title is shown as plain text and never runs.
//
// Set-up ("Arrange") mostly goes through the API (fast); the step being tested goes through the
// screen, like a user would. Test users and their events are deleted after each test.

import { test, expect } from '../fixtures';
import { eventRow, SINHALA, TAMIL, uniqueTag } from '../fixtures/data/events';
import { guestRow } from '../fixtures/data/guests';

test.describe('Create an event', () => {
  test('FR-05-AC1 a new couple sees an empty list with a Create event button @regression', async ({
    dashboardPage,
    logIn,
    userA,
  }) => {
    // Act: log in as a brand-new user (no events yet).
    await logIn(userA);

    // Assert: the "no events yet" message and the button to create one.
    await expect(dashboardPage.emptyMessage).toBeVisible();
    await expect(dashboardPage.createEventLink).toBeVisible();
    await expect(dashboardPage.eventCards).toHaveCount(0);
  });

  test('FR-05-AC1 a couple creates an event with all fields and sees it in My events @smoke @regression', async ({
    api,
    dashboardPage,
    eventFormPage,
    logIn,
    userA,
  }) => {
    // Arrange: logged in, on "Create an event".
    const title = `Nimali & Kasun's Wedding ${uniqueTag()}`;
    await logIn(userA);
    await dashboardPage.createEventLink.click();
    await expect(eventFormPage.createHeading).toBeVisible();

    // Act: fill in every field and create.
    await eventFormPage.fillForm({
      type: 'Wedding',
      title,
      coupleNames: 'Nimali & Kasun',
      date: '2027-01-15',
      startTime: '16:30',
      venueName: 'Galle Face Hotel',
      venueAddress: '2 Galle Road, Colombo 3',
      mapUrl: 'https://maps.app.goo.gl/AbC123',
      rsvpDeadline: '2027-01-01',
      language: 'si',
    });
    await eventFormPage.createButton.click();

    // Assert 1: back on "My events", with a notice and the new event's card.
    await expect(dashboardPage.notice).toHaveText('Event created.');
    await expect(dashboardPage.eventCard(title)).toBeVisible();
    await expect(dashboardPage.cardDetail(title, 'event-type')).toHaveText('Wedding');
    await expect(dashboardPage.cardDetail(title, 'event-couple-names')).toHaveText(
      'Nimali & Kasun',
    );
    await expect(dashboardPage.cardDetail(title, 'event-date')).toHaveText('15 January 2027');
    await expect(dashboardPage.cardDetail(title, 'event-time')).toHaveText('4:30 pm');
    await expect(dashboardPage.cardDetail(title, 'event-venue')).toHaveText('Galle Face Hotel');

    // Assert 2: the fields not shown on the card were saved too (checked in the database).
    const saved = await api.select('events', userA.accessToken, { title: `eq.${title}` });
    expect(await saved.json()).toMatchObject([
      {
        owner_id: userA.id,
        venue_address: '2 Galle Road, Colombo 3',
        map_url: 'https://maps.app.goo.gl/AbC123',
        rsvp_deadline: '2027-01-01',
        start_time: '16:30:00',
        language: 'si',
      },
    ]);
  });

  test('FR-05-AC2 empty required fields are flagged and nothing is saved @regression', async ({
    page,
    api,
    eventFormPage,
    logIn,
    userA,
  }) => {
    // Arrange: logged in, on an empty "Create an event" form.
    await logIn(userA);
    await eventFormPage.gotoCreate();

    // Act: press Create without filling anything in.
    await eventFormPage.createButton.click();

    // Assert 1: each required field shows its message and is marked as wrong.
    await expect(eventFormPage.errorFor('event-type')).toHaveText('Please choose one.');
    await expect(eventFormPage.errorFor('event-title')).toHaveText('This field is required.');
    await expect(eventFormPage.errorFor('event-date')).toHaveText('This field is required.');
    await expect(eventFormPage.errorFor('event-venue-name')).toHaveText('This field is required.');
    await expect(eventFormPage.titleInput).toHaveAttribute('aria-invalid', 'true');

    // Assert 2: optional fields show no error.
    await expect(eventFormPage.errorFor('event-couple-names')).toBeHidden();
    await expect(eventFormPage.errorFor('event-map-url')).toBeHidden();

    // Assert 3: still on the form, and nothing was saved.
    await expect(page).toHaveURL(/\/events\/new$/);
    expect(await (await api.select('events', userA.accessToken)).json()).toEqual([]);
  });

  test('FR-05-AC3 a map link that is not https is refused @security @regression', async ({
    page,
    api,
    dashboardPage,
    eventFormPage,
    logIn,
    userA,
  }) => {
    // Arrange: a valid form, except the map link is plain http.
    const title = `Homecoming ${uniqueTag()}`;
    await logIn(userA);
    await eventFormPage.gotoCreate();
    await eventFormPage.fillForm({
      type: 'Homecoming',
      title,
      date: '2027-01-20',
      venueName: 'Kandy Hotel',
      mapUrl: 'http://maps.google.com',
    });

    // Act 1: try to create.
    await eventFormPage.createButton.click();

    // Assert 1: the link is refused with a clear message, and nothing is saved.
    await expect(eventFormPage.errorFor('event-map-url')).toHaveText(
      'Enter a link that starts with https://, for example from Google Maps.',
    );
    await expect(page).toHaveURL(/\/events\/new$/);
    expect(await (await api.select('events', userA.accessToken)).json()).toEqual([]);

    // Act 2: correct the link to https and create again.
    await eventFormPage.fillForm({ mapUrl: 'https://maps.app.goo.gl/Kandy1' });
    await eventFormPage.createButton.click();

    // Assert 2: now it is saved.
    await expect(dashboardPage.eventCard(title)).toBeVisible();
  });

  test('FR-05-AC4 Sinhala and Tamil titles and venues are shown exactly, with dates in each language @regression', async ({
    api,
    homePage,
    dashboardPage,
    eventFormPage,
    logIn,
    userA,
  }) => {
    // Arrange: a Tamil event made through the API; logged in.
    await api.createEvent(
      userA.accessToken,
      eventRow({ title: TAMIL.title, venue_name: TAMIL.venue, event_date: '2027-01-20' }),
    );
    await logIn(userA);

    // Act 1: create a Sinhala event through the form.
    await eventFormPage.gotoCreate();
    await eventFormPage.fillForm({
      type: 'Wedding',
      title: SINHALA.title,
      date: '2027-01-15',
      venueName: SINHALA.venue,
    });
    await eventFormPage.createButton.click();

    // Assert 1: both titles and venues appear exactly as typed.
    await expect(dashboardPage.eventCard(SINHALA.title)).toBeVisible();
    await expect(dashboardPage.cardDetail(SINHALA.title, 'event-venue')).toHaveText(SINHALA.venue);
    await expect(dashboardPage.cardDetail(TAMIL.title, 'event-venue')).toHaveText(TAMIL.venue);

    // Act 2 + Assert 2: in Sinhala, the date reads "2027 ජනවාරි 15" (NFR-10).
    await homePage.chooseLanguage('si');
    await expect(dashboardPage.cardDetail(SINHALA.title, 'event-date')).toHaveText('2027 ජනවාරි 15');
    await expect(dashboardPage.cardDetail(SINHALA.title, 'event-type')).toHaveText('විවාහ මංගල්‍යය');

    // Act 3 + Assert 3: in Tamil, the date reads "20 ஜனவரி 2027".
    await homePage.chooseLanguage('ta');
    await expect(dashboardPage.cardDetail(TAMIL.title, 'event-date')).toHaveText('20 ஜனவரி 2027');
  });
});

test.describe('Edit an event', () => {
  test('FR-06-AC1 the edit form shows the saved values, and changes appear in My events @regression', async ({
    page,
    api,
    dashboardPage,
    eventFormPage,
    logIn,
    userA,
  }) => {
    // Arrange: an event made through the API; logged in.
    const oldTitle = `Wedding ${uniqueTag()}`;
    const newTitle = `Wedding at Kandy ${uniqueTag()}`;
    await api.createEvent(userA.accessToken, eventRow({ title: oldTitle }));
    await logIn(userA);

    // Act 1: press Edit on the event.
    await dashboardPage.editButton(oldTitle).click();

    // Assert 1: the form shows what was saved.
    await expect(eventFormPage.editHeading).toBeVisible();
    await expect(eventFormPage.typeRadio('Wedding')).toBeChecked();
    await expect(eventFormPage.titleInput).toHaveValue(oldTitle);
    await expect(eventFormPage.dateInput).toHaveValue('2027-01-15');
    await expect(eventFormPage.startTimeInput).toHaveValue('16:30');
    await expect(eventFormPage.mapUrlInput).toHaveValue('https://maps.app.goo.gl/AbC123');
    await expect(eventFormPage.languageSelect).toHaveValue('en');

    // Act 2: change the title, date, time and venue, and save.
    await eventFormPage.fillForm({
      title: newTitle,
      date: '2027-02-10',
      startTime: '09:00',
      venueName: 'Earl’s Regency, Kandy',
    });
    await eventFormPage.saveButton.click();

    // Assert 2: back on the list with the new values; the old title is gone.
    await expect(dashboardPage.notice).toHaveText('Changes saved.');
    await expect(dashboardPage.cardDetail(newTitle, 'event-date')).toHaveText('10 February 2027');
    await expect(dashboardPage.cardDetail(newTitle, 'event-time')).toHaveText('9:00 am');
    await expect(dashboardPage.cardDetail(newTitle, 'event-venue')).toHaveText(
      'Earl’s Regency, Kandy',
    );
    await expect(dashboardPage.eventCard(oldTitle)).toHaveCount(0);

    // Assert 3: after a reload (fresh from the database), the change is still there.
    await page.reload();
    await expect(dashboardPage.eventCard(newTitle)).toBeVisible();
  });

  test('NFR-01 user A cannot open user B event by changing the address @security @regression', async ({
    page,
    api,
    eventFormPage,
    logIn,
    userA,
    userB,
  }) => {
    // Arrange: B has an event; A is logged in.
    const eventOfB = await api.createEvent(userB.accessToken, eventRow());
    await logIn(userA);

    // Act 1: A types the address of B's event.
    await eventFormPage.gotoEdit(eventOfB.id);

    // Assert 1: "Event not found", and none of B's details on the page.
    await expect(eventFormPage.notFound).toBeVisible();
    await expect(page.getByText(eventOfB.title)).toHaveCount(0);
    await expect(eventFormPage.titleInput).toHaveCount(0);

    // Act 2 + Assert 2: a made-up id gives the same answer.
    await eventFormPage.gotoEdit('not-a-real-event');
    await expect(eventFormPage.notFound).toBeVisible();
  });
});

test.describe('Delete an event', () => {
  test('FR-07-AC1 delete asks for confirmation; Cancel and Escape keep the event @regression', async ({
    page,
    api,
    dashboardPage,
    logIn,
    userA,
  }) => {
    // Arrange: one event; logged in.
    const title = `Wedding ${uniqueTag()}`;
    await api.createEvent(userA.accessToken, eventRow({ title }));
    await logIn(userA);

    // Act 1: open the dialog with the keyboard (focus the Delete button, press Enter).
    await dashboardPage.deleteButton(title).focus();
    await page.keyboard.press('Enter');

    // Assert 1: the dialog asks, naming the event; the focus starts on the safe "Cancel".
    await expect(dashboardPage.deleteDialog).toBeVisible();
    await expect(dashboardPage.deleteDialog).toContainText(
      `"${title}" will be deleted permanently`,
    );
    await expect(dashboardPage.cancelDeleteButton).toBeFocused();

    // Act 2: Cancel.
    await dashboardPage.cancelDeleteButton.click();

    // Assert 2: dialog closed, event still listed, focus back on its Delete button.
    await expect(dashboardPage.deleteDialog).toBeHidden();
    await expect(dashboardPage.eventCard(title)).toBeVisible();
    await expect(dashboardPage.deleteButton(title)).toBeFocused();

    // Act 3 + Assert 3: open again and press Escape: also closes without deleting.
    await page.keyboard.press('Enter');
    await expect(dashboardPage.deleteDialog).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(dashboardPage.deleteDialog).toBeHidden();
    expect(await (await api.select('events', userA.accessToken)).json()).toHaveLength(1);
  });

  test('FR-07-AC1 confirming the dialog deletes the event @regression', async ({
    api,
    dashboardPage,
    logIn,
    userA,
  }) => {
    // Arrange: two events; logged in.
    const toDelete = `Wedding ${uniqueTag()}`;
    const toKeep = `Homecoming ${uniqueTag()}`;
    await api.createEvent(userA.accessToken, eventRow({ title: toDelete }));
    await api.createEvent(userA.accessToken, eventRow({ title: toKeep, type: 'homecoming' }));
    await logIn(userA);

    // Act: Delete → "Delete event".
    await dashboardPage.deleteButton(toDelete).click();
    await dashboardPage.confirmDeleteButton.click();

    // Assert 1: notice shown; only the other event is left.
    await expect(dashboardPage.notice).toHaveText('Event deleted.');
    await expect(dashboardPage.deleteDialog).toBeHidden();
    await expect(dashboardPage.eventCard(toDelete)).toHaveCount(0);
    await expect(dashboardPage.eventCard(toKeep)).toBeVisible();

    // Assert 2: really gone from the database.
    const rows = (await (await api.select('events', userA.accessToken)).json()) as {
      title: string;
    }[];
    expect(rows.map((row) => row.title)).toEqual([toKeep]);
  });
});

test.describe('Delete an event that has guests', () => {
  test('FR-07-AC1 FR-07-AC2 the dialog counts the invited guests, who stay in the guest list @regression', async ({
    api,
    dashboardPage,
    guestListPage,
    logIn,
    userA,
  }) => {
    // Arrange: a wedding with two invited guests, one of them also invited to the homecoming.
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
    await api.inviteGuest(userA.accessToken, both.id, wedding.id);
    await api.inviteGuest(userA.accessToken, both.id, homecoming.id);
    await api.inviteGuest(userA.accessToken, weddingOnly.id, wedding.id);
    await logIn(userA);

    // Act 1: Delete on the wedding.
    await dashboardPage.deleteButton(wedding.title).click();

    // Assert 1: the dialog says how many guests are invited and that they stay (FR-07-AC1).
    await expect(dashboardPage.deleteDialog).toContainText(
      '2 invited guests will stay in your guest list, without this event.',
    );

    // Act 2: confirm, then open the guest list.
    await dashboardPage.confirmDeleteButton.click();
    await expect(dashboardPage.notice).toHaveText('Event deleted.');
    await dashboardPage.guestListLink.click();

    // Assert 2: both guests are still there (FR-07-AC2); only the wedding is gone from them.
    await expect(guestListPage.count).toHaveText('2 guests');
    await expect(guestListPage.cardDetail(both.full_name, 'guest-events')).toHaveText(
      homecoming.title,
    );
    await expect(guestListPage.cardDetail(weddingOnly.full_name, 'guest-events')).toHaveText(
      'Not invited to any event yet',
    );
  });

  test('FR-07-AC1 the dialog of an event without guests does not mention guests @regression', async ({
    api,
    dashboardPage,
    logIn,
    userA,
  }) => {
    // Arrange: one event, no guests.
    const event = await api.createEvent(userA.accessToken, eventRow());
    await logIn(userA);

    // Act: open its delete dialog.
    await dashboardPage.deleteButton(event.title).click();

    // Assert: the usual text, and no sentence about guests.
    await expect(dashboardPage.deleteDialog).toContainText('will be deleted permanently');
    await expect(dashboardPage.deleteDialog).not.toContainText('guest');
  });
});

test.describe('Events: privacy and safety', () => {
  test('NFR-01 after log out, the next user on the same browser does not see the first user events @security @regression', async ({
    page,
    api,
    dashboardPage,
    logIn,
    userA,
    userB,
  }) => {
    // Arrange: A has an event and sees it.
    const title = `A private wedding ${uniqueTag()}`;
    await api.createEvent(userA.accessToken, eventRow({ title }));
    await logIn(userA);
    await expect(dashboardPage.eventCard(title)).toBeVisible();

    // Act: A logs out; B logs in on the same browser tab.
    await dashboardPage.logOut();
    await logIn(userB);

    // Assert: B sees an empty list, and A's event appears nowhere.
    await expect(dashboardPage.emptyMessage).toBeVisible();
    await expect(page.getByText(title)).toHaveCount(0);
  });

  test('NFR-07 HTML typed into a title is shown as plain text and never runs @security @regression', async ({
    page,
    api,
    dashboardPage,
    logIn,
    userA,
  }) => {
    // Arrange: titles containing code (the "hostile input" data set). If the page ever treated
    // them as HTML, the browser would show an alert pop-up; we listen for one.
    const hostileTitles = ['<script>alert(1)</script>', '<img src=x onerror=alert(1)>'];
    for (const title of hostileTitles) {
      await api.createEvent(userA.accessToken, eventRow({ title }));
    }
    const alerts: string[] = [];
    page.on('dialog', (dialog) => {
      alerts.push(dialog.message());
      void dialog.dismiss();
    });

    // Act: open "My events".
    await logIn(userA);

    // Assert: each title appears as the exact characters typed, and no alert ever opened.
    for (const title of hostileTitles) {
      await expect(dashboardPage.eventCard(title)).toBeVisible();
      await expect(dashboardPage.eventCard(title).getByRole('heading')).toHaveText(title);
    }
    expect(alerts).toEqual([]);
  });
});
