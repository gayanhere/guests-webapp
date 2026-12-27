// ConfirmDialog.tsx: a pop-up that asks "Are you sure?" before something that can't be undone
// (e.g. deleting an event, FR-07-AC1).
//
// It uses the browser's own <dialog> element in "modal" mode, which gives us for free:
//   - the rest of the page can't be clicked or reached with Tab while it is open,
//   - screen readers announce it as a dialog, with its title (aria-labelledby) and text
//     (aria-describedby),
//   - the Escape key closes it (we treat that as "Cancel").
// We also put the keyboard focus on "Cancel" when it opens (the safe choice), and move it back to
// the button that opened the dialog when it closes (NFR-12, keyboard users don't get lost).
//
// The same pop-up also asks for a choice before a change to many guests (e.g. "Invite to which
// event?"): the page puts the choices inside it ("children") and asks for a normal (not red)
// action button, because nothing is deleted.

import { useEffect, useId, useRef, type ReactNode } from 'react';
import { FormAlert } from './FormAlert';

interface ConfirmDialogProps {
  /** Show (true) or hide (false) the dialog. */
  open: boolean;
  /** Dialog title (already translated), e.g. "Delete this event?". */
  title: string;
  /** Explanation (already translated), e.g. what will be deleted. */
  body: string;
  /** Text of the button that does the action, e.g. "Delete event". */
  confirmLabel: string;
  /** Text of the button that closes the dialog without doing anything. */
  cancelLabel: string;
  /** Called when the user presses the action button. */
  onConfirm: () => void;
  /** Called when the user presses Cancel or the Escape key. */
  onCancel: () => void;
  /** True while the action is running: the action button is greyed out (no double clicks). */
  busy?: boolean;
  /** Error to show inside the dialog (already translated), e.g. when deleting failed. */
  error?: string | null;
  /** Optional extra content under the text, e.g. a list of choices. */
  children?: ReactNode;
  /** The action button's look: red "danger" (default, for deleting) or the normal maroon one. */
  confirmKind?: 'danger' | 'primary';
}

export function ConfirmDialog({
  open,
  title,
  body,
  confirmLabel,
  cancelLabel,
  onConfirm,
  onCancel,
  busy = false,
  error = null,
  children,
  confirmKind = 'danger',
}: ConfirmDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const cancelRef = useRef<HTMLButtonElement>(null);
  // Remembers which element had the focus before the dialog opened (to give it back later).
  const openerRef = useRef<HTMLElement | null>(null);
  // Unique ids for the title and text on this page.
  const titleId = useId();
  const bodyId = useId();

  // Open or close the browser's dialog whenever "open" changes.
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (open && !dialog.open) {
      // Step 1: remember who opened us, then open as a modal (blocks the page behind).
      openerRef.current = document.activeElement as HTMLElement | null;
      dialog.showModal();
      // Step 2: start on "Cancel", the safe choice, so pressing Enter by accident deletes nothing.
      cancelRef.current?.focus();
    } else if (!open && dialog.open) {
      // Step 3: close, and give the focus back to the opener if it is still on the page.
      dialog.close();
      if (openerRef.current?.isConnected) openerRef.current.focus();
    }
  }, [open]);

  return (
    <dialog
      ref={dialogRef}
      className="dialog"
      aria-labelledby={titleId}
      aria-describedby={bodyId}
      data-testid="confirm-dialog"
      // The Escape key: stop the browser closing the dialog by itself, and treat it as Cancel,
      // so the "open" state stays the single source of truth.
      onCancel={(event) => {
        event.preventDefault();
        onCancel();
      }}
    >
      <h2 id={titleId}>{title}</h2>
      <p id={bodyId}>{body}</p>

      {children}

      <FormAlert message={error} />

      <div className="actions">
        <button ref={cancelRef} type="button" className="button" onClick={onCancel}>
          {cancelLabel}
        </button>
        <button
          type="button"
          className={`button button--${confirmKind}`}
          onClick={onConfirm}
          disabled={busy}
          data-testid="confirm-dialog-confirm"
        >
          {confirmLabel}
        </button>
      </div>
    </dialog>
  );
}
