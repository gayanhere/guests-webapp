// RadioGroupField.tsx: a labelled group of radio buttons where exactly one can be chosen
// (e.g. "Event type: Wedding / Homecoming"), with an optional error message.
//
// Accessibility (NFR-12):
//   - <fieldset> + <legend> group the buttons, so screen readers say "Event type, group" first.
//   - Each button has its own <label>, so tapping the word also chooses the button (bigger target).
//   - When there is an error, every button points to it (aria-describedby) and is marked invalid.

import type { UseFormRegisterReturn } from 'react-hook-form';

interface RadioGroupFieldProps {
  /** Unique id for the group on this page, e.g. "event-type". */
  id: string;
  /** The group's title (already translated), e.g. "Event type". */
  legend: string;
  /** The choices: value saved, and the text shown (already translated). */
  options: readonly { value: string; label: string }[];
  /** Connects the buttons to the form (from React Hook Form's register()). */
  registration: UseFormRegisterReturn;
  /** Error message to show (already translated), or undefined when the value is fine. */
  error?: string;
}

export function RadioGroupField({
  id,
  legend,
  options,
  registration,
  error,
}: RadioGroupFieldProps) {
  const errorId = `${id}-error`;

  return (
    <fieldset className="field field--group" data-testid={id}>
      <legend>{legend}</legend>
      <div className="radio-group">
        {options.map((option) => (
          <label key={option.value} className="radio">
            <input
              type="radio"
              value={option.value}
              aria-invalid={error ? true : undefined}
              aria-describedby={error ? errorId : undefined}
              {...registration}
            />
            <span>{option.label}</span>
          </label>
        ))}
      </div>
      {error && (
        <p id={errorId} className="field__error" data-testid={errorId}>
          {error}
        </p>
      )}
    </fieldset>
  );
}
