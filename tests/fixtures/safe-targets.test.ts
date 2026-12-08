// safe-targets.test.ts: unit tests for the "never touch live" guard.
// We test the guard itself, because if it silently let a live address through,
// tests could create or delete real couples' data.

import { describe, expect, test } from 'vitest';
import { assertSafeTestTargets } from './safe-targets';

const PREVIEW_SUFFIX = 'guests-webapp.pages.dev';
const TEST_REF = 'abcdtestref123';

describe('Safety guard: allowed targets', () => {
  test.each([
    'http://localhost:4173',
    'http://127.0.0.1:4173',
    'http://[::1]:4173',
    `https://abc123.${PREVIEW_SUFFIX}`,
    `https://chore-1-project-setup.${PREVIEW_SUFFIX}`,
  ])('NFR-15 allows app address %s', (baseURL) => {
    // Act + Assert: no error is thrown.
    expect(() =>
      assertSafeTestTargets({ baseURL, previewHostSuffix: PREVIEW_SUFFIX }),
    ).not.toThrow();
  });

  test.each(['http://127.0.0.1:54321', `https://${TEST_REF}.supabase.co`])(
    'NFR-15 allows database address %s',
    (supabaseUrl) => {
      expect(() =>
        assertSafeTestTargets({
          baseURL: 'http://localhost:4173',
          supabaseUrl,
          testProjectRef: TEST_REF,
        }),
      ).not.toThrow();
    },
  );
});

describe('Safety guard: refused targets', () => {
  test.each([
    // The live Cloudflare site (no preview part in front).
    `https://${PREVIEW_SUFFIX}`,
    // A look-alike address that merely CONTAINS the suffix.
    `https://${PREVIEW_SUFFIX}.attacker.example`,
    // Any other website.
    'https://example.com',
    // Not an address at all.
    'not a url',
  ])('NFR-15 refuses app address %s', (baseURL) => {
    expect(() => assertSafeTestTargets({ baseURL, previewHostSuffix: PREVIEW_SUFFIX })).toThrow(
      /safety guard/,
    );
  });

  test('NFR-15 refuses a preview address when no preview suffix is configured', () => {
    expect(() => assertSafeTestTargets({ baseURL: `https://abc123.${PREVIEW_SUFFIX}` })).toThrow(
      /safety guard/,
    );
  });

  test.each([
    // A different Supabase project (for example the live one).
    'https://livelivelive999.supabase.co',
    // A look-alike address.
    `https://${TEST_REF}.supabase.co.attacker.example`,
  ])('NFR-15 refuses database address %s', (supabaseUrl) => {
    expect(() =>
      assertSafeTestTargets({
        baseURL: 'http://localhost:4173',
        supabaseUrl,
        testProjectRef: TEST_REF,
      }),
    ).toThrow(/safety guard/);
  });

  test('NFR-15 refuses a cloud database when the test project id is not set', () => {
    expect(() =>
      assertSafeTestTargets({
        baseURL: 'http://localhost:4173',
        supabaseUrl: `https://${TEST_REF}.supabase.co`,
      }),
    ).toThrow(/safety guard/);
  });
});
