// ImportRow.tsx: one row of the import preview (F4, AC-IMP-1, AC-IMP-2, FR-12-AC4).
//
// What one row shows, top to bottom:
//   1. A tick box labelled with the row number, the name and the phone, e.g.
//      "Row 3  Amal Silva  077 123 4567". Ticked rows are imported (AC-IMP-2).
//   2. From a file (F4b), the row's other details: "Email: ...", "Household: ...", "Events: ...".
//      A contact with two or more numbers (FR-15-AC2): "Which number?" with each number; the
//      mobile starts chosen. Choosing one puts it in the row's phone.
//   3. "Edit" opens the boxes to correct the row: Name and Phone number, plus Email and Household
//      when the file has those columns; "Done" closes them. Rows with a problem start with the
//      boxes open.
//   4. While ticked: the row's problems in red ("Add a name...", "Enter a Sri Lankan mobile
//      number..."). They block Import until fixed or unticked (owner decision 2026-12-29).
//   5. Event names that match none of the couple's events: a note, "ignored" (never blocks).
//   6. "Same number as row 2" when an earlier row has the same number (this row starts unticked).
//   7. While ticked, for a number already on the list (FR-12-AC4): "Already on your list:
//      <name>. What should happen to this row?" with Skip (the starting choice), Merge into
//      <name> (one choice per matching guest) and Keep both.
//
// Speed: the preview can hold 1,000 rows (FR-13-AC3). The row is "memoised" (React.memo with
// sameRowProps below): typing in one row redraws only that row, not all 1,000.

import { memo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ChoiceField } from '../../components/ChoiceField';
import { GUEST_LIMITS } from '../../lib/validation/guests';
import { HOUSEHOLD_LIMITS } from '../../lib/validation/households';
import type { PreviewRow, RowAction, RowCheck, RowProblem } from './import-rules';

/** The translation key for each problem, and the longest length it mentions ({{max}}). */
const PROBLEM_TEXTS: Record<RowProblem, { key: string; max?: number }> = {
  nameMissing: { key: 'import.row.nameMissing' },
  nameTooLong: { key: 'validation.tooLong', max: GUEST_LIMITS.full_name },
  phoneInvalid: { key: 'guests.errors.phoneInvalid' },
  emailInvalid: { key: 'validation.emailInvalid' },
  householdTooLong: { key: 'import.row.householdTooLong', max: HOUSEHOLD_LIMITS.name },
};

/** A row's choice as the value of its radio button: "skip", "add" or "merge:<guest id>". */
function actionValue(action: RowAction): string {
  return action.kind === 'merge' ? `merge:${action.guestId}` : action.kind;
}

/** The opposite of actionValue. */
function actionFromValue(value: string): RowAction {
  if (value.startsWith('merge:')) return { kind: 'merge', guestId: value.slice('merge:'.length) };
  return value === 'add' ? { kind: 'add' } : { kind: 'skip' };
}

interface ImportRowProps {
  row: PreviewRow;
  check: RowCheck;
  /** Whether the edit boxes start open (rows that had a problem when the preview opened). */
  startEditing: boolean;
  /** The current language, so a language change redraws the row (the texts change). */
  language: string;
  /** The row was changed: the page stores the new version. */
  onChange: (row: PreviewRow) => void;
}

function ImportRowView({ row, check, startEditing, onChange }: ImportRowProps) {
  const { t } = useTranslation();
  const [editing, setEditing] = useState(startEditing);

  // Ids that tie the texts to the tick box and the boxes, for screen readers.
  const base = `import-row-${row.rowNumber}`;
  const problemsId = `${base}-problems`;
  const sameAsId = `${base}-same-as`;
  const has = (problem: RowProblem) => row.ticked && check.problems.includes(problem);

  // Problems and the duplicate choice only matter while the row is ticked.
  const showProblems = row.ticked && check.problems.length > 0;
  const showChoice = row.ticked && check.matches.length > 0;
  const describedBy =
    [showProblems ? problemsId : null, check.sameAsRow !== null ? sameAsId : null]
      .filter(Boolean)
      .join(' ') || undefined;

  // The choices for a number already on the list: Skip, Merge into each match, Keep both.
  const choiceOptions = [
    { value: 'skip', label: t('import.row.skip') },
    ...check.matches.map((guest) => ({
      value: `merge:${guest.id}`,
      label: t('import.row.merge', { name: guest.full_name }),
    })),
    { value: 'add', label: t('import.row.keepBoth') },
  ];

  return (
    <li className="import-row" data-testid={base}>
      <div className="import-row__top">
        {/* 1. The tick box: imported or not. Its label is the whole row's summary. */}
        <label className="checkbox import-row__tick">
          <input
            id={`${base}-tick`}
            type="checkbox"
            checked={row.ticked}
            onChange={(event) => onChange({ ...row, ticked: event.target.checked })}
            aria-invalid={showProblems ? true : undefined}
            aria-describedby={describedBy}
          />
          <span>
            <span className="import-row__number">
              {t('import.row.number', { number: row.rowNumber })}
            </span>{' '}
            {/* Typed or pasted by the couple: shown as plain text, never as HTML. */}
            <strong>{row.name.trim() || t('import.row.noName')}</strong>{' '}
            <span className="import-row__phone">{row.phoneText || t('import.row.noPhone')}</span>
          </span>
        </label>
        {!editing && (
          <button
            type="button"
            className="button"
            onClick={() => setEditing(true)}
            aria-label={t('import.row.editLabel', { number: row.rowNumber })}
          >
            {t('import.row.edit')}
          </button>
        )}
      </div>

      {/* 2. From a file: the row's other details, as plain text (never as HTML). */}
      {(row.email || row.householdName || row.eventsText) && (
        <p className="import-row__details" data-testid={`${base}-details`}>
          {[
            row.email ? t('import.row.emailDetail', { email: row.email.trim() }) : null,
            row.householdName
              ? t('import.row.householdDetail', { name: row.householdName.trim() })
              : null,
            row.eventsText ? t('import.row.eventsDetail', { events: row.eventsText }) : null,
          ]
            .filter(Boolean)
            .join(' · ')}
        </p>
      )}

      {/* 2b. A contact with several numbers: which one to use (FR-15-AC2). */}
      {row.ticked && row.phoneOptions && row.phoneOptions.length > 1 && (
        <ChoiceField
          id={`${base}-phone-choice`}
          legend={t('import.row.whichNumber')}
          options={row.phoneOptions.map((number) => ({ value: number, label: number }))}
          value={row.phoneText}
          onChange={(number) => onChange({ ...row, phoneText: number })}
        />
      )}

      {/* 3. The edit boxes. */}
      {editing && (
        <div className="import-row__edit">
          <div className="field">
            <label htmlFor={`${base}-name`}>{t('import.row.name')}</label>
            <input
              id={`${base}-name`}
              type="text"
              autoComplete="off"
              value={row.name}
              onChange={(event) => onChange({ ...row, name: event.target.value })}
              aria-invalid={
                row.ticked && check.problems.some((problem) => problem.startsWith('name'))
                  ? true
                  : undefined
              }
              aria-describedby={showProblems ? problemsId : undefined}
            />
          </div>
          <div className="field">
            <label htmlFor={`${base}-phone`}>{t('import.row.phone')}</label>
            <input
              id={`${base}-phone`}
              type="tel"
              autoComplete="off"
              value={row.phoneText}
              onChange={(event) => onChange({ ...row, phoneText: event.target.value })}
              aria-invalid={has('phoneInvalid') ? true : undefined}
              aria-describedby={showProblems ? problemsId : undefined}
            />
          </div>
          {/* Only when the file has an email column. */}
          {row.email !== undefined && (
            <div className="field">
              <label htmlFor={`${base}-email`}>{t('import.row.email')}</label>
              <input
                id={`${base}-email`}
                type="email"
                autoComplete="off"
                value={row.email}
                onChange={(event) => onChange({ ...row, email: event.target.value })}
                aria-invalid={has('emailInvalid') ? true : undefined}
                aria-describedby={showProblems ? problemsId : undefined}
              />
            </div>
          )}
          {/* Only when the file has a household column. */}
          {row.householdName !== undefined && (
            <div className="field">
              <label htmlFor={`${base}-household`}>{t('import.row.household')}</label>
              <input
                id={`${base}-household`}
                type="text"
                autoComplete="off"
                value={row.householdName}
                onChange={(event) => onChange({ ...row, householdName: event.target.value })}
                aria-invalid={has('householdTooLong') ? true : undefined}
                aria-describedby={showProblems ? problemsId : undefined}
              />
            </div>
          )}
          <div>
            <button type="button" className="button" onClick={() => setEditing(false)}>
              {t('import.row.done')}
            </button>
          </div>
        </div>
      )}

      {/* 4. What blocks Import for this row. */}
      {showProblems && (
        <div id={problemsId} data-testid={`${base}-problems`}>
          {check.problems.map((problem) => (
            <p key={problem} className="field__error">
              {t(PROBLEM_TEXTS[problem].key, { max: PROBLEM_TEXTS[problem].max })}
            </p>
          ))}
        </div>
      )}

      {/* 5. Event names that match none of the couple's events: ignored, never blocking. */}
      {check.unknownEvents.length > 0 && (
        <p className="field__note" data-testid={`${base}-unknown-events`}>
          {t('import.row.unknownEvents', { names: check.unknownEvents.join(', ') })}
        </p>
      )}

      {/* 6. The same number as an earlier row of this paste. */}
      {check.sameAsRow !== null && (
        <p id={sameAsId} className="field__note" data-testid={`${base}-same-as`}>
          {t('import.row.sameAs', { number: check.sameAsRow })}
        </p>
      )}

      {/* 7. A number already on the list: what should happen (FR-12-AC4). */}
      {showChoice && (
        <ChoiceField
          id={`${base}-action`}
          legend={t('import.row.matchLegend', {
            names: check.matches.map((guest) => guest.full_name).join(', '),
          })}
          options={choiceOptions}
          value={actionValue(row.action)}
          onChange={(value) => onChange({ ...row, action: actionFromValue(value) })}
        />
      )}
    </li>
  );
}

/**
 * Redraw a row only when something it shows changed. The page works out every row's check again
 * after each change (a new object each time), so the checks are compared by what they contain.
 */
function sameRowProps(before: ImportRowProps, after: ImportRowProps): boolean {
  return (
    before.row === after.row &&
    before.language === after.language &&
    before.onChange === after.onChange &&
    before.check.problems.join() === after.check.problems.join() &&
    before.check.sameAsRow === after.check.sameAsRow &&
    before.check.unknownEvents.join() === after.check.unknownEvents.join() &&
    before.check.matches.map((guest) => `${guest.id}=${guest.full_name}`).join() ===
      after.check.matches.map((guest) => `${guest.id}=${guest.full_name}`).join()
  );
}

/** One row of the import preview (see the top of this file). */
export const ImportRow = memo(ImportRowView, sameRowProps);
