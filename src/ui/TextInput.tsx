import type { InputHTMLAttributes, TextareaHTMLAttributes } from "react";
import { cn } from "./cn";

const base =
  "w-full rounded-[14px] border border-line bg-surface px-4 text-[16px] text-ink placeholder:text-soft/70 outline-none focus:border-accent";

export interface TextInputProps extends Omit<InputHTMLAttributes<HTMLInputElement>, "onChange"> {
  value: string;
  onChange: (value: string) => void;
}

/** A single-line text box. */
export function TextInput({ value, onChange, className, ...rest }: TextInputProps) {
  return <input value={value} onChange={(e) => onChange(e.target.value)} className={cn(base, "h-12", className)} {...rest} />;
}

export interface TextAreaProps extends Omit<TextareaHTMLAttributes<HTMLTextAreaElement>, "onChange"> {
  value: string;
  onChange: (value: string) => void;
}

/** A multi-line text box. */
export function TextArea({ value, onChange, className, rows = 3, ...rest }: TextAreaProps) {
  return (
    <textarea
      value={value}
      rows={rows}
      onChange={(e) => onChange(e.target.value)}
      className={cn(base, "resize-none py-3 leading-relaxed", className)}
      {...rest}
    />
  );
}
