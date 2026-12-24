// CheckboxGroupField.tsx: a labelled group of tick boxes where any number can be ticked
// (e.g. "Invited to: Wedding / Homecoming", FR-10), with an optional hint and error message.
//
// The page passes in the ticked values and is told about every change (a "controlled" field).
// Why not the simpler register() used by the other fields: with register(), a page that has only
// ONE tick box gets a true/false or a single text instead of a list, and can even show the box
// ticked when the saved list is empty. Keeping the list here avoids those traps.
//
// Accessibility (NFR-12), like RadioGroupField:
//   - <fieldset> + <legend> group the boxes, so screen readers say "Invited to, group" first.
//   - Each box has its own <label>, so tapping the words also ticks the box (bigger target,
//     at least 44 px tall, NFR-11).
//   - The hint and any error are linked to every box (aria-describedby).

import type { Ref } from 'react';

interface CheckboxGroupFieldProps {
  /** Unique id for the group on this page, e.g. "guest-events". */
  id: string;
  /** The group's title (already translated), e.g. "Invited to (optional)". */
  legend: string;
  /** The choices: value saved, and the text shown (already translated or typed by the user). */
  options: readonly { value: string; label: string }[];
  /** The values that are ticked now. */
  value: readonly string[];
  /** Called with the new list of ticked values whenever a box is ticked or unticked. */
  onChange: (value: string[]) => void;
  /** Called when the focus leaves a box (lets the form know the field was visited). */
  onBlur?: () => void;
  /** Lets the form move the cursor to the first box when the group has an error. */
  firstBoxRef?: Ref<HTMLInputElement>;
  /** Optional help text under the title (already translated). */
  hint?: string;
  /** Error message to show (already translated), or undefined when the value is fine. */
  error?: string;
}

export function CheckboxGroupField({
  id,
  legend,
  options,
  value,
  onChange,
  onBlur,
  firstBoxRef,
  hint,
  error,
}: CheckboxGroupFieldProps) {
  const hintId = `${id}-hint`;
  const errorId = `${id}-error`;
  const describedBy = [hint ? hintId : null, error ? errorId : null].filter(Boolean).join(' ');

  /** A box was ticked or unticked: add the value to, or remove it from, the list. */
  const toggle = (optionValue: string, ticked: boolean) => {
    const others = value.filter((item) => item !== optionValue);
    onChange(ticked ? [...others, optionValue] : others);
  };

  return (
    <fieldset className="field field--group" data-testid={id}>
      <legend>{legend}</legend>
      {hint && (
        <p id={hintId} className="field__hint">
          {hint}
        </p>
      )}
      <div className="checkbox-group">
        {options.map((option, index) => (
          <label key={option.value} className="checkbox">
            <input
              ref={index === 0 ? firstBoxRef : undefined}
              type="checkbox"
              value={option.value}
              checked={value.includes(option.value)}
              onChange={(event) => toggle(option.value, event.target.checked)}
              onBlur={onBlur}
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
