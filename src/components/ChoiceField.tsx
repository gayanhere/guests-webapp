// ChoiceField.tsx: a labelled group of radio buttons where exactly one can be chosen, for
// places that are not a full form (e.g. "Invite to which event?" inside a pop-up).
//
// Unlike RadioGroupField (which is wired to a form through React Hook Form), here the page keeps
// the chosen value itself and is told about every change (a "controlled" field).
//
// Accessibility (NFR-12), like RadioGroupField:
//   - <fieldset> + <legend> group the buttons, so screen readers say "Event, group" first.
//   - Each button has its own <label>, so tapping the words also chooses it (at least 44 px tall).
//   - The hint and any error are linked to every button (aria-describedby); with an error every
//     button is also marked invalid.

import type { Ref } from 'react';

interface ChoiceFieldProps {
  /** Unique id for the group on this page, e.g. "bulk-event". Also the buttons' shared name. */
  id: string;
  /** The group's title (already translated), e.g. "Event". */
  legend: string;
  /** The choices: value, and the text shown (already translated or typed by the user). */
  options: readonly { value: string; label: string }[];
  /** The chosen value, or '' when nothing is chosen yet. */
  value: string;
  /** Called with the new value when a button is chosen. */
  onChange: (value: string) => void;
  /** Error message to show (already translated), or undefined when the choice is fine. */
  error?: string;
  /** Optional help text under the title (already translated). */
  hint?: string;
  /** Lets a form move the cursor to the first button when the choice has an error. */
  firstRef?: Ref<HTMLInputElement>;
}

export function ChoiceField({
  id,
  legend,
  options,
  value,
  onChange,
  error,
  hint,
  firstRef,
}: ChoiceFieldProps) {
  const hintId = `${id}-hint`;
  const errorId = `${id}-error`;
  const describedBy = [hint ? hintId : null, error ? errorId : null].filter(Boolean).join(' ');

  return (
    <fieldset className="field field--group" data-testid={id}>
      <legend>{legend}</legend>
      {hint && (
        <p id={hintId} className="field__hint">
          {hint}
        </p>
      )}
      {/* One per line: event titles can be long. */}
      <div className="checkbox-group">
        {options.map((option, index) => (
          <label key={option.value} className="radio">
            <input
              ref={index === 0 ? firstRef : undefined}
              type="radio"
              // The same name for all buttons, so the browser lets only one be chosen and the
              // arrow keys move between them.
              name={id}
              value={option.value}
              checked={value === option.value}
              onChange={() => onChange(option.value)}
              aria-invalid={error ? true : undefined}
              aria-describedby={describedBy || undefined}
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
