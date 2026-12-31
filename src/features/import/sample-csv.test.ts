// sample-csv.test.ts: unit tests for the sample CSV file (FR-14-AC5; owner decision 2026-12-30).
// The sample is read back with the app's own file reader, exactly as if the couple uploaded it.
// Each test: Arrange (make the sample), Act (read / check it), Assert.

import { describe, expect, it } from 'vitest';
import { SAMPLE_CSV_NAME, sampleCsvText } from './sample-csv';
import { readGuestFile } from './file-reader';
import { firstRowIsHeader, rowsFromFile, suggestMapping } from './column-mapping';
import { checkRows, importPlan, newPreviewRows } from './import-rules';

/** The sample as an uploaded file, read and turned into preview rows with the guessed columns. */
async function sampleAsPreviewRows() {
  const read = await readGuestFile(new File([sampleCsvText()], SAMPLE_CSV_NAME));
  if (read.kind !== 'ok') throw new Error('the sample could not be read');
  const header = read.rows[0]?.cells ?? [];
  const result = rowsFromFile(read.rows, suggestMapping(header), firstRowIsHeader(header));
  if (result.kind !== 'ok') throw new Error('the sample has no guests');
  return { header, rows: newPreviewRows(result.rows, []) };
}

describe('the sample CSV (FR-14-AC5)', () => {
  it('FR-14-AC5 starts with the UTF-8 mark so Excel shows Sinhala and Tamil correctly', () => {
    // Arrange + Act
    const text = sampleCsvText();

    // Assert: the invisible byte order mark first, then the column names; Windows line ends.
    expect(text.startsWith('\uFEFFName,Phone,Email,Household,Events\r\n')).toBe(true);
    expect(text).toContain('අමල් සිල්වා');
    expect(text).toContain('கமலா ராஜன்');
    // The cell with a comma is quoted, so it stays one cell.
    expect(text).toContain('"Wedding, Homecoming"');
  });

  it('FR-14-AC4 uploading the sample suggests every column', async () => {
    // Arrange + Act
    const { header } = await sampleAsPreviewRows();

    // Assert
    expect(suggestMapping(header)).toEqual({
      name: 0,
      phone: 1,
      email: 2,
      household: 3,
      events: 4,
    });
  });

  it('owner decision 2026-12-30: importing the sample by mistake is blocked (07X XXX XXXX)', async () => {
    // Arrange
    const { rows } = await sampleAsPreviewRows();

    // Act
    const plan = importPlan(rows, checkRows(rows, []));

    // Assert: both example rows need fixing; nothing would be saved.
    expect(plan.blockedRows).toEqual([2, 3]);
    expect(plan.toAdd).toEqual([]);
  });
});
