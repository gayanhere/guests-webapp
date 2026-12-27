// MergeGuestPanel.tsx: the "Merge guest details" screen, shown on "Add a guest" after the couple
// chose "Merge" because the number typed is already on the list (FR-12-AC2).
//
// What it does:
//   1. Shows only the details that differ between the guest on the list and what was just
//      typed (name, email, events, household, greeting), each as a choice:
//        "On your list: ..."  or  "New: ..."  (and for the events also "Both: ...").
//      It starts with the existing values, the typed one where the existing guest has none,
//      and both sets of events (owner decision 2026-12-27; rules in duplicate-rules.ts).
//   2. A household's main contact stays in their household (FR-09-AC4): it says so instead of
//      offering a choice.
//   3. "Save merged details" hands the combined values to the page, which saves them onto the
//      guest on the list. No second guest is added. "Back" returns to the form as it was typed.
//
// When it appears, the keyboard focus moves to its heading, so screen reader users hear that the
// screen changed (NFR-12).

import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ChoiceField } from '../../components/ChoiceField';
import { FormAlert } from '../../components/FormAlert';
import type { EventRow } from '../events/events-api';
import type { HouseholdRow } from '../households/households-api';
import type { GuestFormValues } from '../../lib/validation/guests';
import {
  defaultPicks,
  mergeFields,
  mergedValues,
  type ComparableGuest,
  type MergeField,
  type MergePick,
  type MergePicks,
} from './duplicate-rules';

interface MergeGuestPanelProps {
  /** The guest already on the list (their details are updated). */
  existing: ComparableGuest;
  /** What was just typed on the form (already checked). */
  typed: GuestFormValues;
  /** The couple's events and households, to show titles and names instead of ids. */
  events: readonly Pick<EventRow, 'id' | 'title'>[];
  households: readonly Pick<HouseholdRow, 'id' | 'name'>[];
  /** The household the existing guest is the main contact of, if any (they stay in it). */
  mainContactOf?: Pick<HouseholdRow, 'id' | 'name'>;
  /** true while saving (the save button is greyed out). */
  busy: boolean;
  /** A whole-screen error (already translated), e.g. when saving failed. */
  error: string | null;
  /** Called with the combined values; the page saves them onto the existing guest. */
  onSave: (values: GuestFormValues) => void;
  /** Called when "Back" is pressed: back to the form, with everything typed still there. */
  onBack: () => void;
}

export function MergeGuestPanel({
  existing,
  typed,
  events,
  households,
  mainContactOf,
  busy,
  error,
  onSave,
  onBack,
}: MergeGuestPanelProps) {
  const { t } = useTranslation();
  const headingRef = useRef<HTMLHeadingElement>(null);
  // The couple's choice for each detail (step 1 starts them as agreed with the owner).
  const [picks, setPicks] = useState<MergePicks>(() => defaultPicks(existing));

  // Move the keyboard focus to the heading when the screen appears (see the top).
  useEffect(() => {
    headingRef.current?.focus();
  }, []);

  const isMainContact = mainContactOf !== undefined;
  const fields = mergeFields(existing, typed, isMainContact);

  // --- Turning saved values into words (all typed by the couple: plain text, never HTML) ---

  const eventTitles = (ids: readonly string[]): string => {
    const titles = events.filter((event) => ids.includes(event.id)).map((event) => event.title);
    return titles.length > 0 ? titles.join(', ') : t('guests.merge.noEvents');
  };
  const householdName = (id: string | null): string =>
    households.find((household) => household.id === id)?.name ?? t('guests.form.noHousehold');
  const greetingText = (side: Pick<ComparableGuest, 'greeting' | 'greeting_is_override'>) =>
    t(side.greeting_is_override ? 'guests.merge.ownGreeting' : 'guests.merge.automaticGreeting', {
      greeting: t(`guests.greetings.${side.greeting}`),
    });

  /** The words for one detail on one side ("existing" = the guest on the list). */
  const describe = (field: MergeField, side: 'existing' | 'typed'): string => {
    switch (field) {
      case 'full_name':
        return side === 'existing' ? existing.full_name : typed.full_name;
      case 'email':
        return (side === 'existing' ? existing.email : typed.email) ?? t('guests.merge.noEmail');
      case 'event_ids':
        return eventTitles(side === 'existing' ? existing.event_ids : typed.event_ids);
      case 'household_id':
        return householdName(side === 'existing' ? existing.household_id : typed.household_id);
      case 'greeting':
        return greetingText(side === 'existing' ? existing : typed);
    }
  };

  /** The choices for one detail: on the list / new, and for the events also both. */
  const optionsFor = (field: MergeField) => {
    const options = [
      {
        value: 'existing',
        label: t('guests.merge.existing', { value: describe(field, 'existing') }),
      },
      { value: 'typed', label: t('guests.merge.typed', { value: describe(field, 'typed') }) },
    ];
    if (field === 'event_ids') {
      const both = [...new Set([...existing.event_ids, ...typed.event_ids])];
      options.push({ value: 'both', label: t('guests.merge.both', { value: eventTitles(both) }) });
    }
    return options;
  };

  return (
    <section data-testid="merge-guest">
      {/* tabIndex -1: the heading can take the focus from code, but isn't a Tab stop. */}
      <h1 ref={headingRef} tabIndex={-1}>
        {t('guests.merge.title')}
      </h1>
      <p>
        {t('guests.merge.intro', { name: existing.full_name, phone: existing.phone_e164 ?? '' })}
      </p>

      <FormAlert message={error} />

      <div className="form">
        {fields.length === 0 && <p data-testid="merge-same">{t('guests.merge.same')}</p>}

        {fields.map((field) => (
          <ChoiceField
            key={field}
            id={`merge-${field}`}
            legend={t(`guests.merge.fields.${field}`)}
            options={optionsFor(field)}
            value={picks[field]}
            onChange={(value) => setPicks((now) => ({ ...now, [field]: value as MergePick }))}
          />
        ))}

        {/* A main contact can't leave their household (FR-09-AC4): say so if the typed details
            had a different household. */}
        {mainContactOf && typed.household_id !== existing.household_id && (
          <p className="field__hint" data-testid="merge-main-contact">
            {t('guests.merge.mainContactStays', {
              name: existing.full_name,
              household: mainContactOf.name,
            })}
          </p>
        )}

        <div className="actions">
          <button
            type="button"
            className="button button--primary"
            disabled={busy}
            data-testid="merge-submit"
            onClick={() => onSave(mergedValues(existing, typed, picks, isMainContact))}
          >
            {t('guests.merge.save')}
          </button>
          <button type="button" className="button" onClick={onBack}>
            {t('guests.merge.back')}
          </button>
        </div>
      </div>
    </section>
  );
}
