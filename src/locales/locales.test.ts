// locales.test.ts: unit tests for the translation files (NFR-10).
//
// Why: every piece of on-screen text must exist in English, Sinhala AND Tamil.
// If a developer adds a new English text but forgets Sinhala or Tamil,
// these tests fail in CI before the change can be merged.

import { describe, expect, test } from 'vitest';

import en from './en.json';
import si from './si.json';
import ta from './ta.json';

// Helper: turn nested texts into a flat list of "key → text".
// Example: { home: { comingSoon: "..." } }  becomes  { "home.comingSoon": "..." }
function flattenTexts(texts: object, prefix = ''): Record<string, unknown> {
  const flat: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(texts)) {
    const fullKey = prefix ? `${prefix}.${key}` : key;
    if (value !== null && typeof value === 'object') {
      // A group of texts: look inside it.
      Object.assign(flat, flattenTexts(value as object, fullKey));
    } else {
      // A single text: record it.
      flat[fullKey] = value;
    }
  }
  return flat;
}

// English is the reference: every other language must match its list of keys.
const englishTexts = flattenTexts(en);
const englishKeys = Object.keys(englishTexts).sort();

// The languages we compare against English.
const otherLanguages = [
  { code: 'si', texts: flattenTexts(si) },
  { code: 'ta', texts: flattenTexts(ta) },
];

describe('Translation files', () => {
  test.each(otherLanguages)(
    'NFR-10 $code has exactly the same text keys as English',
    ({ texts }) => {
      // Arrange + Act: list this language's keys in the same order as English.
      const keys = Object.keys(texts).sort();

      // Assert: no missing keys and no extra keys.
      expect(keys).toEqual(englishKeys);
    },
  );

  test.each([{ code: 'en', texts: englishTexts }, ...otherLanguages])(
    'NFR-10 $code has no empty or non-text values',
    ({ texts }) => {
      // Find any value that is not text, or is only spaces.
      const badKeys = Object.entries(texts)
        .filter(([, value]) => typeof value !== 'string' || value.trim() === '')
        .map(([key]) => key);

      // Assert: the list of bad keys is empty.
      expect(badKeys).toEqual([]);
    },
  );
});
