// supabase-config.test.ts: unit test (Vitest) that LOCKS IN the security settings of the
// local Supabase (supabase/config.jsonc), so a later edit can't quietly switch one off.
//
// Why a test for a settings file? Several requirements depend on these switches rather than on
// our code (e.g. "reset links expire within 1 hour"). If someone changes one, CI fails here
// with a clear message instead of the protection silently disappearing.
//
// Note: the CLOUD projects (invite-test, invite-live) are set in the Supabase dashboard.
// They must match these values; that is checked manually (tests/manual/accounts.md).

import { readFileSync } from 'node:fs';
import ts from 'typescript';
import { describe, expect, it } from 'vitest';

// Step 1: read the settings file. It is "JSON with comments", which plain JSON.parse can't read,
// so we use the TypeScript library's reader (already installed; it understands comments).
const configText = readFileSync('supabase/config.jsonc', 'utf8');
const parsed = ts.parseConfigFileTextToJson('config.jsonc', configText);

// Only the settings this test looks at (the file has many more).
interface SupabaseConfig {
  api: { auto_expose_new_tables: boolean };
  auth: {
    minimum_password_length: number;
    enable_anonymous_sign_ins: boolean;
    additional_redirect_urls: string[];
    external: Record<string, { enabled?: boolean }>;
    captcha: { enabled: boolean; provider: string; secret: string };
    email: { enable_confirmations: boolean; otp_expiry: number };
    sms: { enabled: boolean; enable_confirmations: boolean };
  };
  edge_runtime: { enabled: boolean };
  functions: Record<string, { verify_jwt?: boolean }>;
}
const config = parsed.config as SupabaseConfig;

describe('supabase/config.jsonc security settings', () => {
  it('can be read', () => {
    // If the file has a syntax error, every other test below would be meaningless.
    expect(parsed.error).toBeUndefined();
  });

  it('NFR-01 new tables are NOT reachable through the API without an explicit grant', () => {
    expect(config.api.auto_expose_new_tables).toBe(false);
  });

  it('FR-02-AC1 passwords need at least 8 characters (checked by the server)', () => {
    expect(config.auth.minimum_password_length).toBeGreaterThanOrEqual(8);
  });

  it('FR-02-AC1 new accounts must confirm their email before logging in', () => {
    expect(config.auth.email.enable_confirmations).toBe(true);
  });

  it('FR-02-AC4 email links (confirmation and password reset) expire within 1 hour', () => {
    // otp_expiry is in seconds: 3600 seconds = 1 hour.
    expect(config.auth.email.otp_expiry).toBeLessThanOrEqual(3600);
  });

  it('NFR-05 CAPTCHA is on, uses Turnstile, and its secret is NOT written in the file', () => {
    expect(config.auth.captcha.enabled).toBe(true);
    expect(config.auth.captcha.provider).toBe('turnstile');
    // The secret must come from an environment variable, never be typed into this file.
    expect(config.auth.captcha.secret).toBe('env(TURNSTILE_SECRET_KEY)');
  });

  it('FR-02-AC3 sign-up does not reveal whether an email already has an account', () => {
    // Supabase only hides this when BOTH confirmations are on (even with phone sign-in off).
    expect(config.auth.email.enable_confirmations).toBe(true);
    expect(config.auth.sms.enable_confirmations).toBe(true);
  });

  it('no sign-in methods outside v1: phone (SMS) and anonymous sign-in are off', () => {
    expect(config.auth.sms.enabled).toBe(false);
    expect(config.auth.enable_anonymous_sign_ins).toBe(false);
  });

  it('FR-01 sign-in may only send people back to our own two pages on this computer', () => {
    // Every allowed return address must be the local app's /auth/confirm (email links) or
    // /auth/callback (Google sign-in). Anything else would let a crafted link redirect people
    // to another website after logging in.
    const allowed = /^http:\/\/(localhost|127\.0\.0\.1):(5173|4173)\/auth\/(confirm|callback)$/;
    for (const url of config.auth.additional_redirect_urls) expect(url).toMatch(allowed);
    // And Google's return page is really on the list (for "npm run dev" and the tests' app).
    expect(config.auth.additional_redirect_urls).toContain('http://localhost:4173/auth/callback');
    expect(config.auth.additional_redirect_urls).toContain('http://localhost:5173/auth/callback');
  });

  it('FR-01 Google sign-in is off locally: automated tests never log in to Google', () => {
    // docs/test-strategy.md: Google is checked by hand on the preview (invite-test), where it is
    // switched on in the Supabase dashboard. Turning it on here would need a real Google secret.
    expect(config.auth.external.google?.enabled ?? false).toBe(false);
  });

  it('FR-04-AC2 the Edge Function runner is on, so tests call the real delete-account code', () => {
    expect(config.edge_runtime.enabled).toBe(true);
  });

  it('FR-04-AC2 delete-account refuses calls without a login token before its code runs', () => {
    // verify_jwt is Supabase's own token check in front of the function. It must stay on
    // (the function's own getUser check comes on top of it, not instead of it).
    expect(config.functions['delete-account']?.verify_jwt).toBe(true);
  });
});
