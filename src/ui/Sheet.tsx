import { useEffect, useRef, type ReactNode } from "react";

export interface SheetProps {
  open: boolean;
  onClose: () => void;
  title?: ReactNode;
  children?: ReactNode;
}

/** A bottom sheet (modal). Closes on backdrop tap, Esc and the system back gesture's Esc. */
export function Sheet({ open, onClose, title, children }: SheetProps) {
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      className="sheet"
      onClose={() => {
        if (open) onClose();
      }}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      {open && (
        <div className="sheet-panel flex max-h-[88dvh] flex-col rounded-t-[20px] bg-surface">
          <div className="mx-auto mt-2 h-1 w-9 rounded-full bg-line" aria-hidden="true" />
          {title && <h2 className="font-display px-5 pb-1 pt-4 text-[22px]">{title}</h2>}
          <div className="overflow-y-auto px-5 pb-[calc(var(--safe-bottom)+20px)] pt-3">{children}</div>
        </div>
      )}
    </dialog>
  );
}
