// dates.test.ts: unit tests for showing event dates and times in si / ta / en (NFR-10).
//
// The expected texts are the formats written in requirements.md NFR-10:
//   "2027 ජනවාරි 15", "15 ஜனவரி 2027", "15 January 2027".

import { describe, expect, test } from 'vitest';
import i18next from 'i18next';
import en from '../locales/en.json';
import si from '../locales/si.json';
import ta from '../locales/ta.json';
import { formatEventDate, formatEventTime, type Translate } from './dates';

// Arrange (shared): a translation set-up of its own, loaded with the real translation files.
// (Separate from the app's, so these tests don't need a browser.)
const translations = i18next.createInstance();
void translations.init({
  resources: { en: { translation: en }, si: { translation: si }, ta: { translation: ta } },
  lng: 'en',
  // Finish setting up straight away (the texts are already loaded, nothing to wait for).
  initAsync: false,
  interpolation: { escapeValue: false },
});

/** The translation function for one language. */
function tFor(language: 'en' | 'si' | 'ta'): Translate {
  const t = translations.getFixedT(language);
  return (key, options) => t(key, options ?? {});
}

describe('formatEventDate', () => {
  test.each([
    ['en', '15 January 2027'],
    ['si', '2027 ජනවාරි 15'],
    ['ta', '15 ஜனவரி 2027'],
  ] as const)('NFR-10 shows 2027-01-15 in %s as "%s"', (language, expected) => {
    expect(formatEventDate('2027-01-15', tFor(language))).toBe(expected);
  });

  test('NFR-10 every month has a name in every language (December check)', () => {
    // The 12th month must be found (a missing name would show the key, e.g. "dates.months.12").
    expect(formatEventDate('2027-12-05', tFor('en'))).toBe('5 December 2027');
    expect(formatEventDate('2027-12-05', tFor('si'))).toBe('2027 දෙසැම්බර් 5');
    expect(formatEventDate('2027-12-05', tFor('ta'))).toBe('5 டிசம்பர் 2027');
  });

  test('NFR-10 a value that is not a YYYY-MM-DD date is shown unchanged', () => {
    expect(formatEventDate('not a date', tFor('en'))).toBe('not a date');
  });
});

describe('formatEventTime', () => {
  test.each([
    ['en', '16:30:00', '4:30 pm'],
    ['en', '09:05', '9:05 am'],
    ['en', '00:30', '12:30 am'],
    ['en', '12:00', '12:00 pm'],
    ['si', '16:30:00', 'ප.ව. 4.30'],
    ['si', '09:05', 'පෙ.ව. 9.05'],
    ['ta', '16:30:00', 'பி.ப. 4:30'],
    ['ta', '09:05', 'மு.ப. 9:05'],
  ] as const)('NFR-10 shows %s time %s as "%s"', (language, time, expected) => {
    expect(formatEventTime(time, tFor(language))).toBe(expected);
  });

  test('NFR-10 a value that is not a time is shown unchanged', () => {
    expect(formatEventTime('soon', tFor('en'))).toBe('soon');
  });
});
