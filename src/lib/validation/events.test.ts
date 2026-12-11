// events.test.ts: unit tests for the event form rules (FR-05-AC2, FR-05-AC3, FR-05-AC4).
//
// Selenium/Java comparison: plain JUnit-style tests of one class, no browser involved.
// Each test feeds the rules some form values and checks what comes out (or which error appears).

import { describe, expect, test } from 'vitest';
import {
  EVENT_LIMITS,
  eventFormSchema,
  eventToFormInput,
  isRealDate,
  isRealTime,
  isSafeMapUrl,
  type EventFormInput,
} from './events';

/** A complete, valid form. Each test changes only the field it is about. */
function validForm(changes: Partial<EventFormInput> = {}): EventFormInput {
  return {
    type: 'wedding',
    title: "Nimali & Kasun's Wedding",
    couple_names: 'Nimali & Kasun',
    event_date: '2027-01-15',
    start_time: '16:30',
    venue_name: 'Galle Face Hotel',
    venue_address: '2 Galle Road, Colombo 3',
    map_url: 'https://maps.app.goo.gl/AbC123',
    rsvp_deadline: '2027-01-01',
    language: 'en',
    ...changes,
  };
}

/** The error message keys per field (empty object = no errors). */
function errorsOf(form: unknown): Record<string, string> {
  const result = eventFormSchema.safeParse(form);
  if (result.success) return {};
  const errors: Record<string, string> = {};
  for (const issue of result.error.issues) {
    // Keep the FIRST error per field (that is the one the form shows).
    const field = issue.path.join('.');
    errors[field] ??= issue.message;
  }
  return errors;
}

describe('Event form: valid input', () => {
  test('FR-05-AC1 a complete form passes and keeps every value', () => {
    // Act: check a fully filled-in form.
    const result = eventFormSchema.parse(validForm());

    // Assert: everything comes out ready to save, unchanged.
    expect(result).toEqual({
      type: 'wedding',
      title: "Nimali & Kasun's Wedding",
      couple_names: 'Nimali & Kasun',
      event_date: '2027-01-15',
      start_time: '16:30',
      venue_name: 'Galle Face Hotel',
      venue_address: '2 Galle Road, Colombo 3',
      map_url: 'https://maps.app.goo.gl/AbC123',
      rsvp_deadline: '2027-01-01',
      language: 'en',
    });
  });

  test('FR-05-AC1 optional fields left empty are saved as "not given" (null)', () => {
    // Arrange: only the required fields filled in.
    const form = validForm({
      couple_names: '',
      start_time: '',
      venue_address: '',
      map_url: '',
      rsvp_deadline: '',
    });

    // Act + Assert: the empty boxes become null.
    expect(eventFormSchema.parse(form)).toMatchObject({
      couple_names: null,
      start_time: null,
      venue_address: null,
      map_url: null,
      rsvp_deadline: null,
    });
  });

  test('FR-05-AC1 spaces around text are removed', () => {
    // Act: values with spaces at both ends (common when pasting).
    const result = eventFormSchema.parse(
      validForm({ title: '  Homecoming  ', venue_name: ' Hotel ', map_url: ' https://a.lk ' }),
    );

    // Assert: the spaces are gone.
    expect(result).toMatchObject({
      title: 'Homecoming',
      venue_name: 'Hotel',
      map_url: 'https://a.lk',
    });
  });

  test('FR-05-AC4 Sinhala and Tamil text is kept exactly as typed', () => {
    // Arrange: Sinhala title and venue (with yansaya/rakaransaya-style joined letters), and Tamil.
    const sinhala = validForm({ title: 'ශ්‍රී ප්‍රියන්ත සහ නිමාලිගේ විවාහය', venue_name: 'ක්‍රිෂාන් ශාලාව' });
    const tamil = validForm({ title: 'சுரேஷ் குமார் திருமணம்', venue_name: 'கார்த்திகேயன் மண்டபம்' });

    // Act + Assert: the text comes out identical, letter for letter (including the invisible
    // "zero-width joiner" characters that Sinhala uses to join letters).
    expect(eventFormSchema.parse(sinhala)).toMatchObject({
      title: 'ශ්‍රී ප්‍රියන්ත සහ නිමාලිගේ විවාහය',
      venue_name: 'ක්‍රිෂාන් ශාලාව',
    });
    expect(eventFormSchema.parse(tamil)).toMatchObject({
      title: 'சுரேஷ் குமார் திருமணம்',
      venue_name: 'கார்த்திகேயன் மண்டபம்',
    });
  });

  test('FR-05-AC1 the RSVP deadline may be the same day as the event', () => {
    expect(errorsOf(validForm({ rsvp_deadline: '2027-01-15' }))).toEqual({});
  });
});

describe('Event form: required fields (FR-05-AC2)', () => {
  test('FR-05-AC2 empty title, date and venue name each show "required"', () => {
    // Act: send the form with the required text boxes empty (or only spaces).
    const errors = errorsOf(validForm({ title: '   ', event_date: '', venue_name: '' }));

    // Assert: each one is flagged.
    expect(errors).toMatchObject({
      title: 'validation.required',
      event_date: 'validation.required',
      venue_name: 'validation.required',
    });
  });

  test('FR-05-AC2 no event type chosen shows "choose one"', () => {
    // Arrange: radio buttons with nothing chosen give "null".
    const errors = errorsOf({ ...validForm(), type: null });

    // Assert.
    expect(errors).toMatchObject({ type: 'validation.chooseOne' });
  });

  test('FR-05-AC2 an unknown event type is refused', () => {
    expect(errorsOf({ ...validForm(), type: 'birthday' })).toMatchObject({
      type: 'validation.chooseOne',
    });
  });

  test('FR-05-AC2 an unknown language is refused', () => {
    expect(errorsOf({ ...validForm(), language: 'fr' })).toMatchObject({
      language: 'validation.chooseOne',
    });
  });
});

describe('Event form: lengths', () => {
  // Every text field: the limit itself passes, one more character fails.
  test.each(Object.entries(EVENT_LIMITS))(
    'FR-05-AC1 %s accepts exactly its limit (%i characters) and refuses one more',
    (field, max) => {
      // Arrange: a value of exactly "max" characters, and one of max + 1.
      // (The map link must still be a valid https link, so it is built differently.)
      const atLimit =
        field === 'map_url' ? `https://a.lk/${'x'.repeat(max - 13)}` : 'අ'.repeat(max);
      const overLimit = `${atLimit}x`;

      // Act + Assert.
      expect(errorsOf(validForm({ [field]: atLimit }))).toEqual({});
      expect(errorsOf(validForm({ [field]: overLimit }))).toMatchObject({
        [field]: 'validation.tooLong',
      });
    },
  );
});

describe('Event form: map link (FR-05-AC3)', () => {
  test.each([
    'https://maps.app.goo.gl/AbC123',
    'https://www.google.com/maps/place/Galle+Face+Hotel/@6.92,79.84,17z',
    'https://maps.apple.com/?q=Kandy',
  ])('FR-05-AC3 accepts the https link %s', (link) => {
    expect(errorsOf(validForm({ map_url: link }))).toEqual({});
  });

  test.each([
    ['plain http', 'http://maps.google.com'],
    ['a script link', 'javascript:alert(1)'],
    ['no https:// at the start', 'www.google.com/maps'],
    ['https:// with no website', 'https://'],
    ['a website name without a dot', 'https://localhost/x'],
    ['spaces inside', 'https://maps.google.com/Galle Face'],
    ['a hidden real website after @', 'https://maps.google.com@bad.example/x'],
    ['a data link', 'data:text/html,<script>alert(1)</script>'],
  ])('FR-05-AC3 refuses %s', (_why, link) => {
    expect(errorsOf(validForm({ map_url: link }))).toMatchObject({
      map_url: 'events.errors.mapUrlHttps',
    });
  });

  test('FR-05-AC3 "HTTPS://" in capitals is accepted and saved as "https://"', () => {
    // Why: the database only accepts lower-case "https://"; the form fixes it quietly.
    const result = eventFormSchema.parse(validForm({ map_url: 'HTTPS://maps.app.goo.gl/AbC' }));
    expect(result.map_url).toBe('https://maps.app.goo.gl/AbC');
  });
});

describe('Event form: dates and times', () => {
  test('FR-05-AC1 the RSVP deadline may not be after the event', () => {
    // Act: deadline one day after the event.
    const errors = errorsOf(validForm({ event_date: '2027-01-15', rsvp_deadline: '2027-01-16' }));

    // Assert: the message appears under the deadline box.
    expect(errors).toEqual({ rsvp_deadline: 'events.errors.deadlineAfterEvent' });
  });

  test('FR-05-AC1 an impossible date or time is refused', () => {
    // Act: 30 February and 25:00 don't exist.
    const errors = errorsOf(validForm({ event_date: '2027-02-30', start_time: '25:00' }));

    // Assert.
    expect(errors).toMatchObject({
      event_date: 'validation.dateInvalid',
      start_time: 'validation.timeInvalid',
    });
  });

  test.each([
    ['2027-01-15', true],
    ['2028-02-29', true], // 2028 is a leap year
    ['2027-02-29', false], // 2027 is not
    ['2027-13-01', false],
    ['15/01/2027', false],
    ['', false],
  ])('isRealDate("%s") is %s', (value, expected) => {
    expect(isRealDate(value)).toBe(expected);
  });

  test.each([
    ['00:00', true],
    ['09:05', true],
    ['23:59', true],
    ['24:00', false],
    ['9:05', false],
    ['16:30:00', false],
  ])('isRealTime("%s") is %s', (value, expected) => {
    expect(isRealTime(value)).toBe(expected);
  });

  test('isSafeMapUrl refuses text that is not an address at all', () => {
    expect(isSafeMapUrl('https://[broken')).toBe(false);
  });
});

describe('Edit form starting values (FR-06-AC1)', () => {
  test('FR-06-AC1 a saved event fills the edit form; "not given" becomes an empty box', () => {
    // Arrange: an event as the database returns it (time with seconds, optional fields null).
    const saved = {
      type: 'homecoming' as const,
      title: 'ගෙදර ඒම',
      couple_names: null,
      event_date: '2027-01-20',
      start_time: '10:00:00',
      venue_name: 'Kandy Hotel',
      venue_address: null,
      map_url: null,
      rsvp_deadline: null,
      language: 'si' as const,
    };

    // Act.
    const form = eventToFormInput(saved);

    // Assert: boxes filled, empties are "", time without seconds.
    expect(form).toEqual({
      type: 'homecoming',
      title: 'ගෙදර ඒම',
      couple_names: '',
      event_date: '2027-01-20',
      start_time: '10:00',
      venue_name: 'Kandy Hotel',
      venue_address: '',
      map_url: '',
      rsvp_deadline: '',
      language: 'si',
    });

    // And sending the untouched edit form saves the same values again (a "round trip").
    expect(eventFormSchema.parse(form)).toMatchObject({ ...saved, start_time: '10:00' });
  });
});
