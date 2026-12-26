// EditGuestPage.tsx: "Edit guest" (/guests/<id>/edit), FR-08-AC6, FR-10.
//
// What happens:
//   1. Load the guest (by the id in the address), the couple's events and households.
//      - Still loading → "Loading…".
//      - Not found → "Guest not found". This is ALSO what another user's guest looks like:
//        Row Level Security hides it, so changing the id in the address shows nothing
//        (and doesn't even reveal whether that guest exists).
//   2. Show the form filled with the saved values, the ticked events and the household. If the
//      guest is a household's main contact, the household is shown locked (FR-09-AC4).
//   3. Save → back to the guest list with "Changes saved." and the new values shown.
//      If the guest was deleted meanwhile (e.g. on another phone), or became a main contact
//      meanwhile, say so instead.

import { useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { useTranslation } from 'react-i18next';
import { GuestForm } from './GuestForm';
import { GuestNotFoundError, useGuest, useUpdateGuest } from './guests-api';
import { useEvents } from '../events/events-api';
import { MainContactRuleError, useHouseholds } from '../households/households-api';
import { sortedByName } from '../households/household-rules';
import { guestToFormInput, type GuestFormValues } from '../../lib/validation/guests';
import { FormAlert } from '../../components/FormAlert';

export function EditGuestPage() {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const { guestId = '' } = useParams();
  const guest = useGuest(guestId);
  const events = useEvents();
  const households = useHouseholds();
  const updateGuest = useUpdateGuest(guestId);
  const [formErrorKey, setFormErrorKey] = useState<string | null>(null);

  // The households, sorted by name in the current language (for the "Household" list), and the
  // one this guest is the main contact of (if any).
  const householdChoices = useMemo(
    () => sortedByName(households.data ?? [], i18n.resolvedLanguage),
    [households.data, i18n.resolvedLanguage],
  );
  const mainContactOf = households.data?.find(
    (household) => household.main_contact_guest_id === guestId,
  );

  const onSubmit = async (values: GuestFormValues) => {
    setFormErrorKey(null);
    try {
      await updateGuest.mutateAsync(values);
      // "void": changing page returns a promise we deliberately don't wait for.
      void navigate('/guests', { replace: true, state: { notice: 'guestSaved' } });
    } catch (error) {
      // The reason is not logged: it could contain the guest's details (security rule 7).
      if (error instanceof GuestNotFoundError) setFormErrorKey('guests.form.goneError');
      else if (error instanceof MainContactRuleError) {
        setFormErrorKey('guests.form.mainContactError');
      } else setFormErrorKey('guests.form.saveError');
    }
  };

  // Step 1a: still loading.
  if (guest.isPending || events.isPending || households.isPending) {
    return <p role="status">{t('common.loading')}</p>;
  }

  // Step 1b: loading failed (e.g. no connection): explain and offer to try again.
  if (guest.isError || events.isError || households.isError) {
    return (
      <>
        <h1>{t('guests.form.editTitle')}</h1>
        <FormAlert message={t('guests.loadError')} />
        <div className="actions">
          <button
            type="button"
            className="button"
            onClick={() =>
              void Promise.all([guest.refetch(), events.refetch(), households.refetch()])
            }
          >
            {t('guests.retry')}
          </button>
        </div>
      </>
    );
  }

  // Step 1c: not found (wrong id, deleted, or someone else's guest).
  if (!guest.data) {
    return (
      <section data-testid="guest-not-found">
        <h1>{t('guests.notFound.title')}</h1>
        <p>{t('guests.notFound.body')}</p>
        <Link to="/guests">{t('guests.notFound.back')}</Link>
      </section>
    );
  }

  // Step 2: the form, filled with the saved values.
  return (
    <>
      <h1>{t('guests.form.editTitle')}</h1>
      <GuestForm
        defaultValues={guestToFormInput(guest.data)}
        events={events.data}
        households={householdChoices}
        mainContactOf={mainContactOf}
        submitLabel={t('guests.form.save')}
        onSubmit={onSubmit}
        formError={formErrorKey ? t(formErrorKey) : null}
      />
    </>
  );
}
