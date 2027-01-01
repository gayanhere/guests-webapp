// ImportPreview.tsx: the preview shown before anything is imported (F4, AC-IMP-1 to AC-IMP-4,
// FR-12-AC4). Shared by every import method: F4a paste now, F4b files and contacts later.
//
// What it shows, top to bottom:
//   1. "Check your guests" (the keyboard focus moves here when it appears) and a line that counts
//      the rows: to add, to merge, to skip, need fixing. It updates as the couple changes rows.
//   2. Choices for everyone imported (AC-IMP-4): the events ("Invite everyone imported to") and
//      the greeting for the new guests.
//   3. The rows (ImportRow.tsx): tick, correct, and choose Skip / Merge / Keep both.
//      With many rows they are drawn in parts (lib/draw-in-parts.ts): the first 50 straight
//      away, the rest in the background, so 1,000 rows never freeze a phone (FR-13-AC3).
//   4. "Import", a back button ("Change the pasted list", or for a file "Change the column
//      choices", keeping what was chosen) and "Cancel".
//
// What pressing Import does:
//   Step 1: a ticked row with a problem → "N rows need fixing or unticking" and the focus jumps
//           to the first one. Nothing is saved (owner decision 2026-12-29).
//   Step 2: nothing left to add or merge → "Nothing to import" (nothing is saved).
//   Step 3: the guest list is read FRESH from the database. If the duplicates are different now
//           (a guest was added, changed or deleted on another phone meanwhile), the rows are updated
//           and the couple is asked to check them and press Import again. Changed rows go back to
//           their starting choice, so no row is "kept both" or merged without being seen.
//   Step 4: everything is saved in ONE database call, all or nothing (import_guests, AC-IMP-2),
//           then the guest list opens with the summary "Added: X. Merged: Y. Skipped: Z."
//           (AC-IMP-3). On failure nothing was saved and the preview stays, with a message.

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { useTranslation } from 'react-i18next';
import { FormAlert } from '../../components/FormAlert';
import { CheckboxGroupField } from '../../components/CheckboxGroupField';
import { ChoiceField } from '../../components/ChoiceField';
import { GREETINGS, type Greeting } from '../../lib/greetings';
import type { EventRow } from '../events/events-api';
import {
  GuestNotFoundError,
  useFetchLatestGuests,
  useImportGuests,
  type GuestRow,
} from '../guests/guests-api';
import {
  checkRows,
  importPlan,
  matchesSignature,
  newPreviewRows,
  type PreviewRow,
} from './import-rules';
import type { PastedRow } from './paste-parser';
import { ImportRow } from './ImportRow';
import { useDrawInParts } from '../../lib/draw-in-parts';

interface ImportPreviewProps {
  /** The rows read from the paste (or, in F4b, from a file). */
  pasted: readonly PastedRow[];
  /** The guest list as it was when the preview opened (read fresh again at Import). */
  guests: readonly GuestRow[];
  /** The couple's events, for "Invite everyone imported to" and a file's event column. */
  events: readonly Pick<EventRow, 'id' | 'title'>[];
  /** The back button's text: "Change the pasted list", or for a file "Change the column choices". */
  backLabel: string;
  /** The back button was pressed: go back to the paste box or the column choices. */
  onBack: () => void;
}

/** The starting choice for a row (owner decision 2026-12-29): Skip if its number is on the list. */
function withStartingAction(row: PreviewRow, guests: readonly GuestRow[]): PreviewRow {
  const [check] = checkRows([row], guests);
  return { ...row, action: { kind: check && check.matches.length > 0 ? 'skip' : 'add' } };
}

export function ImportPreview({ pasted, guests, events, backLabel, onBack }: ImportPreviewProps) {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const fetchLatestGuests = useFetchLatestGuests();
  const saveImport = useImportGuests();
  const headingRef = useRef<HTMLHeadingElement>(null);

  // The guest list the rows are checked against. Starts with the list the page had, and is
  // replaced by the fresh one read at Import.
  const [list, setList] = useState<readonly GuestRow[]>(guests);
  // The rows, with the starting choices.
  const [rows, setRows] = useState<PreviewRow[]>(() => newPreviewRows(pasted, guests));
  // The rows that had a problem when the preview opened: their edit boxes start open.
  const [startEditing] = useState<ReadonlySet<number>>(() => {
    const checks = checkRows(newPreviewRows(pasted, guests), guests);
    return new Set(
      pasted
        .filter((_, index) => (checks[index]?.problems.length ?? 0) > 0)
        .map((row) => row.rowNumber),
    );
  });
  // Choices for everyone imported (AC-IMP-4): no events and "You" to start with.
  const [eventIds, setEventIds] = useState<string[]>([]);
  const [greeting, setGreeting] = useState<Greeting>('you');
  // The message above the Import button (a translation key and its count), and "busy".
  const [message, setMessage] = useState<{ key: string; count?: number } | null>(null);
  const [busy, setBusy] = useState(false);

  // Move the keyboard focus to the heading when the preview appears (NFR-12).
  useEffect(() => {
    headingRef.current?.focus();
  }, []);

  // Drawing in parts: how many rows are on the page now. A request to move the focus to a row
  // once it is drawn (see Import, step 1). Each request is a new object, so pressing Import twice
  // moves the focus twice, even to the same row.
  const [drawCount, drawAtLeast] = useDrawInParts(pasted.length, 'preview');
  const [focusRequest, setFocusRequest] = useState<{ rowNumber: number } | null>(null);
  useEffect(() => {
    if (focusRequest === null) return;
    document.getElementById(`import-row-${focusRequest.rowNumber}-tick`)?.focus();
  }, [focusRequest]);

  // Every row's problems, duplicates and (files) events, and what Import would do, worked out
  // after each change.
  const checks = useMemo(() => checkRows(rows, list, events), [rows, list, events]);
  // From a file with a household column: the greeting hint says household guests are "Whole family".
  const hasHouseholds = useMemo(() => pasted.some((row) => row.householdName), [pasted]);
  const plan = useMemo(() => importPlan(rows, checks), [rows, checks]);

  /**
   * One row was changed (ticked, corrected or a choice made). When its phone number changed, its
   * choice goes back to the starting one for the new number (Skip if it is on the list), so an
   * old "Merge into ..." can't stick to a different number.
   * (useCallback keeps the same handler while the list stays the same, so rows that didn't
   * change are not redrawn.)
   */
  const changeRow = useCallback(
    (changed: PreviewRow) => {
      setMessage(null);
      setRows((before) =>
        before.map((row) => {
          if (row.rowNumber !== changed.rowNumber) return row;
          return changed.phoneText === row.phoneText ? changed : withStartingAction(changed, list);
        }),
      );
    },
    [list],
  );

  /**
   * The guest list changed since the preview was made: check the rows against the fresh list,
   * put every row whose duplicates changed back to its starting choice, and ask the couple to look
   * again.
   */
  const showChangedList = (fresh: readonly GuestRow[]) => {
    const matchIds = (against: readonly GuestRow[]) =>
      checkRows(rows, against).map((check) => check.matches.map((guest) => guest.id).join());
    const before = matchIds(list);
    const after = matchIds(fresh);
    setList(fresh);
    setRows((current) =>
      current.map((row, index) =>
        before[index] === after[index] ? row : withStartingAction(row, fresh),
      ),
    );
    setMessage({ key: 'import.errors.listChanged' });
  };

  /** Import pressed: see "What pressing Import does" at the top of this file. */
  const startImport = async () => {
    setMessage(null);

    // Step 1: ticked rows with a problem block Import; go to the first one (drawing it first if
    // it isn't on the page yet).
    const firstBlocked = plan.blockedRows[0];
    if (firstBlocked !== undefined) {
      setMessage({ key: 'import.errors.fixRows', count: plan.blockedRows.length });
      const index = rows.findIndex((row) => row.rowNumber === firstBlocked);
      drawAtLeast(index + 1);
      setFocusRequest({ rowNumber: firstBlocked });
      return;
    }

    // Step 2: nothing to save.
    if (plan.toAdd.length === 0 && plan.toMerge.length === 0) {
      setMessage({ key: 'import.errors.nothingToImport' });
      return;
    }

    setBusy(true);
    try {
      // Step 3: read the guest list fresh; stop if the duplicates are different now.
      const fresh = await fetchLatestGuests();
      const freshChecks = checkRows(rows, fresh);
      if (matchesSignature(freshChecks) !== matchesSignature(checks)) {
        showChangedList(fresh);
        return;
      }

      // Step 4: save it all in one call, then show the guest list with the summary.
      const result = await saveImport.mutateAsync({
        toAdd: plan.toAdd,
        toMerge: plan.toMerge,
        eventIds,
        greeting,
      });
      void navigate('/guests', {
        state: {
          notice: 'guestsImported',
          summary: { added: result.added, merged: result.merged, skipped: plan.skipped },
        },
      });
    } catch (error) {
      // A merge into a guest deleted meanwhile: nothing was saved. Read the list again and show
      // the changed rows. Anything else: nothing was saved; the couple can try again. The reason
      // is not logged (it could contain guest details, security rule 7).
      if (error instanceof GuestNotFoundError) {
        try {
          showChangedList(await fetchLatestGuests());
          return;
        } catch {
          // Fall through to the general message.
        }
      }
      setMessage({ key: 'import.errors.saveError' });
    } finally {
      setBusy(false);
    }
  };

  // The counts line (updates as rows change; read out politely by screen readers).
  const countsText = t('import.preview.counts', {
    count: rows.length,
    add: plan.toAdd.length,
    merge: plan.toMerge.length,
    skip: plan.skipped,
    fix: plan.blockedRows.length,
  });

  return (
    <section aria-labelledby="import-preview-title" data-testid="import-preview">
      {/* tabIndex -1: the heading can receive the focus from code, but is not a Tab stop. */}
      <h2 id="import-preview-title" ref={headingRef} tabIndex={-1}>
        {t('import.preview.title')}
      </h2>
      <p>{t('import.preview.intro')}</p>
      <p role="status" className="guest-count" data-testid="import-counts">
        {countsText}
      </p>

      {/* 2. Choices for everyone imported (AC-IMP-4). */}
      <div className="form">
        {events.length > 0 ? (
          <CheckboxGroupField
            id="import-events"
            legend={t('import.preview.events')}
            hint={t('import.preview.eventsHint')}
            options={events.map((event) => ({ value: event.id, label: event.title }))}
            value={eventIds}
            onChange={setEventIds}
          />
        ) : (
          <p className="field__hint" data-testid="import-no-events">
            {t('import.preview.noEvents')}
          </p>
        )}
        <ChoiceField
          id="import-greeting"
          legend={t('import.preview.greeting')}
          hint={
            hasHouseholds
              ? `${t('import.preview.greetingHint')} ${t('import.preview.greetingHintHousehold')}`
              : t('import.preview.greetingHint')
          }
          options={GREETINGS.map((value) => ({ value, label: t(`guests.greetings.${value}`) }))}
          value={greeting}
          onChange={(value) => setGreeting(value as Greeting)}
        />
      </div>

      {/* 3. The rows. */}
      <ol className="import-rows" aria-label={t('import.preview.rowsLabel')}>
        {rows.slice(0, drawCount).map((row, index) => {
          const check = checks[index];
          return check ? (
            <ImportRow
              key={row.rowNumber}
              row={row}
              check={check}
              startEditing={startEditing.has(row.rowNumber)}
              language={i18n.resolvedLanguage ?? ''}
              onChange={changeRow}
            />
          ) : null;
        })}
      </ol>

      {/* 4. Import, back, cancel. */}
      <FormAlert message={message ? t(message.key, { count: message.count }) : null} />
      <div className="actions">
        <button
          type="button"
          className="button button--primary"
          onClick={() => void startImport()}
          disabled={busy}
          data-testid="import-submit"
        >
          {busy ? t('import.preview.importing') : t('import.preview.import')}
        </button>
        <button type="button" className="button" onClick={onBack} disabled={busy}>
          {backLabel}
        </button>
        <Link to="/guests" className="button">
          {t('import.cancel')}
        </Link>
      </div>
    </section>
  );
}
