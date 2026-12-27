// AddGuestPage.tsx: "Add a guest" (/guests/new), FR-08-AC1, FR-10, FR-12.
//
// What happens:
//   1. Load the couple's events and households, so the form can show one "Invited to" tick box
//      per event and the "Household" list (FR-09). The guest list is loaded too, for the
//      "similar name" hint (FR-12-AC3); the form works without it while it loads.
//   2. The couple fills in the form (GuestForm checks the values).
//   3. If a phone number was typed, read the guest list fresh and look for that number
//      (FR-12-AC1; "077 123 4567" and "+94771234567" are the same number). If someone already
//      has it, ask what to do (DuplicatePhoneDialog, FR-12-AC2):
//        Keep existing    → nothing is added; back to the list.
//        Replace with new → the new details are saved onto the guest on the list.
//        Merge            → the merge screen (MergeGuestPanel); its result is saved onto the
//                           guest on the list.
//        Keep both        → the new guest is added as well.
//        Go back          → back to the form, everything typed still there.
//      No phone number → no check (FR-12-AC3).
//   4. Save the guest and their ticked events together (save_guest, all or nothing).
//   5. Success → back to the guest list with a green notice.
//      Failure → "We couldn't save the guest..." and the typed values stay, so they can retry
//      (NFR-13: nothing is lost when the connection drops).

import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router';
import { useTranslation } from 'react-i18next';
import { GuestForm } from './GuestForm';
import {
  GuestNotFoundError,
  useAddGuest,
  useFetchLatestGuests,
  useGuests,
  useSaveOntoGuest,
  type GuestRow,
} from './guests-api';
import { DuplicatePhoneDialog } from './DuplicatePhoneDialog';
import { MergeGuestPanel } from './MergeGuestPanel';
import {
  REPLACE_PICKS,
  findPhoneMatches,
  mergedValues,
  type DuplicateChoice,
} from './duplicate-rules';
import { useEvents } from '../events/events-api';
import { MainContactRuleError, useHouseholds } from '../households/households-api';
import {
  guestToFormInput,
  newGuestFormInput,
  type GuestFormInput,
  type GuestFormValues,
} from '../../lib/validation/guests';
import { FormAlert } from '../../components/FormAlert';
import { sortedByName } from '../households/household-rules';

/** The number typed is already on the list: what was typed, and who has the number. */
interface Duplicate {
  values: GuestFormValues;
  matches: GuestRow[];
}

/** Turn checked form values back into what the form boxes hold (for "Back" / "Go back"). */
function valuesToFormInput(values: GuestFormValues): GuestFormInput {
  return guestToFormInput({ ...values, phone_e164: values.phone });
}

/** The translation key for a failed save onto the guest on the list. */
function saveErrorKey(error: unknown): string {
  // The reason is not logged: it could contain the guest's details (security rule 7).
  if (error instanceof GuestNotFoundError) return 'guests.duplicate.goneError';
  if (error instanceof MainContactRuleError) return 'guests.form.mainContactError';
  return 'guests.form.saveError';
}

export function AddGuestPage() {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const events = useEvents();
  const households = useHouseholds();
  const guests = useGuests();
  const fetchLatestGuests = useFetchLatestGuests();
  const addGuest = useAddGuest();
  const saveOntoGuest = useSaveOntoGuest();
  const [formErrorKey, setFormErrorKey] = useState<string | null>(null);
  // What the form starts with: empty, or what was typed when coming back from the merge screen.
  const [formStart, setFormStart] = useState<GuestFormInput>(newGuestFormInput);

  // The duplicate pop-up (FR-12-AC2): what was typed and who has the number (null = closed),
  // the chosen answer, which matching guest it is about, and its "please choose" / error / busy.
  const [duplicate, setDuplicate] = useState<Duplicate | null>(null);
  const [choice, setChoice] = useState<DuplicateChoice | ''>('');
  const [targetId, setTargetId] = useState('');
  const [choiceMissing, setChoiceMissing] = useState(false);
  const [dialogErrorKey, setDialogErrorKey] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  // The merge screen: open while this holds the guest on the list and what was typed.
  const [merging, setMerging] = useState<{ existing: GuestRow; typed: GuestFormValues } | null>(
    null,
  );
  const [mergeErrorKey, setMergeErrorKey] = useState<string | null>(null);

  // The households, sorted by name in the current language (for the "Household" list).
  const householdChoices = useMemo(
    () => sortedByName(households.data ?? [], i18n.resolvedLanguage),
    [households.data, i18n.resolvedLanguage],
  );
  // The guests already on the list, for the "similar name" hint (empty while loading).
  const otherGuests = guests.data ?? [];

  /** The household a guest is the main contact of, if any (they can't leave it, FR-09-AC4). */
  const mainContactOf = (guestId: string) =>
    households.data?.find((household) => household.main_contact_guest_id === guestId);

  /** Step 4 for a NEW guest: save, then back to the list with "Guest added.". */
  const addNewGuest = async (values: GuestFormValues) => {
    await addGuest.mutateAsync(values);
    // "replace" so Back doesn't reopen an already-sent form. "void": changing page returns a
    // promise we deliberately don't wait for.
    void navigate('/guests', { replace: true, state: { notice: 'guestAdded' } });
  };

  /** Steps 2-3: the form's values are valid. */
  const onSubmit = async (values: GuestFormValues) => {
    setFormErrorKey(null);
    try {
      // Step 3: a phone number typed? Then look for it in the FRESH list (it may have changed
      // on another phone since this page opened).
      if (values.phone) {
        const matches = findPhoneMatches(await fetchLatestGuests(), values.phone);
        if (matches.length > 0) {
          // Someone already has it: open the pop-up, nothing chosen yet.
          setChoice('');
          setTargetId(matches[0]?.id ?? '');
          setChoiceMissing(false);
          setDialogErrorKey(null);
          setDuplicate({ values, matches });
          return;
        }
      }
      // Step 4: no duplicate (or no phone): save.
      await addNewGuest(values);
    } catch {
      // The reason is not logged: it could contain the guest's details (security rule 7).
      setFormErrorKey('guests.form.saveError');
    }
  };

  /** The pop-up's "Continue": do what was chosen. */
  const onDuplicateConfirm = async () => {
    if (!duplicate) return;
    if (choice === '') {
      setChoiceMissing(true);
      return;
    }
    const target = duplicate.matches.find((guest) => guest.id === targetId);

    switch (choice) {
      case 'keepExisting':
        // Nothing is added; the guest on the list stays as it is.
        void navigate('/guests', { replace: true, state: { notice: 'guestNotAdded' } });
        return;
      case 'merge':
        // Open the merge screen (the pop-up closes; the form is replaced by the merge screen).
        if (!target) return;
        setDuplicate(null);
        setMergeErrorKey(null);
        setMerging({ existing: target, typed: duplicate.values });
        return;
      case 'replace':
      case 'keepBoth':
        setBusy(true);
        setDialogErrorKey(null);
        try {
          if (choice === 'keepBoth') {
            await addNewGuest(duplicate.values);
          } else if (target) {
            // Every typed detail goes onto the guest on the list; a main contact stays in their
            // household (duplicate-rules.ts).
            const values = mergedValues(
              target,
              duplicate.values,
              REPLACE_PICKS,
              mainContactOf(target.id) !== undefined,
            );
            await saveOntoGuest.mutateAsync({ id: target.id, values });
            void navigate('/guests', { replace: true, state: { notice: 'guestReplaced' } });
          }
        } catch (error) {
          setDialogErrorKey(saveErrorKey(error));
        } finally {
          setBusy(false);
        }
    }
  };

  /** The pop-up's "Go back": close it; the form still has everything typed. */
  const onDuplicateCancel = () => setDuplicate(null);

  /** The merge screen's "Save merged details": save onto the guest on the list. */
  const onMergeSave = async (values: GuestFormValues) => {
    if (!merging) return;
    setBusy(true);
    setMergeErrorKey(null);
    try {
      await saveOntoGuest.mutateAsync({ id: merging.existing.id, values });
      void navigate('/guests', { replace: true, state: { notice: 'guestMerged' } });
    } catch (error) {
      setMergeErrorKey(saveErrorKey(error));
    } finally {
      setBusy(false);
    }
  };

  /** The merge screen's "Back": the form again, filled with what was typed. */
  const onMergeBack = () => {
    if (merging) setFormStart(valuesToFormInput(merging.typed));
    setMerging(null);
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

  // Step 3 (Merge): the merge screen instead of the form.
  if (merging) {
    return (
      <MergeGuestPanel
        existing={merging.existing}
        typed={merging.typed}
        events={events.data}
        households={householdChoices}
        mainContactOf={mainContactOf(merging.existing.id)}
        busy={busy}
        error={mergeErrorKey ? t(mergeErrorKey) : null}
        onSave={(values) => void onMergeSave(values)}
        onBack={onMergeBack}
      />
    );
  }

  // Step 2: the form (empty, or as typed), and the duplicate pop-up when it is open.
  return (
    <>
      <h1>{t('guests.form.addTitle')}</h1>
      <GuestForm
        defaultValues={formStart}
        events={events.data}
        households={householdChoices}
        otherGuests={otherGuests}
        submitLabel={t('guests.form.add')}
        onSubmit={onSubmit}
        formError={formErrorKey ? t(formErrorKey) : null}
      />
      <DuplicatePhoneDialog
        open={duplicate !== null}
        phone={duplicate?.values.phone ?? ''}
        matches={duplicate?.matches ?? []}
        choice={choice}
        onChoiceChange={(value) => {
          setChoice(value);
          setChoiceMissing(false);
        }}
        targetId={targetId}
        onTargetChange={setTargetId}
        choiceMissing={choiceMissing}
        busy={busy}
        error={dialogErrorKey ? t(dialogErrorKey) : null}
        onConfirm={() => void onDuplicateConfirm()}
        onCancel={onDuplicateCancel}
      />
    </>
  );
}
