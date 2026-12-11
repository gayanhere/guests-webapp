// EventForm.tsx: the form used by both "Create an event" and "Edit event" (FR-05, FR-06).
//
// What it does:
//   1. Shows a box for each event field, with the right keyboard / picker on phones.
//   2. When sent, checks every value with the rules in lib/validation/events.ts. Problems are shown
//      under each box, in the user's language, and the cursor jumps to the first one (FR-05-AC2).
//   3. Only when everything is valid does it hand the clean values to the page (onSubmit), which
//      saves them. Nothing is saved while any problem is shown.

import { Link } from 'react-router';
import { useForm, type DefaultValues } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useTranslation } from 'react-i18next';
import { SUPPORTED_LANGUAGES } from '../../lib/i18n';
import {
  EVENT_LIMITS,
  EVENT_TYPES,
  eventFormSchema,
  type EventFormInput,
  type EventFormValues,
} from '../../lib/validation/events';
import { FormField } from '../../components/FormField';
import { SelectField } from '../../components/SelectField';
import { RadioGroupField } from '../../components/RadioGroupField';
import { FormAlert } from '../../components/FormAlert';

interface EventFormProps {
  /** Starting values: empty boxes for a new event, the saved values when editing. */
  defaultValues: DefaultValues<EventFormInput>;
  /** Text of the send button (already translated), e.g. "Create event" or "Save changes". */
  submitLabel: string;
  /** Called with checked, clean values. The page saves them (and shows errors if that fails). */
  onSubmit: (values: EventFormValues) => Promise<void>;
  /** A whole-form error (already translated), e.g. "We couldn't save the event...". */
  formError: string | null;
}

export function EventForm({ defaultValues, submitLabel, onSubmit, formError }: EventFormProps) {
  const { t } = useTranslation();

  // React Hook Form keeps the box values; zodResolver runs our rules when the form is sent.
  // Three types: what the boxes hold, (unused context), and the clean values after checking.
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<EventFormInput, unknown, EventFormValues>({
    resolver: zodResolver(eventFormSchema),
    defaultValues,
  });

  /**
   * The translated error text for one field, or undefined when it has no error.
   * "max" fills in the {{max}} of "Use {{max}} characters or fewer." (ignored by other messages).
   */
  const errorText = (field: keyof EventFormInput): string | undefined => {
    const key = errors[field]?.message;
    if (!key) return undefined;
    const max =
      field in EVENT_LIMITS ? EVENT_LIMITS[field as keyof typeof EVENT_LIMITS] : undefined;
    return t(key, { max });
  };

  // The choices for the two "pick one" fields, with their texts in the current language.
  const typeOptions = EVENT_TYPES.map((type) => ({
    value: type,
    label: t(`events.types.${type}`),
  }));
  const languageOptions = SUPPORTED_LANGUAGES.map((language) => ({
    value: language.code,
    label: language.nativeName,
  }));

  return (
    <>
      <FormAlert message={formError} />

      {/* noValidate: use our own (translated) messages instead of the browser's English ones. */}
      <form noValidate onSubmit={handleSubmit(onSubmit)} className="form">
        <RadioGroupField
          id="event-type"
          legend={t('events.form.type')}
          options={typeOptions}
          registration={register('type')}
          error={errorText('type')}
        />
        <FormField
          id="event-title"
          label={t('events.form.title')}
          hint={t('events.form.titleHint')}
          type="text"
          autoComplete="off"
          registration={register('title')}
          error={errorText('title')}
        />
        <FormField
          id="event-couple-names"
          label={t('events.form.coupleNames')}
          hint={t('events.form.coupleNamesHint')}
          type="text"
          autoComplete="off"
          registration={register('couple_names')}
          error={errorText('couple_names')}
        />
        <FormField
          id="event-date"
          label={t('events.form.date')}
          type="date"
          autoComplete="off"
          registration={register('event_date')}
          error={errorText('event_date')}
        />
        <FormField
          id="event-start-time"
          label={t('events.form.startTime')}
          hint={t('events.form.startTimeHint')}
          type="time"
          autoComplete="off"
          registration={register('start_time')}
          error={errorText('start_time')}
        />
        <FormField
          id="event-venue-name"
          label={t('events.form.venueName')}
          type="text"
          autoComplete="off"
          registration={register('venue_name')}
          error={errorText('venue_name')}
        />
        <FormField
          id="event-venue-address"
          label={t('events.form.venueAddress')}
          type="text"
          autoComplete="off"
          registration={register('venue_address')}
          error={errorText('venue_address')}
        />
        <FormField
          id="event-map-url"
          label={t('events.form.mapUrl')}
          hint={t('events.form.mapUrlHint')}
          type="url"
          autoComplete="off"
          registration={register('map_url')}
          error={errorText('map_url')}
        />
        <FormField
          id="event-rsvp-deadline"
          label={t('events.form.rsvpDeadline')}
          hint={t('events.form.rsvpDeadlineHint')}
          type="date"
          autoComplete="off"
          registration={register('rsvp_deadline')}
          error={errorText('rsvp_deadline')}
        />
        <SelectField
          id="event-language"
          label={t('events.form.language')}
          hint={t('events.form.languageHint')}
          options={languageOptions}
          registration={register('language')}
          error={errorText('language')}
        />

        <div className="actions">
          {/* Greyed out while saving, so a double tap can't create the event twice. */}
          <button
            type="submit"
            className="button button--primary"
            disabled={isSubmitting}
            data-testid="event-form-submit"
          >
            {submitLabel}
          </button>
          <Link to="/dashboard" className="button">
            {t('events.form.cancel')}
          </Link>
        </div>
      </form>
    </>
  );
}
