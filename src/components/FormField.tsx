// FormField.tsx: one labelled input box with an optional hint and error message.
//
// Accessibility (NFR-12):
//   - <label for=...> links the label to the box, so tapping the label focuses the box and
//     screen readers read the label.
//   - aria-describedby links the hint and the error to the box, so they are read out too.
//   - aria-invalid tells screen readers the value has a problem.
//
// An optional "note" can be shown under the box, e.g. "Similar name already on your list..."
// on the guest form (FR-12-AC3). The page decides what it says and how it is announced.

import type { ReactNode } from 'react';
import type { UseFormRegisterReturn } from 'react-hook-form';

interface FormFieldProps {
  /** Unique id for the input on this page, e.g. "login-email". */
  id: string;
  /** Visible label text (already translated). */
  label: string;
  /**
   * Input type: "email", "password", "text", "url" (shows a web-address keyboard on phones),
   * "tel" (shows the phone-number keypad), "date" or "time" (show the phone's own date / time
   * picker).
   */
  type: 'email' | 'password' | 'text' | 'url' | 'tel' | 'date' | 'time';
  /** Tells browsers/password managers what to fill in, e.g. "email", "current-password". */
  autoComplete: string;
  /** Connects the box to the form (from React Hook Form's register()). */
  registration: UseFormRegisterReturn;
  /** Optional help text under the label (already translated). */
  hint?: string;
  /** Error message to show (already translated), or undefined when the value is fine. */
  error?: string;
  /** Optional extra content under the box (and under its error), e.g. a live hint. */
  note?: ReactNode;
}

export function FormField({
  id,
  label,
  type,
  autoComplete,
  registration,
  hint,
  error,
  note,
}: FormFieldProps) {
  // Ids for the hint and error, so the input can point to them.
  const hintId = `${id}-hint`;
  const errorId = `${id}-error`;
  const describedBy = [hint ? hintId : null, error ? errorId : null].filter(Boolean).join(' ');

  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      {hint && (
        <p id={hintId} className="field__hint">
          {hint}
        </p>
      )}
      <input
        id={id}
        type={type}
        autoComplete={autoComplete}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy || undefined}
        {...registration}
      />
      {error && (
        <p id={errorId} className="field__error" data-testid={`${id}-error`}>
          {error}
        </p>
      )}
      {note}
    </div>
  );
}
