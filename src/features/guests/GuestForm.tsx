// GuestForm.tsx: the form used by both "Add a guest" and "Edit guest" (FR-08, FR-10).
//
// What it does:
//   1. Shows boxes for the name, phone number and email, a tick box for each of the
//      couple's events ("Invited to"; with no events yet, it says so instead), and the
//      greeting: You / Both of you / Whole family (FR-11).
//      Choosing a greeting here makes it the guest's OWN greeting (FR-11-AC2, AC3): it is kept
//      when they join or leave a household, and the list shows an "Own greeting" marker. A guest
//      with their own greeting gets a "Use the automatic greeting" button to undo that.
//      Also the Household (FR-09): "No household" or one of the couple's households. Choosing one
//      switches the greeting to "Whole family" straight away (and "No household" back to "You"),
//      unless the greeting is the guest's own (FR-11-AC5, owner decision 2026-12-24).
//      The main contact of a household can't be moved from here (FR-09-AC4): the form shows the
//      household as text, with a link to "Edit household" to choose a new main contact first.
//      While the couple types a name, a hint under the name box lists up to 3 guests already on
//      the list with a similar name (FR-12-AC3, owner decision 2026-12-27). It is only a hint:
//      it never stops the guest being saved.
//   2. When sent, checks every value with the rules in lib/validation/guests.ts. Problems are
//      shown under each box, in the user's language, and the cursor jumps to the first one.
//      The phone number is turned into its standard form (+94771234567) here (FR-08-AC3).
//   3. Only when everything is valid does it hand the clean values to the page (onSubmit),
//      which saves them. Nothing is saved while any problem is shown (FR-08-AC4, AC5, AC7).

import { useDeferredValue, useMemo } from 'react';
import { Link } from 'react-router';
import { Controller, useForm, useWatch, type DefaultValues } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useTranslation } from 'react-i18next';
import {
  GUEST_LIMITS,
  guestFormSchema,
  type GuestFormInput,
  type GuestFormValues,
} from '../../lib/validation/guests';
import { FormField } from '../../components/FormField';
import { CheckboxGroupField } from '../../components/CheckboxGroupField';
import { RadioGroupField } from '../../components/RadioGroupField';
import { SelectField } from '../../components/SelectField';
import { GREETINGS, automaticGreeting } from '../../lib/greetings';
import { FormAlert } from '../../components/FormAlert';
import type { EventRow } from '../events/events-api';
import type { HouseholdRow } from '../households/households-api';
import { findSimilarNames } from './duplicate-rules';

interface GuestFormProps {
  /** Starting values: empty boxes for a new guest, the saved values when editing. */
  defaultValues: DefaultValues<GuestFormInput>;
  /** The couple's events, one tick box each. */
  events: readonly Pick<EventRow, 'id' | 'title'>[];
  /** The couple's households to choose from, sorted by name. */
  households: readonly Pick<HouseholdRow, 'id' | 'name'>[];
  /**
   * When this guest is the main contact of a household: that household. The household can't be
   * changed here then (FR-09-AC4). Left out for a new guest or an ordinary member.
   */
  mainContactOf?: Pick<HouseholdRow, 'id' | 'name'>;
  /**
   * The couple's OTHER guests (not the one being edited), for the "similar name" hint (FR-12-AC3).
   * Empty while the list is still loading: then there is simply no hint yet.
   */
  otherGuests: readonly { id: string; full_name: string }[];
  /** Text of the send button (already translated), e.g. "Add guest" or "Save changes". */
  submitLabel: string;
  /** Called with checked, clean values. The page saves them (and shows errors if that fails). */
  onSubmit: (values: GuestFormValues) => Promise<void>;
  /** A whole-form error (already translated), e.g. "We couldn't save the guest...". */
  formError: string | null;
}

export function GuestForm({
  defaultValues,
  events,
  households,
  mainContactOf,
  otherGuests,
  submitLabel,
  onSubmit,
  formError,
}: GuestFormProps) {
  const { t } = useTranslation();

  // React Hook Form keeps the box values; zodResolver runs our rules when the form is sent.
  // Three types: what the boxes hold, (unused context), and the clean values after checking.
  const {
    control,
    register,
    handleSubmit,
    setValue,
    getValues,
    formState: { errors, isSubmitting },
  } = useForm<GuestFormInput, unknown, GuestFormValues>({
    resolver: zodResolver(guestFormSchema),
    defaultValues,
  });

  // Is the greeting this guest's own? (Follows the form: it turns true as soon as the couple
  // picks a greeting, and false after "Use the automatic greeting".)
  const isOwnGreeting = useWatch({ control, name: 'greeting_is_override' }) === true;

  // The "similar name" hint (FR-12-AC3). "Deferred": while the couple types quickly, React may
  // skip working out the hint for in-between letters, so typing never feels slow, even with
  // 2,000 guests to compare with.
  const typedName = useWatch({ control, name: 'full_name' });
  const nameToCompare = useDeferredValue(typeof typedName === 'string' ? typedName : '');
  const similarGuests = useMemo(
    () => findSimilarNames(nameToCompare, otherGuests),
    [nameToCompare, otherGuests],
  );
  const similarText =
    similarGuests.length > 0
      ? t('guests.form.similarNames', {
          count: similarGuests.length,
          names: similarGuests.map((guest) => guest.full_name).join(', '),
        })
      : '';

  /** "Use the automatic greeting" pressed: back to what the household rule gives (FR-11-AC5). */
  const switchToAutomaticGreeting = () => {
    // Step 1: the automatic greeting: "Whole family" in a household, otherwise "You".
    const inHousehold = Boolean(getValues('household_id'));
    setValue('greeting', automaticGreeting(inHousehold));
    // Step 2: no longer the guest's own (the marker goes away once saved).
    setValue('greeting_is_override', false);
  };

  /**
   * A household was chosen (or "No household"): the greeting follows straight away (FR-11-AC5),
   * unless it is the guest's own. (The database applies the same rule when saving.)
   */
  const followHousehold = (chosenId: string) => {
    if (getValues('greeting_is_override')) return;
    setValue('greeting', automaticGreeting(chosenId !== ''));
  };

  /**
   * The translated error text for one field, or undefined when it has no error.
   * "max" fills in the {{max}} of "Use {{max}} characters or fewer." (ignored by other messages).
   */
  const errorText = (field: keyof GuestFormInput): string | undefined => {
    const key = errors[field]?.message;
    if (!key) return undefined;
    const max =
      field in GUEST_LIMITS ? GUEST_LIMITS[field as keyof typeof GUEST_LIMITS] : undefined;
    return t(key, { max });
  };

  // One tick box per event, labelled with the event's title (typed by the couple: shown as
  // plain text, never as HTML).
  const eventOptions = events.map((event) => ({ value: event.id, label: event.title }));

  return (
    <>
      <FormAlert message={formError} />

      {/* noValidate: use our own (translated) messages instead of the browser's English ones. */}
      <form noValidate onSubmit={handleSubmit(onSubmit)} className="form">
        <FormField
          id="guest-name"
          label={t('guests.form.name')}
          hint={t('guests.form.nameHint')}
          type="text"
          // "off": this is the GUEST's name, so the browser must not offer the couple's own.
          autoComplete="off"
          registration={register('full_name')}
          error={errorText('full_name')}
          note={
            // "polite": a screen reader reads the hint out when it appears or changes, after
            // what it is saying now. Always on the page (empty when there is nothing to say),
            // because screen readers only watch areas that were there from the start.
            <p className="field__note" aria-live="polite" data-testid="guest-similar-names">
              {similarText}
            </p>
          }
        />
        <FormField
          id="guest-phone"
          label={t('guests.form.phone')}
          hint={t('guests.form.phoneHint')}
          // "tel" shows the phone-number keypad on phones.
          type="tel"
          autoComplete="off"
          registration={register('phone')}
          error={errorText('phone')}
        />
        <FormField
          id="guest-email"
          label={t('guests.form.email')}
          type="email"
          autoComplete="off"
          registration={register('email')}
          error={errorText('email')}
        />

        {/* The events this guest is invited to (FR-10), or a note when there are no events. */}
        {eventOptions.length > 0 ? (
          <Controller
            control={control}
            name="event_ids"
            render={({ field }) => (
              <CheckboxGroupField
                id="guest-events"
                legend={t('guests.form.events')}
                hint={t('guests.form.eventsHint')}
                options={eventOptions}
                // The saved list (or nothing yet) → a plain list of ticked event ids.
                value={Array.isArray(field.value) ? (field.value as string[]) : []}
                onChange={field.onChange}
                onBlur={field.onBlur}
                firstBoxRef={field.ref}
                error={errorText('event_ids')}
              />
            )}
          />
        ) : (
          <p className="field__hint" data-testid="guest-no-events">
            {t('guests.form.noEvents')}
          </p>
        )}

        {/* The household (FR-09): locked for a main contact, a list otherwise, or a note when the
            couple has no households yet. */}
        {mainContactOf ? (
          <div className="field" data-testid="guest-household-locked">
            <p className="field__label">{t('guests.form.household')}</p>
            <p className="field__value">{mainContactOf.name}</p>
            <p className="field__hint">{t('guests.form.householdLocked')}</p>
            <div>
              <Link to={`/households/${mainContactOf.id}/edit`} className="button">
                {t('households.edit')}
              </Link>
            </div>
          </div>
        ) : households.length > 0 ? (
          <SelectField
            id="guest-household"
            label={t('guests.form.household')}
            hint={t('guests.form.householdHint')}
            options={[
              { value: '', label: t('guests.form.noHousehold') },
              ...households.map((household) => ({ value: household.id, label: household.name })),
            ]}
            registration={register('household_id', {
              onChange: (event: { target: { value: string } }) =>
                followHousehold(event.target.value),
            })}
            error={errorText('household_id')}
          />
        ) : (
          <p className="field__hint" data-testid="guest-no-households">
            {t('guests.form.noHouseholds')}
          </p>
        )}

        {/* The greeting (FR-11). Picking one marks it as this guest's own (see the top). */}
        <RadioGroupField
          id="guest-greeting"
          legend={t('guests.form.greeting')}
          hint={t('guests.form.greetingHint')}
          options={GREETINGS.map((greeting) => ({
            value: greeting,
            label: t(`guests.greetings.${greeting}`),
          }))}
          registration={register('greeting', {
            // Runs when the couple picks a greeting (not when the form fills itself in).
            onChange: () => setValue('greeting_is_override', true),
          })}
          error={errorText('greeting')}
        />
        {isOwnGreeting && (
          <div className="field" data-testid="guest-own-greeting-note">
            <p className="field__hint">{t('guests.form.ownGreeting')}</p>
            <div>
              <button type="button" className="button" onClick={switchToAutomaticGreeting}>
                {t('guests.form.useAutomaticGreeting')}
              </button>
            </div>
          </div>
        )}

        <div className="actions">
          {/* Greyed out while saving, so a double tap can't add the guest twice. */}
          <button
            type="submit"
            className="button button--primary"
            disabled={isSubmitting}
            data-testid="guest-form-submit"
          >
            {submitLabel}
          </button>
          <Link to="/guests" className="button">
            {t('guests.form.cancel')}
          </Link>
        </div>
      </form>
    </>
  );
}
