// coverage-scope.test.ts: unit tests that keep the local coverage report and SonarQube's
// coverage number measuring the SAME files (gate 13, NFR-15).
//
// Why: the list of files left out of the "80% tested" rule is written in two places,
// config/coverage-scope.ts (used by "npm run test:coverage") and sonar-project.properties
// (used by SonarQube). If someone changes one and forgets the other, the number you see on
// your laptop and the number that passes or fails the pull request would quietly differ.

import { readFileSync } from 'node:fs';
import { describe, expect, test } from 'vitest';
import {
  COVERAGE_EXCLUDE,
  COVERAGE_INCLUDE,
  FUNCTIONS_COVERAGE_EXCLUDE,
} from '../../config/coverage-scope';

// Helper: read one setting from sonar-project.properties and split its comma-separated list.
// Input: the setting name, e.g. "sonar.coverage.exclusions". Output: the list of patterns.
function sonarSetting(name: string): string[] {
  // Step 1: read the settings file as text.
  const text = readFileSync('sonar-project.properties', 'utf8');
  // Step 2: find the line "name=value" (lines starting with # are comments and are skipped).
  const line = text.split(/\r?\n/).find((l) => l.startsWith(`${name}=`));
  if (line === undefined) throw new Error(`${name} is missing from sonar-project.properties`);
  // Step 3: take the part after "=", split it at commas and trim spaces.
  return line
    .slice(name.length + 1)
    .split(',')
    .map((pattern) => pattern.trim());
}

describe('Coverage scope: the same files locally and in SonarQube', () => {
  test('NFR-15 SonarQube leaves out exactly the files in config/coverage-scope.ts (plus scripts) @regression', () => {
    // Arrange: the lists used by the local coverage reports (app and Edge Functions), plus the
    // CI/laptop tools folder that only SonarQube scans.
    const expected = [...COVERAGE_EXCLUDE, ...FUNCTIONS_COVERAGE_EXCLUDE, 'scripts/**'];

    // Act: read SonarQube's list.
    const sonarList = sonarSetting('sonar.coverage.exclusions');

    // Assert: same patterns (order doesn't matter).
    expect([...sonarList].sort()).toEqual([...expected].sort());
  });

  test('NFR-15 SonarQube reads the coverage reports the local runs write @regression', () => {
    // Arrange + Act: where SonarQube looks for the coverage files.
    const reportPaths = sonarSetting('sonar.javascript.lcov.reportPaths');

    // Assert: the lcov files Vitest (app) and Deno (Edge Functions) write into coverage/
    // (see package.json "test:coverage" and "test:functions:coverage").
    expect(reportPaths).toEqual(['coverage/lcov.info', 'coverage/deno/lcov.info']);
  });

  test('NFR-15 the Edge Functions are scanned as app code, their _test.ts files as tests @regression', () => {
    // Arrange + Act: SonarQube's lists of app code, excluded files and test files.
    const sources = sonarSetting('sonar.sources');
    const excluded = sonarSetting('sonar.exclusions');
    const tests = sonarSetting('sonar.test.inclusions');

    // Assert: the functions folder is scanned; Deno test files count as tests, not app code.
    expect(sources).toContain('supabase/functions');
    expect(excluded).toContain('**/*_test.ts');
    expect(tests).toContain('**/*_test.ts');
  });

  test('NFR-15 every measured folder is app code SonarQube scans @regression', () => {
    // Arrange: the folders SonarQube treats as app code.
    const sources = sonarSetting('sonar.sources');

    // Act: the top folder of each pattern the local report measures, e.g. "src/**/*.ts" → "src".
    const measuredFolders = COVERAGE_INCLUDE.map((pattern) => pattern.split('/')[0]);

    // Assert: each one is scanned by SonarQube (otherwise its coverage would be ignored).
    for (const folder of measuredFolders) expect(sources).toContain(folder);
  });

  test('NFR-15 patterns avoid {a,b} shortcuts, which SonarQube does not understand @regression', () => {
    // Arrange: every pattern from the lists.
    const all = [...COVERAGE_INCLUDE, ...COVERAGE_EXCLUDE, ...FUNCTIONS_COVERAGE_EXCLUDE];

    // Act + Assert: none contains a curly bracket.
    for (const pattern of all) expect(pattern).not.toMatch(/[{}]/);
  });
});
