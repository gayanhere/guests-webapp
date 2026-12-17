// coverage-scope.test.ts: unit tests that keep the local coverage report and SonarQube's
// coverage number measuring the SAME files (gate 13, NFR-15).
//
// Why: the list of files left out of the "80% tested" rule is written in two places,
// config/coverage-scope.ts (used by "npm run test:coverage") and sonar-project.properties
// (used by SonarQube). If someone changes one and forgets the other, the number you see on
// your laptop and the number that passes or fails the pull request would quietly differ.

import { readFileSync } from 'node:fs';
import { describe, expect, test } from 'vitest';
import { COVERAGE_EXCLUDE, COVERAGE_INCLUDE } from '../../config/coverage-scope';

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
    // Arrange: the list used by the local coverage report, plus the CI/laptop tools folder
    // that only SonarQube scans.
    const expected = [...COVERAGE_EXCLUDE, 'scripts/**'];

    // Act: read SonarQube's list.
    const sonarList = sonarSetting('sonar.coverage.exclusions');

    // Assert: same patterns (order doesn't matter).
    expect([...sonarList].sort()).toEqual([...expected].sort());
  });

  test('NFR-15 SonarQube reads the coverage report the local run writes @regression', () => {
    // Arrange + Act: where SonarQube looks for the coverage file.
    const reportPaths = sonarSetting('sonar.javascript.lcov.reportPaths');

    // Assert: it is the lcov file Vitest writes into the coverage/ folder.
    expect(reportPaths).toEqual(['coverage/lcov.info']);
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
    // Arrange: every pattern from both lists.
    const all = [...COVERAGE_INCLUDE, ...COVERAGE_EXCLUDE];

    // Act + Assert: none contains a curly bracket.
    for (const pattern of all) expect(pattern).not.toMatch(/[{}]/);
  });
});
