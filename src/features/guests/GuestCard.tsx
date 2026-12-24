// GuestCard.tsx: one guest in the guest list: name, phone, email, the events they are invited
// to, and the Edit and Delete buttons (FR-08, FR-10).
//
// All text the couple typed (names, event titles) is shown as plain text (React never treats it
// as HTML), so a name like <script>alert(1)</script> appears as those characters and can't run
// (NFR-07).

import { Link } from 'react-router';
import { useTranslation } from 'react-i18next';
import type { GuestRow } from './guests-api';

interface GuestCardProps {
  guest: GuestRow;
  /** The titles of the events this guest is invited to, in the order of "My events". */
  eventTitles: readonly string[];
  /** Called when the couple presses Delete (the page then asks "Are you sure?"). */
  onDelete: (guest: GuestRow) => void;
}

export function GuestCard({ guest, eventTitles, onDelete }: GuestCardProps) {
  const { t } = useTranslation();
  // A unique id for the name, so the card (an <article>) is named after the guest for screen
  // readers, and tests can find it by the guest's name.
  const nameId = `guest-${guest.id}-name`;

  return (
    <article className="guest-card" data-testid="guest-card" aria-labelledby={nameId}>
      <h2 id={nameId} className="guest-card__name">
        {guest.full_name}
      </h2>

      {/* Label + value pairs (Phone: +94771234567, ...). Phone and email only when given. */}
      <dl className="guest-card__details">
        {guest.phone_e164 && (
          <div>
            <dt>{t('guests.card.phone')}</dt>
            <dd data-testid="guest-phone">{guest.phone_e164}</dd>
          </div>
        )}
        {guest.email && (
          <div>
            <dt>{t('guests.card.email')}</dt>
            <dd data-testid="guest-email">{guest.email}</dd>
          </div>
        )}
        <div>
          <dt>{t('guests.card.events')}</dt>
          <dd data-testid="guest-events">
            {eventTitles.length > 0 ? eventTitles.join(', ') : t('guests.card.noEvents')}
          </dd>
        </div>
      </dl>

      <div className="actions">
        {/* The visible word is "Edit"; screen readers hear "Edit <name>", so with many guests
            in the list it's clear which one each button belongs to. */}
        <Link
          to={`/guests/${guest.id}/edit`}
          className="button"
          aria-label={t('guests.editLabel', { name: guest.full_name })}
        >
          {t('guests.edit')}
        </Link>
        <button
          type="button"
          className="button button--danger-outline"
          aria-label={t('guests.deleteLabel', { name: guest.full_name })}
          onClick={() => onDelete(guest)}
        >
          {t('guests.delete')}
        </button>
      </div>
    </article>
  );
}
