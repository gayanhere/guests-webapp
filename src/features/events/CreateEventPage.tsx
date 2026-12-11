// CreateEventPage.tsx: "Create an event" (/events/new), FR-05.
//
// What happens:
//   1. The couple fills in the form (EventForm checks the values).
//   2. We save the event. The database sets the owner to the logged-in user by itself.
//   3. Success → back to "My events" with the notice "Event created." (the new event is listed).
//      Failure → "We couldn't save the event..." and the typed values stay, so they can retry
//      (NFR-13: nothing is lost when the connection drops).

import { useState } from 'react';
import { useNavigate } from 'react-router';
import { useTranslation } from 'react-i18next';
import { EventForm } from './EventForm';
import { useCreateEvent } from './events-api';
import {
  EVENT_LANGUAGES,
  type EventFormValues,
  type EventLanguage,
} from '../../lib/validation/events';

export function CreateEventPage() {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const createEvent = useCreateEvent();
  const [formErrorKey, setFormErrorKey] = useState<string | null>(null);

  // The invitation language starts as the language the app is shown in (owner decision 2026-12-10).
  const appLanguage = i18n.resolvedLanguage;
  const startLanguage: EventLanguage = EVENT_LANGUAGES.includes(appLanguage as EventLanguage)
    ? (appLanguage as EventLanguage)
    : 'en';

  const onSubmit = async (values: EventFormValues) => {
    setFormErrorKey(null);
    try {
      // Step 2: save.
      await createEvent.mutateAsync(values);
      // Step 3: back to the list. "replace" so Back doesn't reopen an already-sent form.
      navigate('/dashboard', { replace: true, state: { notice: 'eventCreated' } });
    } catch {
      // The reason is not logged: it could contain the event's details (security rule 7).
      setFormErrorKey('events.form.saveError');
    }
  };

  return (
    <>
      <h1>{t('events.form.createTitle')}</h1>
      <EventForm
        defaultValues={{
          title: '',
          couple_names: '',
          event_date: '',
          start_time: '',
          venue_name: '',
          venue_address: '',
          map_url: '',
          rsvp_deadline: '',
          language: startLanguage,
        }}
        submitLabel={t('events.form.create')}
        onSubmit={onSubmit}
        formError={formErrorKey ? t(formErrorKey) : null}
      />
    </>
  );
}
