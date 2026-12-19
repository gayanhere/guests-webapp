// admin-key.ts: finds the Supabase admin ("secret") key that Supabase hands to every Edge Function.
//
// Plain words: some jobs (like deleting a login) need the admin key. Supabase puts it into each
// function's environment automatically, so it is never in our code, never in the browser and
// never committed (security rule 3). This helper only READS it, and never prints it.
//
// Where Supabase puts it (depends on the Supabase version and on cloud vs laptop):
//   SUPABASE_SECRET_KEYS      : newer setup, a JSON list such as {"default": "sb_secret_..."}
//   SUPABASE_SERVICE_ROLE_KEY : older setup (still used by the local Supabase on a laptop)

/** Reads one environment variable. Passed in so unit tests can use fake values. */
export type EnvReader = (name: string) => string | undefined;

/**
 * Returns the admin key, preferring the newer setup.
 * In: a function that reads environment variables (in the real function: Deno.env.get).
 * Out: the key. Throws if neither variable holds a key; the message names the variables only,
 * never a value.
 */
export function adminKeyFromEnv(readEnv: EnvReader): string {
  // Step 1: newer setup. The value is JSON; the key we want is the one named "default".
  const secretKeys = readEnv('SUPABASE_SECRET_KEYS');
  if (secretKeys) {
    try {
      const parsed: unknown = JSON.parse(secretKeys);
      if (typeof parsed === 'object' && parsed !== null) {
        const key = (parsed as Record<string, unknown>).default;
        if (typeof key === 'string' && key !== '') return key;
      }
    } catch {
      // Not valid JSON: fall through to the older setup below.
    }
  }

  // Step 2: older setup: a single key.
  const serviceRoleKey = readEnv('SUPABASE_SERVICE_ROLE_KEY');
  if (serviceRoleKey) return serviceRoleKey;

  // Step 3: neither: stop with a clear message (names only, no values).
  throw new Error(
    'No admin key: SUPABASE_SECRET_KEYS and SUPABASE_SERVICE_ROLE_KEY are both empty',
  );
}
