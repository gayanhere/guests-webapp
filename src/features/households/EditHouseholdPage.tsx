// EditHouseholdPage.tsx: "Edit household" (/households/<id>/edit), FR-09.
//
// What the couple can do here:
//   - rename the household;
//   - untick members to take them out (their greeting goes back to "You" unless it is their own);
//   - choose another main contact. Unticking the main contact means a new one must be chosen
//     before saving (FR-09-AC4);
//   - delete the household ("Delete household…"): its guests stay on the list.
// To ADD a guest, the couple opens that guest's Edit page and chooses this household (the hint
// under "Members" says so), or makes a new household from the guest list.
//
// What happens:
//   1. Load the couple's households and guests.
//      - Still loading → "Loading…".
//      - Not found → "Household not found". This is ALSO what another user's household looks
//        like: Row Level Security hides it, so changing the id in the address shows nothing.
//   2. Show the form: the name, the current members (all ticked, sorted by name) and the main
//      contact.
//   3. Save → back to the guest list with "Household saved.". Delete → "Household deleted.".

import { useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { useTranslation } from 'react-i18next';
import { HouseholdForm } from './HouseholdForm';
import {
  HouseholdNotFoundError,
  MainContactRuleError,
  useDeleteHousehold,
  useHouseholds,
  useSaveHousehold,
} from './households-api';
import { useGuests } from '../guests/guests-api';
import type { HouseholdFormValues } from '../../lib/validation/households';
import { FormAlert } from '../../components/FormAlert';
import { ConfirmDialog } from '../../components/ConfirmDialog';

export function EditHouseholdPage() {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const { householdId = '' } = useParams();
  const households = useHouseholds();
  const guests = useGuests();
  const saveHousehold = useSaveHousehold(householdId);
  const deleteHousehold = useDeleteHousehold();
  const [formErrorKey, setFormErrorKey] = useState<string | null>(null);
  // The "Delete this household?" pop-up: open or closed.
  const [askingToDelete, setAskingToDelete] = useState(false);

  // The household (from the couple's own list: another user's is simply not in it).
  const household = households.data?.find((item) => item.id === householdId);

  // Step 2: the current members, sorted by name in the current language.
  const members = useMemo(() => {
    const collator = new Intl.Collator(i18n.resolvedLanguage);
    return (guests.data ?? [])
      .filter((guest) => guest.household_id === householdId)
      .sort((a, b) => collator.compare(a.full_name, b.full_name));
  }, [guests.data, householdId, i18n.resolvedLanguage]);

  /** Step 3: save, then back to the guest list. */
  const onSubmit = async (values: HouseholdFormValues) => {
    setFormErrorKey(null);
    try {
      await saveHousehold.mutateAsync(values);
      void navigate('/guests', { replace: true, state: { notice: 'householdSaved' } });
    } catch (error) {
      // The reason is not logged: it could contain guest details (security rule 7).
      if (error instanceof HouseholdNotFoundError) setFormErrorKey('households.form.goneError');
      else if (error instanceof MainContactRuleError) {
        setFormErrorKey('households.form.mainContactError');
      } else setFormErrorKey('households.form.saveError');
    }
  };

  /** "Delete household" pressed in the pop-up: delete, then back to the guest list. */
  const confirmDelete = async () => {
    try {
      await deleteHousehold.mutateAsync(householdId);
      void navigate('/guests', { replace: true, state: { notice: 'householdDeleted' } });
    } catch {
      // The pop-up stays open and shows the error (deleteHousehold.isError); the couple can retry.
    }
  };

  // Step 1a: still loading.
  if (households.isPending || guests.isPending) {
    return <p role="status">{t('common.loading')}</p>;
  }

  // Step 1b: loading failed: explain and offer to try again.
  if (households.isError || guests.isError) {
    return (
      <>
        <h1>{t('households.form.editTitle')}</h1>
        <FormAlert message={t('guests.loadError')} />
        <div className="actions">
          <button
            type="button"
            className="button"
            onClick={() => void Promise.all([households.refetch(), guests.refetch()])}
          >
            {t('guests.retry')}
          </button>
        </div>
      </>
    );
  }

  // Step 1c: not found (wrong id, deleted, or someone else's household).
  if (!household) {
    return (
      <section data-testid="household-not-found">
        <h1>{t('households.notFound.title')}</h1>
        <p>{t('households.notFound.body')}</p>
        <Link to="/guests">{t('households.form.backToGuests')}</Link>
      </section>
    );
  }

  // Step 2: the form, filled with the saved values, then "Delete household…".
  return (
    <>
      <h1>{t('households.form.editTitle')}</h1>
      <HouseholdForm
        householdId={household.id}
        defaultValues={{
          name: household.name,
          member_ids: members.map((guest) => guest.id),
          main_contact_id: household.main_contact_guest_id,
        }}
        candidates={members}
        allGuests={guests.data}
        households={households.data}
        membersHint={t('households.form.membersEditHint')}
        submitLabel={t('households.form.save')}
        onSubmit={onSubmit}
        formError={formErrorKey ? t(formErrorKey) : null}
      />

      <hr className="divider" />
      <div className="actions">
        <button
          type="button"
          className="button button--danger-outline"
          onClick={() => {
            deleteHousehold.reset();
            setAskingToDelete(true);
          }}
        >
          {t('households.deleteButton')}
        </button>
      </div>

      <ConfirmDialog
        open={askingToDelete}
        title={t('households.deleteDialog.title')}
        body={t('households.deleteDialog.body', {
          name: household.name,
          count: members.length,
        })}
        confirmLabel={t('households.deleteDialog.confirm')}
        cancelLabel={t('households.deleteDialog.cancel')}
        onConfirm={() => void confirmDelete()}
        onCancel={() => setAskingToDelete(false)}
        busy={deleteHousehold.isPending}
        error={deleteHousehold.isError ? t('households.deleteDialog.error') : null}
      />
    </>
  );
}
