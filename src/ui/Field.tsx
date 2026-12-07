import type { ReactNode } from "react";

export interface FieldProps {
  label: ReactNode;
  /** Quiet line under the control. */
  hint?: ReactNode;
  children: ReactNode;
}

/** A labelled form control. Wrap a TextInput, NumberInput, Segmented and so on. */
export function Field({ label, hint, children }: FieldProps) {
  return (
    <label className="block">
      <span className="mb-2 block text-[13px] text-soft">{label}</span>
      {children}
      {hint && <span className="mt-1.5 block text-[13px] text-soft">{hint}</span>}
    </label>
  );
}
