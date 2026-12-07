import { Button } from "./Button";

export interface EmptyProps {
  /** One plain sentence about why there is nothing here. */
  text: string;
  actionLabel?: string;
  onAction?: () => void;
  /** Link the action button to a path instead of calling onAction. */
  to?: string;
}

/** Empty state: one sentence and at most one button. */
export function Empty({ text, actionLabel, onAction, to }: EmptyProps) {
  return (
    <div className="flex flex-col items-center gap-5 px-4 py-14 text-center">
      <p className="text-[15px] text-soft">{text}</p>
      {actionLabel && (
        <Button variant="ghost" onClick={onAction} to={to}>
          {actionLabel}
        </Button>
      )}
    </div>
  );
}
