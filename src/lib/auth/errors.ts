// errors.ts: turns Supabase login errors into friendly, translated messages.
//
// Supabase gives each error a code (e.g. "invalid_credentials"). We map each code to one of our
// own translation keys (see src/locales/*.json, "auth.errors"). Unknown errors get a general
// "Something went wrong" message, so raw technical text is never shown to users.
//
// Security (FR-02-AC3): a wrong password and an unknown email both come back from Supabase as
// "invalid_credentials", so the message never reveals whether an email has an account.

/** Translation key for each Supabase error code we expect. */
const MESSAGE_KEY_BY_CODE: Record<string, string> = {
  invalid_credentials: 'auth.errors.invalidCredentials',
  email_not_confirmed: 'auth.errors.emailNotConfirmed',
  over_request_rate_limit: 'auth.errors.tooManyAttempts',
  over_email_send_rate_limit: 'auth.errors.tooManyAttempts',
  captcha_failed: 'auth.errors.captchaFailed',
  weak_password: 'auth.errors.weakPassword',
  same_password: 'auth.errors.samePassword',
};

/**
 * Pick the translation key for an error from Supabase.
 * In:  the error object Supabase returned (or anything thrown).
 * Out: a key such as 'auth.errors.invalidCredentials'.
 */
export function authErrorMessageKey(error: unknown): string {
  // Step 1: read the error's code and HTTP status, if it has them.
  const details = (typeof error === 'object' && error !== null ? error : {}) as {
    code?: unknown;
    status?: unknown;
  };

  // Step 2: a known code gets its own message.
  if (typeof details.code === 'string' && details.code in MESSAGE_KEY_BY_CODE) {
    return MESSAGE_KEY_BY_CODE[details.code] as string;
  }

  // Step 3: HTTP 429 always means "too many attempts", whatever the code says.
  if (details.status === 429) {
    return 'auth.errors.tooManyAttempts';
  }

  // Step 4: anything else: a general message (never the raw technical text).
  return 'auth.errors.generic';
}
