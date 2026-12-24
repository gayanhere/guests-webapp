// DashboardPage.tsx: "My events" (/dashboard), the first page after logging in (F2 Events).
//
// What it shows, top to bottom:
//   1. The title and an optional green notice ("Event created.", "Changes saved.",
//      "Event deleted.", "Your email is confirmed.", "Your password has been changed.").
//   2. A "Create event" button (FR-05) and a "Guest list" link (F3, FR-08).
//   3. The couple's events, soonest first, each with Edit (FR-06) and Delete (FR-07).
//      While loading: "Loading your events…". If loading fails: a message and "Try again".
//      With no events yet: a short explanation.
//   4. Who is logged in, a link to Settings (where the account can be deleted, FR-04), and the
//      Log out button (FR-03).
//
// Deleting: Delete opens a "Delete this event?" dialog (FR-07-AC1). It says how many guests are
// invited, and that they stay in the guest list without this event (FR-07-AC2). Only after
// "Delete event" is pressed is the event removed. (The RSVP count is added with F7.)

import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router';
import { useTranslation } from 'react-i18next';
import { supabase } from '../../lib/supabase';
import { useAuth } from '../../lib/auth/auth-context';
import { FormAlert } from '../../components/FormAlert';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { EventCard } from './EventCard';
import { useDeleteEvent, useEvents, type EventListItem } from './events-api';

// The notices other pages (or this one) may ask us to show, and their translation keys.
const NOTICE_KEYS: Record<string, string> = {
  emailConfirmed: 'dashboard.notices.emailConfirmed',
  passwordChanged: 'dashboard.notices.passwordChanged',
  eventCreated: 'dashboard.notices.eventCreated',
  eventSaved: 'dashboard.notices.eventSaved',
  eventDeleted: 'dashboard.notices.eventDeleted',
};

export function DashboardPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const location = useLocation();
  const { user } = useAuth();
  const events = useEvents();
  const deleteEvent = useDeleteEvent();

  // The event waiting for "Are you sure?" (null = dialog closed).
  const [eventToDelete, setEventToDelete] = useState<EventListItem | null>(null);
  // A notice from THIS page (after deleting). It wins over one passed by the previous page.
  const [pageNotice, setPageNotice] = useState<string | null>(null);

  // A notice passed by the previous page, if any.
  const routeNotice = (location.state as { notice?: unknown } | null)?.notice;
  const notice = pageNotice ?? (typeof routeNotice === 'string' ? routeNotice : null);
  const noticeKey = notice ? NOTICE_KEYS[notice] : undefined;

  /** Delete pressed on a card: open the dialog (and clear any error from an earlier try). */
  const askToDelete = (event: EventListItem) => {
    deleteEvent.reset();
    setEventToDelete(event);
  };

  /** "Delete event" pressed in the dialog: delete, then close it and say so. */
  const confirmDelete = async () => {
    if (!eventToDelete) return;
    try {
      await deleteEvent.mutateAsync(eventToDelete.id);
      setEventToDelete(null);
      setPageNotice('eventDeleted');
    } catch {
      // The dialog stays open and shows the error (deleteEvent.isError); the user can retry.
    }
  };

  /**
   * The text of the "Delete this event?" dialog: what is deleted, then (when the event has
   * guests) how many are invited and that they stay in the guest list (FR-07-AC1, AC2).
   * "count" also picks the right wording for one guest or several, in each language.
   */
  const deleteDialogBody = (event: EventListItem | null): string => {
    if (!event) return '';
    const what = t('events.deleteDialog.body', { title: event.title });
    if (event.invited_count === 0) return what;
    return `${what} ${t('events.deleteDialog.guests', { count: event.invited_count })}`;
  };

  const logOut = async () => {
    // Step 1: end the login in THIS browser only ("local"), removing the saved session.
    // (Other devices stay logged in; logging out of a shared computer shouldn't log out a phone.)
    // The data cache is emptied automatically (see AuthProvider.tsx).
    await supabase.auth.signOut({ scope: 'local' });
    // Step 2: go to the login page. "replace" so Back doesn't show this page again (FR-03-AC2).
    navigate('/login', { replace: true });
  };

  return (
    <>
      <h1>{t('dashboard.title')}</h1>

      <FormAlert kind="success" message={noticeKey ? t(noticeKey) : null} />

      <div className="actions">
        <Link to="/events/new" className="button button--primary">
          {t('events.createButton')}
        </Link>
        <Link to="/guests" className="button">
          {t('dashboard.guestList')}
        </Link>
      </div>

      {/* The list, or what to show instead of it. */}
      {events.isPending && <p role="status">{t('events.loading')}</p>}

      {events.isError && (
        <>
          <FormAlert message={t('events.loadError')} />
          <div className="actions">
            <button type="button" className="button" onClick={() => void events.refetch()}>
              {t('events.retry')}
            </button>
          </div>
        </>
      )}

      {events.isSuccess && events.data.length === 0 && (
        <p className="empty-state" data-testid="events-empty">
          {t('events.empty')}
        </p>
      )}

      {events.isSuccess && events.data.length > 0 && (
        <ul className="event-list" aria-label={t('events.listLabel')}>
          {events.data.map((event) => (
            <li key={event.id}>
              <EventCard event={event} onDelete={askToDelete} />
            </li>
          ))}
        </ul>
      )}

      <hr className="divider" />
      <p data-testid="logged-in-as">{t('dashboard.loggedInAs', { email: user?.email ?? '' })}</p>
      <p>
        <Link to="/settings">{t('dashboard.settings')}</Link>
      </p>
      <button type="button" className="button" onClick={() => void logOut()}>
        {t('dashboard.logOut')}
      </button>

      <ConfirmDialog
        open={eventToDelete !== null}
        title={t('events.deleteDialog.title')}
        body={deleteDialogBody(eventToDelete)}
        confirmLabel={t('events.deleteDialog.confirm')}
        cancelLabel={t('events.deleteDialog.cancel')}
        onConfirm={() => void confirmDelete()}
        onCancel={() => setEventToDelete(null)}
        busy={deleteEvent.isPending}
        error={deleteEvent.isError ? t('events.deleteDialog.error') : null}
      />
    </>
  );
}
