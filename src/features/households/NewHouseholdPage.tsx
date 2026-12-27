// NewHouseholdPage.tsx: "Make a household" (/households/new), FR-09-AC1.
//
// How the couple gets here: on the guest list, "Select guests", tick the family members, then
// "Make a household…". The ticked guests' ids come along (in the page's route "state").
//
// What happens:
//   1. Load the couple's guests and households.
//   2. Offer the ticked guests as members, all ticked, sorted by name. If no ticked guests came
//      along (e.g. the address was typed by hand), explain how to choose them first.
//   3. The couple types the name, keeps or unticks members and chooses the main contact.
//   4. Save (save_household, all or nothing) → back to the guest list with "Household made.",
//      where the members now show together under the household's name.
//      Failure → an error, and the typed values stay so they can retry (NFR-13).

import { useMemo, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router';
import { useTranslation } from 'react-i18next';
import { HouseholdForm } from './HouseholdForm';
import { MainContactRuleError, useHouseholds, useSaveHousehold } from './households-api';
import { useGuests } from '../guests/guests-api';
import type { HouseholdFormValues } from '../../lib/validation/households';
import { FormAlert } from '../../components/FormAlert';

/** The guest ids the guest list passed along, or an empty list (anything else is ignored). */
function memberIdsFromState(state: unknown): string[] {
  const ids = (state as { memberIds?: unknown } | null)?.memberIds;
  return Array.isArray(ids) ? ids.filter((id): id is string => typeof id === 'string') : [];
}

export function NewHouseholdPage() {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const location = useLocation();
  const guests = useGuests();
  const households = useHouseholds();
  const saveHousehold = useSaveHousehold(null);
  const [formErrorKey, setFormErrorKey] = useState<string | null>(null);

  // Step 2: the ticked guests that still exist, sorted by name in the current language.
  const candidates = useMemo(() => {
    const wanted = new Set(memberIdsFromState(location.state));
    const collator = new Intl.Collator(i18n.resolvedLanguage);
    return (guests.data ?? [])
      .filter((guest) => wanted.has(guest.id))
      .sort((a, b) => collator.compare(a.full_name, b.full_name));
  }, [guests.data, location.state, i18n.resolvedLanguage]);

  /** Step 4: save, then back to the guest list. */
  const onSubmit = async (values: HouseholdFormValues) => {
    setFormErrorKey(null);
    try {
      await saveHousehold.mutateAsync(values);
      // "replace" so Back doesn't reopen an already-sent form; "void": see EditGuestPage.
      void navigate('/guests', { replace: true, state: { notice: 'householdCreated' } });
    } catch (error) {
      // The reason is not logged: it could contain guest details (security rule 7).
      setFormErrorKey(
        error instanceof MainContactRuleError
          ? 'households.form.mainContactError'
          : 'households.form.saveError',
      );
    }
  };

  // Step 1a: still loading.
  if (guests.isPending || households.isPending) {
    return <p role="status">{t('common.loading')}</p>;
  }

  // Step 1b: loading failed: explain and offer to try again.
  if (guests.isError || households.isError) {
    return (
      <>
        <h1>{t('households.form.newTitle')}</h1>
        <FormAlert message={t('guests.loadError')} />
        <div className="actions">
          <button
            type="button"
            className="button"
            onClick={() => void Promise.all([guests.refetch(), households.refetch()])}
          >
            {t('guests.retry')}
          </button>
        </div>
      </>
    );
  }

  // Step 2b: no ticked guests came along: explain how to choose them.
  if (candidates.length === 0) {
    return (
      <section data-testid="household-no-members">
        <h1>{t('households.form.newTitle')}</h1>
        <p>{t('households.form.chooseFirst')}</p>
        <Link to="/guests">{t('households.form.backToGuests')}</Link>
      </section>
    );
  }

  // Step 3: the form, all ticked guests as members, no main contact chosen yet.
  return (
    <>
      <h1>{t('households.form.newTitle')}</h1>
      <HouseholdForm
        householdId={null}
        defaultValues={{
          name: '',
          member_ids: candidates.map((guest) => guest.id),
          main_contact_id: '',
        }}
        candidates={candidates}
        allGuests={guests.data}
        households={households.data}
        membersHint={t('households.form.membersHint')}
        submitLabel={t('households.form.create')}
        onSubmit={onSubmit}
        formError={formErrorKey ? t(formErrorKey) : null}
      />
    </>
  );
}
