// fixtures/index.ts: shared helpers ("fixtures") handed to every Playwright test.
//
// Selenium/Java comparison: like TestNG @BeforeMethod / @AfterMethod setup, but each test
// simply asks for what it needs by name, e.g. async ({ homePage }) => { ... }
// and Playwright creates it before the test and cleans it up after.
//
// Later features add more fixtures here, e.g. logged-in User A and User B (from F1).
//
// Test files import { test, expect } from this file, NOT from '@playwright/test'.

import { test as base, expect } from '@playwright/test';
import { AxeBuilder } from '@axe-core/playwright';
import { HomePage } from '../pages/HomePage';

// The shape of one accessibility problem, as reported by axe.
type AxeViolation = Awaited<ReturnType<AxeBuilder['analyze']>>['violations'][number];

// The accessibility rule sets to check: WCAG 2.0, 2.1 and 2.2, levels A and AA (NFR-12).
const WCAG_TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];

interface Fixtures {
  /** Page Object for the home page. */
  homePage: HomePage;
  /**
   * Runs an axe accessibility scan on the current page and returns only the
   * SERIOUS and CRITICAL problems (our CI gate: there must be none).
   */
  findSeriousA11yIssues: () => Promise<AxeViolation[]>;
}

export const test = base.extend<Fixtures>({
  homePage: async ({ page }, use) => {
    // Before the test: create the Page Object. After: nothing to clean up.
    await use(new HomePage(page));
  },

  findSeriousA11yIssues: async ({ page }, use) => {
    await use(async () => {
      // Step 1: scan the page against the WCAG rules.
      const results = await new AxeBuilder({ page }).withTags(WCAG_TAGS).analyze();
      // Step 2: keep only the serious and critical problems.
      return results.violations.filter(
        (violation) => violation.impact === 'serious' || violation.impact === 'critical',
      );
    });
  },
});

export { expect };
