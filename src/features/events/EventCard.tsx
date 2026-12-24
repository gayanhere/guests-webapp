// EventCard.tsx: one event in the "My events" list: type, title, couple names, date, time,
// venue, and the Edit and Delete buttons.
//
// All text the couple typed is shown as plain text (React never treats it as HTML), so a title
// like <script>alert(1)</script> appears as those characters and can't run (NFR-07).

import { Link } from 'react-router';
import { useTranslation } from 'react-i18next';
import { formatEventDate, formatEventTime, type Translate } from '../../lib/dates';
import type { EventListItem } from './events-api';

interface EventCardProps {
  event: EventListItem;
  /** Called when the couple presses Delete (the page then asks "Are you sure?"). */
  onDelete: (event: EventListItem) => void;
}

export function EventCard({ event, onDelete }: EventCardProps) {
  const { t } = useTranslation();
  // The date helpers take a plain "key → text" function.
  const translate: Translate = (key, options) => t(key, options ?? {});
  // A unique id for the title, so the card (an <article>) is named after it for screen readers.
  const titleId = `event-${event.id}-title`;

  return (
    <article className="event-card" data-testid="event-card" aria-labelledby={titleId}>
      <p className="event-card__type" data-testid="event-type">
        {t(`events.types.${event.type}`)}
      </p>
      <h2 id={titleId} className="event-card__title">
        {event.title}
      </h2>
      {event.couple_names && <p data-testid="event-couple-names">{event.couple_names}</p>}

      {/* A "description list": label + value pairs (Date: 15 January 2027, ...). */}
      <dl className="event-card__details">
        <div>
          <dt>{t('events.card.date')}</dt>
          <dd data-testid="event-date">{formatEventDate(event.event_date, translate)}</dd>
        </div>
        {event.start_time && (
          <div>
            <dt>{t('events.card.time')}</dt>
            <dd data-testid="event-time">{formatEventTime(event.start_time, translate)}</dd>
          </div>
        )}
        <div>
          <dt>{t('events.card.venue')}</dt>
          <dd data-testid="event-venue">{event.venue_name}</dd>
        </div>
      </dl>

      <div className="actions">
        {/* The visible word is "Edit"; screen readers hear "Edit <title>", so with several
            events in the list it's clear which one each button belongs to. */}
        <Link
          to={`/events/${event.id}/edit`}
          className="button"
          aria-label={t('events.editLabel', { title: event.title })}
        >
          {t('events.edit')}
        </Link>
        <button
          type="button"
          className="button button--danger-outline"
          aria-label={t('events.deleteLabel', { title: event.title })}
          onClick={() => onDelete(event)}
        >
          {t('events.delete')}
        </button>
      </div>
    </article>
  );
}
