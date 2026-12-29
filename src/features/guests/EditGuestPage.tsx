// EditGuestPage.tsx: "Edit guest" (/guests/<id>/edit), FR-08-AC6, FR-10, FR-12.
//
// What happens:
//   1. Load the guest (by the id in the address), the couple's events and households.
//      - Still loading → "Loading…".
//      - Not found → "Guest not found". This is ALSO what another user's guest looks like:
//        Row Level Security hides it, so changing the id in the address shows nothing
//        (and doesn't even reveal whether that guest exists).
//      The guest list is loaded too, for the "similar name" hint (FR-12-AC3).
//   2. Show the form filled with the saved values, the ticked events and the household. If the
//      guest is a household's main contact, the household is shown locked (FR-09-AC4).
//   3. If the phone number was CHANGED to one another guest already has, say who has it and
//      offer "Keep both" or "Go back" (owner decision 2026-12-27; merging two saved guests is
//      not in v1). A link opens the other guest. An unchanged number is not checked again, so
//      guests the couple already chose to keep both of are not asked about every time.
//   4. Save → back to the guest list with "Changes saved." and the new values shown.
//      If the guest was deleted meanwhile (e.g. on another phone), or became a main contact
//      meanwhile, say so instead.

import { useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { useTranslation } from 'react-i18next';
import { GuestForm } from './GuestForm';
import {
  GuestNotFoundError,
  useFetchLatestGuests,
  useGuest,
  useGuests,
  useUpdateGuest,
  type GuestRow,
} from './guests-api';
import { findPhoneMatches } from './duplicate-rules';
import { useEvents } from '../events/events-api';
import { MainContactRuleError, useHouseholds } from '../households/households-api';
import { sortedByName } from '../households/household-rules';
import { guestToFormInput, type GuestFormValues } from '../../lib/validation/guests';
import { FormAlert } from '../../components/FormAlert';
import { ConfirmDialog } from '../../components/ConfirmDialog';

/**
 * The page for the guest in the address. "key": when the address changes to another guest (e.g.
 * the link to the other guest with the same number), the screen starts afresh for that guest,
 * instead of keeping the first guest's typed values.
 */
export function EditGuestPage() {
  const { guestId = '' } = useParams();
  return <EditGuestScreen key={guestId} guestId={guestId} />;
}

function EditGuestScreen({ guestId }: { guestId: string }) {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const guest = useGuest(guestId);
  const events = useEvents();
  const households = useHouseholds();
  const guests = useGuests();
  const fetchLatestGuests = useFetchLatestGuests();
  const updateGuest = useUpdateGuest(guestId);
  const [formErrorKey, setFormErrorKey] = useState<string | null>(null);
  // The "another guest has this number" pop-up: what was typed and who has the number
  // (null = closed), and whether saving is running.
  const [duplicate, setDuplicate] = useState<{
    values: GuestFormValues;
    matches: GuestRow[];
  } | null>(null);
  const [busy, setBusy] = useState(false);

  // The households, sorted by name in the current language (for the "Household" list), and the
  // one this guest is the main contact of (if any).
  const householdChoices = useMemo(
    () => sortedByName(households.data ?? [], i18n.resolvedLanguage),
    [households.data, i18n.resolvedLanguage],
  );
  const mainContactOf = households.data?.find(
    (household) => household.main_contact_guest_id === guestId,
  );
  // The OTHER guests on the list, for the "similar name" hint (this guest is left out).
  const otherGuests = useMemo(
    () => (guests.data ?? []).filter((other) => other.id !== guestId),
    [guests.data, guestId],
  );

  /** Step 4: save, then back to the list. */
  const save = async (values: GuestFormValues) => {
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

  /** Steps 3-4: the form's values are valid. */
  const onSubmit = async (values: GuestFormValues) => {
    setFormErrorKey(null);
    // Step 3: only a CHANGED number is checked (see the top), against the fresh list.
    if (values.phone && values.phone !== guest.data?.phone_e164) {
      try {
        const matches = findPhoneMatches(await fetchLatestGuests(), values.phone, guestId);
        if (matches.length > 0) {
          setDuplicate({ values, matches });
          return;
        }
      } catch {
        setFormErrorKey('guests.form.saveError');
        return;
      }
    }
    await save(values);
  };

  /** The pop-up's "Keep both": save as typed. */
  const onKeepBoth = async () => {
    if (!duplicate) return;
    setBusy(true);
    const { values } = duplicate;
    // Close the pop-up first: any error is then shown above the form, which still has the values.
    setDuplicate(null);
    await save(values);
    setBusy(false);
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

  const matches = duplicate?.matches ?? [];

  // Step 2: the form, filled with the saved values, and the duplicate pop-up when it is open.
  return (
    <>
      <h1>{t('guests.form.editTitle')}</h1>
      <GuestForm
        defaultValues={guestToFormInput(guest.data)}
        events={events.data}
        households={householdChoices}
        mainContactOf={mainContactOf}
        otherGuests={otherGuests}
        submitLabel={t('guests.form.save')}
        onSubmit={onSubmit}
        formError={formErrorKey ? t(formErrorKey) : null}
      />
      <ConfirmDialog
        open={duplicate !== null}
        title={t('guests.duplicateEdit.title')}
        body={t('guests.duplicateEdit.body', {
          count: matches.length,
          name: matches[0]?.full_name ?? '',
          names: matches.map((other) => other.full_name).join(', '),
          phone: duplicate?.values.phone ?? '',
        })}
        confirmLabel={t('guests.duplicateEdit.confirm')}
        cancelLabel={t('guests.duplicateEdit.cancel')}
        confirmKind="primary"
        busy={busy}
        onConfirm={() => void onKeepBoth()}
        onCancel={() => setDuplicate(null)}
      >
        {/* A link to each guest who has the number, to look at them first. (Leaves this form:
            what was typed here is not saved.) */}
        <ul className="dialog__links">
          {matches.map((other) => (
            <li key={other.id}>
              <Link to={`/guests/${other.id}/edit`} onClick={() => setDuplicate(null)}>
                {t('guests.duplicateEdit.open', { name: other.full_name })}
              </Link>
            </li>
          ))}
        </ul>
      </ConfirmDialog>
    </>
  );
}
