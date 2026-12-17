// security-headers.test.ts: unit tests for our security headers (NFR-07).
//
// Two things are checked:
//   1. The REAL public/_headers file contains the protections NFR-07 asks for, and none of the
//      well-known "escape hatches" that would quietly switch them off (like 'unsafe-inline').
//      If someone weakens a rule later, this test fails and the pull request can't merge.
//   2. The helper that reads the file for the local copy of the app (config/security-headers.ts)
//      works: refuses broken files, and adds ONLY the local Supabase address.
// Selenium/Java comparison: like JUnit tests for a config-loader class plus a "golden config" check.

import { readFileSync } from 'node:fs';
import { describe, expect, test } from 'vitest';
import { HEADERS_FILE, localPreviewHeaders, parseHeadersFile } from '../../config/security-headers';

// The real file, read once for all tests.
const REAL_FILE = readFileSync(HEADERS_FILE, 'utf8');
const real = parseHeadersFile(REAL_FILE);

/** Split a Content-Security-Policy into { directive: [sources] }, e.g. { 'script-src': ["'self'"] }. */
function directives(policy: string): Record<string, string[]> {
  const result: Record<string, string[]> = {};
  for (const part of policy.split(';')) {
    const [name, ...sources] = part.trim().split(/\s+/);
    if (name) result[name] = sources;
  }
  return result;
}

describe('public/_headers: the protections NFR-07 asks for', () => {
  test('NFR-07 HTTPS only for at least a year, sub-sites included (HSTS)', () => {
    const hsts = real['Strict-Transport-Security'] ?? '';
    const maxAge = Number(/max-age=(\d+)/.exec(hsts)?.[1]);
    expect(maxAge).toBeGreaterThanOrEqual(31_536_000);
    expect(hsts).toContain('includeSubDomains');
  });

  test('NFR-07 the content security policy allows only our site, Supabase and the CAPTCHA', () => {
    // Arrange: the policy, split into its parts.
    const csp = directives(real['Content-Security-Policy'] ?? '');

    // Assert: everything not listed is blocked by default...
    expect(csp['default-src']).toEqual(["'self'"]);
    // ...code only from us and Cloudflare's CAPTCHA, styles only from our CSS file...
    expect(csp['script-src']).toEqual(["'self'", 'https://challenges.cloudflare.com']);
    expect(csp['style-src']).toEqual(["'self'"]);
    // ...calls only to us and Supabase, frames only for the CAPTCHA...
    expect(csp['connect-src']).toEqual(["'self'", 'https://*.supabase.co']);
    expect(csp['frame-src']).toEqual(['https://challenges.cloudflare.com']);
    // ...no plug-ins, no redirected links or forms, nobody may frame our pages.
    expect(csp['object-src']).toEqual(["'none'"]);
    expect(csp['base-uri']).toEqual(["'self'"]);
    expect(csp['form-action']).toEqual(["'self'"]);
    expect(csp['frame-ancestors']).toEqual(["'none'"]);
  });

  test('NFR-07 the policy has none of the escape hatches that switch protection off', () => {
    const policy = real['Content-Security-Policy'] ?? '';
    // 'unsafe-inline' / 'unsafe-eval' would let sneaked-in code run; "*" alone allows any site;
    // "http:" would allow unencrypted addresses.
    for (const hatch of ["'unsafe-inline'", "'unsafe-eval'", ' * ', 'http:']) {
      expect(` ${policy} `).not.toContain(hatch);
    }
  });

  test('NFR-07 the other protective headers are set', () => {
    expect(real['X-Frame-Options']).toBe('DENY');
    expect(real['X-Content-Type-Options']).toBe('nosniff');
    // NFR-07: "strict-origin-when-cross-origin or stricter", so tokens in addresses never leak.
    expect([
      'strict-origin-when-cross-origin',
      'strict-origin',
      'same-origin',
      'no-referrer',
    ]).toContain(real['Referrer-Policy']);
    expect(real['Permissions-Policy']).toContain('camera=()');
    expect(real['Permissions-Policy']).toContain('microphone=()');
    expect(real['Permissions-Policy']).toContain('geolocation=()');
  });
});

describe('Reading the headers file (config/security-headers.ts)', () => {
  test('NFR-07 reads names and values, skipping notes and empty lines', () => {
    // Arrange: a tiny file in Cloudflare's format.
    const text = '# a note\n\n/*\n  X-Test: one\n  X-Other: two: with colon\n';
    // Act + Assert
    expect(parseHeadersFile(text)).toEqual({ 'X-Test': 'one', 'X-Other': 'two: with colon' });
  });

  test.each([
    ['no "/*" block at all', '# only a note\n'],
    [
      'a rule for another address (the local copy would ignore it)',
      '/*\n  X-A: 1\n/r/*\n  X-B: 2\n',
    ],
    ['a line that is not "Name: value"', '/*\n  just-words\n'],
    ['a header without a value', '/*\n  X-Empty:\n'],
  ])('NFR-07 refuses a broken file: %s', (_case, text) => {
    expect(() => parseHeadersFile(text)).toThrow();
  });
});

describe('Headers for the local copy of the app', () => {
  test('NFR-07 adds the local Supabase address to "connect-src", and nothing else changes', () => {
    // Act
    const local = localPreviewHeaders('http://127.0.0.1:54321', REAL_FILE);

    // Assert: the local database may be called...
    const csp = directives(local['Content-Security-Policy'] ?? '');
    expect(csp['connect-src']).toEqual([
      "'self'",
      'https://*.supabase.co',
      'http://127.0.0.1:54321',
    ]);
    // ...and every other header and directive is exactly what Cloudflare sends.
    expect({ ...local, 'Content-Security-Policy': '' }).toEqual({
      ...real,
      'Content-Security-Policy': '',
    });
    expect({ ...csp, 'connect-src': [] }).toEqual({
      ...directives(real['Content-Security-Policy'] ?? ''),
      'connect-src': [],
    });
  });

  test.each([
    ['a cloud Supabase project (already allowed)', 'https://abcdtestref123.supabase.co'],
    ['no Supabase address set', undefined],
  ])('NFR-07 leaves the headers unchanged for %s', (_case, supabaseUrl) => {
    expect(localPreviewHeaders(supabaseUrl, REAL_FILE)).toEqual(real);
  });
});
