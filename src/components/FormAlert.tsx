// FormAlert.tsx: a box for messages about the whole form (e.g. "Email or password is incorrect").
//
// role="alert" makes screen readers announce the message as soon as it appears (NFR-12).
// role="status" (for good news) is announced politely, without interrupting.

interface FormAlertProps {
  /** The message to show (already translated). Nothing is shown when empty. */
  message: string | null;
  /** "error" for problems (default), "success" for good news. */
  kind?: 'error' | 'success';
}

export function FormAlert({ message, kind = 'error' }: FormAlertProps) {
  if (!message) return null;

  return (
    <div
      role={kind === 'error' ? 'alert' : 'status'}
      className={`form-alert form-alert--${kind}`}
      data-testid={kind === 'error' ? 'form-error' : 'form-success'}
    >
      {message}
    </div>
  );
}
