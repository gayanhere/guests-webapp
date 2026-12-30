// GuestCard.tsx: one guest in the guest list: name, phone, email, the events they are invited
// to, their greeting, and the Edit and Delete buttons (FR-08, FR-10, FR-11).
//
// When the guest's greeting is their OWN (chosen on their own form), a small "Own greeting"
// marker is shown next to it (FR-11-AC3). It is a word, not just a colour, so everyone can see it.
// In the list's "Select" mode the card also gets a "Select" tick box (FR-10-AC2, FR-11-AC1).
// Inside a household group (FR-09-AC1) the card's name is one heading level lower (the household's
// name is the heading above it), and the household's main contact gets a "Main contact" marker.
//
// All text the couple typed (names, event titles) is shown as plain text (React never treats it
// as HTML), so a name like <script>alert(1)</script> appears as those characters and can't run
// (NFR-07).
//
// Speed (NFR-08, risk K-19): the list can hold 2,000 cards. The card is "memoised" (React.memo
// with sameCardProps below): when the list redraws (another card ticked, more cards drawn), a card
// whose own details didn't change is not drawn again.

import { memo } from 'react';
import { Link } from 'react-router';
import { useTranslation } from 'react-i18next';
import type { GuestRow } from './guests-api';

/** The "Select" tick box of a card, shown only in the list's Select mode. */
interface CardSelection {
  /** Is this guest ticked now? */
  ticked: boolean;
  /** Called when the couple ticks or unticks this guest. */
  onTickedChange: (guest: GuestRow, ticked: boolean) => void;
}

interface GuestCardProps {
  guest: GuestRow;
  /** The titles of the events this guest is invited to, in the order of "My events". */
  eventTitles: readonly string[];
  /** Called when the couple presses Delete (the page then asks "Are you sure?"). */
  onDelete: (guest: GuestRow) => void;
  /** In Select mode: the tick box's state. Left out (undefined) = no tick box. */
  selection?: CardSelection;
  /** Heading level of the guest's name: 2 on its own, 3 inside a household group. */
  headingLevel?: 2 | 3;
  /** true for the main contact of the household this card is shown in (FR-09-AC1). */
  isMainContact?: boolean;
}

function GuestCardView({
  guest,
  eventTitles,
  onDelete,
  selection,
  headingLevel = 2,
  isMainContact = false,
}: GuestCardProps) {
  const { t } = useTranslation();
  // A unique id for the name, so the card (an <article>) is named after the guest for screen
  // readers, and tests can find it by the guest's name.
  const nameId = `guest-${guest.id}-name`;
  // <h2> or <h3>, so screen readers' heading list shows households and their members properly.
  const NameHeading = headingLevel === 3 ? 'h3' : 'h2';

  return (
    <article className="guest-card" data-testid="guest-card" aria-labelledby={nameId}>
      {/* Select mode only: the tick box. The visible word is "Select"; screen readers (and
          tests) hear "Select <name>", so it's clear which guest it ticks. */}
      {selection && (
        <label className="checkbox guest-card__select">
          <input
            type="checkbox"
            checked={selection.ticked}
            onChange={(event) => selection.onTickedChange(guest, event.target.checked)}
            aria-label={t('guests.select.boxLabel', { name: guest.full_name })}
          />
          <span>{t('guests.select.box')}</span>
        </label>
      )}

      <NameHeading id={nameId} className="guest-card__name">
        {guest.full_name}
      </NameHeading>
      {/* The household's main contact: a word in a pale box, not just a colour. */}
      {isMainContact && (
        <p className="guest-card__role">
          <span className="badge badge--first" data-testid="guest-main-contact">
            {t('households.mainContact')}
          </span>
        </p>
      )}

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
        {/* The greeting (FR-11), and the "Own greeting" marker when the couple chose it on this
            guest's own form (FR-11-AC3). */}
        <div>
          <dt>{t('guests.card.greeting')}</dt>
          <dd data-testid="guest-greeting">
            {t(`guests.greetings.${guest.greeting}`)}
            {guest.greeting_is_override && (
              <span className="badge" data-testid="guest-own-greeting">
                {t('guests.card.ownGreeting')}
              </span>
            )}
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

/**
 * Draw a card again only when something it shows changed. The list builds the event titles and
 * the tick box details anew each time, so those are compared by what they contain. (A language
 * change redraws every card anyway: the card asks for the translations itself.)
 */
function sameCardProps(before: GuestCardProps, after: GuestCardProps): boolean {
  return (
    before.guest === after.guest &&
    before.onDelete === after.onDelete &&
    before.headingLevel === after.headingLevel &&
    before.isMainContact === after.isMainContact &&
    before.eventTitles.join('\u0000') === after.eventTitles.join('\u0000') &&
    before.selection?.ticked === after.selection?.ticked &&
    before.selection?.onTickedChange === after.selection?.onTickedChange
  );
}

/** One guest in the guest list (see the top of this file). */
export const GuestCard = memo(GuestCardView, sameCardProps);
