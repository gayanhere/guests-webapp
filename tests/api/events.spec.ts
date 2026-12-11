// events.spec.ts (API): the database itself refuses bad event data (architecture AD-10).
//
// Why: the form checks values in the browser, but anyone can skip the form and call the database
// API directly with the public key. These tests do exactly that, as a logged-in user, and check
// that the database's own rules (check constraints) refuse what the form would refuse.
//
// Selenium/Java comparison: RestAssured tests sending invalid payloads straight to the API.
//
// Database error codes used below:
//   23502 = a required value is missing ("not null")
//   23514 = a rule was broken ("check constraint")
// The database API answers both with HTTP 400.

import { test, expect } from '../fixtures';
import { eventRow, SINHALA, TAMIL } from '../fixtures/data/events';

const MISSING_REQUIRED = '23502';
const RULE_BROKEN = '23514';

test.describe('events table: the database checks the values', () => {
  test('FR-05-AC2 the database refuses an event without type, title, date or venue name @regression', async ({
    api,
    userA,
  }) => {
    // Act + Assert: each required column left out on its own is refused.
    for (const column of ['type', 'title', 'event_date', 'venue_name'] as const) {
      const row: Record<string, unknown> = { ...eventRow() };
      delete row[column];
      const response = await api.insert('events', userA.accessToken, row);
      expect(response.status(), `without ${column}`).toBe(400);
      expect(await response.json(), `without ${column}`).toMatchObject({ code: MISSING_REQUIRED });
    }

    // And a title or venue made only of spaces counts as empty.
    for (const changes of [{ title: '   ' }, { venue_name: '' }]) {
      const response = await api.insert('events', userA.accessToken, eventRow(changes));
      expect(response.status(), JSON.stringify(changes)).toBe(400);
      expect(await response.json()).toMatchObject({ code: RULE_BROKEN });
    }

    // Nothing was saved.
    expect(await (await api.select('events', userA.accessToken)).json()).toEqual([]);
  });

  test('FR-05-AC1 the database only accepts wedding or homecoming, and si / ta / en @regression', async ({
    api,
    userA,
  }) => {
    // Act + Assert: an unknown type and an unknown language are refused.
    for (const changes of [{ type: 'birthday' }, { language: 'fr' }]) {
      const response = await api.insert('events', userA.accessToken, eventRow(changes));
      expect(response.status(), JSON.stringify(changes)).toBe(400);
      expect(await response.json()).toMatchObject({ code: RULE_BROKEN });
    }

    // And both valid types are accepted (a homecoming in Tamil here).
    const homecoming = await api.insert(
      'events',
      userA.accessToken,
      eventRow({ type: 'homecoming', language: 'ta' }),
    );
    expect(homecoming.status()).toBe(201);
  });

  test('FR-05-AC3 the database only accepts https map links @security @regression', async ({
    api,
    userA,
  }) => {
    // Act + Assert 1: links that are not plain, safe https links are refused.
    const badLinks = [
      'http://maps.google.com', // not https
      'javascript:alert(1)', // would run code when clicked
      'https://', // no website
      'https://maps.google.com@bad.example/x', // hides the real website (bad.example)
      'https://maps.google.com/Galle Face', // spaces
      'HTTPS://maps.google.com', // the form saves it as lower-case "https://" instead
    ];
    for (const link of badLinks) {
      const response = await api.insert('events', userA.accessToken, eventRow({ map_url: link }));
      expect(response.status(), link).toBe(400);
      expect(await response.json(), link).toMatchObject({ code: RULE_BROKEN });
    }

    // Act + Assert 2: a normal Google Maps link and "no link at all" are accepted.
    for (const link of ['https://maps.app.goo.gl/AbC123', null]) {
      const response = await api.insert('events', userA.accessToken, eventRow({ map_url: link }));
      expect(response.status(), String(link)).toBe(201);
    }
  });

  test('FR-05-AC1 the database refuses an RSVP deadline after the event @regression', async ({
    api,
    userA,
  }) => {
    // Act 1: deadline one day AFTER the event.
    const late = await api.insert(
      'events',
      userA.accessToken,
      eventRow({ event_date: '2027-01-15', rsvp_deadline: '2027-01-16' }),
    );

    // Assert 1: refused.
    expect(late.status()).toBe(400);
    expect(await late.json()).toMatchObject({ code: RULE_BROKEN });

    // Act 2 + Assert 2: the deadline ON the event day is fine.
    const sameDay = await api.insert(
      'events',
      userA.accessToken,
      eventRow({ event_date: '2027-01-15', rsvp_deadline: '2027-01-15' }),
    );
    expect(sameDay.status()).toBe(201);
  });

  test('FR-05-AC1 the database enforces the text length limits @regression', async ({
    api,
    userA,
  }) => {
    // The limits (same as the form): title 120, couple names 120, venue name 150,
    // venue address 300, map link 500 characters.
    const limits = [
      { column: 'title', max: 120 },
      { column: 'couple_names', max: 120 },
      { column: 'venue_name', max: 150 },
      { column: 'venue_address', max: 300 },
    ];

    for (const { column, max } of limits) {
      // Act + Assert 1: exactly the limit (in Sinhala letters) is accepted.
      const atLimit = await api.insert(
        'events',
        userA.accessToken,
        eventRow({ [column]: 'අ'.repeat(max) }),
      );
      expect(atLimit.status(), `${column} at ${max}`).toBe(201);

      // Act + Assert 2: one character more is refused.
      const tooLong = await api.insert(
        'events',
        userA.accessToken,
        eventRow({ [column]: 'අ'.repeat(max + 1) }),
      );
      expect(tooLong.status(), `${column} at ${max + 1}`).toBe(400);
      expect(await tooLong.json()).toMatchObject({ code: RULE_BROKEN });
    }

    // The map link: 501 characters refused.
    const longLink = `https://a.lk/${'x'.repeat(501 - 13)}`;
    const response = await api.insert('events', userA.accessToken, eventRow({ map_url: longLink }));
    expect(response.status()).toBe(400);
  });

  test('FR-05-AC4 Sinhala and Tamil titles and venues are stored exactly @regression', async ({
    api,
    userA,
  }) => {
    // Act: save one Sinhala and one Tamil event.
    const sinhala = await api.createEvent(
      userA.accessToken,
      eventRow({ title: SINHALA.title, venue_name: SINHALA.venue, language: 'si' }),
    );
    const tamil = await api.createEvent(
      userA.accessToken,
      eventRow({ title: TAMIL.title, venue_name: TAMIL.venue, language: 'ta' }),
    );

    // Assert: reading them back gives the very same characters (including the invisible
    // "joiner" characters in Sinhala joined letters like ශ්‍රී).
    const read = await api.select('events', userA.accessToken, {
      id: `in.(${sinhala.id},${tamil.id})`,
      order: 'language.asc',
    });
    expect(await read.json()).toMatchObject([
      { title: SINHALA.title, venue_name: SINHALA.venue },
      { title: TAMIL.title, venue_name: TAMIL.venue },
    ]);
  });
});
