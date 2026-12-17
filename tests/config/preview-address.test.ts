// preview-address.test.ts: unit tests for working out a branch's Cloudflare preview address.
// If this rule were wrong, the "Preview checks" CI job would wait for an address that never
// gets our build, and time out. Examples use our real branch naming (type/number-name).

import { describe, expect, test } from 'vitest';
import { branchAlias, previewUrl } from '../../config/preview-address';
import { assertSafeTestTargets } from '../fixtures/safe-targets';

describe('Cloudflare branch alias', () => {
  test.each([
    // [branch, expected alias]
    ['chore/1-cloud-setup', 'chore-1-cloud-setup'],
    ['feature/12-csv-import', 'feature-12-csv-import'],
    ['Bug/7_Turnstile.Flaky', 'bug-7-turnstile-flaky'],
    // Longer than 28 characters: cut to 28.
    ['dependabot/npm_and_yarn/typescript-7.0.2', 'dependabot-npm-and-yarn-type'],
    // A cut that ends on "-" loses that "-" (an address part can't end with it).
    ['feature/4-guests-households-tags', 'feature-4-guests-households'],
    // Odd characters at both ends become "-" and are then dropped; the middle ones stay.
    ['_hotfix/x_', 'hotfix-x'],
  ])('NFR-15 branch "%s" → "%s"', (branch, alias) => {
    expect(branchAlias(branch)).toBe(alias);
  });

  test('NFR-15 a branch name with no letters or digits is refused', () => {
    expect(() => branchAlias('///')).toThrow('empty preview address');
  });

  test('NFR-15 the full preview address is one the "never touch live" guard accepts', () => {
    // Arrange + Act
    const url = previewUrl('chore/1-cloud-setup');

    // Assert: the expected address...
    expect(url).toBe('https://chore-1-cloud-setup.guests-webapp.pages.dev');
    // ...and the safety guard treats it as a preview, not as the live site.
    expect(() =>
      assertSafeTestTargets({ baseURL: url, previewHostSuffix: 'guests-webapp.pages.dev' }),
    ).not.toThrow();
  });
});
