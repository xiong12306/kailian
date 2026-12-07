import type { InputHTMLAttributes, TextareaHTMLAttributes } from "react";
import { cn } from "./cn";
import { useFieldIds } from "./fieldContext";

const base =
  "w-full rounded-[14px] border border-line bg-surface px-4 text-[16px] text-ink placeholder:text-soft/70 outline-none focus:border-accent";

export interface TextInputProps extends Omit<InputHTMLAttributes<HTMLInputElement>, "onChange"> {
  value: string;
  onChange: (value: string) => void;
}

/** aria-labelledby / aria-describedby from an enclosing Field; an explicit aria-label of the caller takes over the name. */
function useFieldAria(ariaLabel: string | undefined) {
  const field = useFieldIds();
  if (!field) return {};
  return {
    ...(ariaLabel === undefined ? { "aria-labelledby": field.labelId } : {}),
    ...(field.hintId ? { "aria-describedby": field.hintId } : {}),
  };
}

/** A single-line text box. Inside a Field it is named by the Field's label. */
export function TextInput({ value, onChange, className, ...rest }: TextInputProps) {
  const aria = useFieldAria(rest["aria-label"]);
  return <input value={value} onChange={(e) => onChange(e.target.value)} className={cn(base, "h-12", className)} {...aria} {...rest} />;
}

export interface TextAreaProps extends Omit<TextareaHTMLAttributes<HTMLTextAreaElement>, "onChange"> {
  value: string;
  onChange: (value: string) => void;
}

/** A multi-line text box. Inside a Field it is named by the Field's label. */
export function TextArea({ value, onChange, className, rows = 3, ...rest }: TextAreaProps) {
  const aria = useFieldAria(rest["aria-label"]);
  return (
    <textarea
      {...aria}
      value={value}
      rows={rows}
      onChange={(e) => onChange(e.target.value)}
      className={cn(base, "resize-none py-3 leading-relaxed", className)}
      {...rest}
    />
  );
}
