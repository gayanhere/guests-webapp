// HouseholdForm.tsx: the form used by both "Make a household" and "Edit household" (FR-09).
//
// What it does:
//   1. Shows a box for the household's name, a tick box for each guest who may be in it
//      ("Members"), and a choice of the main contact among the TICKED members (FR-09-AC1).
//      A guest who is now in another household is labelled "moves from <household>": saving moves
//      them here, because a guest is in at most one household (FR-09-AC5).
//   2. When sent, checks the values with lib/validation/households.ts: name required (at most
//      100 characters), at least one member, and a main contact who is ticked. Unticking the main
//      contact means a new one must be chosen before saving (FR-09-AC4).
//   3. Also checks, before saving, that no ticked guest is the main contact of ANOTHER household
//      that keeps other members (household-rules.ts, blockedMovers). The database would refuse it;
//      the form explains how to fix it instead.
//   4. Only when everything is fine does it hand the clean values to the page (onSubmit).

import { Link } from 'react-router';
import { Controller, useForm, useWatch, type DefaultValues } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useTranslation } from 'react-i18next';
import { useState } from 'react';
import {
  HOUSEHOLD_LIMITS,
  householdFormSchema,
  type HouseholdFormInput,
  type HouseholdFormValues,
} from '../../lib/validation/households';
import { FormField } from '../../components/FormField';
import { CheckboxGroupField } from '../../components/CheckboxGroupField';
import { ChoiceField } from '../../components/ChoiceField';
import { FormAlert } from '../../components/FormAlert';
import { blockedMovers } from './household-rules';
import type { HouseholdRow } from './households-api';
import type { GuestRow } from '../guests/guests-api';

interface HouseholdFormProps {
  /** The household being edited, or null when making a new one. */
  householdId: string | null;
  /** Starting values: the name, the ticked members and the main contact. */
  defaultValues: DefaultValues<HouseholdFormInput>;
  /** The guests offered as members (one tick box each), in the order to show them. */
  candidates: readonly GuestRow[];
  /** All the couple's guests and households (to label movers and check the main contact rule). */
  allGuests: readonly GuestRow[];
  households: readonly HouseholdRow[];
  /** Help text under "Members" (already translated). */
  membersHint: string;
  /** Text of the send button (already translated), e.g. "Make household" or "Save changes". */
  submitLabel: string;
  /** Called with checked, clean values. The page saves them (and shows errors if that fails). */
  onSubmit: (values: HouseholdFormValues) => Promise<void>;
  /** A whole-form error (already translated), e.g. "We couldn't save the household...". */
  formError: string | null;
}

export function HouseholdForm({
  householdId,
  defaultValues,
  candidates,
  allGuests,
  households,
  membersHint,
  submitLabel,
  onSubmit,
  formError,
}: HouseholdFormProps) {
  const { t } = useTranslation();

  // React Hook Form keeps the values; zodResolver runs our rules when the form is sent.
  const {
    control,
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<HouseholdFormInput, unknown, HouseholdFormValues>({
    resolver: zodResolver(householdFormSchema),
    defaultValues,
  });

  // "Sunil is the main contact of another household..." (step 3 at the top), or null.
  const [blockedText, setBlockedText] = useState<string | null>(null);

  // The ticked members right now, so the main contact can only be chosen among them.
  const tickedValue = useWatch({ control, name: 'member_ids' });
  const tickedIds = Array.isArray(tickedValue) ? (tickedValue as string[]) : [];

  // "household id → name", to label guests who would move from another household.
  const householdNames = new Map(households.map((household) => [household.id, household.name]));

  /** A member's tick box label: their name, plus "moves from <household>" when that applies. */
  const memberLabel = (guest: GuestRow): string => {
    const from =
      guest.household_id && guest.household_id !== householdId
        ? householdNames.get(guest.household_id)
        : undefined;
    return from
      ? t('households.form.movesFrom', { name: guest.full_name, household: from })
      : guest.full_name;
  };

  /** The translated error of one field (with {{max}} for the name), or undefined. */
  const errorText = (field: keyof HouseholdFormInput): string | undefined => {
    const key = errors[field]?.message;
    if (!key) return undefined;
    return t(key, { max: HOUSEHOLD_LIMITS.name });
  };

  /**
   * Send: the values passed the rules (step 2). Step 3: refuse a main contact of another
   * household that keeps other members; otherwise hand the values to the page.
   */
  const submit = async (values: HouseholdFormValues) => {
    const [blocked] = blockedMovers(values.member_ids, householdId, allGuests, households);
    if (blocked) {
      setBlockedText(
        t('households.errors.mainContactElsewhere', {
          name: blocked.guest.full_name,
          household: blocked.household.name,
        }),
      );
      return;
    }
    setBlockedText(null);
    await onSubmit(values);
  };

  // The members' tick boxes, and the main contact choices (only ticked members).
  const memberOptions = candidates.map((guest) => ({ value: guest.id, label: memberLabel(guest) }));
  const mainContactOptions = candidates
    .filter((guest) => tickedIds.includes(guest.id))
    .map((guest) => ({ value: guest.id, label: guest.full_name }));

  return (
    <>
      <FormAlert message={formError} />

      {/* noValidate: use our own (translated) messages instead of the browser's English ones. */}
      <form noValidate onSubmit={handleSubmit(submit)} className="form">
        <FormField
          id="household-name"
          label={t('households.form.name')}
          hint={t('households.form.nameHint')}
          type="text"
          autoComplete="off"
          registration={register('name')}
          error={errorText('name')}
        />

        {/* The members (FR-09-AC1, AC5). Changing the ticks clears the "main contact elsewhere"
            message, so it never describes an old choice. */}
        <Controller
          control={control}
          name="member_ids"
          render={({ field }) => (
            <CheckboxGroupField
              id="household-members"
              legend={t('households.form.members')}
              hint={membersHint}
              options={memberOptions}
              value={Array.isArray(field.value) ? (field.value as string[]) : []}
              onChange={(value) => {
                setBlockedText(null);
                field.onChange(value);
              }}
              onBlur={field.onBlur}
              firstBoxRef={field.ref}
              error={blockedText ?? errorText('member_ids')}
            />
          )}
        />

        {/* The main contact, among the ticked members (FR-09-AC1, AC4). */}
        <Controller
          control={control}
          name="main_contact_id"
          render={({ field }) => (
            <ChoiceField
              id="household-main-contact"
              legend={t('households.form.mainContact')}
              hint={t('households.form.mainContactHint')}
              options={mainContactOptions}
              value={typeof field.value === 'string' ? field.value : ''}
              onChange={field.onChange}
              firstRef={field.ref}
              error={errorText('main_contact_id')}
            />
          )}
        />

        <div className="actions">
          {/* Greyed out while saving, so a double tap can't make the household twice. */}
          <button
            type="submit"
            className="button button--primary"
            disabled={isSubmitting}
            data-testid="household-form-submit"
          >
            {submitLabel}
          </button>
          <Link to="/guests" className="button">
            {t('households.form.cancel')}
          </Link>
        </div>
      </form>
    </>
  );
}
