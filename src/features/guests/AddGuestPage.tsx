// AddGuestPage.tsx: "Add a guest" (/guests/new), FR-08-AC1, FR-10.
//
// What happens:
//   1. Load the couple's events and households, so the form can show one "Invited to" tick box
//      per event and the "Household" list (FR-09).
//   2. The couple fills in the form (GuestForm checks the values).
//   3. We save the guest and their ticked events together (save_guest, all or nothing).
//   4. Success → back to the guest list with "Guest added." (the new guest is listed).
//      Failure → "We couldn't save the guest..." and the typed values stay, so they can retry
//      (NFR-13: nothing is lost when the connection drops).

import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router';
import { useTranslation } from 'react-i18next';
import { GuestForm } from './GuestForm';
import { useAddGuest } from './guests-api';
import { useEvents } from '../events/events-api';
import { useHouseholds } from '../households/households-api';
import { newGuestFormInput, type GuestFormValues } from '../../lib/validation/guests';
import { FormAlert } from '../../components/FormAlert';
import { sortedByName } from '../households/household-rules';

export function AddGuestPage() {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const events = useEvents();
  const households = useHouseholds();
  const addGuest = useAddGuest();
  const [formErrorKey, setFormErrorKey] = useState<string | null>(null);

  // The households, sorted by name in the current language (for the "Household" list).
  const householdChoices = useMemo(
    () => sortedByName(households.data ?? [], i18n.resolvedLanguage),
    [households.data, i18n.resolvedLanguage],
  );

  const onSubmit = async (values: GuestFormValues) => {
    setFormErrorKey(null);
    try {
      // Step 3: save.
      await addGuest.mutateAsync(values);
      // Step 4: back to the list. "replace" so Back doesn't reopen an already-sent form.
      // "void": changing page returns a promise we deliberately don't wait for.
      void navigate('/guests', { replace: true, state: { notice: 'guestAdded' } });
    } catch {
      // The reason is not logged: it could contain the guest's details (security rule 7).
      setFormErrorKey('guests.form.saveError');
    }
  };

  // Step 1a: events or households still loading.
  if (events.isPending || households.isPending) {
    return <p role="status">{t('common.loading')}</p>;
  }

  // Step 1b: events or households couldn't be loaded: explain and offer to try again (without
  // them the form can't offer the "Invited to" boxes and the "Household" list).
  if (events.isError || households.isError) {
    return (
      <>
        <h1>{t('guests.form.addTitle')}</h1>
        <FormAlert message={t('guests.loadError')} />
        <div className="actions">
          <button
            type="button"
            className="button"
            onClick={() => void Promise.all([events.refetch(), households.refetch()])}
          >
            {t('guests.retry')}
          </button>
        </div>
      </>
    );
  }

  // Step 2: the empty form.
  return (
    <>
      <h1>{t('guests.form.addTitle')}</h1>
      <GuestForm
        defaultValues={newGuestFormInput()}
        events={events.data}
        households={householdChoices}
        submitLabel={t('guests.form.add')}
        onSubmit={onSubmit}
        formError={formErrorKey ? t(formErrorKey) : null}
      />
    </>
  );
}
