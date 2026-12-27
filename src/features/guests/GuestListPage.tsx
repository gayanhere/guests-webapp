// GuestListPage.tsx: the couple's guest list (/guests), F3 Guests.
//
// What it shows, top to bottom:
//   1. The title and an optional green notice ("Guest added.", "Changes saved.",
//      "Guest deleted.", "3 guests are now invited to ...").
//   2. An "Add guest" button (FR-08-AC1), "Select guests" (see below) and a link back to
//      "My events".
//   3. A "Show" list to filter by event (FR-10-AC3): all guests, or only the guests invited to
//      one event. The choice is kept in the address (/guests?event=<id>), so Back and reloading
//      the page keep it.
//   4. How many guests are shown (e.g. "12 guests invited to Nimali & Kasun's Wedding").
//      Screen readers announce the new number when the filter changes (role="status").
//   5. The guests, sorted by name in the current language, each with their greeting (and an
//      "Own greeting" marker, FR-11-AC3), Edit and Delete. A household's members are shown
//      together under the household's name, with "Edit household", the main contact first and
//      marked "Main contact" (FR-09-AC1). Households are sorted among the guests by their name.
//      While loading: "Loading your guests…". If loading fails: a message and "Try again".
//      With no guests: a short explanation.
//
// Deleting: Delete opens "Delete this guest?" (FR-08-AC6). Only after "Delete guest" is pressed
// is the guest removed, together with their event tags. If they are their household's only
// member, the dialog says the household goes too. The main contact of a household with other
// members can't be deleted (owner decision 2026-12-24): the dialog says so and offers
// "Edit household" instead, to choose a new main contact first.
//
// "Select guests" mode (FR-10-AC2, FR-11-AC1): each card gets a tick box, and a bar (which stays
// at the top of the screen while scrolling) shows how many are ticked, "Select all shown",
// "Clear selection", and three changes for all ticked guests at once: "Invite to event…",
// "Remove from event…" and "Set greeting…". Each change asks for the details in a pop-up first.
// Safety rule: only ticked guests that are SHOWN are changed. A ticked guest hidden by the
// filter is left alone (see guest-selection.ts).
// "Make a household…" takes the ticked (shown) guests to the household form (FR-09-AC1).

import { useMemo, useState } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router';
import { useTranslation } from 'react-i18next';
import { FormAlert } from '../../components/FormAlert';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { GuestCard } from './GuestCard';
import { BulkChangeDialog, type BulkAction } from './BulkChangeDialog';
import {
  useChangeGuests,
  useDeleteGuest,
  useGuests,
  type BulkGuestChange,
  type GuestRow,
} from './guests-api';
import { countOwnGreetings, selectedShownIds, withGuestTicked } from './guest-selection';
import { useEvents } from '../events/events-api';
import type { Greeting } from '../../lib/greetings';
import { MainContactRuleError, useHouseholds } from '../households/households-api';
import { deleteGuestCheck, groupGuestList } from '../households/household-rules';

// The notices other pages may ask us to show, and their translation keys.
const NOTICE_KEYS: Record<string, string> = {
  guestAdded: 'guests.notices.added',
  guestSaved: 'guests.notices.saved',
  guestDeleted: 'guests.notices.deleted',
  // After the duplicate pop-up on "Add a guest" (FR-12-AC2).
  guestNotAdded: 'guests.notices.notAdded',
  guestReplaced: 'guests.notices.replaced',
  guestMerged: 'guests.notices.merged',
  householdCreated: 'households.notices.created',
  householdSaved: 'households.notices.saved',
  householdDeleted: 'households.notices.deleted',
};

/**
 * A green notice to show: its translation key and the values it mentions (how many guests,
 * which event, which greeting). It is translated when shown, so it follows a language change.
 */
interface Notice {
  key: string;
  count?: number;
  title?: string;
  greeting?: Greeting;
}

// The name of the filter in the address: /guests?event=<event id>.
const EVENT_FILTER = 'event';

export function GuestListPage() {
  const { t, i18n } = useTranslation();
  const location = useLocation();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const guests = useGuests();
  const events = useEvents();
  const households = useHouseholds();
  const deleteGuest = useDeleteGuest();
  const changeGuests = useChangeGuests();

  // The guest waiting for "Are you sure?" (null = dialog closed), and the error key to show in
  // the dialog when deleting failed (null = no error).
  const [guestToDelete, setGuestToDelete] = useState<GuestRow | null>(null);
  const [deleteErrorKey, setDeleteErrorKey] = useState<string | null>(null);

  // The green notice. It starts with the one passed by the previous page (if any), e.g.
  // "Guest added."; this page replaces it after a delete or a change to many guests.
  const [notice, setNotice] = useState<Notice | null>(() => {
    const fromRoute = (location.state as { notice?: unknown } | null)?.notice;
    const key = typeof fromRoute === 'string' ? NOTICE_KEYS[fromRoute] : undefined;
    return key ? { key } : null;
  });

  // "Select guests" mode: on or off, and the ids of the ticked guests.
  const [selecting, setSelecting] = useState(false);
  const [ticked, setTicked] = useState<ReadonlySet<string>>(() => new Set());

  // The bulk change pop-up: which change (null = closed), the chosen event or greeting
  // ('' = nothing yet), and whether "Please choose one." is shown.
  const [bulkAction, setBulkAction] = useState<BulkAction | null>(null);
  const [bulkChoice, setBulkChoice] = useState('');
  const [bulkChoiceMissing, setBulkChoiceMissing] = useState(false);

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

  // Name sorting uses the rules of the current language ("Intl.Collator"), so Sinhala and Tamil
  // names are in their own alphabetical order too.
  const collator = useMemo(() => new Intl.Collator(i18n.resolvedLanguage), [i18n.resolvedLanguage]);

  // The guests to show: filtered by the chosen event, then sorted by name.
  const shownGuests = useMemo(() => {
    const all = guests.data ?? [];
    const filtered = filterEventId
      ? all.filter((guest) => guest.event_ids.includes(filterEventId))
      : all;
    return [...filtered].sort((a, b) => collator.compare(a.full_name, b.full_name));
  }, [guests.data, filterEventId, collator]);

  // The couple's households, and the list as it is shown: guests on their own, and households
  // with their shown members together (FR-09-AC1, see household-rules.ts).
  const householdList = useMemo(() => households.data ?? [], [households.data]);
  const entries = useMemo(
    () => groupGuestList(shownGuests, householdList, collator),
    [shownGuests, householdList, collator],
  );

  // What deleting the guest in the dialog would do: normal, takes the household with them
  // (only member), or blocked (main contact with other members).
  const deleteCheck = guestToDelete
    ? deleteGuestCheck(guestToDelete, householdList, guests.data ?? [])
    : ({ kind: 'normal' } as const);

  // The guests a bulk change would apply to: ticked AND shown (the safety rule above), and how
  // many of them have their own greeting (for the warning before "Set greeting").
  const selectedIds = selectedShownIds(ticked, shownGuests);
  const ownGreetingCount = countOwnGreetings(shownGuests, selectedIds);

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
    setDeleteErrorKey(null);
    setGuestToDelete(guest);
  };

  /**
   * The dialog's action button pressed.
   * Blocked (main contact with other members): go to the household instead, to choose a new main
   * contact. Otherwise: delete, then close the dialog and say so.
   */
  const confirmDelete = async () => {
    if (!guestToDelete) return;
    if (deleteCheck.kind === 'blocked') {
      void navigate(`/households/${deleteCheck.household.id}/edit`);
      return;
    }
    try {
      await deleteGuest.mutateAsync(guestToDelete.id);
      setGuestToDelete(null);
      setNotice({ key: 'guests.notices.deleted' });
    } catch (error) {
      // The dialog stays open and shows the error; the user can retry. If the guest became a
      // main contact meanwhile (another phone), say why. The reason is not logged (rule 7).
      setDeleteErrorKey(
        error instanceof MainContactRuleError
          ? 'guests.deleteDialog.mainContactError'
          : 'guests.deleteDialog.error',
      );
    }
  };

  /** "Make a household…" pressed: open the household form with the selected guests. */
  const makeHousehold = () => {
    void navigate('/households/new', { state: { memberIds: selectedIds } });
  };

  /** "Select guests" / "Done" pressed: switch Select mode on or off. Leaving unticks everyone. */
  const toggleSelecting = () => {
    setSelecting((on) => !on);
    setTicked(new Set());
    setNotice(null);
  };

  /** "Select all shown": tick every guest on the screen (keeps any already ticked). */
  const selectAllShown = () => {
    setTicked((before) => new Set([...before, ...shownGuests.map((guest) => guest.id)]));
  };

  /** One of the three change buttons pressed: open its pop-up with nothing chosen yet. */
  const openBulk = (action: BulkAction) => {
    changeGuests.reset();
    setBulkChoice('');
    setBulkChoiceMissing(false);
    setBulkAction(action);
  };

  /**
   * The pop-up's action button pressed: check a choice was made, change all selected guests in
   * one call, then close the pop-up and say what happened.
   */
  const confirmBulk = async () => {
    if (!bulkAction) return;

    // Step 1: nothing chosen yet → "Please choose one." and nothing is changed.
    if (!bulkChoice) {
      setBulkChoiceMissing(true);
      return;
    }

    // Step 2: describe the change for the database call.
    const change: BulkGuestChange =
      bulkAction === 'greeting'
        ? { kind: 'greeting', greeting: bulkChoice as Greeting }
        : { kind: bulkAction, eventId: bulkChoice };

    // Step 3: change them all. On failure the pop-up stays open with an error (changeGuests
    // .isError), and the couple can try again. The reason is not logged (security rule 7).
    try {
      await changeGuests.mutateAsync({ guestIds: selectedIds, change });
    } catch {
      return;
    }

    // Step 4: close and say what happened, e.g. "3 guests are now invited to <event>.".
    setBulkAction(null);
    setNotice(
      change.kind === 'greeting'
        ? {
            key: 'guests.notices.greetingSet',
            count: selectedIds.length,
            greeting: change.greeting,
          }
        : {
            key: change.kind === 'invite' ? 'guests.notices.invited' : 'guests.notices.uninvited',
            count: selectedIds.length,
            title: titleOf.get(change.eventId) ?? '',
          },
    );
  };

  /**
   * One guest's card. Inside a household (isMainContact given) the name is a smaller heading
   * and the main contact is marked. In Select mode the card gets its tick box.
   */
  const renderCard = (guest: GuestRow, isMainContact?: boolean) => (
    <GuestCard
      guest={guest}
      eventTitles={eventTitlesOf(guest)}
      onDelete={askToDelete}
      headingLevel={isMainContact === undefined ? 2 : 3}
      isMainContact={isMainContact === true}
      selection={
        selecting
          ? {
              ticked: ticked.has(guest.id),
              onTickedChange: (row, tick) =>
                setTicked((before) => withGuestTicked(before, row.id, tick)),
            }
          : undefined
      }
    />
  );

  // The delete dialog's texts: blocked (main contact), the only member, or a normal delete.
  const guestName = guestToDelete?.full_name ?? '';
  const deleteTexts =
    deleteCheck.kind === 'blocked'
      ? {
          title: t('guests.deleteDialog.blockedTitle'),
          body: t('guests.deleteDialog.blockedBody', {
            name: guestName,
            household: deleteCheck.household.name,
          }),
          confirm: t('households.edit'),
          cancel: t('guests.deleteDialog.close'),
        }
      : {
          title: t('guests.deleteDialog.title'),
          body:
            deleteCheck.kind === 'lastMember'
              ? t('guests.deleteDialog.bodyLastMember', {
                  name: guestName,
                  household: deleteCheck.household.name,
                })
              : t('guests.deleteDialog.body', { name: guestName }),
          confirm: t('guests.deleteDialog.confirm'),
          cancel: t('guests.deleteDialog.cancel'),
        };

  // The notice's text, in the current language.
  const noticeText = notice
    ? t(notice.key, {
        count: notice.count,
        title: notice.title,
        greeting: notice.greeting ? t(`guests.greetings.${notice.greeting}`) : undefined,
      })
    : null;

  // The "how many" line: with the event's title when filtered (FR-10-AC3).
  const countText = filterEventId
    ? t('guests.countForEvent', {
        count: shownGuests.length,
        title: titleOf.get(filterEventId) ?? '',
      })
    : t('guests.count', { count: shownGuests.length });

  const loaded = guests.isSuccess && events.isSuccess && households.isSuccess;
  const hasGuests = loaded && guests.data.length > 0;
  // Nothing ticked (and shown) → the change buttons are greyed out.
  const nothingSelected = selectedIds.length === 0;

  return (
    <>
      <h1>{t('guests.title')}</h1>

      {/* In Select mode the notice is shown in the bar instead (so it is seen after a change,
          even far down a long list). Only one copy is ever on the page. */}
      <FormAlert kind="success" message={selecting ? null : noticeText} />

      <div className="actions">
        <Link to="/guests/new" className="button button--primary">
          {t('guests.addButton')}
        </Link>
        {hasGuests && (
          <button
            type="button"
            className="button"
            onClick={toggleSelecting}
            data-testid="select-toggle"
          >
            {selecting ? t('guests.select.done') : t('guests.select.start')}
          </button>
        )}
        <Link to="/dashboard" className="button">
          {t('guests.backToEvents')}
        </Link>
      </div>

      {/* Loading, or what to show when loading failed. */}
      {(guests.isPending || events.isPending || households.isPending) && (
        <p role="status">{t('guests.loading')}</p>
      )}

      {(guests.isError || events.isError || households.isError) && (
        <>
          <FormAlert message={t('guests.loadError')} />
          <div className="actions">
            <button
              type="button"
              className="button"
              onClick={() =>
                void Promise.all([guests.refetch(), events.refetch(), households.refetch()])
              }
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

      {hasGuests && (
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

          {/* The Select mode bar: stays at the top of the screen while the list scrolls. */}
          {selecting && (
            <section
              className="select-bar"
              aria-label={t('guests.select.barLabel')}
              data-testid="select-bar"
            >
              <p role="status" className="select-bar__count" data-testid="selected-count">
                {t('guests.select.count', { count: selectedIds.length })}
              </p>
              <FormAlert kind="success" message={noticeText} />
              <div className="select-bar__row">
                <button type="button" className="button" onClick={selectAllShown}>
                  {t('guests.select.selectAll')}
                </button>
                <button
                  type="button"
                  className="button"
                  onClick={() => setTicked(new Set())}
                  disabled={nothingSelected}
                >
                  {t('guests.select.clear')}
                </button>
              </div>
              <div className="select-bar__row">
                {/* Inviting or removing needs at least one event. */}
                {eventList.length > 0 && (
                  <>
                    <button
                      type="button"
                      className="button button--primary"
                      onClick={() => openBulk('invite')}
                      disabled={nothingSelected}
                    >
                      {t('guests.select.invite')}
                    </button>
                    <button
                      type="button"
                      className="button"
                      onClick={() => openBulk('uninvite')}
                      disabled={nothingSelected}
                    >
                      {t('guests.select.uninvite')}
                    </button>
                  </>
                )}
                <button
                  type="button"
                  className="button"
                  onClick={() => openBulk('greeting')}
                  disabled={nothingSelected}
                  data-testid="bulk-greeting-button"
                >
                  {t('guests.select.greeting')}
                </button>
                <button
                  type="button"
                  className="button"
                  onClick={makeHousehold}
                  disabled={nothingSelected}
                  data-testid="make-household-button"
                >
                  {t('guests.select.household')}
                </button>
              </div>
            </section>
          )}

          {shownGuests.length === 0 ? (
            <p className="empty-state" data-testid="guests-empty-for-event">
              {t('guests.emptyForEvent')}
            </p>
          ) : (
            <ul className="guest-list" aria-label={t('guests.listLabel')}>
              {entries.map((entry) =>
                entry.kind === 'guest' ? (
                  <li key={entry.guest.id}>{renderCard(entry.guest)}</li>
                ) : (
                  // A household: its name, "Edit household", then its shown members
                  // (main contact first) (FR-09-AC1).
                  <li key={`household-${entry.household.id}`}>
                    <section
                      className="household"
                      aria-labelledby={`household-${entry.household.id}-name`}
                      data-testid="household-group"
                    >
                      <h2 id={`household-${entry.household.id}-name`} className="household__name">
                        {entry.household.name}
                      </h2>
                      <div className="actions">
                        <Link
                          to={`/households/${entry.household.id}/edit`}
                          className="button"
                          aria-label={t('households.editLabel', { name: entry.household.name })}
                        >
                          {t('households.edit')}
                        </Link>
                      </div>
                      <ul
                        className="guest-list guest-list--household"
                        aria-label={t('households.membersLabel', { name: entry.household.name })}
                      >
                        {entry.members.map((guest) => (
                          <li key={guest.id}>
                            {renderCard(guest, guest.id === entry.household.main_contact_guest_id)}
                          </li>
                        ))}
                      </ul>
                    </section>
                  </li>
                ),
              )}
            </ul>
          )}
        </>
      )}

      <ConfirmDialog
        open={guestToDelete !== null}
        title={deleteTexts.title}
        body={deleteTexts.body}
        confirmLabel={deleteTexts.confirm}
        cancelLabel={deleteTexts.cancel}
        // Blocked: the button leads to the household (nothing is deleted), so not red.
        confirmKind={deleteCheck.kind === 'blocked' ? 'primary' : 'danger'}
        onConfirm={() => void confirmDelete()}
        onCancel={() => setGuestToDelete(null)}
        busy={deleteGuest.isPending}
        error={deleteErrorKey ? t(deleteErrorKey) : null}
      />

      <BulkChangeDialog
        action={bulkAction}
        count={selectedIds.length}
        ownGreetingCount={ownGreetingCount}
        events={eventList}
        choice={bulkChoice}
        onChoiceChange={(value) => {
          setBulkChoice(value);
          setBulkChoiceMissing(false);
        }}
        choiceMissing={bulkChoiceMissing}
        busy={changeGuests.isPending}
        failed={changeGuests.isError}
        onConfirm={() => void confirmBulk()}
        onCancel={() => setBulkAction(null)}
      />
    </>
  );
}
