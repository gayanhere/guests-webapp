# Test files for the file import (F4b, FR-14)

Small, made-up files used by the unit tests (`src/features/import/*.test.ts`) and the browser
tests (`tests/e2e/guests-import-file.spec.ts`). They hold **synthetic data only**. CSV test files
are written inside the tests themselves, so only the Excel files are kept here.

Excel files are ZIP archives of XML files. These two were made once with a short script (Python's
built-in `zipfile`) instead of Excel, so their content is exactly what is listed here and they hold
no author name or other personal details. If they ever need to change, make them the same way
and update this list.

## guests.xlsx

A real `.xlsx` with **two** sheets. Only the first is imported.

Sheet 1, "Guests":

| Row | A (Name)     | B (Phone)                   | C (Email)        | D (Household) | E (Events)          |
| --- | ------------ | --------------------------- | ---------------- | ------------- | ------------------- |
| 1   | Name         | Phone                       | Email            | Household     | Events              |
| 2   | අමල් සිල්වා  | 771234567 (a **number**)    | amal@example.com | Silva family  | Wedding             |
| 3   | கமலா ராஜன்   | 0772345678 (text)           |                  | Silva family  | Wedding, Homecoming |
| 4   | (empty row)  |                             |                  |               |                     |
| 5   | Nimal Perera | 94773456789 (a **number**)  |                  |               |                     |

- Row 2 checks FR-14-AC3: Excel keeps a phone typed as a number without its leading 0.
- Row 4 checks that empty rows are skipped while "Row 5" keeps its number from the file.

Sheet 2, "Notes": one row, `Not a guest | 0779999999`. It must never appear in a preview.

## word-document-renamed.xlsx

A Word document (one paragraph, "Not a spreadsheet") whose name ends in `.xlsx`. Like every
`.xlsx` it is a ZIP file, so it passes the first-bytes check, but it holds no spreadsheet. The
app must refuse it with "We couldn't read this Excel file..." (FR-14-AC2).
