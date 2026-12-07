import type { ButtonHTMLAttributes } from "react";
import { Link } from "react-router-dom";
import { cn } from "./cn";

type Variant = "primary" | "ghost" | "danger";
type Size = "lg" | "md";

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant;
  size?: Size;
  /** Stretch to the full width of the parent. */
  block?: boolean;
  /** Render as a router link to this path instead of a button. */
  to?: string;
}

const variants: Record<Variant, string> = {
  primary: "bg-accent text-on-accent font-semibold",
  ghost: "border border-line text-ink active:bg-surface",
  danger: "bg-bad text-white font-semibold",
};
const sizes: Record<Size, string> = {
  lg: "h-14 rounded-full px-6 text-[17px]",
  md: "h-11 rounded-[14px] px-4 text-[15px]",
};

/** The one button of the app. Use one primary per screen; label it with what happens. */
export function Button({ variant = "primary", size = "md", block, to, className, type = "button", ...rest }: ButtonProps) {
  const classes = cn(
    "press inline-flex select-none items-center justify-center gap-2 whitespace-nowrap disabled:opacity-40",
    variants[variant],
    sizes[size],
    block && "w-full",
    className,
  );
  if (to !== undefined) {
    return (
      <Link to={to} className={classes}>
        {rest.children}
      </Link>
    );
  }
  return <button type={type} className={classes} {...rest} />;
}
