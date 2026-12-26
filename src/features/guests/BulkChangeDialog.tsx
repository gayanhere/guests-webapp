// BulkChangeDialog.tsx: the pop-up that asks for the details of a change to many guests at once
// (the guest list's "Select" mode):
//   invite   : "Invite to an event"   : choose the event (FR-10-AC2)
//   uninvite : "Remove from an event" : choose the event (FR-10-AC2)
//   greeting : "Set the greeting"     : choose You / Both of you / Whole family (FR-11-AC1)
//
// Before a greeting change it warns how many ticked guests have their OWN greeting, because the
// change replaces it and removes their "Own greeting" marker (owner decision 2026-12-24).
//
// The page keeps the choice and does the change; this component only shows the question.

import { useTranslation } from 'react-i18next';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { ChoiceField } from '../../components/ChoiceField';
import { GREETINGS } from '../../lib/greetings';
import type { EventRow } from '../events/events-api';

/** The three kinds of change, as the action bar's buttons name them. */
export type BulkAction = 'invite' | 'uninvite' | 'greeting';

interface BulkChangeDialogProps {
  /** Which change is being asked about, or null when the pop-up is closed. */
  action: BulkAction | null;
  /** How many guests will be changed (the ticked guests that are shown). */
  count: number;
  /** How many of them have their own greeting (for the greeting warning). */
  ownGreetingCount: number;
  /** The couple's events, to choose from when inviting or removing. */
  events: readonly Pick<EventRow, 'id' | 'title'>[];
  /** The chosen event id or greeting, or '' when nothing is chosen yet. */
  choice: string;
  onChoiceChange: (value: string) => void;
  /** true after the action button was pressed with nothing chosen: shows "Please choose one." */
  choiceMissing: boolean;
  /** true while the change is being saved (the action button is greyed out). */
  busy: boolean;
  /** true when saving failed (shows an error; the couple can try again). */
  failed: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

export function BulkChangeDialog({
  action,
  count,
  ownGreetingCount,
  events,
  choice,
  onChoiceChange,
  choiceMissing,
  busy,
  failed,
  onConfirm,
  onCancel,
}: BulkChangeDialogProps) {
  const { t } = useTranslation();
  // The texts of this kind of change live under guests.bulk.<action> (invite when closed, so the
  // closed pop-up still has valid texts; nothing of it is shown).
  const texts = `guests.bulk.${action ?? 'invite'}`;
  const isGreeting = action === 'greeting';

  // The choices: the events (typed by the couple, shown as plain text) or the three greetings.
  const options = isGreeting
    ? GREETINGS.map((greeting) => ({ value: greeting, label: t(`guests.greetings.${greeting}`) }))
    : events.map((event) => ({ value: event.id, label: event.title }));

  return (
    <ConfirmDialog
      open={action !== null}
      title={t(`${texts}.title`)}
      body={t(`${texts}.body`, { count })}
      confirmLabel={t(`${texts}.confirm`)}
      cancelLabel={t('guests.bulk.cancel')}
      // Removing from an event is shown in red: it takes the guests off that event's list.
      confirmKind={action === 'uninvite' ? 'danger' : 'primary'}
      onConfirm={onConfirm}
      onCancel={onCancel}
      busy={busy}
      error={failed ? t('guests.bulk.error') : null}
    >
      <ChoiceField
        id="bulk-choice"
        legend={t(isGreeting ? 'guests.bulk.greetingLegend' : 'guests.bulk.eventLegend')}
        options={options}
        value={choice}
        onChange={onChoiceChange}
        error={choiceMissing ? t('validation.chooseOne') : undefined}
      />

      {/* The warning before replacing own greetings (only when there are some). */}
      {isGreeting && ownGreetingCount > 0 && (
        <p className="dialog__warning" data-testid="own-greeting-warning">
          {t('guests.bulk.greeting.ownWarning', { count: ownGreetingCount })}
        </p>
      )}
    </ConfirmDialog>
  );
}
