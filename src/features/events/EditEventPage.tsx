// EditEventPage.tsx: "Edit event" (/events/<id>/edit), FR-06.
//
// What happens:
//   1. Load the event by the id in the address.
//      - Still loading → "Loading…".
//      - Not found → "Event not found". This is ALSO what another user's event looks like:
//        Row Level Security hides it, so changing the id in the address shows nothing
//        (and doesn't even reveal whether that event exists).
//   2. Show the form filled with the saved values.
//   3. Save → back to "My events" with "Changes saved." and the new values shown (FR-06-AC1).
//
// Not yet (later features): the warning when the date or time changes after cards were sent
// (FR-06-AC2) needs invitations (F3/F6), and RSVP pages (F7) will show the new values.

import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { useTranslation } from 'react-i18next';
import { EventForm } from './EventForm';
import { useEvent, useUpdateEvent } from './events-api';
import { eventToFormInput, type EventFormValues } from '../../lib/validation/events';
import { FormAlert } from '../../components/FormAlert';

export function EditEventPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { eventId = '' } = useParams();
  const event = useEvent(eventId);
  const updateEvent = useUpdateEvent(eventId);
  const [formErrorKey, setFormErrorKey] = useState<string | null>(null);

  const onSubmit = async (values: EventFormValues) => {
    setFormErrorKey(null);
    try {
      await updateEvent.mutateAsync(values);
      navigate('/dashboard', { replace: true, state: { notice: 'eventSaved' } });
    } catch {
      // The reason is not logged: it could contain the event's details (security rule 7).
      setFormErrorKey('events.form.saveError');
    }
  };

  // Step 1a: still loading.
  if (event.isPending) {
    return <p role="status">{t('common.loading')}</p>;
  }

  // Step 1b: loading failed (e.g. no connection): explain and offer to try again.
  if (event.isError) {
    return (
      <>
        <h1>{t('events.form.editTitle')}</h1>
        <FormAlert message={t('events.loadError')} />
        <div className="actions">
          <button type="button" className="button" onClick={() => void event.refetch()}>
            {t('events.retry')}
          </button>
        </div>
      </>
    );
  }

  // Step 1c: not found (wrong id, deleted, or someone else's event).
  if (!event.data) {
    return (
      <section data-testid="event-not-found">
        <h1>{t('events.notFound.title')}</h1>
        <p>{t('events.notFound.body')}</p>
        <Link to="/dashboard">{t('events.notFound.back')}</Link>
      </section>
    );
  }

  // Step 2: the form, filled with the saved values.
  return (
    <>
      <h1>{t('events.form.editTitle')}</h1>
      <EventForm
        defaultValues={eventToFormInput(event.data)}
        submitLabel={t('events.form.save')}
        onSubmit={onSubmit}
        formError={formErrorKey ? t(formErrorKey) : null}
      />
    </>
  );
}
