// DuplicatePhoneDialog.tsx: the pop-up on "Add a guest" when the phone number typed is already on
// the couple's list (FR-12-AC1, AC2).
//
// It names the guest(s) who already have the number, and asks what to do:
//   Keep existing    : don't add the new guest (the one on the list stays as it is)
//   Replace with new : write the new details over the guest on the list (no second guest)
//   Merge            : choose, detail by detail, what to keep (opens the merge screen)
//   Keep both        : add the new guest anyway (e.g. two family members sharing one phone)
// When several guests already have the number, "Replace" and "Merge" also ask which one.
// "Go back" closes the pop-up and returns to the form, with everything typed still there.
//
// The page keeps the choices and does the work; this component only shows the question.

import { useTranslation } from 'react-i18next';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { ChoiceField } from '../../components/ChoiceField';
import { DUPLICATE_CHOICES, type DuplicateChoice } from './duplicate-rules';

interface DuplicatePhoneDialogProps {
  /** Show (true) or hide (false) the pop-up. */
  open: boolean;
  /** The number, in its standard form (+94771234567). */
  phone: string;
  /** The guests already on the list with this number (at least one when open). */
  matches: readonly { id: string; full_name: string }[];
  /** The chosen answer, or '' when nothing is chosen yet. */
  choice: DuplicateChoice | '';
  onChoiceChange: (choice: DuplicateChoice) => void;
  /** Which of the matching guests "Replace" or "Merge" works on (their id). */
  targetId: string;
  onTargetChange: (id: string) => void;
  /** true after "Continue" was pressed with nothing chosen: shows "Please choose one." */
  choiceMissing: boolean;
  /** true while saving (the "Continue" button is greyed out). */
  busy: boolean;
  /** A whole-pop-up error (already translated), e.g. when saving failed. */
  error: string | null;
  onConfirm: () => void;
  onCancel: () => void;
}

export function DuplicatePhoneDialog({
  open,
  phone,
  matches,
  choice,
  onChoiceChange,
  targetId,
  onTargetChange,
  choiceMissing,
  busy,
  error,
  onConfirm,
  onCancel,
}: DuplicatePhoneDialogProps) {
  const { t } = useTranslation();

  // "Nimal Perera already has the number..." or "2 guests already have the number...: A, B."
  // (Names typed by the couple are shown as plain text, never as HTML.)
  const body = t('guests.duplicate.body', {
    count: matches.length,
    name: matches[0]?.full_name ?? '',
    names: matches.map((guest) => guest.full_name).join(', '),
    phone,
  });

  // "Which guest?" only matters for Replace and Merge, and only with more than one match.
  const askWhichGuest = matches.length > 1 && (choice === 'replace' || choice === 'merge');

  return (
    <ConfirmDialog
      open={open}
      title={t('guests.duplicate.title')}
      body={body}
      confirmLabel={t('guests.duplicate.confirm')}
      cancelLabel={t('guests.duplicate.cancel')}
      confirmKind="primary"
      onConfirm={onConfirm}
      onCancel={onCancel}
      busy={busy}
      error={error}
    >
      <ChoiceField
        id="duplicate-choice"
        legend={t('guests.duplicate.choice')}
        options={DUPLICATE_CHOICES.map((value) => ({
          value,
          label: t(`guests.duplicate.${value}`),
        }))}
        value={choice}
        onChange={(value) => onChoiceChange(value as DuplicateChoice)}
        error={choiceMissing ? t('validation.chooseOne') : undefined}
      />
      {askWhichGuest && (
        <ChoiceField
          id="duplicate-target"
          legend={t('guests.duplicate.target')}
          options={matches.map((guest) => ({ value: guest.id, label: guest.full_name }))}
          value={targetId}
          onChange={onTargetChange}
        />
      )}
    </ConfirmDialog>
  );
}
