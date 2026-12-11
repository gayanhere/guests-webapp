// SelectField.tsx: one labelled drop-down list (e.g. "Invitation language"), with optional hint
// and error message.
//
// Accessibility (NFR-12), the same as FormField:
//   - <label for=...> links the label to the list, so screen readers read the label.
//   - aria-describedby links the hint and the error to the list, so they are read out too.
//   - aria-invalid tells screen readers the value has a problem.

import type { UseFormRegisterReturn } from 'react-hook-form';

interface SelectFieldProps {
  /** Unique id for the list on this page, e.g. "event-language". */
  id: string;
  /** Visible label text (already translated). */
  label: string;
  /** The choices: value saved, and the text shown (already translated). */
  options: readonly { value: string; label: string }[];
  /** Connects the list to the form (from React Hook Form's register()). */
  registration: UseFormRegisterReturn;
  /** Optional help text under the label (already translated). */
  hint?: string;
  /** Error message to show (already translated), or undefined when the value is fine. */
  error?: string;
}

export function SelectField({ id, label, options, registration, hint, error }: SelectFieldProps) {
  // Ids for the hint and error, so the list can point to them.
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
      <select
        id={id}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy || undefined}
        {...registration}
      >
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
      {error && (
        <p id={errorId} className="field__error" data-testid={`${id}-error`}>
          {error}
        </p>
      )}
    </div>
  );
}
