// admin-key_test.ts: unit tests (Deno test) for finding the admin key in a function's environment.
// Run: npm run test:functions
// All keys below are made-up text, not real keys.

import assert from 'node:assert/strict';
import { adminKeyFromEnv } from './admin-key.ts';

// Helper: a fake environment holding only the given variables.
const fakeEnv =
  (values: Record<string, string>) =>
  (name: string): string | undefined =>
    values[name];

Deno.test('NFR-02 the newer setup (SUPABASE_SECRET_KEYS) is used first', () => {
  // Arrange: both setups present.
  const env = fakeEnv({
    SUPABASE_SECRET_KEYS: JSON.stringify({ default: 'fake-new-key' }),
    SUPABASE_SERVICE_ROLE_KEY: 'fake-old-key',
  });
  // Act + Assert: the "default" key of the newer setup wins.
  assert.equal(adminKeyFromEnv(env), 'fake-new-key');
});

Deno.test(
  'NFR-02 the older setup (SUPABASE_SERVICE_ROLE_KEY) is used when the newer one is missing or broken',
  () => {
    // Arrange: three ways the newer setup can be unusable.
    const cases: Record<string, string>[] = [
      {}, // missing
      { SUPABASE_SECRET_KEYS: 'not json' }, // not JSON
      { SUPABASE_SECRET_KEYS: JSON.stringify({ other: 'x' }) }, // no "default" entry
    ];
    for (const values of cases) {
      // Act + Assert: falls back to the older variable.
      const env = fakeEnv({ ...values, SUPABASE_SERVICE_ROLE_KEY: 'fake-old-key' });
      assert.equal(adminKeyFromEnv(env), 'fake-old-key');
    }
  },
);

Deno.test('NFR-02 no key at all stops with a message that names variables, never values', () => {
  // Arrange: a broken newer setup whose text must not appear in the message.
  const env = fakeEnv({ SUPABASE_SECRET_KEYS: 'sb_secret_should_not_be_printed' });

  // Act + Assert: it throws; the message names the variables and contains no value.
  assert.throws(
    () => adminKeyFromEnv(env),
    (error: Error) =>
      /SUPABASE_SECRET_KEYS/.test(error.message) &&
      !error.message.includes('sb_secret_should_not_be_printed'),
  );
});
