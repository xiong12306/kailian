import { useId, type ReactNode } from "react";
import { FieldContext } from "./fieldContext";

export interface FieldProps {
  label: ReactNode;
  /** Quiet line under the control. */
  hint?: ReactNode;
  children: ReactNode;
}

/**
 * A labelled form control. Wrap a TextInput, TextArea, NumberInput or Segmented: they pick up the label
 * (aria-labelledby) and the hint (aria-describedby) from here. Not a <label>, so tapping the label or hint
 * never presses a button inside the control.
 */
export function Field({ label, hint, children }: FieldProps) {
  const id = useId();
  const labelId = `${id}-label`;
  const hintId = hint ? `${id}-hint` : undefined;
  return (
    <div role="group" aria-labelledby={labelId}>
      <div id={labelId} className="mb-2 text-[13px] text-soft">
        {label}
      </div>
      <FieldContext.Provider value={{ labelId, hintId }}>{children}</FieldContext.Provider>
      {hint && (
        <div id={hintId} className="mt-1.5 text-[13px] text-soft">
          {hint}
        </div>
      )}
    </div>
  );
}
