// GuestForm.tsx: the form used by both "Add a guest" and "Edit guest" (FR-08, FR-10).
//
// What it does:
//   1. Shows boxes for the name, phone number and email, and a tick box for each of the
//      couple's events ("Invited to"). With no events yet, it says so instead.
//   2. When sent, checks every value with the rules in lib/validation/guests.ts. Problems are
//      shown under each box, in the user's language, and the cursor jumps to the first one.
//      The phone number is turned into its standard form (+94771234567) here (FR-08-AC3).
//   3. Only when everything is valid does it hand the clean values to the page (onSubmit),
//      which saves them. Nothing is saved while any problem is shown (FR-08-AC4, AC5, AC7).

import { Link } from 'react-router';
import { Controller, useForm, type DefaultValues } from 'react-hook-form';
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
import { FormAlert } from '../../components/FormAlert';
import type { EventRow } from '../events/events-api';

interface GuestFormProps {
  /** Starting values: empty boxes for a new guest, the saved values when editing. */
  defaultValues: DefaultValues<GuestFormInput>;
  /** The couple's events, one tick box each. */
  events: readonly Pick<EventRow, 'id' | 'title'>[];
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
    formState: { errors, isSubmitting },
  } = useForm<GuestFormInput, unknown, GuestFormValues>({
    resolver: zodResolver(guestFormSchema),
    defaultValues,
  });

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
