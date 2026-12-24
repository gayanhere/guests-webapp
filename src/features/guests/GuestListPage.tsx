// GuestListPage.tsx: the couple's guest list (/guests), F3 Guests.
//
// What it shows, top to bottom:
//   1. The title and an optional green notice ("Guest added.", "Changes saved.",
//      "Guest deleted.").
//   2. An "Add guest" button (FR-08-AC1) and a link back to "My events".
//   3. A "Show" list to filter by event (FR-10-AC3): all guests, or only the guests invited to
//      one event. The choice is kept in the address (/guests?event=<id>), so Back and reloading
//      the page keep it.
//   4. How many guests are shown (e.g. "12 guests invited to Nimali & Kasun's Wedding").
//      Screen readers announce the new number when the filter changes (role="status").
//   5. The guests, sorted by name in the current language, each with Edit and Delete.
//      While loading: "Loading your guests…". If loading fails: a message and "Try again".
//      With no guests: a short explanation.
//
// Deleting: Delete opens "Delete this guest?" (FR-08-AC6). Only after "Delete guest" is pressed
// is the guest removed, together with their event tags.

import { useMemo, useState } from 'react';
import { Link, useLocation, useSearchParams } from 'react-router';
import { useTranslation } from 'react-i18next';
import { FormAlert } from '../../components/FormAlert';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { GuestCard } from './GuestCard';
import { useDeleteGuest, useGuests, type GuestRow } from './guests-api';
import { useEvents } from '../events/events-api';

// The notices other pages (or this one) may ask us to show, and their translation keys.
const NOTICE_KEYS: Record<string, string> = {
  guestAdded: 'guests.notices.added',
  guestSaved: 'guests.notices.saved',
  guestDeleted: 'guests.notices.deleted',
};

// The name of the filter in the address: /guests?event=<event id>.
const EVENT_FILTER = 'event';

export function GuestListPage() {
  const { t, i18n } = useTranslation();
  const location = useLocation();
  const [searchParams, setSearchParams] = useSearchParams();
  const guests = useGuests();
  const events = useEvents();
  const deleteGuest = useDeleteGuest();

  // The guest waiting for "Are you sure?" (null = dialog closed).
  const [guestToDelete, setGuestToDelete] = useState<GuestRow | null>(null);
  // A notice from THIS page (after deleting). It wins over one passed by the previous page.
  const [pageNotice, setPageNotice] = useState<string | null>(null);

  // A notice passed by the previous page, if any.
  const routeNotice = (location.state as { notice?: unknown } | null)?.notice;
  const notice = pageNotice ?? (typeof routeNotice === 'string' ? routeNotice : null);
  const noticeKey = notice ? NOTICE_KEYS[notice] : undefined;

  // The couple's events (soonest first), and a quick "event id → title" lookup.
  const eventList = useMemo(() => events.data ?? [], [events.data]);
  const titleOf = useMemo(
    () => new Map(eventList.map((event) => [event.id, event.title])),
    [eventList],
  );

  // The event chosen in the filter. An unknown id (e.g. a deleted event, or a hand-typed
  // address) is ignored, so the page simply shows all guests.
  const requestedEventId = searchParams.get(EVENT_FILTER) ?? '';
  const filterEventId = titleOf.has(requestedEventId) ? requestedEventId : '';

  // The guests to show: filtered by the chosen event, then sorted by name. Sorting uses the
  // rules of the current language ("Intl.Collator"), so Sinhala and Tamil names are in their
  // own alphabetical order too.
  const shownGuests = useMemo(() => {
    const all = guests.data ?? [];
    const filtered = filterEventId
      ? all.filter((guest) => guest.event_ids.includes(filterEventId))
      : all;
    const collator = new Intl.Collator(i18n.resolvedLanguage);
    return [...filtered].sort((a, b) => collator.compare(a.full_name, b.full_name));
  }, [guests.data, filterEventId, i18n.resolvedLanguage]);

  /** A guest's event titles, in the order of "My events" (soonest first). */
  const eventTitlesOf = (guest: GuestRow): string[] =>
    eventList.filter((event) => guest.event_ids.includes(event.id)).map((event) => event.title);

  /** The filter was changed: put the choice in the address ("" = all guests). */
  const chooseFilter = (eventId: string) => {
    const next = new URLSearchParams(searchParams);
    if (eventId) next.set(EVENT_FILTER, eventId);
    else next.delete(EVENT_FILTER);
    // "replace": changing the filter doesn't add a step to the Back button.
    setSearchParams(next, { replace: true });
  };

  /** Delete pressed on a card: open the dialog (and clear any error from an earlier try). */
  const askToDelete = (guest: GuestRow) => {
    deleteGuest.reset();
    setGuestToDelete(guest);
  };

  /** "Delete guest" pressed in the dialog: delete, then close it and say so. */
  const confirmDelete = async () => {
    if (!guestToDelete) return;
    try {
      await deleteGuest.mutateAsync(guestToDelete.id);
      setGuestToDelete(null);
      setPageNotice('guestDeleted');
    } catch {
      // The dialog stays open and shows the error (deleteGuest.isError); the user can retry.
    }
  };

  // The "how many" line: with the event's title when filtered (FR-10-AC3).
  const countText = filterEventId
    ? t('guests.countForEvent', {
        count: shownGuests.length,
        title: titleOf.get(filterEventId) ?? '',
      })
    : t('guests.count', { count: shownGuests.length });

  const loaded = guests.isSuccess && events.isSuccess;

  return (
    <>
      <h1>{t('guests.title')}</h1>

      <FormAlert kind="success" message={noticeKey ? t(noticeKey) : null} />

      <div className="actions">
        <Link to="/guests/new" className="button button--primary">
          {t('guests.addButton')}
        </Link>
        <Link to="/dashboard" className="button">
          {t('guests.backToEvents')}
        </Link>
      </div>

      {/* Loading, or what to show when loading failed. */}
      {(guests.isPending || events.isPending) && <p role="status">{t('guests.loading')}</p>}

      {(guests.isError || events.isError) && (
        <>
          <FormAlert message={t('guests.loadError')} />
          <div className="actions">
            <button
              type="button"
              className="button"
              onClick={() => void Promise.all([guests.refetch(), events.refetch()])}
            >
              {t('guests.retry')}
            </button>
          </div>
        </>
      )}

      {loaded && guests.data.length === 0 && (
        <p className="empty-state" data-testid="guests-empty">
          {t('guests.empty')}
        </p>
      )}

      {loaded && guests.data.length > 0 && (
        <>
          {/* The filter (only useful when there are events to filter by). */}
          {eventList.length > 0 && (
            <div className="field guest-filter">
              <label htmlFor="guest-filter">{t('guests.filter.label')}</label>
              <select
                id="guest-filter"
                value={filterEventId}
                onChange={(event) => chooseFilter(event.target.value)}
              >
                <option value="">{t('guests.filter.all')}</option>
                {eventList.map((event) => (
                  <option key={event.id} value={event.id}>
                    {event.title}
                  </option>
                ))}
              </select>
            </div>
          )}

          <p role="status" className="guest-count" data-testid="guest-count">
            {countText}
          </p>

          {shownGuests.length === 0 ? (
            <p className="empty-state" data-testid="guests-empty-for-event">
              {t('guests.emptyForEvent')}
            </p>
          ) : (
            <ul className="guest-list" aria-label={t('guests.listLabel')}>
              {shownGuests.map((guest) => (
                <li key={guest.id}>
                  <GuestCard
                    guest={guest}
                    eventTitles={eventTitlesOf(guest)}
                    onDelete={askToDelete}
                  />
                </li>
              ))}
            </ul>
          )}
        </>
      )}

      <ConfirmDialog
        open={guestToDelete !== null}
        title={t('guests.deleteDialog.title')}
        body={t('guests.deleteDialog.body', { name: guestToDelete?.full_name ?? '' })}
        confirmLabel={t('guests.deleteDialog.confirm')}
        cancelLabel={t('guests.deleteDialog.cancel')}
        onConfirm={() => void confirmDelete()}
        onCancel={() => setGuestToDelete(null)}
        busy={deleteGuest.isPending}
        error={deleteGuest.isError ? t('guests.deleteDialog.error') : null}
      />
    </>
  );
}
